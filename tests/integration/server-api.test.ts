import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as ioClient } from 'socket.io-client';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');

let baseUrl = '';

describe('Server API, Security & Authoritative Multiplayer', () => {
  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('registers player with guest save migration, enforces auth & RBAC, and syncs cloud save safely', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    expect(health.ok).toBe(true);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'TestClawPlayer',
        email: 'player1@test.local',
        password: 'SecurePassword123',
        guestSave: { coins: 750, xp: 140, level: 2, wins: 4 },
      }),
    });
    expect(regRes.status).toBe(201);
    const regData = await regRes.json();
    expect(regData.token).toBeTruthy();
    expect(regData.save.coins).toBe(750);

    // Player must be blocked from Admin endpoints (403)
    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    expect(forbiddenAdmin.status).toBe(403);

    // Anti-cheat cloud sync clamps sudden impossible coin spike
    const syncRes = await fetch(`${baseUrl}/api/save/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ save: { coins: 999999, xp: 999999, level: 99, wins: 999 } }),
    });
    const syncData = await syncRes.json();
    expect(syncData.coins).toBeLessThanOrEqual(750 + 2500);

    // Owner login succeeds and accesses admin dashboard + backup
    const ownerRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@poeclaw.local', password: 'PoeOwner#2026!' }),
    });
    expect(ownerRes.status).toBe(200);
    const ownerData = await ownerRes.json();

    const dashRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${ownerData.token}` },
    });
    expect(dashRes.status).toBe(200);
    const dashJson = await dashRes.json();
    expect(dashJson.usersCount).toBeGreaterThanOrEqual(2);
  });

  it('rejects unauthenticated sockets and synchronizes 1v1 private room with duplicate attempt protection', async () => {
    const p1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'P1_Arena', email: 'p1@test.local', password: 'Password1234' }),
    }).then((r) => r.json());

    const p2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'P2_Arena', email: 'p2@test.local', password: 'Password1234' }),
    }).then((r) => r.json());

    // Unauthenticated socket rejected
    await expect(
      new Promise((resolve, reject) => {
        const bad = ioClient(baseUrl, { transports: ['websocket'] });
        bad.on('connect', () => {
          bad.close();
          reject(new Error('Should not connect without token'));
        });
        bad.on('connect_error', (err) => {
          bad.close();
          resolve(err.message);
        });
      })
    ).resolves.toBeTruthy();

    const s1 = ioClient(baseUrl, { auth: { token: p1.token }, transports: ['websocket'] });
    const s2 = ioClient(baseUrl, { auth: { token: p2.token }, transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((r) => s1.on('connect', () => r())),
      new Promise<void>((r) => s2.on('connect', () => r())),
    ]);

    const roomCode = await new Promise<string>((resolve) => {
      s1.once('room:update', (rm) => resolve(rm.code));
      s1.emit('room:create', { mode: 'friend_challenge' });
    });

    await new Promise<void>((resolve) => {
      s2.once('room:update', (rm) => {
        if (rm.players.length === 2) resolve();
      });
      s2.emit('room:join', { code: roomCode });
    });

    const matchStarted = new Promise<void>((resolve) => {
      s1.once('match:start', () => resolve());
    });
    s1.emit('room:ready', { ready: true });
    s2.emit('room:ready', { ready: true });
    await matchStarted;

    // Tampered client score / caughtToyId must be rejected by authoritative server
    const tamperErr = await new Promise<string>((resolve) => {
      s1.once('error:msg', (m) => resolve(m));
      s1.emit('match:attempt', { roomCode, caughtToyId: 'dragon', attemptSeq: 1 });
    });
    expect(tamperErr).toContain('rejected');

    // Submit 3 authoritative input sequences per player + duplicate attemptSeq=1 that must be ignored
    const finished = new Promise<{ status: string; players: Array<{ attemptsUsed: number }> }>((resolve) => {
      s1.once('match:finish', (rm) => resolve(rm));
    });
    const validInputs = [{ dt: 1 / 60, dx: 0.5, dz: 0.0 }, { dt: 1 / 60, dx: 0.5, dz: 0.0 }];
    s1.emit('match:attempt', { roomCode, attemptSeq: 1, inputs: validInputs });
    s1.emit('match:attempt', { roomCode, attemptSeq: 1, inputs: validInputs }); // duplicate replay ignored
    s1.emit('match:attempt', { roomCode, attemptSeq: 2, inputs: validInputs });
    s1.emit('match:attempt', { roomCode, attemptSeq: 3, inputs: validInputs });

    s2.emit('match:attempt', { roomCode, attemptSeq: 1, inputs: [] });
    s2.emit('match:attempt', { roomCode, attemptSeq: 2, inputs: [] });
    s2.emit('match:attempt', { roomCode, attemptSeq: 3, inputs: [] });

    const finalRoom = await finished;
    expect(finalRoom.status).toBe('finished');
    expect(finalRoom.players.every((p) => p.attemptsUsed === 3)).toBe(true);

    s1.close();
    s2.close();
  }, 15000);
});
