import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import { APP_VERSION, COMPETITIVE_CONFIG, COMPETITIVE_MODES, TOY_BY_ID, TOY_CATALOG, type GameMode, type ToySpec } from '@poe/shared';
import { ClawPhysicsEngine } from '@poe/physics';
import type { PlayerInputStep, RoomState } from '@poe/multiplayer';
import { db, initDatabase, writeAuditLog } from './db.js';
import { createAdminRouter, verifyTotp } from './adminRoutes.js';

function logEvent(level: 'info' | 'warn' | 'error', event: string, details: Record<string, unknown> = {}): void {
  const payload = JSON.stringify({ ts: new Date().toISOString(), level, event, ...details });
  if (level === 'error') console.error(payload);
  else console.log(payload);
}

const PORT = Number(process.env.PORT || 3001);
const IS_PROD = process.env.NODE_ENV === 'production';
if (IS_PROD && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('FATAL: JWT_SECRET (>= 32 chars) must be set in production.');
}
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
initDatabase();
const ALLOWED_ORIGINS = (
  process.env.CORS_ORIGINS ||
  'http://localhost:8080,http://localhost:5174,http://127.0.0.1:8080,http://127.0.0.1:5174'
).split(',');

interface AuthPayload {
  id: string;
  username: string;
  role: 'owner' | 'admin' | 'moderator' | 'support' | 'player';
  tokenVersion?: number;
}

interface AuthedRequest extends Request {
  user?: AuthPayload;
}

const app = express();
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(helmet({ contentSecurityPolicy: { directives: {
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  'connect-src': ["'self'", 'blob:'],
  'img-src': ["'self'", 'data:', 'blob:'],
  'upgrade-insecure-requests': IS_PROD ? [] : null,
} } }));
app.use(cors({ origin: ALLOWED_ORIGINS, credentials: true }));
app.use(express.json({ limit: '512kb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', apiLimiter);

function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function currentUser(decoded: AuthPayload): AuthPayload {
  const row = db.prepare('SELECT id, username, role, suspended, token_version FROM users WHERE id = ?').get(decoded.id) as
    | (AuthPayload & { suspended: number; token_version: number }) | undefined;
  if (!row || row.suspended) throw new Error('Account unavailable or suspended');
  if (decoded.tokenVersion !== row.token_version) throw new Error('Session has been revoked');
  return { id: row.id, username: row.username, role: row.role, tokenVersion: row.token_version };
}

function disconnectUser(userId: string): void {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.user?.id === userId) socket.disconnect(true);
  }
}

