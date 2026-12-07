# Production Deployment Guide — POE Claw World 3D (`v1.0.0-rc.1`)

## 1. Mandatory Pre-Deployment Security Checks
The Node.js server (`apps/server`) enforces strict startup validation when `NODE_ENV=production`:
1. **`JWT_SECRET`** must be at least **32 characters** (recommended: 64+ random hex/base64 characters).
2. **`OWNER_PASSWORD`** must be set explicitly (`>= 12` characters) and **cannot** equal the development default (`PoeOwner#2026!`) on fresh database initialization.
3. **`CORS_ORIGINS`** must be restricted to your HTTPS production domains (comma-separated).
4. Token hints (`verifyTokenHint`, `resetTokenHint`) are disabled automatically under `NODE_ENV=production`.

## 2. Environment Configuration
Copy `.env.example` to `.env` and populate secrets:
```bash
PORT=3001
NODE_ENV=production
JWT_SECRET=<openssl rand -hex 32>
OWNER_EMAIL=owner@yourdomain.com
OWNER_PASSWORD=<strong-unique-password>
CORS_ORIGINS=https://play.poeclaw.example
SQLITE_PATH=/var/lib/poe-claw-world/poe_claw_world.db
```

## 3. Reverse Proxy (Nginx HTTPS + WSS)
A complete template is included at [`nginx.conf`](../nginx.conf):
- Redirects HTTP `80` -> HTTPS `443`.
- Terminates TLS 1.2/1.3 and enables HSTS, `X-Frame-Options`, and `X-Content-Type-Options`.
- Serves `apps/game/dist` with cache headers (`no-cache` for `/sw.js`, 7-day immutable cache for `.glb`, `.wasm`, `.png`, `.wav`).
- Proxies `/api/` and upgrades `/socket.io/` (WebSocket) to `127.0.0.1:3001`.
- Serves `apps/admin/dist` at `/admin/` (restrict access via VPN or Nginx IP allowlist).

## 4. Docker Compose Launch
```bash
npm run build
docker compose up -d --build
```

## 5. Health & Readiness Monitoring
- **Liveness**: `GET /api/health` -> `{ ok: true, version, timestamp }`
- **Readiness**: `GET /api/ready` -> verifies SQLite `SELECT 1`, returns `uptimeSec`, `onlineCount`, `activeRooms` (`HTTP 503` if DB unavailable).
- **Graceful Shutdown**: Handles `SIGTERM` and `SIGINT`, closing Socket.IO connections, HTTP listener, and SQLite handle cleanly.

## Follow-up container and routing fixes
- Run `docker compose up -d --build` from a clean checkout; no host build artifacts are required. The server image installs build tools in a builder stage, builds shared/physics/multiplayer/server, then prunes dev dependencies for runtime.
- Compose serves the game at `http://localhost:8080/` and Admin at `http://localhost:8080/admin/`, with `/api/` and `/socket.io/` proxied to the server on the same origin.
- Standalone static deployment must build Admin with its `/admin/` base. Local Vite Admin URL is `http://localhost:5174/admin/`.
- `SERVE_STATIC=1` optionally serves built Game/Admin directly from the Node server, including WebSockets on the same origin. Put HTTPS in front of production traffic.
- Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies (Compose sets 1; direct Node defaults to 0). Restrict direct access to the backend when trusting forwarded headers.
- SQLite and in-process matchmaking require a single server instance. Unused Redis/MySQL configuration has been removed.
- No email transport is configured. Production recovery reports unavailable (503); arrange owner-assisted recovery until email delivery is implemented.
- Container execution is NOT TESTED on this host because the Docker daemon is unavailable.
