-- Every time Cloudflare's scheduler fires (twice a day), and whether it
-- started the daily run, so a missed 6am email can be traced.
CREATE TABLE cron_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  london_hour INTEGER NOT NULL,
  started INTEGER,
  reason TEXT
);
