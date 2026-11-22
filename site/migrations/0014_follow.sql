-- "Tell me when it opens": someone following a programme that isn't open
-- yet. The morning after it opens, their email leads with it, whatever
-- their email setting (including the new 'follows' one: only these, and
-- their own dates). Kept after it opens, so next year's opening counts too.
ALTER TABLE progress ADD COLUMN follow INTEGER NOT NULL DEFAULT 0;
