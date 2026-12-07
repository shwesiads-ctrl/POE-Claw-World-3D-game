# Database Backup, Restore & Disaster Recovery Guide — POE Claw World 3D

## 1. Automated & Manual SQLite Backups
- **Live SQLite file path**: `database/data/poe_claw_world.db` (or `$SQLITE_PATH` in production).
- **Recommended schedule**: Daily filesystem/SQLite snapshot + hourly WAL backup via cron/volume snapshot.
- **SQLite safe online copy**:
  ```bash
  sqlite3 database/data/poe_claw_world.db ".backup 'backups/poe_claw_world_$(date +%F_%H%M).db'"
  ```

## 2. Admin Console JSON Export & Validated Restore (Owner-Only)
1. Sign in to `@poe/admin` (`apps/admin`) as `owner` (with TOTP 2FA enabled).
2. Open **Security & Backup** -> click **Download JSON Backup** (`GET /api/admin/backup`), exporting system settings, selected player summary fields, and tournaments. This JSON is not a full database backup; use the SQLite snapshot for complete recovery.
3. To restore validated `game_settings` without risking corrupted state, upload/POST to `POST /api/admin/restore` (validated via `zod` schema; non-owners receive `HTTP 403`).

## 3. Player Data Migration & Legacy Save Preservation
- Legacy v0.5.0 local saves (`localStorage['mma-claw']`) automatically migrate on first load inside `apps/game/src/store/gameStore.ts` (`defaultSave()`).
- Incremental database schema migrations under `database/migrations/` (`001_initial_schema.sql`, `002_v062_multiplayer_anticheat.sql`, `003_v080_admin_cms.sql`) apply idempotently on server startup without dropping existing user accounts, virtual coins, XP, levels, collections, or rankings.

## 4. Disaster Recovery Checklist
1. Restore database snapshot to `$SQLITE_PATH` while `@poe/server` is stopped.
2. Start `@poe/server` and verify `GET /api/ready` returns `{"ready":true}`.
3. Verify audit log integrity in `@poe/admin` -> **Security & Backup** and verify sample player coin balances via **Coin Ledger**.

## Save isolation after hardening

Guest and signed-in accounts have separate localStorage/IndexedDB keys. Signing out restores the guest save. Cloud snapshot restore replaces the account snapshot rather than taking maximum balances from another account. Offline snapshots never grant authoritative online currency or ranking.
