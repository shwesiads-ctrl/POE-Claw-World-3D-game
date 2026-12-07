-- POE Claw World 3D v0.6.0 — Relational Database Schema (MySQL 8 / MariaDB / SQLite compatible)

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'player', -- owner | admin | moderator | player
  avatar_id VARCHAR(40) NOT NULL DEFAULT 'teddy_bear',
  verified INTEGER NOT NULL DEFAULT 0,
  verify_token VARCHAR(120),
  reset_token VARCHAR(120),
  suspended INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 500,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  wins INTEGER NOT NULL DEFAULT 0,
  rank_points INTEGER NOT NULL DEFAULT 750,
  mp_wins INTEGER NOT NULL DEFAULT 0,
  mp_losses INTEGER NOT NULL DEFAULT 0,
  save_json TEXT,
  last_seen_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS friends (
  id VARCHAR(80) PRIMARY KEY,
  requester_id VARCHAR(64) NOT NULL,
  addressee_id VARCHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | accepted | blocked
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  room_code VARCHAR(16) NOT NULL,
  mode VARCHAR(32) NOT NULL,
  seed INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL,
  winner_id VARCHAR(64),
  players_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);

CREATE TABLE IF NOT EXISTS tournaments (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open', -- open | active | completed
  max_players INTEGER NOT NULL DEFAULT 8,
  reward_coins INTEGER NOT NULL DEFAULT 500,
  bracket_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id VARCHAR(64) PRIMARY KEY,
  reporter_id VARCHAR(64) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open', -- open | reviewed | dismissed
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_id VARCHAR(64) NOT NULL,
  action VARCHAR(80) NOT NULL,
  target_id VARCHAR(64),
  details_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS game_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
