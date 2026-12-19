-- How each source fared on each day's run: loaded, partly loaded (a firm's
-- careers board down), empty or failed, with what it said. The owner's Stats
-- tab shows the latest, so a source that drops out doesn't go unnoticed.
CREATE TABLE run_health (
  day TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  sources TEXT NOT NULL
);
