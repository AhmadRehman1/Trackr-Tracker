-- For the owner's stats page: when and how someone turned their emails off
-- ('mail app button', 'unsubscribe page', 'email link' or 'settings'), and
-- where someone who signed up on the site first arrived from ({ ref, site,
-- page } as JSON: a ?ref= on the link, the site that linked here, the first
-- page they saw).
ALTER TABLE people ADD COLUMN emails_off_at TEXT;
ALTER TABLE people ADD COLUMN emails_off_via TEXT;
ALTER TABLE people ADD COLUMN signup_from TEXT;
