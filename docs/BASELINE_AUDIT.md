# STAGE 0 — v0.6.0 Baseline Foundation Audit

## Audit Scope & Verification Method
Inspected all workspace source files (`apps/game`, `apps/admin`, `apps/server`, `packages/*`, `database/`, `scripts/`, `tests/`), ran `npx vitest run` (6/6 passing), checked `docs/screenshots/v0.6.0/`, and created backup `MMA-Claw-World-v0.6.0-backup` plus Git checkpoint tag `v0.6.0-baseline`.

## Key Architectural & Quality Findings

### 1. Performance & Rendering Bottlenecks
- **Draw Calls & Triangle Budget**: Low preset currently renders `138` draw calls and `83,860` triangles (`Medium`/`High`: `264` draw calls, `165,016` triangles). Toy GLBs split across 2–3 sub-meshes × 26 instances contribute ~78 draw calls; `claw-assembly`, `rail-system`, `motor-carriage`, and `coin-acceptor` emit redundant static draw calls.
- **Missing Ultra Low Preset & Diagnostics**: No `Ultra Low` preset, no SwiftShader explicit warning/detection banner, no GPU `EXT_disjoint_timer_query_webgl2` or physics/CPU frame-time split, no KTX2 loader integration, and `envRT` / `visibilitychange` listener cleanup missing in `ClawGameEngine.dispose()`.
- **React Re-Renders**: `ArcadeViewport` sets `metrics` state every 600 ms on the root gameplay component, causing unnecessary re-renders of HUD/joystick controls.

### 2. UI, Settings & Camera Gaps
- **Main Menu**: Current `MainMenuScreen` uses an administrative tile grid with no live 3D machine preview and limited visual hierarchy.
- **Settings**: Only Graphics Quality and Audio Volume exist; Controls, Gameplay, Language (English + Myanmar), Accessibility, Account, and Performance Diagnostics tabs are not implemented.
- **Top View Camera**: `marquee_top_canopy` and `cabinet_ceiling` obscure the playfield in `top` camera preset (`docs/screenshots/v0.6.0/04_top_view.png`).
- **Mobile Camera Rail**: Horizontal strip clips on narrow `390px` portrait viewports (`08_mobile_gameplay.png`).

### 3. Physics & Mechanical Integrity Gaps
- **Finger Colliders**: `clawFingerBodies` currently model only 3 single cuboids at finger tips without upper tine articulation along the hinge sweep.
- **Reset Exploit Risk**: Pause menu `Reset Claw Position` (`forceReset()`) resets claw state without guarding competitive/level attempt counters.
- **Test Coverage**: Toy slipping, physical prize chute collection end-to-end, and reset protection need deterministic physics regression tests.

### 4. Multiplayer & Security Gaps (Critical)
- **Client-Trusted Score Submission**: `apps/server/src/index.ts` `match:attempt` accepts client-submitted `caughtToyId` directly without server-side physics validation or input-sequence replay verification!
- **Missing Features**: No server-side input-replay/physics validation, no WebSocket rate limiting, no Public Lobby room list, no Placement matches, no Tournament elimination brackets, and no 2-browser-session multiplayer E2E test.
- **Production Hardening**: `apps/server` still permits ephemeral `JWT_SECRET` and default `PoeOwner#2026!` even if `NODE_ENV=production` is set; `verifyTokenHint` is included unless explicitly disabled.

### 5. Arcade Environment & Admin Console Gaps
- **Environment**: `arcade-environment.glb` is a bare floor + blank gray wall (no arcade entrance, background cabinets, ceiling fixtures, or neon signs).
- **Machine Types & Toy Variants**: Only 1 machine geometry variant and 22 toys (target: 6 distinct machine variants + 100 collectible toy variants).
- **Admin Console (`apps/admin`)**: Catalog tab is currently a 1-line placeholder; missing Day/Night mode, Support Staff role, Machine/Toy CRUD, visual Level Editor with draft/publish/rollback, Virtual Coin Ledger, Support Tickets, Backup Restore validation, and 2FA.
