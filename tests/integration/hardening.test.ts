import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import type { RoomState } from '../../packages/multiplayer/src/index.js';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';
const { server } = await import('../../apps/server/dist/index.js');
const { db } = await import('../../apps/server/dist/db.js');
let base = '';
const sockets: Socket[] = [];
let serial = 0;
async function api(route: string, token?: string, body?: unknown) {
  const res = await fetch(base + route, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
async function register() {
  const n = ++serial;
  return (await api('/api/auth/register', undefined, { username: `Hardening_${n}`, email: `hardening${n}@test.local`, password: 'SecurePass123' })).data;
}
function event<T>(s: Socket, name: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { s.off(name, handler); reject(new Error(`Timed out: ${name}`)); }, 6000);
    const handler = (value: T) => { clearTimeout(timer); resolve(value); };
    s.once(name, handler);
  });
}
async function connect(token: string) {
  const s = io(base, { auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  await event(s, 'connect');
  return s;
}
async function rejected(token: string) {
  const s = io(base, { auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  return event<Error>(s, 'connect_error');
}

describe('Security and multiplayer regressions', () => {
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    for (const s of sockets) s.close();
    await new Promise<void>((r) => server.close(() => r()));
  });

  it('backs up offline progress without minting authoritative currency or ranking', async () => {
    const user = await register();
    for (let i = 0; i < 3; i++) {
      expect((await api('/api/save/sync', user.token, { save: { coins: 999999, xp: 999999, level: 100, wins: 999999, rankPoints: 999999, mpWins: 999999 } })).status).toBe(200);
    }
    const me = (await api('/api/auth/me', user.token)).data.user;
    expect(me).toMatchObject({ coins: 500, xp: 0, level: 1, wins: 0, rank_points: 750, mp_wins: 0 });
    const stored = JSON.parse((db.prepare('SELECT save_json FROM users WHERE id = ?').get(user.user.id) as { save_json: string }).save_json);
    expect(stored.coins).toBe(999999);
    expect(stored.rankPoints).toBeUndefined();
    expect((await api('/api/save/sync', user.token, { save: { coins: -1 } })).status).toBe(400);
    expect((await api('/api/save/sync', user.token, { save: [] })).status).toBe(400);
  });

  it('preserves guest collection and upgrades during registration and subsequent login', async () => {
    const body = { username: 'MigratedGuest', email: 'migrated@test.local', password: 'SecurePass123', guestSave: {
      coins: 700, xp: 100, level: 2, wins: 1, collection: { teddy_bear: 2 }, upgrades: { grip_servo: 2 }, highestUnlockedLevel: 4,
    } };
    const registered = await api('/api/auth/register', undefined, body);
    expect(registered.status).toBe(201);
    expect(registered.data.save.collection).toEqual(body.guestSave.collection);
    const login = await api('/api/auth/login', undefined, { email: body.email, password: body.password });
    expect(login.data.save.upgrades.grip_servo).toBe(2);
    expect(login.data.save.highestUnlockedLevel).toBe(4);
  });

  it('revokes registration tokens for REST, existing sockets, and new sockets', async () => {
    const user = await register();
    const s = await connect(user.token);
    const disconnected = event(s, 'disconnect');
    expect((await api('/api/auth/revoke-sessions', user.token, {})).status).toBe(200);
    await disconnected;
    expect((await api('/api/auth/me', user.token)).status).toBe(401);
    expect((await rejected(user.token)).message).toBeTruthy();
  });

  it('rejects suspended/deleted accounts on socket handshakes and invalidates reset sessions', async () => {
    const user = await register();
    db.prepare('UPDATE users SET suspended = 1 WHERE id = ?').run(user.user.id);
    expect((await rejected(user.token)).message).toBeTruthy();
    db.prepare('UPDATE users SET suspended = 0 WHERE id = ?').run(user.user.id);
    const email = `hardening${serial}@test.local`;
    const recovery = await api('/api/auth/recover', undefined, { email });
    db.prepare('UPDATE users SET reset_token_expires_at = 1 WHERE id = ?').run(user.user.id);
    expect((await api('/api/auth/reset', undefined, { email, resetToken: recovery.data.resetTokenHint, newPassword: 'NewPassword123' })).status).toBe(400);
    const fresh = await api('/api/auth/recover', undefined, { email });
    expect((await api('/api/auth/reset', undefined, { email, resetToken: fresh.data.resetTokenHint, newPassword: 'NewPassword123' })).status).toBe(200);
    expect((await api('/api/auth/me', user.token)).status).toBe(401);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.user.id);
    expect((await rejected(user.token)).message).toBeTruthy();
  });

  it('protects 1v1 membership, active/outsider/spectator rematches, and attempt order', async () => {
    const [a, b, c] = await Promise.all([register(), register(), register()]);
    const [s1, s2, s3] = await Promise.all([connect(a.token), connect(b.token), connect(c.token)]);
    const created = event<RoomState>(s1, 'room:update'); s1.emit('room:create', { mode: 'ranked' });
    const room = await created;
    const joined = event<RoomState>(s2, 'room:update'); s2.emit('room:join', { code: room.code }); await joined;
    const full = event<string>(s3, 'error:msg'); s3.emit('room:join', { code: room.code }); expect(await full).toContain('full');
    const outsider = event<string>(s3, 'error:msg'); s3.emit('room:rematch', { roomCode: room.code }); expect(await outsider).toContain('Only players');
    const spectating = event<RoomState>(s3, 'room:update'); s3.emit('room:join', { code: room.code, asSpectator: true }); await spectating;
    const started = event<RoomState>(s1, 'match:start'); s1.emit('room:ready', { ready: true }); s2.emit('room:ready', { ready: true });
    expect((await started).timeLimitSec).toBe(25);
    const order = event<string>(s1, 'error:msg'); s1.emit('match:attempt', { roomCode: room.code, attemptSeq: 2, inputs: [] }); expect(await order).toContain('in order');
    const active = event<string>(s1, 'error:msg'); s1.emit('room:rematch', { roomCode: room.code }); expect(await active).toContain('finished');
    const finish = event<RoomState>(s1, 'match:finish');
    for (let seq = 1; seq <= 3; seq++) {
      s1.emit('match:attempt', { roomCode: room.code, attemptSeq: seq, inputs: [] });
      s2.emit('match:attempt', { roomCode: room.code, attemptSeq: seq, inputs: [] });
    }
    expect((await finish).players.filter((p) => !p.isSpectator).every((p) => p.attemptsUsed === 3)).toBe(true);
    const spec = event<string>(s3, 'error:msg'); s3.emit('room:rematch', { roomCode: room.code }); expect(await spec).toContain('Only players');
    const reset = event<RoomState>(s1, 'room:update'); s1.emit('room:rematch', { roomCode: room.code }); expect((await reset).status).toBe('waiting');
    s1.close(); s2.close(); s3.close();
  }, 15000);

  it('removes cancelled and disconnected users from matchmaking', async () => {
    const [a, b, c] = await Promise.all([register(), register(), register()]);
    const [s1, s2] = await Promise.all([connect(a.token), connect(b.token)]);
    s1.emit('matchmaking:join', { mode: 'ranked' });
    s1.emit('matchmaking:leave');
    // A round-trip ensures both ordered events have reached the server.
    const listed = event(s1, 'lobby:rooms'); s1.emit('lobby:list'); await listed;
    s2.emit('matchmaking:join', { mode: 'ranked' });
    const found = event<RoomState>(s2, 'match:found');
    s1.emit('matchmaking:join', { mode: 'ranked' });
    expect((await found).players.map((p) => p.userId).sort()).toEqual([a.user.id, b.user.id].sort());
    s1.emit('room:leave'); s2.emit('room:leave');
    const listed2 = event(s2, 'lobby:rooms'); s2.emit('lobby:list'); await listed2;
    s1.emit('matchmaking:join', { mode: 'ranked' });
    const listed3 = event(s1, 'lobby:rooms'); s1.emit('lobby:list'); await listed3;
    s1.close();
    const s3 = await connect(c.token);
    s2.emit('matchmaking:join', { mode: 'ranked' });
    const next = event<RoomState>(s2, 'match:found'); s3.emit('matchmaking:join', { mode: 'ranked' });
    expect((await next).players.map((p) => p.userId).sort()).toEqual([b.user.id, c.user.id].sort());
  });
});
