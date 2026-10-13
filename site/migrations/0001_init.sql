-- People with a personal link. `token` is the secret in their link.
CREATE TABLE people (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  token TEXT NOT NULL UNIQUE,
  is_owner INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  welcomed_at TEXT
);

-- Every listing the watcher has uploaded. Listings that close are kept
-- (active = 0), so applications to them can still be tracked.
CREATE TABLE listings (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

-- Each person's status and notes, per listing.
CREATE TABLE progress (
  person_id INTEGER NOT NULL REFERENCES people(id),
  key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started',
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (person_id, key)
);
