-- Campaign links (trackr_ref_codes.json at the repository's root): the ?ref=
-- code a new sign-up arrived with, and what the file says it is, so GET
-- /api/admin/ref-codes can count sign-ups per post. A code the file doesn't
-- know is kept as it came, with label and channel 'unknown'. Set once, when
-- the tracker is created: signing in again later doesn't change it.
ALTER TABLE people ADD COLUMN ref_code TEXT;
ALTER TABLE people ADD COLUMN ref_label TEXT;
ALTER TABLE people ADD COLUMN ref_channel TEXT;
CREATE INDEX people_by_ref_code ON people (ref_code);
