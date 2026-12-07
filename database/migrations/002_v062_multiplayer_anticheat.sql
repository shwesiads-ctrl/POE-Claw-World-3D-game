-- v0.6.2 Backward-compatible migration for placement matches, region, season claims & coin ledger
ALTER TABLE users ADD COLUMN region VARCHAR(24) DEFAULT 'GLOBAL';
ALTER TABLE users ADD COLUMN placement_played INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN season_claimed INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS coin_ledger (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  delta INTEGER NOT NULL,
  reason VARCHAR(80) NOT NULL,
  ref_id VARCHAR(80),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  category VARCHAR(40) NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'normal',
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  assigned_to VARCHAR(64),
  subject VARCHAR(160) NOT NULL,
  messages_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
