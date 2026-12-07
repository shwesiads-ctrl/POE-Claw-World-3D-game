# Feature Classification Matrix — POE Claw World 3D (`v1.0.0-rc.1`)

| Feature | Classification | Evidence / Source File |
|---|---|---|
| 10 Realistic Cabinet & Venue GLB Assets | **WORKING** | `assets/models/*/*.glb`, `arcade-environment.glb`, `scripts/generate_machine_assets.py` |
| 22 Sculpted Plush Species & 100 Variants | **WORKING** | `assets/models/toys/*.glb`, `packages/shared/src/catalog.ts` (`TOY_CATALOG`) |
| 6 Machine Types & 6 Cabinet Skins | **WORKING** | `MACHINE_VARIANTS`, `MACHINE_SKINS`, `ClawGameEngine.setMachineVariant` & `applySkin` |
| 100 Campaign Levels & 5 World Themes | **WORKING** | `LEVELS`, `WORLD_THEMES`, `ClawGameEngine.setWorldTheme` |
| Mechanical 3-Finger Claw + Articulated Colliders | **WORKING** | `packages/physics/src/index.ts`, verified by `physics-regression.test.ts` |
| Rapier 3D Fixed-Timestep & Chute Sensor | **WORKING** | Fixed `1/60s` step, prize awarded solely via `prizeSensorHandle` (`physics-regression.test.ts`) |
| Top View Visual Roof Cutaway | **WORKING** | `roof_batch_*` visibility toggle in `ClawGameEngine` `top` camera mode |
| Graphics Scaling (`ultra_low`/`low`/`medium`/`high`/`auto`) | **WORKING** | `packages/game-engine/src/quality.ts`, verified via `full-gameplay.py` |
| Bilingual UI & Settings (`EN` + `MY` + 8 Tabs) | **WORKING** | `packages/shared/src/i18n.ts`, `SettingsScreen` (`GameScreens.tsx`) |
| Responsive Controls (Desktop + Mobile Touch) | **WORKING** | Verified `0` horizontal overflow at `1920x1080`, `1366x768`, `768x1024`, `390x844`, `844x390` |
| Offline PWA Service Worker & Caching | **WORKING** | `assets/sw.js` (`poe-claw-world-v0.9.0`), verified active + offline fallback in `verify_v090.py` |
| Server-Authoritative Multiplayer & Anti-Cheat | **WORKING** | Per-room `ClawPhysicsEngine` replay (`apps/server/src/index.ts`), `anticheat-multiplayer.test.ts`, `multiplayer-two-sessions.py` |
| Owner & Admin RBAC, TOTP 2FA, CMS & Restore | **WORKING** | `apps/admin`, `apps/server/src/adminRoutes.ts`, `admin-v080.test.ts`, `verify_v080.py` |
| Privacy, GDPR Export, Account Delete & Bug Report UI | **WORKING** | `/api/auth/export`, `/api/auth/account`, `/api/tickets`, `security-v090.test.ts` |
| Production Secret/Password Startup Guards & `/api/ready` | **WORKING** | `apps/server/src/index.ts`, `db.ts`, verified in `prod-readiness-v100.test.ts` |
| Legacy Save Migration (`localStorage['mma-claw']`) | **WORKING** | Preserved across reloads (`full-gameplay.py`) |
| Physical Intel HD/UHD GPU FPS | **NOT TESTED** | Headless test environment uses ANGLE SwiftShader CPU WebGL2 |
| Firefox, macOS Safari & Real Mobile Hardware | **NOT TESTED** | Verified in headless Chrome & Microsoft Edge; non-Chromium/physical mobile hardware untested |

## Follow-up classification

Cloud backup preserves unverified offline campaign data separately from server economy/ranking. Server session/room/save regressions are covered by `hardening.test.ts`; account isolation and campaign targets by `save-and-campaign.test.ts`. SMTP delivery, multi-node matchmaking and physical hardware remain outside the verified scope. Docker execution is pending a running Docker daemon.
