# POE Claw World 3D — v1.0.0-rc.1

**Realistic 3D Arcade Claw Machine Simulator** built with Three.js (WebGL 2), Rapier 3D physics, React + TypeScript + Zustand, Node.js + Socket.IO multiplayer, and an Owner/Admin console.

## Monorepo Layout
- `apps/game` — Frontend WebGL2 simulator (single-player offline + online multiplayer + PWA)
- `apps/admin` — Separate Owner / Admin / Moderator administration console
- `apps/server` — Express + Socket.IO + SQLite authoritative backend
- `packages/shared` — 100 levels across 5 worlds, 22 plush species, 6 machine skins, 8 rank tiers
- `packages/physics` — Rapier 3D fixed-timestep (`1/60s`) physics, 3-finger mechanical claw & chute sensor
- `packages/game-engine` — Three.js WebGL2 renderer, Meshopt GLB loader, PBR materials, camera, audio & quality scaler
- `packages/multiplayer` — Socket.IO matchmaking, private rooms, rematch, disconnect & spectator client
- `assets/` — 10 Meshopt-compressed machine/environment GLBs, 22 sculpted plush toy GLBs, PBR maps, 12 WAV audio assets
- `database/` — SQL migrations and default seed data
- `tests/` — Unit (`vitest`), integration (`vitest` + `socket.io-client`), and browser E2E (`playwright`) suites

## Quick Start
1. `npm install`
2. `npm run build`
3. Start Server + Game + Admin on Windows: run `scripts/start_windows.bat` (or `npm run dev` for standalone offline single-player).

See [SETUP_EN.md](docs/SETUP_EN.md) and [SETUP_MY.md](docs/SETUP_MY.md) for full setup, Docker deployment, and troubleshooting.

## Verification and hosting

Run `npm test` (rebuilds server dependencies), `python tests/e2e/full-gameplay.py`, and `python tests/e2e/multiplayer-two-sessions.py`. Local Admin uses `http://localhost:5174/admin/`. Compose serves Game and Admin on port 8080 with same-origin API/WebSockets. See docs/KNOWN_ISSUES.md for remaining hardware, Docker and email-delivery limitations.
