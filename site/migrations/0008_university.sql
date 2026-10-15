-- Your university, from Settings: campus events at other universities are
-- hidden on the site and left out of your emails.
ALTER TABLE people ADD COLUMN university TEXT;
