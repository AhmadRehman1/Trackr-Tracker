-- "Share how long firms take to reply" (Settings), off unless someone turns
-- it on: when each of their applications first reached each stage from then
-- on, so a firm's page can say how long it usually takes to answer
-- (site/src/timings.js). Deleted when they turn it off or delete their tracker.
ALTER TABLE people ADD COLUMN share_timings INTEGER NOT NULL DEFAULT 0;
CREATE TABLE stage_dates (
  person_id INTEGER NOT NULL REFERENCES people(id),
  key TEXT NOT NULL,
  status TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (person_id, key, status)
);
