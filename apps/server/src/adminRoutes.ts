import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { LEVELS, MACHINE_VARIANTS, TOY_CATALOG } from '@poe/shared';
import { db, writeAuditLog } from './db.js';

export interface StaffRequest extends Request {
  user?: {
    id: string;
    username: string;
    role: 'owner' | 'admin' | 'moderator' | 'support' | 'player';
  };
}

// RFC 6238 TOTP generator/verifier using Node crypto (Base32 secret)
const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of str.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secret: string, stepOffset = 0): string {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
  return code;
}

export function verifyTotp(secret: string, token: string): boolean {
  const clean = String(token || '').trim();
  if (!/^\d{6}$/.test(clean)) return false;
  return [-1, 0, 1].some((off) => generateTotpCode(secret, off) === clean);
}

export function createAdminRouter(
  authMiddleware: (req: StaffRequest, res: Response, next: NextFunction) => void,
  requireRole: (roles: Array<'owner' | 'admin' | 'moderator' | 'support' | 'player'>) => (req: StaffRequest, res: Response, next: NextFunction) => void,
  recordCoinLedger: (userId: string, delta: number, reason: string, refId?: string | null) => void,
  getOnlineStats: () => { onlineCount: number; activeRooms: number }
): Router {
  const router = Router();

  // Seed admin_machines, admin_toys, admin_levels on first request if empty
  function ensureCatalogTablesSeeded() {
    const mc = (db.prepare('SELECT COUNT(*) as c FROM admin_machines').get() as { c: number }).c;
    if (mc === 0) {
      const ins = db.prepare(
        'INSERT OR IGNORE INTO admin_machines (id, name, variant_id, skin_id, coin_cost, time_limit_sec, attempt_limit, grip_force, speed, capacity, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
      );
      for (const mv of Object.values(MACHINE_VARIANTS)) {
        ins.run(mv.id, mv.name, mv.id, 'pink', mv.coinCost, mv.timeLimitSec, 3, mv.gripMultiplier, 0.44 * mv.speedMultiplier, 18, Date.now());
      }
    }
    const tc = (db.prepare('SELECT COUNT(*) as c FROM admin_toys').get() as { c: number }).c;
    if (tc === 0) {
      const insT = db.prepare(
        'INSERT OR IGNORE INTO admin_toys (id, name, species_id, rarity, mass_kg, friction, coin_value, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
      );
      for (const t of TOY_CATALOG.slice(0, 22)) {
        insT.run(t.id, t.name, t.speciesId || t.id, t.rarity, t.massKg, t.friction, t.coinValue, Date.now());
      }
    }
    const lc = (db.prepare('SELECT COUNT(*) as c FROM admin_levels').get() as { c: number }).c;
    if (lc === 0) {
      const insL = db.prepare(
        'INSERT OR IGNORE INTO admin_levels (level_num, world_id, status, version, config_json, history_json, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)'
      );
      for (const lvl of LEVELS.slice(0, 25)) {
        insL.run(lvl.id, lvl.worldId, 'published', JSON.stringify(lvl), JSON.stringify([]), Date.now());
      }
    }
  }

  router.get('/analytics', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
    const dayAgo = Date.now() - 86400 * 1000;
    const usersCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const dau = (db.prepare('SELECT COUNT(*) as c FROM users WHERE last_seen_at >= ?').get(dayAgo) as { c: number }).c;
    const matchesCount = (db.prepare('SELECT COUNT(*) as c FROM matches').get() as { c: number }).c;
    const openReports = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'open'").get() as { c: number }).c;
    const openTickets = (db.prepare("SELECT COUNT(*) as c FROM support_tickets WHERE status = 'open'").get() as { c: number }).c;
    const suspiciousEvents = (db.prepare("SELECT COUNT(*) as c FROM audit_logs WHERE action LIKE 'anticheat:%'").get() as { c: number }).c;
    const coinsIssued = (db.prepare('SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) as s FROM coin_ledger').get() as { s: number }).s;
    const coinsConsumed = (db.prepare('SELECT COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) as s FROM coin_ledger').get() as { s: number }).s;
    const live = getOnlineStats();

    res.json({
      usersCount,
      dau,
      matchesCount,
      openReports,
      openTickets,
      suspiciousEvents,
      coinsIssued,
      coinsConsumed,
      ...live,
    });
  });

  router.get('/players/:id/details', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (req, res) => {
    const player = db
      .prepare('SELECT id, username, email, role, verified, suspended, warnings, coins, xp, level, wins, rank_points, region, created_at, last_seen_at FROM users WHERE id = ?')
      .get(req.params.id);
    if (!player) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    const ledger = db.prepare('SELECT id, delta, reason, ref_id, created_at FROM coin_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(req.params.id);
    res.json({ player, ledger });
  });

  router.post('/players/:id/warn', authMiddleware, requireRole(['owner', 'admin', 'moderator']), (req: StaffRequest, res) => {
    const reason = String(req.body?.reason || 'Policy warning').slice(0, 200);
    db.prepare('UPDATE users SET warnings = COALESCE(warnings, 0) + 1 WHERE id = ?').run(req.params.id);
    writeAuditLog(req.user!.id, 'mod:warn_player', req.params.id, { reason });
    res.json({ ok: true });
  });

  router.post('/players/:id/coins', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    const delta = Number(req.body?.delta);
    const reason = String(req.body?.reason || 'admin_adjustment').slice(0, 80);
    if (!Number.isInteger(delta) || Math.abs(delta) > 50000) {
      res.status(400).json({ error: 'Integer delta within [-50000, 50000] required' });
      return;
    }
    db.prepare('UPDATE users SET coins = MAX(0, coins + ?) WHERE id = ?').run(delta, req.params.id);
    recordCoinLedger(req.params.id, delta, `admin:${reason}`, req.user!.id);
    writeAuditLog(req.user!.id, 'admin:coin_adjust', req.params.id, { delta, reason });
    res.json({ ok: true });
  });

  // Machine CRUD
  router.get('/machines', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
    ensureCatalogTablesSeeded();
    const machines = db.prepare('SELECT * FROM admin_machines ORDER BY name ASC').all();
    res.json({ machines });
  });

  router.post('/machines', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    ensureCatalogTablesSeeded();
    const schema = z.object({
      id: z.string().min(2).max(60),
      name: z.string().min(2).max(80),
      variant_id: z.string().min(2).max(40),
      skin_id: z.string().min(2).max(32),
      coin_cost: z.number().int().min(0).max(500),
      time_limit_sec: z.number().int().min(10).max(120),
      attempt_limit: z.number().int().min(1).max(20),
      grip_force: z.number().min(0.4).max(2.0),
      speed: z.number().min(0.2).max(1.2),
      capacity: z.number().int().min(5).max(40),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid machine payload', issues: parsed.error.issues });
      return;
    }
    const d = parsed.data;
    db.prepare(
      'INSERT OR REPLACE INTO admin_machines (id, name, variant_id, skin_id, coin_cost, time_limit_sec, attempt_limit, grip_force, speed, capacity, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(d.id, d.name, d.variant_id, d.skin_id, d.coin_cost, d.time_limit_sec, d.attempt_limit, d.grip_force, d.speed, d.capacity, d.active === false ? 0 : 1, Date.now());
    writeAuditLog(req.user!.id, 'admin:machine_upsert', d.id, d);
    res.json({ ok: true });
  });

  // Toy CRUD
  router.get('/toys', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
    ensureCatalogTablesSeeded();
    const toys = db.prepare('SELECT * FROM admin_toys ORDER BY name ASC').all();
    res.json({ toys });
  });

  router.post('/toys', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    ensureCatalogTablesSeeded();
    const schema = z.object({
      id: z.string().min(2).max(60),
      name: z.string().min(2).max(80),
      species_id: z.string().min(2).max(40),
      rarity: z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary', 'seasonal']),
      mass_kg: z.number().min(0.05).max(1.0),
      friction: z.number().min(0.2).max(1.5),
      coin_value: z.number().int().min(1).max(1000),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid toy payload' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      'INSERT OR REPLACE INTO admin_toys (id, name, species_id, rarity, mass_kg, friction, coin_value, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(d.id, d.name, d.species_id, d.rarity, d.mass_kg, d.friction, d.coin_value, d.active === false ? 0 : 1, Date.now());
    writeAuditLog(req.user!.id, 'admin:toy_upsert', d.id, d);
    res.json({ ok: true });
  });

  // Visual Level Editor (Draft / Publish / Duplicate / Rollback)
  router.get('/levels', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
    ensureCatalogTablesSeeded();
    const levels = db.prepare('SELECT * FROM admin_levels ORDER BY level_num ASC').all();
    res.json({ levels });
  });

  router.post('/levels', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    ensureCatalogTablesSeeded();
    const levelNum = Number(req.body?.level_num);
    const config = req.body?.config;
    const status = req.body?.status === 'published' ? 'published' : 'draft';
    if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 100 || !config) {
      res.status(400).json({ error: 'Valid level_num (1-100) and config required' });
      return;
    }
    const existing = db.prepare('SELECT version, config_json, history_json FROM admin_levels WHERE level_num = ?').get(levelNum) as
      | { version: number; config_json: string; history_json: string }
      | undefined;
    const history = existing ? JSON.parse(existing.history_json || '[]') : [];
    if (existing) {
      history.unshift({ version: existing.version, config: JSON.parse(existing.config_json), savedAt: Date.now() });
    }
    const nextVer = (existing?.version ?? 0) + 1;
    db.prepare(
      'INSERT OR REPLACE INTO admin_levels (level_num, world_id, status, version, config_json, history_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(levelNum, Number(config.worldId || 1), status, nextVer, JSON.stringify(config), JSON.stringify(history.slice(0, 10)), Date.now());
    writeAuditLog(req.user!.id, 'admin:level_save', String(levelNum), { status, version: nextVer });
    res.json({ ok: true, version: nextVer, status });
  });

  router.post('/levels/:num/rollback', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    const levelNum = Number(req.params.num);
    const existing = db.prepare('SELECT version, history_json FROM admin_levels WHERE level_num = ?').get(levelNum) as
      | { version: number; history_json: string }
      | undefined;
    const history = existing ? JSON.parse(existing.history_json || '[]') : [];
    if (!existing || history.length === 0) {
      res.status(400).json({ error: 'No previous version available to rollback' });
      return;
    }
    const prev = history.shift();
    db.prepare('UPDATE admin_levels SET config_json = ?, history_json = ?, version = ?, updated_at = ? WHERE level_num = ?').run(
      JSON.stringify(prev.config),
      JSON.stringify(history),
      existing.version + 1,
      Date.now(),
      levelNum
    );
    writeAuditLog(req.user!.id, 'admin:level_rollback', String(levelNum), { restoredFromVersion: prev.version });
    res.json({ ok: true, restoredFromVersion: prev.version });
  });

  // Tournaments & Economy Ledger
  router.post('/tournaments', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const maxPlayers = Math.min(32, Math.max(2, Number(req.body?.max_players || 8)));
    const rewardCoins = Math.min(5000, Math.max(50, Number(req.body?.reward_coins || 500)));
    if (name.length < 3) {
      res.status(400).json({ error: 'Tournament name required' });
      return;
    }
    const id = `tourney_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare('INSERT INTO tournaments (id, name, status, max_players, reward_coins, bracket_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      id,
      name,
      'open',
      maxPlayers,
      rewardCoins,
      '{"players":[],"rounds":[]}',
      Date.now()
    );
    writeAuditLog(req.user!.id, 'admin:tournament_create', id, { name, rewardCoins });
    res.status(201).json({ ok: true, id });
  });

  router.get('/ledger', authMiddleware, requireRole(['owner', 'admin', 'support']), (_req, res) => {
    const entries = db
      .prepare(
        `SELECT l.id, l.user_id, u.username, l.delta, l.reason, l.ref_id, l.created_at
         FROM coin_ledger l LEFT JOIN users u ON u.id = l.user_id
         ORDER BY l.created_at DESC LIMIT 150`
      )
      .all();
    res.json({ entries });
  });

  // Support Tickets
  router.get('/tickets', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
    const tickets = db
      .prepare(
        `SELECT t.*, u.username FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.updated_at DESC LIMIT 100`
      )
      .all();
    res.json({ tickets });
  });

  router.post('/tickets/:id/reply', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (req: StaffRequest, res) => {
    const row = db.prepare('SELECT messages_json FROM support_tickets WHERE id = ?').get(req.params.id) as { messages_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    const msgs = JSON.parse(row.messages_json || '[]');
    msgs.push({ sender: req.user!.username, role: req.user!.role, text: String(req.body?.message || ''), at: Date.now() });
    const nextStatus = req.body?.status === 'closed' ? 'closed' : 'in_progress';
    db.prepare('UPDATE support_tickets SET messages_json = ?, status = ?, assigned_to = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(msgs),
      nextStatus,
      req.user!.id,
      Date.now(),
      req.params.id
    );
    writeAuditLog(req.user!.id, 'support:ticket_reply', req.params.id, { nextStatus });
    res.json({ ok: true });
  });

  // Owner/Admin 2FA (TOTP)
  router.post('/2fa/setup', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    const current = db.prepare('SELECT totp_enabled FROM users WHERE id = ?').get(req.user!.id) as { totp_enabled: number };
    if (current.totp_enabled) {
      res.status(409).json({ error: '2FA is already enabled; its active secret cannot be replaced by setup' });
      return;
    }
    const secret = base32Encode(crypto.randomBytes(15));
    db.prepare('UPDATE users SET totp_secret = ? WHERE id = ?').run(secret, req.user!.id);
    res.json({
      secret,
      otpauthUri: `otpauth://totp/POEClawAdmin:${req.user!.username}?secret=${secret}&issuer=POEClawWorld3D`,
    });
  });

  router.post('/2fa/enable', authMiddleware, requireRole(['owner', 'admin']), (req: StaffRequest, res) => {
    const row = db.prepare('SELECT totp_secret FROM users WHERE id = ?').get(req.user!.id) as { totp_secret: string | null } | undefined;
    if (!row?.totp_secret || !verifyTotp(row.totp_secret, String(req.body?.code || ''))) {
      res.status(400).json({ error: 'Invalid 6-digit TOTP code' });
      return;
    }
    db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(req.user!.id);
    writeAuditLog(req.user!.id, 'security:2fa_enabled', req.user!.id, {});
    res.json({ ok: true });
  });

  // Owner-Only Validated Backup Restore
  router.post('/restore', authMiddleware, requireRole(['owner']), (req: StaffRequest, res) => {
    const schema = z.object({
      exportedAt: z.number(),
      settings: z.array(z.object({ setting_key: z.string(), setting_value: z.string() })),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Backup payload failed integrity validation' });
      return;
    }
    const stmt = db.prepare('INSERT OR REPLACE INTO game_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)');
    for (const s of parsed.data.settings) {
      stmt.run(s.setting_key, s.setting_value, Date.now());
    }
    writeAuditLog(req.user!.id, 'owner:restore_validated', 'settings', { count: parsed.data.settings.length });
    res.json({ ok: true, restoredSettings: parsed.data.settings.length });
  });

  return router;
}
