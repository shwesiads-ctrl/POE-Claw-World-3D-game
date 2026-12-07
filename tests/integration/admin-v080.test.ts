import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');
const { generateTotpCode } = await import('../../apps/server/dist/adminRoutes.js');

let baseUrl = '';

async function api(path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('v0.8.0 Owner & Admin RBAC, CMS, TOTP 2FA, Tickets, and Restore Suite', () => {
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

  it('enforces RBAC hierarchy, CMS CRUD, Level rollback, Support tickets, TOTP 2FA, Session revocation, and Validated Restore', async () => {
    const ownerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'owner@poeclaw.local', password: process.env.OWNER_PASSWORD || 'PoeOwner#2026!' },
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.data.token as string;

    // Register 4 users: player, support, moderator, admin
    const reg = async (username: string, email: string) =>
      api('/api/auth/register', { method: 'POST', body: { username, email, password: 'Password1234' } });

    const pReg = await reg('RbacPlayer', 'rbac_player@test.local');
    const sReg = await reg('RbacSupport', 'rbac_support@test.local');
    const mReg = await reg('RbacMod', 'rbac_mod@test.local');
    const aReg = await reg('RbacAdmin', 'rbac_admin@test.local');

    // Only Owner can change roles
    const nonOwnerRole = await api(`/api/admin/players/${sReg.data.user.id}/role`, {
      method: 'POST',
      token: pReg.data.token,
      body: { role: 'support' },
    });
    expect(nonOwnerRole.status).toBe(403);

    expect((await api(`/api/admin/players/${sReg.data.user.id}/role`, { method: 'POST', token: ownerToken, body: { role: 'support' } })).status).toBe(200);
    expect((await api(`/api/admin/players/${mReg.data.user.id}/role`, { method: 'POST', token: ownerToken, body: { role: 'moderator' } })).status).toBe(200);
    expect((await api(`/api/admin/players/${aReg.data.user.id}/role`, { method: 'POST', token: ownerToken, body: { role: 'admin' } })).status).toBe(200);

    // Re-login to obtain role-updated tokens
    const sTok = (await api('/api/auth/login', { method: 'POST', body: { email: 'rbac_support@test.local', password: 'Password1234' } })).data.token as string;
    const mTok = (await api('/api/auth/login', { method: 'POST', body: { email: 'rbac_mod@test.local', password: 'Password1234' } })).data.token as string;
    const aTok = (await api('/api/auth/login', { method: 'POST', body: { email: 'rbac_admin@test.local', password: 'Password1234' } })).data.token as string;

    // Player blocked from admin analytics
    expect((await api('/api/admin/analytics', { token: pReg.data.token })).status).toBe(403);
    // Support can read analytics & ledger, cannot adjust coins or suspend
    expect((await api('/api/admin/analytics', { token: sTok })).status).toBe(200);
    expect((await api('/api/admin/ledger', { token: sTok })).status).toBe(200);
    expect((await api(`/api/admin/players/${pReg.data.user.id}/coins`, { method: 'POST', token: sTok, body: { delta: 100 } })).status).toBe(403);
    expect((await api(`/api/admin/players/${pReg.data.user.id}/suspend`, { method: 'POST', token: sTok, body: { suspended: true } })).status).toBe(403);

    // Moderator can warn, cannot adjust coins or upsert machines
    expect((await api(`/api/admin/players/${pReg.data.user.id}/warn`, { method: 'POST', token: mTok, body: { reason: 'Test warn' } })).status).toBe(200);
    expect((await api(`/api/admin/players/${pReg.data.user.id}/coins`, { method: 'POST', token: mTok, body: { delta: 100 } })).status).toBe(403);

    // Admin can grant coins, upsert machine & toy, publish & rollback level, create tournament, but cannot change roles or restore
    expect((await api(`/api/admin/players/${pReg.data.user.id}/coins`, { method: 'POST', token: aTok, body: { delta: 250, reason: 'promo' } })).status).toBe(200);
    const pDetails = await api(`/api/admin/players/${pReg.data.user.id}/details`, { token: aTok });
    expect(pDetails.data.player.coins).toBe(750);
    expect(pDetails.data.ledger.some((l: { reason: string }) => l.reason === 'admin:promo')).toBe(true);

    expect(
      (
        await api('/api/admin/machines', {
          method: 'POST',
          token: aTok,
          body: {
            id: 'vip_cabinet_01',
            name: 'VIP Gold Cabinet',
            variant_id: 'classic_three_finger',
            skin_id: 'neon',
            coin_cost: 15,
            time_limit_sec: 30,
            attempt_limit: 4,
            grip_force: 1.2,
            speed: 0.5,
            capacity: 20,
            active: true,
          },
        })
      ).status
    ).toBe(200);

    expect(
      (
        await api('/api/admin/toys', {
          method: 'POST',
          token: aTok,
          body: {
            id: 'bear_vip_test',
            name: 'VIP Bear',
            species_id: 'bear',
            rarity: 'legendary',
            mass_kg: 0.35,
            friction: 0.72,
            coin_value: 250,
            active: true,
          },
        })
      ).status
    ).toBe(200);

    const lvlSave = await api('/api/admin/levels', {
      method: 'POST',
      token: aTok,
      body: {
        level_num: 1,
        status: 'published',
        config: { id: 1, worldId: 1, name: 'Level 1 Tuned', timeLimitSec: 35, gripStrength: 1.05, attemptLimit: 3 },
      },
    });
    expect(lvlSave.status).toBe(200);
    expect(lvlSave.data.version).toBe(2);

    const lvlRollback = await api('/api/admin/levels/1/rollback', { method: 'POST', token: aTok });
    expect(lvlRollback.status).toBe(200);
    expect(lvlRollback.data.restoredFromVersion).toBe(1);

    const tourneyRes = await api('/api/admin/tournaments', {
      method: 'POST',
      token: aTok,
      body: { name: 'Winter Grand Prix', max_players: 8, reward_coins: 1200 },
    });
    expect(tourneyRes.status).toBe(201);

    // Admin forbidden on owner-only endpoints
    expect((await api(`/api/admin/players/${mReg.data.user.id}/role`, { method: 'POST', token: aTok, body: { role: 'admin' } })).status).toBe(403);
    expect((await api('/api/admin/restore', { method: 'POST', token: aTok, body: { exportedAt: Date.now(), settings: [] } })).status).toBe(403);

    // Support ticket flow
    const ticketRes = await api('/api/tickets', {
      method: 'POST',
      token: pReg.data.token,
      body: { subject: 'Missing prize notification', category: 'gameplay', message: 'Chute sensor delayed slightly on level 2.' },
    });
    expect(ticketRes.status).toBe(201);
    const replyRes = await api(`/api/admin/tickets/${ticketRes.data.id}/reply`, {
      method: 'POST',
      token: sTok,
      body: { message: 'Investigated and tuned!', status: 'closed' },
    });
    expect(replyRes.status).toBe(200);

    // 2FA Setup, Enable & Enforcement on Admin
    const setup2fa = await api('/api/admin/2fa/setup', { method: 'POST', token: aTok });
    expect(setup2fa.status).toBe(200);
    const totpSecret = setup2fa.data.secret as string;
    const validCode = generateTotpCode(totpSecret);
    const enable2fa = await api('/api/admin/2fa/enable', { method: 'POST', token: aTok, body: { code: validCode } });
    expect(enable2fa.status).toBe(200);

    const loginNoCode = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'rbac_admin@test.local', password: 'Password1234' },
    });
    expect(loginNoCode.status).toBe(401);
    expect(loginNoCode.data.requires2FA).toBe(true);

    const loginWithCode = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'rbac_admin@test.local', password: 'Password1234', totpCode: generateTotpCode(totpSecret) },
    });
    expect(loginWithCode.status).toBe(200);
    const freshAdminToken = loginWithCode.data.token as string;

    // Revoke sessions invalidates existing token
    expect((await api('/api/auth/revoke-sessions', { method: 'POST', token: freshAdminToken })).status).toBe(200);
    expect((await api('/api/auth/me', { token: freshAdminToken })).status).toBe(401);

    // Owner-only validated backup + restore
    const backup = await api('/api/admin/backup', { token: ownerToken });
    expect(backup.status).toBe(200);
    expect((await api('/api/admin/restore', { method: 'POST', token: ownerToken, body: { bad: true } })).status).toBe(400);
    const validRestore = await api('/api/admin/restore', {
      method: 'POST',
      token: ownerToken,
      body: { exportedAt: Date.now(), settings: backup.data.settings || [] },
    });
    expect(validRestore.status).toBe(200);
  });
});
