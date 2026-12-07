# Security Report — POE Claw World 3D (`v1.0.0-rc.1`)

## 1. Implemented Security & Anti-Cheat Controls (`apps/server`)
- **Production Startup Hardening (`index.ts`, `db.ts`, `docker-compose.yml`)**:
  - Under `NODE_ENV=production`, server startup refuses empty or short `JWT_SECRET` (`< 32` chars) and refuses bootstrapping with the default or short `OWNER_PASSWORD` (`PoeOwner#2026!` / `< 12` chars). Verified in `tests/integration/prod-readiness-v100.test.ts`.
  - Email verification / password reset token hints (`verifyTokenHint`, `resetTokenHint`) are omitted in production (`IS_PROD`).
- **Authentication, 2FA & Session Lifecycle**:
  - `bcryptjs` password hashing (cost `10`), HS256 JWT (`jsonwebtoken`), `token_version` session invalidation (`POST /api/auth/revoke-sessions`), and RFC 6238 TOTP 2FA (`/api/admin/2fa/setup`, `/api/admin/2fa/enable`, enforced on `/api/auth/login`).
- **Role-Based Access Control (5 Tiers)**:
  - `owner`, `admin`, `moderator`, `support`, `player` enforced across all `/api/admin/*` endpoints (`tests/integration/admin-v080.test.ts`). Only `owner` may modify roles or perform validated restore (`POST /api/admin/restore`).
- **Server-Authoritative Physics & Anti-Cheat**:
  - Per-room `ClawPhysicsEngine` replay validates `{dt, dx, dz}` input sequences (`match:attempt` rejects client `caughtToyId`/score claims, impossible speeds, timer overflow, and duplicate `attemptSeq` packets; logged to `audit_logs` as `anticheat:*`). Verified in `tests/integration/anticheat-multiplayer.test.ts`.
- **Privacy & Compliance**:
  - Authenticated GDPR JSON export (`GET /api/auth/export`) and password-confirmed permanent account deletion (`DELETE /api/auth/account`), plus parameterized SQLite queries and `helmet` / `express-rate-limit` / CORS allowlists (`tests/integration/security-v090.test.ts`).

## 2. Follow-up Security Fixes (2026-12-07)
- Registration and login tokens both carry a required token version. REST and Socket.IO reject revoked, suspended, deleted and expired sessions; revocation/reset/deletion disconnect active sockets.
- Cloud sync only stores an unverified offline backup. It cannot mutate online coins, XP, levels, wins, RP or multiplayer results. Ranked fields are stripped from snapshots.
- Rooms admit at most two active players, reject late active joins, preserve reconnects, reject outsider/spectator/active-match rematches, enforce ordered attempts, and clean up cancelled/disconnected queues and abandoned physics engines.
- Competitive client and server share timing, grip, speed and damping configuration. Every attempt rebuilds a seeded physics scene and records startup plus positioning inputs for replay.
- Reset tokens expire after 30 minutes; password reset revokes all sessions. Production recovery explicitly reports missing email delivery instead of silently issuing an inaccessible token.
- Active TOTP secrets cannot be overwritten by calling setup again.
- Existing tokens without a version must sign in again after this update.

## 3. Dependency Audit
`npm audit --omit=dev --json` after the explicit `ws: 8.23.1` override: **0 vulnerabilities** (0 high/critical). Socket.IO remains on 4.8.4; no forced downgrade was used. Commit both package.json and package-lock.json together.
