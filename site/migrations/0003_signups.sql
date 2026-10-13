-- People can now get their own tracker from the website (source 'signup'),
-- as well as being listed in NOTIFY_EMAIL_TO / FRIENDS_EMAILS ('config').
-- The daily sync only switches off 'config' people who've been removed.
ALTER TABLE people ADD COLUMN source TEXT NOT NULL DEFAULT 'config';
-- Set from the "stop daily emails" link or the switch on the page.
ALTER TABLE people ADD COLUMN emails_off INTEGER NOT NULL DEFAULT 0;

-- Every "email me my link" request, for rate limits and the daily cap.
CREATE TABLE link_requests (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX link_requests_by_time ON link_requests (created_at);
