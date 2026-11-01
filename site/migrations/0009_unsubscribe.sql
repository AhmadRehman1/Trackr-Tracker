-- A separate key for the one-click "Unsubscribe" button that Gmail and other
-- mail apps show (List-Unsubscribe header). It can only switch the emails
-- off, so the private link itself never goes into an email header or a URL
-- the server sees. New people get one the next time the watcher reads the
-- list (allPeople fills in any that are missing).
ALTER TABLE people ADD COLUMN unsubscribe_key TEXT;
UPDATE people SET unsubscribe_key = lower(hex(randomblob(24))) WHERE unsubscribe_key IS NULL;
CREATE UNIQUE INDEX people_unsubscribe_key ON people (unsubscribe_key);