function recordCoinLedger(userId: string, delta: number, reason: string, refId: string | null = null): void {
  db.prepare('INSERT INTO coin_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    `led_${crypto.randomUUID()}`,
    userId,
    delta,
    reason,
    refId,
    Date.now()
  );
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  const hdr = req.headers.authorization;
  if (!hdr?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(hdr.slice(7), JWT_SECRET) as AuthPayload;
    const row = db.prepare('SELECT id, username, role, suspended, token_version FROM users WHERE id = ?').get(decoded.id) as
      | { id: string; username: string; role: AuthPayload['role']; suspended: number; token_version: number }
      | undefined;
    if (!row || row.suspended) {
      res.status(403).json({ error: 'Account unavailable or suspended' });
      return;
    }
    if (decoded.tokenVersion !== row.token_version) {
      res.status(401).json({ error: 'Session has been revoked' });
      return;
    }
    req.user = { id: row.id, username: row.username, role: row.role };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

function requireRole(roles: AuthPayload['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}

function checkMaintenance(_req: Request, res: Response, next: NextFunction): void {
  const m = db.prepare("SELECT setting_value FROM game_settings WHERE setting_key = 'maintenance_mode'").get() as
    | { setting_value: string }
    | undefined;
  if (m?.setting_value === 'true') {
    res.status(503).json({ error: 'Server is currently in maintenance mode' });
    return;
  }
  next();
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, version: APP_VERSION, timestamp: Date.now() });
});

app.get('/api/ready', (_req, res) => {
  try {
    db.prepare('SELECT 1 as ok').get();
    res.json({
      ready: true,
      version: APP_VERSION,
      uptimeSec: Math.round(process.uptime()),
      onlineCount: onlineUsers.size,
      activeRooms: rooms.size,
    });
  } catch (err) {
    res.status(503).json({ ready: false, error: (err as Error).message });
  }
});

const RegisterSchema = z.object({
  username: z.string().min(3).max(28).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email().max(150),
  password: z.string().min(8).max(128),
  region: z.string().min(2).max(16).optional(),
  guestSave: z
    .object({
      coins: z.number().int().min(0).max(50000).optional(),
      xp: z.number().int().min(0).max(500000).optional(),
      level: z.number().int().min(1).max(100).optional(),
      wins: z.number().int().min(0).max(50000).optional(),
    }).passthrough()
    .optional(),
});

app.post('/api/auth/register', authLimiter, (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration input', issues: parsed.error.issues });
    return;
  }
  const { username, email, password, region, guestSave } = parsed.data;
  const dup = db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(email.toLowerCase(), username);
  if (dup) {
    res.status(409).json({ error: 'Username or email already registered' });
    return;
  }

  const id = `usr_${crypto.randomUUID()}`;
  const verifyToken = crypto.randomBytes(16).toString('hex');
  const hash = bcrypt.hashSync(password, 10);
  const coins = Math.min(5000, Math.max(500, guestSave?.coins ?? 500));
  const xp = Math.min(50000, Math.max(0, guestSave?.xp ?? 0));
  const level = Math.min(100, Math.max(1, guestSave?.level ?? 1));
  const wins = Math.min(5000, Math.max(0, guestSave?.wins ?? 0));
  const offlineSave = { ...guestSave, coins, xp, level, wins } as Record<string, unknown>;
  for (const key of ['rankPoints', 'mpWins', 'mpLosses', 'placementPlayed']) delete offlineSave[key];

  db.prepare(
    `INSERT INTO users (id, username, email, password_hash, role, verified, verify_token, coins, xp, level, wins, region, save_json, last_seen_at, created_at)
     VALUES (?, ?, ?, ?, 'player', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    username,
    email.toLowerCase(),
    hash,
    verifyToken,
    coins,
    xp,
    level,
    wins,
    (region || 'GLOBAL').toUpperCase(),
    JSON.stringify(offlineSave),
    Date.now(),
    Date.now()
  );

  recordCoinLedger(id, coins, 'auth:register_guest_migration', id);
  writeAuditLog(id, 'auth:register', id, { username });
  const token = signToken({ id, username, role: 'player', tokenVersion: 1 });
  res.status(201).json({
    token,
    user: { id, username, email: email.toLowerCase(), role: 'player', verified: false },
    save: offlineSave,
    verifyTokenHint: IS_PROD ? undefined : verifyToken,
  });
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials format' });
    return;
  }
  const { email, password, totpCode } = parsed.data;
  const user = db
    .prepare('SELECT id, username, email, password_hash, role, verified, suspended, coins, xp, level, wins, rank_points, mp_wins, mp_losses, placement_played, totp_enabled, totp_secret, token_version, save_json FROM users WHERE email = ?')
    .get(email.toLowerCase()) as
    | {
        id: string;
        username: string;
        email: string;
        password_hash: string;
        role: AuthPayload['role'];
        verified: number;
        suspended: number;
        coins: number;
        xp: number;
        level: number;
        wins: number;
        rank_points: number;
        mp_wins: number;
        mp_losses: number;
        placement_played: number;
        totp_enabled: number;
        totp_secret: string | null;
        token_version: number;
        save_json: string | null;
      }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({ error: 'Account is suspended' });
    return;
  }
  if (user.totp_enabled && user.totp_secret) {
    if (!totpCode || !verifyTotp(user.totp_secret, totpCode)) {
      res.status(401).json({ error: '2FA TOTP code required or invalid', requires2FA: true });
      return;
    }
  }

  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(Date.now(), user.id);
  const token = signToken({ id: user.id, username: user.username, role: user.role, tokenVersion: user.token_version || 1 });
  let parsedSave = {};
  try {
    parsedSave = JSON.parse(user.save_json || '{}');
  } catch {
    parsedSave = {};
  }
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      verified: Boolean(user.verified),
      rankPoints: user.rank_points,
      placementPlayed: user.placement_played,
    },
    // Offline campaign backups never update authoritative online economy/rank.
    save: { coins: user.coins, xp: user.xp, level: user.level, wins: user.wins, ...parsedSave, rankPoints: user.rank_points, mpWins: user.mp_wins, mpLosses: user.mp_losses },
  });
});

app.post('/api/auth/verify', authMiddleware, (req: AuthedRequest, res) => {
  const token = String(req.body?.verifyToken || '');
  const row = db.prepare('SELECT verify_token FROM users WHERE id = ?').get(req.user!.id) as { verify_token: string | null } | undefined;
  if (!row || !row.verify_token || row.verify_token !== token) {
    res.status(400).json({ error: 'Invalid verification token' });
    return;
  }
  db.prepare('UPDATE users SET verified = 1, verify_token = NULL WHERE id = ?').run(req.user!.id);
  res.json({ ok: true, verified: true });
});

app.post('/api/auth/recover', authLimiter, (req, res) => {
  if (IS_PROD) {
    res.status(503).json({ error: 'Self-service recovery email is unavailable. Contact the server owner for account recovery.' });
    return;
  }
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!email) {
    res.status(400).json({ error: 'Email required' });
    return;
  }
  const resetToken = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET reset_token = ?, reset_token_expires_at = ? WHERE email = ?').run(resetToken, Date.now() + 30 * 60 * 1000, email);
  res.json({
    ok: true,
    message: 'If that email exists, a recovery token has been issued.',
    resetTokenHint: IS_PROD ? undefined : resetToken,
  });
});

app.post('/api/auth/reset', authLimiter, (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  const resetToken = String(req.body?.resetToken || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!email || !resetToken || newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'Valid email, resetToken, and 8+ char password required' });
    return;
  }
  const user = db.prepare('SELECT id, reset_token, reset_token_expires_at FROM users WHERE email = ?').get(email) as { id: string; reset_token: string | null; reset_token_expires_at: number } | undefined;
  if (!user || !user.reset_token || user.reset_token !== resetToken || user.reset_token_expires_at < Date.now()) {
    res.status(400).json({ error: 'Invalid recovery token' });
    return;
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL, token_version = token_version + 1 WHERE id = ?').run(hash, user.id);
  disconnectUser(user.id);
  writeAuditLog(user.id, 'auth:password_reset', user.id, {});
  res.json({ ok: true });
});

app.post('/api/auth/profile', authMiddleware, (req: AuthedRequest, res) => {
  const schema = z.object({
    username: z.string().min(3).max(28).regex(/^[a-zA-Z0-9_]+$/).optional(),
    avatarId: z.string().min(2).max(40).optional(),
    region: z.string().min(2).max(16).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile fields' });
    return;
  }
  const { username, avatarId, region } = parsed.data;
  if (username) {
    const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username, req.user!.id);
    if (taken) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }
    db.prepare('UPDATE users SET username = ? WHERE id = ?').run(username, req.user!.id);
  }
  if (avatarId) {
    db.prepare('UPDATE users SET avatar_id = ? WHERE id = ?').run(avatarId, req.user!.id);
  }
  if (region) {
    db.prepare('UPDATE users SET region = ? WHERE id = ?').run(region.toUpperCase(), req.user!.id);
  }
  res.json({ ok: true });
});

app.post('/api/auth/revoke-sessions', authMiddleware, (req: AuthedRequest, res) => {
  db.prepare('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ?').run(req.user!.id);
  writeAuditLog(req.user!.id, 'auth:sessions_revoked', req.user!.id, {});
  disconnectUser(req.user!.id);
  res.json({ ok: true });
});

app.post('/api/tickets', authMiddleware, (req: AuthedRequest, res) => {
  const subject = String(req.body?.subject || '').trim().slice(0, 140);
  const category = String(req.body?.category || 'general').slice(0, 40);
  const message = String(req.body?.message || '').trim().slice(0, 1000);
  if (subject.length < 3 || message.length < 5) {
    res.status(400).json({ error: 'Subject and message required' });
    return;
  }
  const id = `tkt_${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  db.prepare(
    'INSERT INTO support_tickets (id, user_id, category, priority, status, subject, messages_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.user!.id, category, 'normal', 'open', subject, JSON.stringify([{ sender: req.user!.username, role: 'player', text: message, at: now }]), now, now);
  res.status(201).json({ ok: true, id });
});

app.get('/api/auth/me', authMiddleware, (req: AuthedRequest, res) => {
  const row = db
    .prepare('SELECT id, username, email, role, avatar_id, verified, coins, xp, level, wins, rank_points, mp_wins, mp_losses, placement_played, region FROM users WHERE id = ?')
    .get(req.user!.id);
  res.json({ user: row });
});

app.get('/api/auth/export', authMiddleware, (req: AuthedRequest, res) => {
  const user = db
    .prepare('SELECT id, username, email, role, avatar_id, verified, coins, xp, level, wins, rank_points, mp_wins, mp_losses, region, created_at, save_json FROM users WHERE id = ?')
    .get(req.user!.id) as Record<string, unknown> | undefined;
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const ledger = db.prepare('SELECT id, delta, reason, ref_id, created_at FROM coin_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').all(req.user!.id);
  const tickets = db.prepare('SELECT id, category, status, subject, messages_json, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC').all(req.user!.id);
  const friends = db.prepare('SELECT id, requester_id, addressee_id, status, created_at FROM friends WHERE requester_id = ? OR addressee_id = ?').all(req.user!.id, req.user!.id);
  res.setHeader('Content-Disposition', 'attachment; filename="poe-claw-world-data-export.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    game: 'POE Claw World 3D',
    profile: { ...user, save: JSON.parse(String(user.save_json || '{}')) },
    coinLedger: ledger,
    supportTickets: tickets,
    friends,
  });
});

const handleDeleteAccount = (req: AuthedRequest, res: express.Response) => {
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT id, role, password_hash FROM users WHERE id = ?').get(req.user!.id) as
    | { id: string; role: string; password_hash: string }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  if (user.role === 'owner') {
    res.status(403).json({ error: 'Owner account cannot self-delete without ownership transfer' });
    return;
  }
  if (!password || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Current password confirmation required to delete account' });
    return;
  }
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM friends WHERE requester_id = ? OR addressee_id = ?').run(user.id, user.id);
    db.prepare('DELETE FROM reports WHERE reporter_id = ? OR target_id = ?').run(user.id, user.id);
    db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM coin_ledger WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  writeAuditLog('system', 'auth:account_deleted', user.id, {});
  disconnectUser(user.id);
  res.json({ ok: true, deleted: true });
};

app.delete('/api/auth/account', authMiddleware, handleDeleteAccount);
app.post('/api/auth/account/delete', authMiddleware, handleDeleteAccount);

app.post('/api/save/sync', authMiddleware, checkMaintenance, (req: AuthedRequest, res) => {
  const incoming = req.body?.save;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    res.status(400).json({ error: 'Invalid save payload' });
    return;
  }
  const current = db.prepare('SELECT coins, xp, level, wins FROM users WHERE id = ?').get(req.user!.id) as {
    coins: number;
    xp: number;
    level: number;
    wins: number;
  };
  // This is an unverified offline backup, never a source of online rewards.
  const snapshot = { ...incoming };
  for (const key of ['coins', 'xp', 'wins', 'level']) {
    const value = snapshot[key];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < (key === 'level' ? 1 : 0) || value > (key === 'level' ? 100 : 1e9))) {
      res.status(400).json({ error: `Invalid offline save ${key}` });
      return;
    }
  }
  for (const key of ['rankPoints', 'mpWins', 'mpLosses', 'placementPlayed']) delete snapshot[key];
  db.prepare('UPDATE users SET save_json = ?, last_seen_at = ? WHERE id = ?').run(JSON.stringify(snapshot), Date.now(), req.user!.id);
  res.json({ ok: true, ...current, offlineBackup: true });
});

