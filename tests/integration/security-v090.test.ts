import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');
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
  return { status: res.status, headers: res.headers, data };
}

describe('v0.9.0 Beta Privacy, Security Headers, Export & Account Deletion', () => {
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

  it('provides GDPR data export, validates deletion password, prevents owner self-delete, and sends security headers', async () => {
    // Check Helmet security headers & health
    const health = await api('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('x-frame-options')).toBeTruthy();

    // Unauthenticated export blocked
    expect((await api('/api/auth/export')).status).toBe(401);

    // Register Beta user
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: { username: 'BetaExportUser', email: 'beta_export@test.local', password: 'Password1234' },
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token as string;

    // Submit a feedback ticket
    const tkt = await api('/api/tickets', {
      method: 'POST',
      token,
      body: { subject: 'Beta feedback check', category: 'bug', message: '<script>alert(1)</script> works fine as text' },
    });
    expect(tkt.status).toBe(201);

    // Export player data
    const exp = await api('/api/auth/export', { token });
    expect(exp.status).toBe(200);
    expect(exp.data.profile.username).toBe('BetaExportUser');
    expect(exp.data.coinLedger.length).toBeGreaterThanOrEqual(1);
    expect(exp.data.supportTickets.length).toBe(1);

    // SQL injection attempt on regional leaderboard query safely parameterized
    const sqli = await api("/api/leaderboard?scope=regional&region=';DROP TABLE users;--");
    expect(sqli.status).toBe(200);
    expect(Array.isArray(sqli.data.entries)).toBe(true);

    // Wrong password deletion rejected
    const badDel = await api('/api/auth/account', {
      method: 'DELETE',
      token,
      body: { password: 'WrongPassword!' },
    });
    expect(badDel.status).toBe(401);

    // Owner cannot self-delete
    const ownerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'owner@poeclaw.local', password: process.env.OWNER_PASSWORD || 'PoeOwner#2026!' },
    });
    const ownerDel = await api('/api/auth/account', {
      method: 'DELETE',
      token: ownerLogin.data.token,
      body: { password: process.env.OWNER_PASSWORD || 'PoeOwner#2026!' },
    });
    expect(ownerDel.status).toBe(403);

    // Valid account deletion removes user permanently
    const goodDel = await api('/api/auth/account', {
      method: 'DELETE',
      token,
      body: { password: 'Password1234' },
    });
    expect(goodDel.status).toBe(200);
    expect(goodDel.data.deleted).toBe(true);

    const relogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'beta_export@test.local', password: 'Password1234' },
    });
    expect(relogin.status).toBe(401);
  });
});
