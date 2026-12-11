-- The days the morning emails went out: the run claims the day (London
-- date) before sending, so a second run that day (GitHub's backup, or a
-- re-run after the first died before saving its state) doesn't email
-- everyone again. A run that couldn't send a single email gives the day back.
CREATE TABLE morning_emails (
  day TEXT PRIMARY KEY,
  claimed_at TEXT NOT NULL
);
