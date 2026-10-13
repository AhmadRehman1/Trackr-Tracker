-- An optional date for the next step on a listing someone is tracking
-- ("online test due 17 Oct"), as YYYY-MM-DD. Shown on the site and as a
-- reminder in that person's email on the day before and the day itself.
ALTER TABLE progress ADD COLUMN next_step TEXT;
