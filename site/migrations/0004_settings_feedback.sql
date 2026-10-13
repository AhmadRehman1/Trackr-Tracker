-- Each person's email settings: how often ('daily' or 'weekly', on
-- Mondays) and which types of listing (a JSON list of type-group ids like
-- ["spring","insight"]; NULL means everything). Turning emails off
-- altogether is still people.emails_off.
ALTER TABLE people ADD COLUMN email_frequency TEXT NOT NULL DEFAULT 'daily';
ALTER TABLE people ADD COLUMN email_types TEXT;

-- Messages from the "suggest something" box, shown on the owner's stats page.
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY,
  person_id INTEGER,
  email TEXT,
  message TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL
);
