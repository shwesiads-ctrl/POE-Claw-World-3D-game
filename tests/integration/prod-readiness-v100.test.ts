import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');
let baseUrl = '';

describe('v1.0.0 Production Readiness & Startup Security Enforcement', () => {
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

  it('exposes /api/ready and rejects weak/default secrets under NODE_ENV=production', async () => {
    const ready = await fetch(`${baseUrl}/api/ready`).then((r) => r.json());
    expect(ready.ready).toBe(true);
    expect(ready.version).toBe('1.0.0-rc.1');

    const serverEntry = path.resolve(process.cwd(), 'apps/server/dist/index.js');

    // Missing JWT_SECRET in production must exit non-zero
    let missingJwtFailed = false;
    try {
      execFileSync(process.execPath, [serverEntry], {
        env: { ...process.env, NODE_ENV: 'production', NO_LISTEN: '1', SQLITE_PATH: ':memory:', JWT_SECRET: '' },
        stdio: 'pipe',
      });
    } catch (err) {
      expect(String((err as { stderr?: Buffer }).stderr)).toContain('JWT_SECRET');
      missingJwtFailed = true;
    }
    expect(missingJwtFailed).toBe(true);

    // Default OWNER_PASSWORD in production must exit non-zero
    let defaultPassFailed = false;
    try {
      execFileSync(process.execPath, [serverEntry], {
        env: {
          ...process.env,
          NODE_ENV: 'production',
          NO_LISTEN: '1',
          SQLITE_PATH: ':memory:',
          JWT_SECRET: '0123456789abcdef0123456789abcdef_prod',
          OWNER_PASSWORD: 'PoeOwner#2026!',
        },
        stdio: 'pipe',
      });
    } catch (err) {
      expect(String((err as { stderr?: Buffer }).stderr)).toContain('OWNER_PASSWORD');
      defaultPassFailed = true;
    }
    expect(defaultPassFailed).toBe(true);
  }, 15000);
});
