-- Default game settings & tournament seed for POE Claw World 3D v0.6.0
INSERT OR IGNORE INTO game_settings (setting_key, setting_value, updated_at) VALUES
  ('maintenance_mode', 'false', 1733480000000),
  ('classic_coin_cost', '10', 1733480000000),
  ('daily_bonus_base', '60', 1733480000000),
  ('season_name', 'Season 1 — Neon Plush', 1733480000000);

INSERT OR IGNORE INTO tournaments (id, name, status, max_players, reward_coins, bracket_json, created_at) VALUES
  ('tourney_s1_open', 'Neon Arcade Weekly Cup', 'open', 8, 500, '{"rounds":[]}', 1733480000000);
