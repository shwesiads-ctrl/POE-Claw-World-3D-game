import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../../..');
const DATA_DIR = path.join(ROOT_DIR, 'database', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.SQLITE_PATH || path.join(DATA_DIR, 'poe_claw_world.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  const migrationPath = path.join(ROOT_DIR, 'database', 'migrations', '001_initial_schema.sql');
  const seedPath = path.join(ROOT_DIR, 'database', 'seeds', '001_default_seed.sql');

  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  const seedSql = fs.readFileSync(seedPath, 'utf-8');

  db.exec(migrationSql);
  // Apply v0.6.2+ & v0.8.0 incremental migrations safely (idempotent column checks)
  for (const migFile of ['002_v062_multiplayer_anticheat.sql', '003_v080_admin_cms.sql']) {
    const migPath = path.join(ROOT_DIR, 'database', 'migrations', migFile);
    if (fs.existsSync(migPath)) {
      const lines = fs.readFileSync(migPath, 'utf-8').split(';');
      for (const stmt of lines) {
        const s = stmt.trim();
        if (!s) continue;
        try {
          db.exec(s + ';');
        } catch (err) {
          if (!String(err).includes('duplicate column name')) throw err;
        }
      }
    }
  }
  db.exec(seedSql);
  const columns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((c) => c.name === 'reset_token_expires_at')) {
    db.exec('ALTER TABLE users ADD COLUMN reset_token_expires_at INTEGER');
  }

  // Bootstrap owner account if none exists (production rejects default/weak bootstrap password)
  const existingOwner = db.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").get();
  if (!existingOwner) {
    const ownerEmail = process.env.OWNER_EMAIL || 'owner@poeclaw.local';
    const envOwnerPass = process.env.OWNER_PASSWORD;
    if (process.env.NODE_ENV === 'production' && (!envOwnerPass || envOwnerPass === 'PoeOwner#2026!' || envOwnerPass.length < 12)) {
      throw new Error('FATAL: Explicit strong OWNER_PASSWORD (>= 12 chars, non-default) must be set in production.');
    }
    const ownerPass = envOwnerPass || 'PoeOwner#2026!';
    const hash = bcrypt.hashSync(ownerPass, 10);
    db.prepare(
      `INSERT OR IGNORE INTO users (id, username, email, password_hash, role, verified, coins, xp, level, rank_points, created_at)
       VALUES (?, ?, ?, ?, 'owner', 1, 5000, 1200, 12, 2400, ?)`
    ).run('usr_owner_1', 'POE_Owner', ownerEmail, hash, Date.now());
  }
}

export function writeAuditLog(actorId: string, action: string, targetId: string | null, details: unknown): void {
  db.prepare(
    'INSERT INTO audit_logs (id, actor_id, action, target_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    `aud_${crypto.randomUUID()}`,
    actorId,
    action,
    targetId,
    JSON.stringify(details ?? {}),
    Date.now()
  );
}
