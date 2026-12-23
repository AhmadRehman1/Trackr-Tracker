-- Who's been sent each one-off email about what's new (src/update-email.js):
-- claimed before sending, so running it again never sends anyone a second.
CREATE TABLE update_emails (
  update_id TEXT NOT NULL,
  person_id INTEGER NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (update_id, person_id)
);
