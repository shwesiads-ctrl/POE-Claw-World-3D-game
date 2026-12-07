# Changelog

## Gameplay feedback fixes — 2026-12-07
- Spread the physical claw fingers fully at the prize chute so captured rabbit/cat plushies fall instead of remaining wedged.
- Advance simulation in small real-time slices on slow frames; added adaptive Auto resolution, high-performance GPU preference and a simplified Ultra Low venue.
- Prevent stale asynchronous motor/cable loops from starting after stop, reduce background/mechanical gain, remove duplicate lift sounds, stop ambience after rounds and mute while paused/hidden.
- Added release, timing, audio and live Vite regressions; 28 unit/integration tests across 11 files pass.


## Development startup fix — 2026-12-07
- Fixed Rapier WASM `unreachable` during React StrictMode startup by sharing initialization, cancelling disposed instances and preventing double-free.
- Added physics lifecycle and live Vite startup/reload regressions; 24 tests across 10 files pass.


## Follow-up fixes — 2026-12-07
- Prevented cloud sync from minting online coins/XP/wins or ranks; kept offline campaign snapshots and full guest collection/upgrade migration.
- Isolated guest/account local saves, restored cloud balances exactly, preserved signed-in identity across reload, disconnected sockets on sign-out, and refreshed server multiplayer statistics after matches.
- Fixed registration-token revocation and Socket.IO account/version/expiry checks; added reset-token expiry and reset session invalidation; protected enabled TOTP secrets.
- Restricted room capacity/late joins/rematches, added explicit room leave and queue cancellation/disconnect cleanup, ordered attempt validation and abandoned-room cleanup.
- Shared competitive physics configuration; reset seeded scenes per attempt and recorded startup inputs for deterministic replay. Fixed competitive attempt limits, results/rematch UI, campaign target validation and same-level restart.
- Repaired Docker builds, same-origin API/WebSocket/Admin hosting, `/admin/` asset base, static-host CSP for WASM/GLB textures, proxy configuration and unused Redis settings.
- Fixed the missing asset-generation entry point and ensured npm tests compile server dependencies first. Deferred 3D loading reduces initial JS from ~5.36 MB to ~344 KB.
- Pinned transitive ws to 8.23.1 without downgrading Socket.IO; production dependency audit reports zero vulnerabilities.
- Added security/save/campaign/replay regressions: 23 tests across 9 files. Updated deployment, recovery, scope and verification docs.


## [1.0.0-rc.1] - 2026-12-07
### Added / Hardened (Release Candidate 1)
- **Production Startup & Readiness Hardening (`apps/server`)**: Enforced `JWT_SECRET >= 32` chars and rejected missing/default `OWNER_PASSWORD` when `NODE_ENV=production` (`index.ts`, `db.ts`, `docker-compose.yml`); added `GET /api/ready`, structured JSON event logging, and `SIGTERM`/`SIGINT` graceful shutdown.
- **Reverse Proxy & Ops Documentation**: Added `nginx.conf` (HTTPS/WSS reverse proxy + immutable `.glb`/`.wasm` caching), `docs/DEPLOYMENT_PROD.md`, `docs/BACKUP_RECOVERY.md`, `docs/DEVELOPMENT_REPORT.md`, and updated `SETUP_EN.md`, `SETUP_MY.md`, `FEATURE_MATRIX.md`, `TEST_REPORT.md`, `BENCHMARK_REPORT.md`, `SECURITY_REPORT.md`, and `KNOWN_ISSUES.md`.
- **Final Release Gate (`v1.0.0-rc.1`)**:
  - `npm run build`: `PASS` across all 7 workspaces (`@poe/shared`, `@poe/physics`, `@poe/game-engine`, `@poe/multiplayer`, `@poe/game`, `@poe/admin`, `@poe/server`).
  - `npx vitest run`: `7/7` test files (`14/14` tests) `PASS`.
  - E2E & Browser Compatibility: `tests/e2e/full-gameplay.py` (`PASS`), `tests/e2e/multiplayer-two-sessions.py` (`PASS`), `scripts/verify_v080.py` (`PASS`), `scripts/verify_v090.py` (Chrome & Microsoft Edge, PWA SW active & offline fallback, 5 viewports — `PASS`).
  - Labeled `v1.0.0-rc.1` transparently because physical Intel HD/UHD hardware FPS, Firefox, Safari, and physical iOS/Android devices remain `NOT TESTED` in this headless Windows sandbox.

