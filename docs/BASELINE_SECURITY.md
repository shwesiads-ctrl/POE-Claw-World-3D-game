# STAGE 0 — v0.6.0 Baseline Security Audit

- **Verified Controls**:
  - `bcryptjs` password hashing (cost 10), HS256 JWT HTTP & Socket.IO handshake verification.
  - `helmet`, CORS allowlist, `express-rate-limit` on HTTP `/api/` & `/api/auth/`, `zod` input validation on registration/login.
  - RBAC blocks player role from `/api/admin/*` (`403`) and restricts role updates & backups to `owner`.
  - `match:attempt` deduplicates `(userId, attemptSeq)` replay; `/api/save/sync` caps coin/XP/level increments.
- **Baseline Vulnerabilities / Gaps Identified for v0.6.2 / v0.8.0 / v1.0.0**:
  1. **HIGH — Client-Trusted Competitive Score**: `match:attempt` accepts `caughtToyId` directly from client without server-side simulation or input-replay verification.
  2. **MEDIUM — Missing WebSocket Rate Limiting**: Socket events lack per-socket rate/burst throttling.
  3. **MEDIUM — Production Secret/Credential Startup Guards**: Server does not abort startup if `NODE_ENV=production` uses fallback secrets or weak default owner credentials.
  4. **MEDIUM — Admin 2FA & Session Revocation**: No TOTP 2FA or server-side token revocation list for staff sessions.
  5. **LOW — Audit & Dependency Verification**: `npm audit` and automated security regression tests need expansion.
