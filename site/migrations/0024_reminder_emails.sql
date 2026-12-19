-- The evening reminders sent (site/src/reminders.js): one per person per
-- day, claimed before sending, so a second firing that evening can't send
-- it twice. A send that fails gives its claim back.
CREATE TABLE reminder_emails (
  day TEXT NOT NULL,
  person_id INTEGER NOT NULL,
  PRIMARY KEY (day, person_id)
);