## [0.9.0-beta] - 2026-12-07
### Added / Verified
- **Public Beta Onboarding, Legal & Feedback UI (`apps/game`)**: Added interactive `How to Play` physics/controls guide, first-visit onboarding banner, `Legal & Beta Info` (Terms, Privacy Policy, Virtual-Coin Disclaimer, Community Guidelines, Known Scope Notes), and `Report Bug / Feedback` ticket submission modal.
- **GDPR Data Export & Account Deletion**: Added `GET /api/auth/export` and `DELETE /api/auth/account` (`apps/server`) with password confirmation, atomic data deletion, owner self-delete guard, and `ProfileScreen` UI buttons (`Export My Data`, `Delete Account`).
- **Offline PWA Service Worker (`assets/sw.js`)**: Implemented versioned cache (`poe-claw-world-v0.9.0`) caching core shell and static assets, offline mode banner (`App.tsx`), offline multiplayer block notice (`ArenaScreen`), and SW update-ready banner.
- **Compatibility, Load & Security Gate**:
  - Chrome (`PASS`, `0` errors) and Microsoft Edge (`PASS`, `0` errors) verified across `1920x1080`, `1366x768`, `768x1024`, `390x844`, and `844x390` with `0` horizontal overflow (`scripts/verify_v090.py`).
  - Controlled local load burst (`tests/performance/load-test.mjs`): `100` concurrent HTTP requests (`p95 = 86 ms`, `0` errors) and `50` concurrent WebSocket clients (`50/50` connected, `80.2 ms`, `0` errors, `118.4 MB` RSS).
  - Security & privacy integration suite (`tests/integration/security-v090.test.ts`): `13/13` Vitest tests passing. Audited runtime dependencies via `npm audit --omit=dev` (`3` high advisories on transitive `ws` `GHSA-37g9-w4hg-h9qr` documented in `docs/SECURITY_REPORT.md`).

## [0.8.0] - 2026-12-07
### Added / Improved
- **Owner & Staff RBAC (`apps/server/src/adminRoutes.ts`)**: Enforced 5-tier access (`owner`, `admin`, `moderator`, `support`, `player`), preventing non-owners from role assignment or validated backup restore, and restricting moderation/economy mutations by role.
- **Staff 2FA & Session Revocation**: Added RFC 6238 TOTP setup/verification (`/api/admin/2fa/setup`, `/api/admin/2fa/enable`, enforced at `/api/auth/login`) and `token_version`-based session revocation (`/api/auth/revoke-sessions`).
- **Content & Economy CMS**: Added CRUD endpoints and Admin Console UI (`apps/admin`) for Machines (`admin_machines`), Plush Toys (`admin_toys`), Level Editor with versioning/publish/rollback (`admin_levels`), Tournament creation, Virtual Coin Ledger auditing, Support Ticket replies, Analytics KPIs, Day/Night mode toggle, and Owner-only validated backup restore.
- **Quality Gate**: Verified via Vitest integration suite (`tests/integration/admin-v080.test.ts`, `12/12` passing across workspace) and headless Chrome UI verification (`scripts/verify_v080.py`, `0` console/HTTP errors, `8` screenshots).

## [0.7.0] - 2026-12-07
### Added
- **Realistic Arcade Room Venue (`arcade-environment.glb`)**: Batched arcade room with porcelain tiled floor, ceiling LED troffers, neon wall pilasters, hall marquee banner, and 4 flanking companion claw cabinets (yellow, blue, purple, pink) spaced cleanly outside side-camera orbit.
- **6 Configurable Machine Types & Lobby (`MACHINE_VARIANTS`)**: `Classic Three-Finger`, `Mini Claw Express`, `Large Plush Master`, `Candy Speed Claw`, `Twin-Torque Pro`, and `Giant Prize Vault` with distinct claw scale, grip multiplier, rail speed, timer, coin cost, and unlock level.
- **100 Collectible Plush Variants (`TOY_CATALOG`)**: Expanded across 6 rarities (`common`, `uncommon`, `rare`, `epic`, `legendary`, `seasonal`) sharing the 22 sculpted PBR GLB meshes with per-variant scale & tinting.
- **5 World Visual Themes (`WORLD_THEMES`)**: Dynamic ambient lighting, fog, and background themes for Toy Land, Candy Arcade, Neon Arcade, Golden Arcade, and Galaxy Arcade.
- **Audio & Quality Gate**: Added `menu_transition.wav` and `arcade_ambience` loop; verified in Chrome WebGL2 (`112` draw calls on Low, `0` console errors).

