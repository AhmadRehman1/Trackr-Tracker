-- "Tell me when it opens", the same day. `opened_on` is the London date a
-- refresh saw a programme open that wasn't that morning, so the 6pm email can
-- tell whoever follows it (site/src/reminders.js). `opened_told` is the date
-- it did, so the next morning's email doesn't say it again.
ALTER TABLE listings ADD COLUMN opened_on TEXT;
ALTER TABLE progress ADD COLUMN opened_told TEXT;
