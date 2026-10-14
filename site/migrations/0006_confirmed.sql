-- When someone first opened their private link. People who sign up on the
-- website only get the daily emails once they have, so typing someone
-- else's address into the sign-up box can't put them on the list. Everyone
-- already here counts as confirmed.
ALTER TABLE people ADD COLUMN confirmed_at TEXT;
UPDATE people SET confirmed_at = created_at;