## [0.6.2] - 2026-12-07
### Added / Security
- **Server-Authoritative Rapier 3D Match Verification**: `apps/server` instantiates per-room seeded `ClawPhysicsEngine` instances and replays validated player input streams (`dt`, `dx`, `dz`) to determine prizes physically — client score/toy claims are rejected and logged as tampering.
- **Anti-Cheat & Rate Limiting**: Per-socket sliding-window rate limiting (`45 msg/sec`), impossible movement/speed rejection, timer-limit verification, monotonic `attemptSeq` duplicate-replay prevention, and `coin_ledger` audit tracking.
- **Multiplayer & Social**: Public Lobby room browser, Casual/Quick/Ranked/Friend/Spectate modes, Disconnect/Reconnect & Rematch, Placement match RP scaling, Regional leaderboards, Season Reward claim, Tournament bracket registration, Profile editing, and Friends online presence.
- **Quality Gate**: Verified with 2 independent Chromium browser contexts (`tests/e2e/multiplayer-two-sessions.py`) and Vitest integration/anti-cheat suites (`11/11` tests passing).

## [0.6.1] - 2026-12-07
### Added / Improved
- **Performance Engineering**: 1-draw-call-per-toy UV swatch batching, `Ultra Low` graphics preset, SwiftShader/hardware acceleration detection, CPU/physics timing telemetry, isolated `PerfOverlay` memo component, idle render throttling, duplicate RAF guard, and full `dispose()` cleanup.
- **Top View Roof Cutaway**: Visual-only `roof_batch_*` visibility toggle in `top` camera mode without altering Rapier3D collision boundaries.
- **UI & Settings Redesign**: Animated splash mascot, commercial arcade showcase main menu, XP bar & urgent countdown HUD, 8-tab Settings screen (`Graphics`, `Audio`, `Controls`, `Gameplay`, `Language` EN/MY, `Accessibility`, `Account`, `Diagnostics`), and single-row mobile camera strip.
- **Physics Quality Gate**: Dual-segment articulated finger colliders (`upperPaddle` + `gripTip`), competitive/active-round reset guard, and 4 new Rapier3D regression tests (`tests/unit/physics-regression.test.ts`).

## [0.6.0] - 2026-12-06
### Added
- **Realistic 3D Machine GLB Pipeline**: Replaced all v0.5.0 primitive cabinet geometry with 10 Meshopt-compressed multi-node GLB models (`machine-body.glb`, `glass-cabinet.glb`, `prize-door.glb`, `rail-system.glb`, `motor-carriage.glb`, `claw-assembly.glb`, `joystick.glb`, `grab-button.glb`, `coin-acceptor.glb`, `arcade-environment.glb`) modeled after the Lucky Gift / GIR-BEAR reference arcade cabinets.
- **22 Sculpted Plush Toy GLBs**: Created 22 distinct species (`teddy_bear`, `rabbit`, `panda`, `cat`, `dog`, `duck`, `penguin`, `dinosaur`, `elephant`, `fox`, `lion`, `monkey`, `koala`, `turtle`, `unicorn`, `frog`, `sheep`, `tiger`, `hamster`, `dragon`, `alpaca`, `shiba`) with woven plush normal/roughness maps and embroidered face/belly textures.
- **Rapier 3D Physics & Mechanical Claw**: Fixed-timestep (`1/60s`) rigid body physics, cabinet/chute colliders, pendulum cable swing, 3 kinematic articulated claw fingers, natural grip/slip, and physical prize chute collection sensor (no distance teleportation or hidden win manipulation).
- **100 Levels & 5 Worlds**: Toy Land (1–10), Candy Arcade (11–25), Neon Arcade (26–50), Golden Arcade (51–75), Galaxy Arcade (76–100), plus 13 game modes, 6 machine skins, 4 upgrades, daily/weekly missions, achievements, and daily login rewards.
- **Full Arcade UI/UX & Controls**: Splash, Main Menu, 9 camera presets with cabinet anti-clipping, desktop WASD/Arrows/Space/Esc + raycasted 3D controls + mobile virtual joystick & pinch zoom.
- **Audio & Quality Scaling**: 12 synthesized WAV arcade sound effects/ambience with Master/Music/SFX mixer and Low/Medium/High/Auto graphics profiles.
- **Backend, Multiplayer & Admin Console**: JWT auth, bcrypt hashing, guest-to-cloud migration, friends/reports, Socket.IO matchmaking & private rooms with duplicate-attempt protection, 8 rank tiers, SQL migrations, Docker Compose, and separate Owner/Admin/Moderator panel.
- **Save Migration**: Preserves legacy `localStorage['mma-claw']` (`coins`, `level`, `xp`, `wins`).

### Removed
- Obsolete v0.5.0 root prototype files (`index.html`, `game.js`, `assets.js`, `README.txt`, `pink-fascia.jpg`, `yellow-fascia.jpg`) after backup to `MMA-Claw-World-v0.5.0-backup`.
