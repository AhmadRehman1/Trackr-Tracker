-- "Find programmes for you" (site/src/suggest.js): one row per question
-- answered, for its limits (per tracker or network an hour, and a total a
-- day). Deleted after two days. What was asked is never stored.
CREATE TABLE suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id INTEGER,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX suggestions_created ON suggestions (created_at);
CREATE INDEX suggestions_person ON suggestions (person_id, created_at);
