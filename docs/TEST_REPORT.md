# Final Verification & Test Report — POE Claw World 3D (`v1.0.0-rc.1`)

## Follow-up verification — 2026-12-07

- Full workspace build: PASS. Initial Game JS is approximately 344 KB; deferred 3D/WASM chunk remains approximately 5 MB (size warning documented).
- `npm test`: **11 files / 28 tests PASS**, including fresh server builds before tests. New regressions cover offline/online economy isolation, registration token revocation, active socket invalidation, suspended/deleted users, expiring reset tokens, guest collection/upgrade migration, 1v1 room authorization, attempt order, queue cancellation/disconnect, account save isolation, campaign targets, and deterministic seeded physics replay.
- Single-player browser E2E: PASS (14 checks, no console errors).
- Two-browser multiplayer E2E: PASS; expanded from startup smoke to all six attempts, authoritative match finish, and rematch startup.
- Admin browser verification: PASS (all tabs, day/night, no console/HTTP errors).
- Chrome + Edge compatibility: PASS; five viewports without horizontal overflow; PWA activation and offline fallback PASS.
- Production dependency audit after `ws` override: **0 vulnerabilities**.
- `docker compose config --services`: PASS (`server`, `game`). Docker image build/runtime: NOT TESTED because no Docker daemon is available.
- Physical GPU, Safari/Firefox and real mobile devices remain NOT TESTED.

## Original release record (historical)

The measurements below describe the original RC gate, before the follow-up fixes.

## 1. Unit & Integration Suites (`npx vitest run`) — `7/7` Files (`14/14` Tests) **PASS**
- `tests/unit/shared-and-physics.test.ts` (4 tests) — **PASS**
- `tests/unit/physics-regression.test.ts` (4 tests: chute sensor single award, timer/empty fail, weak grip slip, multi-toy collisions) — **PASS**
- `tests/integration/server-api.test.ts` (2 tests: registration/migration, JWT/RBAC, unauthenticated socket rejection, 1v1 sync & duplicate `attemptSeq` rejection) — **PASS**
- `tests/integration/anticheat-multiplayer.test.ts` (1 test: speed-hack rejection, timer-tamper rejection, disconnect/reconnect & rematch) — **PASS**
- `tests/integration/admin-v080.test.ts` (1 test: 5-role RBAC matrix, Machine/Toy CRUD, Level publish/rollback, Coin Ledger, Tickets, TOTP 2FA login enforcement, session revocation, Owner-only validated restore) — **PASS**
- `tests/integration/security-v090.test.ts` (1 test: Helmet headers, parameterized SQL safety, GDPR JSON export, password-gated account deletion, owner self-delete guard) — **PASS**
- `tests/integration/prod-readiness-v100.test.ts` (1 test: `/api/ready` readiness check, non-zero exit when `JWT_SECRET` empty or default `OWNER_PASSWORD` used under `NODE_ENV=production`) — **PASS**

## 2. Browser End-to-End, Admin UI & Compatibility Matrix
| Test Suite / Target | Status | Observed Output / Notes |
|---|---|---|
| `tests/e2e/full-gameplay.py` (Chrome SwiftShader) | **PASS** | All 14 checks `true`: `legacy_save_migration`, `collection_100_toys`, `worlds_5`, `levels_world1`, `game_startup_and_assets`, `coin_deduction`, `claw_movement`, `timer_countdown`, `grab_sequence`, `camera_switching`, `graphics_settings`, `reload_recovery`, `mobile_controls`, `zero_console_errors` |
| `tests/e2e/multiplayer-two-sessions.py` (Chrome x2) | **PASS** | 2 independent browser contexts synced room `E46D02`, `p1_sync: true`, `p2_sync: true`, `errors: []` |
| `scripts/verify_v080.py` (Admin Console) | **PASS** | Owner login, Day/Night mode toggle, all tabs rendered cleanly (`0` errors, `8` screenshots) |
| `scripts/verify_v090.py` (Chrome + Edge + PWA + 5 viewports) | **PASS** | `chrome: PASS (errors=0)`, `msedge: PASS (errors=0)`, `swActivated: true`, `offlineWorks: true`, `horizontalOverflow: false` across `1920x1080`, `1366x768`, `768x1024`, `390x844`, `844x390` |
| Mozilla Firefox / macOS Safari / Real Android & iOS | **NOT TESTED** | Browsers/devices unavailable in this headless Windows test host |
| Physical Intel HD / UHD Integrated GPU Hardware | **NOT TESTED** | Only ANGLE SwiftShader CPU WebGL2 rasterizer present here |

## Vite development startup regression

`tests/e2e/dev-startup.py` runs against a live Vite server and checks StrictMode startup, reload and coin insertion. Physics now shares one in-flight WASM initialization promise and makes disposal idempotent; an instance cancelled during initialization cannot allocate native resources afterward. Production-only browser tests did not exercise this development lifecycle.

## Gameplay feedback fixes

- Rabbit/cat regression tests verify that opening fingers releases the toy below the chute sensor instead of leaving it wedged at the claw. Weak-servo slip behavior remains covered.
- Slow-render timing test verifies two frames/second still advances the physics countdown in real time. Auto graphics now lowers resolution under sustained load, disables antialiasing and simplifies the venue on Ultra Low.
- Audio regression verifies that a delayed motor buffer cannot restart a stopped loop. Motor/cable/ambience levels are reduced, duplicate lift audio removed, round completion stops ambience, and pause/hidden tabs mute the mix.
- `tests/e2e/gameplay-feedback.py` verifies live Vite timer progression, round completion and no remaining audio loops.
- Full gameplay browser E2E: 14 checks PASS with no console errors. SwiftShader remains a CPU renderer, not a physical GPU benchmark.