// Friends, Online Presence, Accept, Block & Report
const onlineUsers = new Set<string>();

app.get('/api/friends', authMiddleware, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT f.id, f.status, f.requester_id, f.addressee_id, u.id as friend_id, u.username, u.avatar_id, u.rank_points
       FROM friends f
       JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
       WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status != 'blocked'`
    )
    .all(req.user!.id, req.user!.id, req.user!.id) as Array<{
      id: string;
      status: string;
      requester_id: string;
      friend_id: string;
      username: string;
      avatar_id: string;
      rank_points: number;
    }>;
  res.json({
    friends: rows.map((r) => ({
      ...r,
      online: onlineUsers.has(r.friend_id),
      incoming: r.status === 'pending' && r.requester_id !== req.user!.id,
    })),
  });
});

app.post('/api/friends/request', authMiddleware, (req: AuthedRequest, res) => {
  const targetUsername = String(req.body?.targetUsername || '').trim();
  const target = db.prepare('SELECT id, username FROM users WHERE username = ?').get(targetUsername) as
    | { id: string; username: string }
    | undefined;
  if (!target || target.id === req.user!.id) {
    res.status(404).json({ error: 'Target player not found' });
    return;
  }
  const fid = `fr_${[req.user!.id, target.id].sort().join('_')}`;
  db.prepare('INSERT OR REPLACE INTO friends (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)').run(
    fid,
    req.user!.id,
    target.id,
    'pending',
    Date.now()
  );
  res.json({ ok: true, message: `Friend request sent to ${target.username}` });
});

app.post('/api/friends/accept', authMiddleware, (req: AuthedRequest, res) => {
  const friendId = String(req.body?.friendId || '');
  const fid = `fr_${[req.user!.id, friendId].sort().join('_')}`;
  db.prepare("UPDATE friends SET status = 'accepted' WHERE id = ? AND addressee_id = ?").run(fid, req.user!.id);
  res.json({ ok: true });
});

app.post('/api/friends/block', authMiddleware, (req: AuthedRequest, res) => {
  const targetUsername = String(req.body?.targetUsername || '').trim();
  const target = db.prepare('SELECT id FROM users WHERE username = ?').get(targetUsername) as { id: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const fid = `fr_${[req.user!.id, target.id].sort().join('_')}`;
  db.prepare('INSERT OR REPLACE INTO friends (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)').run(
    fid,
    req.user!.id,
    target.id,
    'blocked',
    Date.now()
  );
  res.json({ ok: true });
});

app.post('/api/friends/report', authMiddleware, (req: AuthedRequest, res) => {
  const targetUsername = String(req.body?.targetUsername || '').trim();
  const reason = String(req.body?.reason || 'Abusive behavior').slice(0, 300);
  const target = db.prepare('SELECT id FROM users WHERE username = ?').get(targetUsername) as { id: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  db.prepare('INSERT INTO reports (id, reporter_id, target_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    `rep_${crypto.randomUUID()}`,
    req.user!.id,
    target.id,
    reason,
    'open',
    Date.now()
  );
  writeAuditLog(req.user!.id, 'player:report', target.id, { reason });
  res.json({ ok: true });
});

app.get('/api/leaderboard', (req, res) => {
  const scope = String(req.query.scope || 'global');
  const region = String(req.query.region || '').toUpperCase();
  const rows =
    scope === 'regional' && region
      ? db
          .prepare(
            'SELECT username, rank_points as rankPoints, wins, level, mp_wins as mpWins, region FROM users WHERE suspended = 0 AND region = ? ORDER BY rank_points DESC LIMIT 50'
          )
          .all(region)
      : db
          .prepare(
            'SELECT username, rank_points as rankPoints, wins, level, mp_wins as mpWins, region FROM users WHERE suspended = 0 ORDER BY rank_points DESC LIMIT 50'
          )
          .all();
  res.json({ scope, entries: rows });
});

app.post('/api/leaderboard/season-claim', authMiddleware, (req: AuthedRequest, res) => {
  const u = db.prepare('SELECT rank_points, season_claimed, coins FROM users WHERE id = ?').get(req.user!.id) as {
    rank_points: number;
    season_claimed: number;
    coins: number;
  };
  if (u.season_claimed) {
    res.status(409).json({ error: 'Season reward already claimed' });
    return;
  }
  const reward = u.rank_points >= 1700 ? 300 : u.rank_points >= 1050 ? 150 : 75;
  db.prepare('UPDATE users SET season_claimed = 1, coins = coins + ? WHERE id = ?').run(reward, req.user!.id);
  recordCoinLedger(req.user!.id, reward, 'season:reward_claim', 'season_1');
  res.json({ ok: true, rewardCoins: reward, coins: u.coins + reward });
});

app.get('/api/matches/history', authMiddleware, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT id, room_code, mode, winner_id, players_json, created_at, finished_at FROM matches ORDER BY created_at DESC LIMIT 30')
    .all();
  res.json({ matches: rows });
});

app.get('/api/rooms/public', (_req, res) => {
  const pub = Array.from(rooms.values()).filter((r) => r.isPublic && r.status === 'waiting');
  res.json({ rooms: pub });
});

// Tournaments & Bracket Management
app.get('/api/tournaments', (_req, res) => {
  const rows = db
    .prepare('SELECT id, name, status, max_players, reward_coins, bracket_json, created_at FROM tournaments ORDER BY created_at DESC')
    .all();
  res.json({ tournaments: rows });
});

app.post('/api/tournaments/:id/join', authMiddleware, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT id, status, max_players, bracket_json FROM tournaments WHERE id = ?').get(req.params.id) as
    | { id: string; status: string; max_players: number; bracket_json: string }
    | undefined;
  if (!row || row.status !== 'open') {
    res.status(404).json({ error: 'Tournament not open' });
    return;
  }
  const bracket = JSON.parse(row.bracket_json || '{"players":[],"rounds":[]}');
  bracket.players = bracket.players || [];
  if (!bracket.players.some((p: { id: string }) => p.id === req.user!.id)) {
    if (bracket.players.length >= row.max_players) {
      res.status(409).json({ error: 'Tournament is full' });
      return;
    }
    bracket.players.push({ id: req.user!.id, username: req.user!.username });
  }
  if (bracket.players.length >= 2 && (!bracket.rounds || bracket.rounds.length === 0)) {
    const pairs = [];
    for (let i = 0; i < bracket.players.length; i += 2) {
      pairs.push({
        a: bracket.players[i],
        b: bracket.players[i + 1] ?? null,
        winnerId: bracket.players[i + 1] ? null : bracket.players[i].id,
      });
    }
    bracket.rounds = [pairs];
  }
  db.prepare('UPDATE tournaments SET bracket_json = ? WHERE id = ?').run(JSON.stringify(bracket), row.id);
  res.json({ ok: true, bracket });
});

// ================= OWNER & ADMIN PANEL API =================
app.get('/api/admin/dashboard', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
  const usersCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const matchesCount = (db.prepare('SELECT COUNT(*) as c FROM matches').get() as { c: number }).c;
  const openReports = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'open'").get() as { c: number }).c;
  const settings = db.prepare('SELECT setting_key, setting_value FROM game_settings').all();
  res.json({
    usersCount,
    matchesCount,
    openReports,
    activeRooms: rooms.size,
    onlineCount: onlineUsers.size,
    settings,
  });
});

app.get('/api/admin/players', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
  const players = db
    .prepare('SELECT id, username, email, role, verified, suspended, coins, level, rank_points, created_at FROM users ORDER BY created_at DESC LIMIT 200')
    .all();
  res.json({ players });
});

app.post('/api/admin/players/:id/suspend', authMiddleware, requireRole(['owner', 'admin', 'moderator']), (req: AuthedRequest, res) => {
  const suspended = req.body?.suspended ? 1 : 0;
  db.prepare('UPDATE users SET suspended = ? WHERE id = ?').run(suspended, req.params.id);
  if (suspended) disconnectUser(String(req.params.id));
  writeAuditLog(req.user!.id, suspended ? 'admin:suspend' : 'admin:unsuspend', req.params.id, {});
  res.json({ ok: true });
});

app.post('/api/admin/players/:id/role', authMiddleware, requireRole(['owner']), (req: AuthedRequest, res) => {
  const role = z.enum(['owner', 'admin', 'moderator', 'support', 'player']).safeParse(req.body?.role);
  if (!role.success) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role.data, req.params.id);
  writeAuditLog(req.user!.id, 'owner:role_change', req.params.id, { role: role.data });
  res.json({ ok: true });
});

app.get('/api/admin/reports', authMiddleware, requireRole(['owner', 'admin', 'moderator', 'support']), (_req, res) => {
  const reports = db
    .prepare(
      `SELECT r.id, r.reason, r.status, r.created_at, u1.username as reporter, u2.username as target
       FROM reports r
       LEFT JOIN users u1 ON u1.id = r.reporter_id
       LEFT JOIN users u2 ON u2.id = r.target_id
       ORDER BY r.created_at DESC LIMIT 100`
    )
    .all();
  res.json({ reports });
});

app.post('/api/admin/settings', authMiddleware, requireRole(['owner', 'admin']), (req: AuthedRequest, res) => {
  const key = String(req.body?.key || '');
  const value = String(req.body?.value ?? '');
  if (!key) {
    res.status(400).json({ error: 'Setting key required' });
    return;
  }
  db.prepare('INSERT OR REPLACE INTO game_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)').run(
    key,
    value,
    Date.now()
  );
  writeAuditLog(req.user!.id, 'admin:setting_update', key, { value });
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', authMiddleware, requireRole(['owner', 'admin']), (_req, res) => {
  const logs = db.prepare('SELECT id, actor_id, action, target_id, details_json, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 150').all();
  res.json({ logs });
});

app.get('/api/admin/backup', authMiddleware, requireRole(['owner']), (_req, res) => {
  res.json({
    exportedAt: Date.now(),
    users: db.prepare('SELECT id, username, email, role, coins, xp, level, rank_points FROM users').all(),
    settings: db.prepare('SELECT * FROM game_settings').all(),
    tournaments: db.prepare('SELECT * FROM tournaments').all(),
  });
});

app.use(
  '/api/admin',
  createAdminRouter(authMiddleware, requireRole, recordCoinLedger, () => ({
    onlineCount: onlineUsers.size,
    activeRooms: rooms.size,
  }))
);

// Optional single-origin host, also used by browser integration verification.
if (process.env.SERVE_STATIC === '1') {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  app.use('/admin', express.static(path.join(root, 'apps/admin/dist')));
  app.use(express.static(path.join(root, 'apps/game/dist')));
}

// ================= AUTHORITATIVE RAPIER3D MULTIPLAYER & ANTI-CHEAT =================
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
});

const rooms = new Map<string, RoomState>();
const roomAttemptsSubmitted = new Map<string, Set<string>>();
const roomServerEngines = new Map<string, Map<string, ClawPhysicsEngine>>();
const quickQueue: Array<{ socketId: string; user: AuthPayload; mode: GameMode }> = [];
const roomActivity = new Map<string, number>();
const countdownTimers = new Map<string, ReturnType<typeof setTimeout>>();

function removeFromQueue(userId: string): void {
  for (let i = quickQueue.length - 1; i >= 0; i--) {
    if (quickQueue[i].user.id === userId) quickQueue.splice(i, 1);
  }
}

function deleteRoom(code: string): void {
  clearTimeout(countdownTimers.get(code));
  countdownTimers.delete(code);
  disposeRoomEngines(code);
  rooms.delete(code);
  roomActivity.delete(code);
  roomAttemptsSubmitted.delete(code);
  io.in(code).socketsLeave(code);
}

function leaveRooms(userId: string): void {
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.userId === userId);
    if (!player) continue;
    if (room.status === 'playing' || room.status === 'countdown') {
      // Leaving an unfinished match forfeits it; no ranking reward is issued.
      room.status = 'finished';
      clearTimeout(countdownTimers.get(room.code));
      countdownTimers.delete(room.code);
      disposeRoomEngines(room.code);
      io.to(room.code).emit('match:finish', room);
    }
    room.players = room.players.filter((p) => p.userId !== userId);
    for (const peer of io.sockets.sockets.values()) {
      if (peer.data.user?.id === userId) peer.leave(room.code);
    }
    if (!room.players.some((p) => !p.isSpectator)) deleteRoom(room.code);
    else io.to(room.code).emit('room:update', room);
  }
}

// Bound abandoned-room memory and native physics resources.
const cleanupTimer = setInterval(() => {
  for (const room of rooms.values()) {
    const idleMs = Date.now() - (roomActivity.get(room.code) ?? 0);
    if (idleMs > 30 * 60 * 1000 || (idleMs > 2 * 60 * 1000 && room.players.every((p) => !p.connected))) deleteRoom(room.code);
  }
}, 30_000);
cleanupTimer.unref();
server.on('close', () => {
  clearInterval(cleanupTimer);
  for (const code of rooms.keys()) deleteRoom(code);
});

function buildRoomToySpecs(seed: number): ToySpec[] {
  const list: ToySpec[] = [];
  for (let i = 0; i < 16; i++) {
    list.push(TOY_CATALOG[(i * 5 + seed) % TOY_CATALOG.length]);
  }
  return list;
}

async function setupServerPhysicsForRoom(room: RoomState): Promise<void> {
  const map = new Map<string, ClawPhysicsEngine>();
  const specs = buildRoomToySpecs(room.seed);
  room.toyIds = specs.map((s) => s.id);
  for (const p of room.players) {
    if (p.isSpectator) continue;
    const eng = new ClawPhysicsEngine();
    await eng.init();
    eng.setConfig({ ...COMPETITIVE_CONFIG, timeLimitSec: room.timeLimitSec });
    eng.spawnToys(specs, room.seed);
    map.set(p.userId, eng);
  }
  roomServerEngines.set(room.code, map);
}

function disposeRoomEngines(code: string): void {
  const map = roomServerEngines.get(code);
  if (!map) return;
  for (const eng of map.values()) eng.dispose();
  roomServerEngines.delete(code);
}

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) return next(new Error('Unauthorized'));
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    socket.data.user = currentUser(decoded);
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

function genRoomCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

io.on('connection', (socket) => {
  const user = socket.data.user as AuthPayload;
  onlineUsers.add(user.id);

  // Per-socket sliding-window rate limiter (anti-flood)
  const eventWindow: number[] = [];
  socket.use((_packet, next) => {
    try {
      currentUser(jwt.verify(String(socket.handshake.auth.token), JWT_SECRET) as AuthPayload);
    } catch {
      socket.disconnect(true);
      return;
    }
    const now = Date.now();
    while (eventWindow.length > 0 && now - eventWindow[0] > 1000) {
      eventWindow.shift();
    }
    eventWindow.push(now);
    if (eventWindow.length > 45) {
      writeAuditLog(user.id, 'anticheat:ws_rate_limit', user.id, { ratePerSec: eventWindow.length });
      socket.disconnect(true);
      return;
    }
    next();
  });

  socket.on('matchmaking:leave', () => removeFromQueue(user.id));
  socket.on('room:leave', () => { removeFromQueue(user.id); leaveRooms(user.id); });

  socket.on('lobby:list', () => {
    const pub = Array.from(rooms.values()).filter((r) => r.isPublic && r.status === 'waiting');
    socket.emit('lobby:rooms', pub);
  });

  socket.on('matchmaking:join', (payload: { mode?: GameMode } = {}) => {
    const mode = payload?.mode;
    if (!COMPETITIVE_MODES.includes(mode as typeof COMPETITIVE_MODES[number])) return;
    removeFromQueue(user.id);
    leaveRooms(user.id);
    const idx = quickQueue.findIndex((q) => q.mode === mode && q.user.id !== user.id);
    if (idx >= 0) {
      const opp = quickQueue.splice(idx, 1)[0];
      const code = genRoomCode();
      const room: RoomState = {
        code,
        mode: mode!,
        isPublic: false,
        status: 'waiting',
        seed: Math.floor(Math.random() * 100000),
        maxRounds: 3,
        currentRound: 1,
        timeLimitSec: COMPETITIVE_CONFIG.timeLimitSec,
        countdownSec: 3,
        players: [
          { userId: opp.user.id, username: opp.user.username, avatarId: 'teddy_bear', ready: false, score: 0, attemptsUsed: 0, connected: true, isSpectator: false },
          { userId: user.id, username: user.username, avatarId: 'panda', ready: false, score: 0, attemptsUsed: 0, connected: true, isSpectator: false },
        ],
      };
      rooms.set(code, room);
      roomActivity.set(code, Date.now());
      roomAttemptsSubmitted.set(code, new Set());
      socket.join(code);
      io.sockets.sockets.get(opp.socketId)?.join(code);
      io.to(code).emit('match:found', room);
    } else {
      quickQueue.push({ socketId: socket.id, user, mode: mode! });
    }
  });

  socket.on('room:create', (payload: { mode?: GameMode; isPublic?: boolean } = {}) => {
    const { mode = 'friend_challenge', isPublic } = payload || {};
    if (!COMPETITIVE_MODES.includes(mode as typeof COMPETITIVE_MODES[number])) return;
    removeFromQueue(user.id);
    leaveRooms(user.id);
    const code = genRoomCode();
    const room: RoomState = {
      code,
      mode: mode || 'friend_challenge',
      isPublic: Boolean(isPublic),
      status: 'waiting',
      seed: Math.floor(Math.random() * 100000),
      maxRounds: 3,
      currentRound: 1,
      timeLimitSec: COMPETITIVE_CONFIG.timeLimitSec,
      countdownSec: 3,
      players: [
        { userId: user.id, username: user.username, avatarId: 'teddy_bear', ready: false, score: 0, attemptsUsed: 0, connected: true, isSpectator: false },
      ],
    };
    rooms.set(code, room);
    roomActivity.set(code, Date.now());
    roomAttemptsSubmitted.set(code, new Set());
    socket.join(code);
    socket.emit('room:update', room);
  });

  socket.on('room:join', (payload: { code?: string; asSpectator?: boolean } = {}) => {
    const { code, asSpectator } = payload || {};
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) {
      socket.emit('error:msg', 'Room not found');
      return;
    }
    const existing = room.players.find((p) => p.userId === user.id);
    if (!existing && ((!asSpectator && (room.status !== 'waiting' || room.players.filter((p) => !p.isSpectator).length >= 2)) || room.players.length >= 12)) {
      socket.emit('error:msg', 'Room is full or match has already started');
      return;
    }
    if (!existing) leaveRooms(user.id);
    removeFromQueue(user.id);
    roomActivity.set(room.code, Date.now());
    if (existing) {
      existing.connected = true;
    } else {
      room.players.push({
        userId: user.id,
        username: user.username,
        avatarId: 'rabbit',
        ready: false,
        score: 0,
        attemptsUsed: 0,
        connected: true,
        isSpectator: Boolean(asSpectator),
      });
    }
    socket.join(room.code);
    io.to(room.code).emit('room:update', room);
  });

  socket.on('room:ready', async (payload: { ready?: boolean } = {}) => {
    const ready = payload?.ready;
    for (const room of rooms.values()) {
      const p = room.players.find((x) => x.userId === user.id);
      if (!p || p.isSpectator || room.status !== 'waiting') continue;
      roomActivity.set(room.code, Date.now());
      p.ready = Boolean(ready);
      io.to(room.code).emit('room:update', room);

      const activePlayers = room.players.filter((x) => !x.isSpectator);
      if (activePlayers.length === 2 && activePlayers.every((x) => x.ready && x.connected) && room.status === 'waiting') {
        room.status = 'countdown';
        try {
          await setupServerPhysicsForRoom(room);
        } catch (err) {
          deleteRoom(room.code);
          logEvent('error', 'match:setup_failed', { error: String(err) });
          continue;
        }
        if (rooms.get(room.code) !== room || room.status !== 'countdown') {
          disposeRoomEngines(room.code);
          continue;
        }
        io.to(room.code).emit('match:countdown', 3);
        countdownTimers.set(room.code, setTimeout(() => {
          countdownTimers.delete(room.code);
          if (rooms.get(room.code) !== room || room.status !== 'countdown') return;
          room.status = 'playing';
          io.to(room.code).emit('match:start', room);
        }, room.countdownSec * 1000));
      }
    }
  });

  // Authoritative Server-Side Physics Replay & Anti-Cheat Validation
  socket.on(
    'match:attempt',
    (payload: {
      roomCode: string;
      attemptSeq: number;
      inputs?: PlayerInputStep[];
      grabAfterSec?: number;
      caughtToyId?: string | null;
      score?: number;
    }) => {
      const room = rooms.get(payload?.roomCode);
      if (!room || room.status !== 'playing') return;
      const p = room.players.find((x) => x.userId === user.id && !x.isSpectator);
      if (!p || p.attemptsUsed >= room.maxRounds) return;
      roomActivity.set(room.code, Date.now());

      // Reject tampered client-submitted score claims explicitly
      if (typeof payload.score === 'number' || typeof payload.caughtToyId === 'string') {
        writeAuditLog(user.id, 'anticheat:client_score_tamper', room.code, {
          caughtToyId: payload.caughtToyId,
          score: payload.score,
        });
        socket.emit('error:msg', 'Client score claims rejected by authoritative server');
        return;
      }

      const seq = Number(payload.attemptSeq);
      if (!Number.isInteger(seq) || seq < 1 || seq > room.maxRounds) {
        socket.emit('error:msg', 'Invalid attempt sequence');
        return;
      }
      const dedupKey = `${user.id}:${seq}`;
      const seen = roomAttemptsSubmitted.get(room.code);
      if (seen?.has(dedupKey)) {
        writeAuditLog(user.id, 'anticheat:duplicate_attempt', room.code, { seq });
        return;
      }
      if (seq !== p.attemptsUsed + 1) {
        socket.emit('error:msg', 'Attempts must be submitted in order');
        return;
      }

      const inputs = Array.isArray(payload.inputs) ? payload.inputs : [];
      if (inputs.length > 10000) {
        writeAuditLog(user.id, 'anticheat:input_flood', room.code, { count: inputs.length });
        socket.emit('error:msg', 'Input sequence exceeded frame limit');
        return;
      }

      // Validate input bounds (anti speed-hack / impossible movement / timer tamper)
      let totalTime = 0;
      for (const step of inputs) {
        if (
          !step ||
          !Number.isFinite(step.dt) ||
          !Number.isFinite(step.dx) ||
          !Number.isFinite(step.dz) ||
          step.dt <= 0 ||
          step.dt > 0.10 ||
          Math.abs(step.dx) > 1.001 ||
          Math.abs(step.dz) > 1.001
        ) {
          writeAuditLog(user.id, 'anticheat:impossible_input', room.code, { step });
          socket.emit('error:msg', 'Impossible movement or speed tampering detected');
          return;
        }
        totalTime += step.dt;
      }
      if (totalTime > room.timeLimitSec + 0.5) {
        writeAuditLog(user.id, 'anticheat:timer_tamper', room.code, { totalTime, limit: room.timeLimitSec });
        socket.emit('error:msg', 'Timer limit exceeded');
        return;
      }

      seen?.add(dedupKey);
      p.attemptsUsed++;

      // Step authoritative server-side Rapier3D physics engine!
      const eng = roomServerEngines.get(room.code)?.get(user.id);
      let serverScoreGain = 0;
      if (eng) {
        let collectedNow: string[] = [];
        eng.resetCompetitiveAttempt(buildRoomToySpecs(room.seed), room.seed + seq - 1);
        const beforeCollected = new Set<string>();
        eng.insertCoin();
        for (const st of inputs) {
          eng.setInput(st.dx, st.dz);
          eng.step(st.dt);
        }
        // Empty/short recordings still complete the coin-in animation before grabbing.
        while (eng.getTelemetry().state === 'COIN_INSERTED') eng.step(1 / 60);
        eng.setInput(0, 0);
        eng.triggerGrab();
        for (let i = 0; i < 800; i++) {
          eng.step(1 / 60);
          if (eng.getTelemetry().state === 'IDLE') break;
        }
        collectedNow = eng
          .getToys()
          .filter((t) => t.collected && !beforeCollected.has(t.instanceId))
          .map((t) => t.spec.id);

        for (const tid of collectedNow) {
          serverScoreGain += TOY_BY_ID[tid]?.coinValue ?? 15;
        }
      }
      p.score += serverScoreGain;

      const active = room.players.filter((x) => !x.isSpectator);
      if (active.every((x) => x.attemptsUsed >= room.maxRounds)) {
        room.status = 'finished';
        const sorted = [...active].sort((a, b) => b.score - a.score);
        room.winnerId = sorted[0].score > sorted[1].score ? sorted[0].userId : null;

        if (room.winnerId) {
          const loser = sorted[1];
          const winnerRow = db.prepare('SELECT placement_played FROM users WHERE id = ?').get(room.winnerId) as { placement_played: number } | undefined;
          const rpWin = (winnerRow?.placement_played ?? 0) < 5 ? 45 : 28;
          db.prepare('UPDATE users SET mp_wins = mp_wins + 1, placement_played = placement_played + 1, rank_points = rank_points + ?, coins = coins + 40 WHERE id = ?').run(rpWin, room.winnerId);
          db.prepare('UPDATE users SET mp_losses = mp_losses + 1, placement_played = placement_played + 1, rank_points = MAX(0, rank_points - 14) WHERE id = ?').run(loser.userId);
          recordCoinLedger(room.winnerId, 40, 'match:winner_reward', room.code);
        }
        db.prepare('INSERT INTO matches (id, room_code, mode, seed, status, winner_id, players_json, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          `mat_${crypto.randomUUID()}`,
          room.code,
          room.mode,
          room.seed,
          'finished',
          room.winnerId ?? null,
          JSON.stringify(active),
          Date.now(),
          Date.now()
        );
        disposeRoomEngines(room.code);
        io.to(room.code).emit('match:finish', room);
      } else {
        io.to(room.code).emit('room:update', room);
      }
    }
  );

  socket.on('room:rematch', (payload: { roomCode?: string } = {}) => {
    const roomCode = payload?.roomCode || '';
    const room = rooms.get(roomCode);
    if (!room) return;
    if (!room.players.some((p) => p.userId === user.id && !p.isSpectator) || room.status !== 'finished') {
      socket.emit('error:msg', 'Only players in a finished match may request a rematch');
      return;
    }
    roomActivity.set(roomCode, Date.now());
    disposeRoomEngines(roomCode);
    room.status = 'waiting';
    room.seed = Math.floor(Math.random() * 100000);
    room.winnerId = null;
    roomAttemptsSubmitted.set(roomCode, new Set());
    for (const p of room.players) {
      p.ready = false;
      p.score = 0;
      p.attemptsUsed = 0;
    }
    io.to(room.code).emit('room:update', room);
  });

  socket.on('disconnect', () => {
    removeFromQueue(user.id);
    if (Array.from(io.sockets.sockets.values()).some((s) => s.data.user?.id === user.id)) return;
    onlineUsers.delete(user.id);
    for (const room of rooms.values()) {
      const p = room.players.find((x) => x.userId === user.id);
      if (p) {
        p.connected = false;
        io.to(room.code).emit('room:update', room);
      }
    }
  });
});

if (process.env.NO_LISTEN !== '1') {
  server.listen(PORT, () => {
    logEvent('info', 'server:listening', { port: PORT, version: APP_VERSION, nodeEnv: process.env.NODE_ENV || 'development' });
  });
}

const shutdown = (signal: string) => {
  logEvent('info', 'server:shutdown_start', { signal });
  io.close(() => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // Already closed
      }
      logEvent('info', 'server:shutdown_complete', { signal });
      process.exit(0);
    });
  });
};

if (process.env.NO_LISTEN !== '1') {
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export { app, server };
