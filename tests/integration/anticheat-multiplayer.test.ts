import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as ioClient } from 'socket.io-client';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');
let baseUrl = '';

describe('v0.6.2 Anti-Cheat & Disconnect/Reconnect/Rematch Suite', () => {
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

  it('rejects impossible speed/movement, timer tampering, and handles disconnect/reconnect + rematch', async () => {
    const u1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AC_Player1', email: 'ac1@test.local', password: 'Password1234' }),
    }).then((r) => r.json());

    const u2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AC_Player2', email: 'ac2@test.local', password: 'Password1234' }),
    }).then((r) => r.json());

    const s1 = ioClient(baseUrl, { auth: { token: u1.token }, transports: ['websocket'] });
    const s2 = ioClient(baseUrl, { auth: { token: u2.token }, transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => s1.on('connect', () => r())),
      new Promise<void>((r) => s2.on('connect', () => r())),
    ]);

    const roomCode = await new Promise<string>((resolve) => {
      s1.once('room:update', (rm) => resolve(rm.code));
      s1.emit('room:create', { mode: 'ranked', isPublic: true });
    });

    // Public room appears in lobby:list
    const pubList = await new Promise<Array<{ code: string }>>((resolve) => {
      s2.once('lobby:rooms', (list) => resolve(list));
      s2.emit('lobby:list');
    });
    expect(pubList.some((r) => r.code === roomCode)).toBe(true);

    await new Promise<void>((resolve) => {
      s2.once('room:update', (rm) => rm.players.length === 2 && resolve());
      s2.emit('room:join', { code: roomCode });
    });

    const started = new Promise<void>((resolve) => s1.once('match:start', () => resolve()));
    s1.emit('room:ready', { ready: true });
    s2.emit('room:ready', { ready: true });
    await started;

    // 1. Speed hack (dx = 4.5 > 1.0) rejected
    const speedErr = await new Promise<string>((resolve) => {
      s1.once('error:msg', (m) => resolve(m));
      s1.emit('match:attempt', { roomCode, attemptSeq: 1, inputs: [{ dt: 1 / 60, dx: 4.5, dz: 0 }] });
    });
    expect(speedErr).toContain('Impossible movement');

    // 2. Timer manipulation (> 25.5s total time) rejected
    const longInputs = Array.from({ length: 300 }, () => ({ dt: 0.1, dx: 0, dz: 0 }));
    const timerErr = await new Promise<string>((resolve) => {
      s1.once('error:msg', (m) => resolve(m));
      s1.emit('match:attempt', { roomCode, attemptSeq: 1, inputs: longInputs });
    });
    expect(timerErr).toContain('Timer limit exceeded');

    // 3. Disconnect & reconnect mid-match
    const discPromise = new Promise<void>((resolve) => {
      s1.once('room:update', (rm) => {
        if (rm.players.some((p: { connected: boolean }) => !p.connected)) resolve();
      });
    });
    s2.disconnect();
    await discPromise;

    const s2Re = ioClient(baseUrl, { auth: { token: u2.token }, transports: ['websocket'] });
    await new Promise<void>((r) => s2Re.on('connect', () => r()));
    const reconPromise = new Promise<void>((resolve) => {
      s1.once('room:update', (rm) => {
        if (rm.players.every((p: { connected: boolean }) => p.connected)) resolve();
      });
    });
    s2Re.emit('room:join', { code: roomCode });
    await reconPromise;

    // 4. An active match cannot be reset; finish all attempts before rematch.
    const activeRematchError = new Promise<string>((resolve) => s1.once('error:msg', resolve));
    s1.emit('room:rematch', { roomCode });
    expect(await activeRematchError).toContain('finished match');
    const finish = new Promise<void>((resolve) => s1.once('match:finish', () => resolve()));
    for (let seq = 1; seq <= 3; seq++) {
      s1.emit('match:attempt', { roomCode, attemptSeq: seq, inputs: [] });
      s2Re.emit('match:attempt', { roomCode, attemptSeq: seq, inputs: [] });
    }
    await finish;
    const rematchPromise = new Promise<string>((resolve) => {
      s1.once('room:update', (rm) => resolve(rm.status));
    });
    s1.emit('room:rematch', { roomCode });
    expect(await rematchPromise).toBe('waiting');

    s1.close();
    s2Re.close();
  }, 15000);
});
