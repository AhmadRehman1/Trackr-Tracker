-- Campaign link visits: each ?ref= code a device arrives with is counted
-- once per device (site/public/carry.js posts it to /api/ref-visit), with
-- what trackr_ref_codes.json says it is when it came in ('Unknown (<code>)'
-- and 'unknown' for a code the file doesn't know). Nothing about who: the
-- code, the page it landed on and when.
CREATE TABLE ref_visits (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  channel TEXT NOT NULL,
  page TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX ref_visits_by_code ON ref_visits (code);
CREATE INDEX ref_visits_by_time ON ref_visits (created_at);
