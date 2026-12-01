-- Reviews for /reviews. Anyone can leave one (POST /api/reviews); it waits
-- until the owner shows it from the Stats tab, so nothing appears unread.
-- The owner can also add one by hand (a message someone sent them), which
-- is shown straight away. `highlight` is a phrase from the message to
-- underline on the page. The email and address are never shown.
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  highlight TEXT NOT NULL DEFAULT '',
  email TEXT,
  ip TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting', -- waiting, shown or hidden
  source TEXT NOT NULL DEFAULT 'form',    -- form, or owner (added by hand)
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX reviews_by_status ON reviews (status, created_at);
