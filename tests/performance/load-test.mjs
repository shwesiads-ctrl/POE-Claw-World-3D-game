import { io as ioClient } from 'socket.io-client';

process.env.NO_LISTEN = '1';
process.env.SQLITE_PATH = ':memory:';

const { server } = await import('../../apps/server/dist/index.js');

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const addr = server.address();
const baseUrl = `http://127.0.0.1:${addr.port}`;

async function runHttpBurst(concurrency) {
  const latencies = [];
  let errors = 0;
  const t0 = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async (_, i) => {
      const s = performance.now();
      try {
        const endpoint = i % 2 === 0 ? '/api/health' : '/api/leaderboard';
        const r = await fetch(`${baseUrl}${endpoint}`);
        if (!r.ok) errors += 1;
      } catch {
        errors += 1;
      } finally {
        latencies.push(performance.now() - s);
      }
    })
  );
  const totalMs = performance.now() - t0;
  latencies.sort((a, b) => a - b);
  return {
    concurrency,
    totalMs: Number(totalMs.toFixed(1)),
    p50Ms: Number((latencies[Math.floor(latencies.length * 0.5)] ?? 0).toFixed(1)),
    p95Ms: Number((latencies[Math.floor(latencies.length * 0.95)] ?? 0).toFixed(1)),
    errors,
  };
}

async function runWsBurst(count) {
  // Register 1 shared token? Wait: multi-tab / multi-socket allowed for valid users
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: `LoadUser_${count}`, email: `load_${count}@test.local`, password: 'Password1234' }),
  }).then((r) => r.json());

  const t0 = performance.now();
  let connected = 0;
  let errors = 0;
  const sockets = [];

  await Promise.all(
    Array.from({ length: count }, () =>
      new Promise((resolve) => {
        const s = ioClient(baseUrl, { auth: { token: reg.token }, transports: ['websocket'], reconnection: false });
        sockets.push(s);
        const timer = setTimeout(() => {
          errors += 1;
          resolve();
        }, 5000);
        s.on('connect', () => {
          connected += 1;
          s.emit('lobby:list');
          s.once('lobby:rooms', () => {
            clearTimeout(timer);
            resolve();
          });
        });
        s.on('connect_error', () => {
          clearTimeout(timer);
          errors += 1;
          resolve();
        });
      })
    )
  );
  const totalMs = Number((performance.now() - t0).toFixed(1));
  for (const s of sockets) s.disconnect();
  return { socketsRequested: count, connected, errors, totalMs };
}

const results = {
  environment: 'Local single-node Node.js + SQLite :memory:',
  httpBursts: [await runHttpBurst(10), await runHttpBurst(50), await runHttpBurst(100)],
  wsBursts: [await runWsBurst(10), await runWsBurst(50)],
  memoryRssMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
};

console.log(JSON.stringify(results, null, 2));
await new Promise((resolve) => server.close(resolve));
process.exit(0);
