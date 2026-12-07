# POE Claw World 3D (`v1.0.0-rc.1`) — Setup & Deployment Guide (English)

## Prerequisites
- **Node.js 22+** (tested on Node v24.22.1) and **npm 10+**
- Optional (for regenerating 3D GLBs / audio): **Python 3.12+** with `trimesh`, `pygltflib`, `mapbox-earcut`, `networkx`, `pillow`, `numpy`
- Optional (for containerized deployment): **Docker & Docker Compose**

## 1. Local Installation & Build
```bash
npm install
npm run build
```

## 2. Running Locally (Windows)
- Double-click `scripts/start_windows.bat` or run `powershell -ExecutionPolicy Bypass -File scripts/start_windows.ps1`.
- **Game Frontend**: http://localhost:8080 (works in single-player even without starting the server!)
- **Admin Console**: http://localhost:5174/admin/
- **Multiplayer / Auth Server**: http://localhost:3001

### Default Dev Owner Credentials
- Email: `owner@poeclaw.local`
- Password: `PoeOwner#2026!` (override via `OWNER_EMAIL` and `OWNER_PASSWORD` environment variables before first startup)

## 3. Production Docker Deployment
1. Copy `.env.example` to `.env` and set strong random values for `JWT_SECRET` and `OWNER_PASSWORD`.
2. Run:
```bash
docker compose up -d --build
```
3. Place Nginx / Caddy / Cloudflare TLS termination in front of port `8080` and `3001` for HTTPS.

## 4. Regenerating Assets & Running Tests
- Regenerate textures, GLBs, and audio: `npm run assets:generate && npm run assets:optimize`
- Unit & Server integration tests: `npm test`
- Browser E2E tests: `python tests/e2e/full-gameplay.py`

## 2026-12-07 follow-up

`npm test` rebuilds server dependencies before running integration tests. Docker Game and Admin share port 8080 (`/` and `/admin/`), with API/WebSocket proxying. Offline saves and online balances/ranks are separate. See DEPLOYMENT_PROD.md and KNOWN_ISSUES.md for current scope.
