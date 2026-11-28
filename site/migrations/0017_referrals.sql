-- Referral links: the owner gives each friend a link with a random code
-- (/?ref=k7qm2xpa), so the link says nothing about who it belongs to, and
-- the stats page counts the people each friend brought in. The name is only
-- ever shown to the owner.
CREATE TABLE referral_links (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- The referral code a new sign-up arrived with, when it was one of the
-- owner's (anything else stays in signup_from only). Set once, when the
-- tracker is created: signing in again later doesn't change it.
ALTER TABLE people ADD COLUMN referred_by TEXT;
CREATE INDEX people_by_referral ON people (referred_by);
