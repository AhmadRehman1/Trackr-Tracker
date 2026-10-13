-- The secret in each person's calendar feed link (/cal/<cal_token>.ics).
-- Separate from their tracker link, since calendar apps keep the URL on
-- their servers; it can only read dates. Made on first use, and cleared
-- when they make a new tracker link (so the old feed stops working too).
ALTER TABLE people ADD COLUMN cal_token TEXT;
CREATE UNIQUE INDEX people_by_cal_token ON people (cal_token);
