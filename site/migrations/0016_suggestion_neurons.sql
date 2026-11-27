-- "Find programmes for you" now uses Cloudflare's Workers AI, free up to
-- 10,000 neurons a day. Each question the model answers records the
-- neurons it used, so the day's total stays inside the free allowance.
-- Questions answered from their words alone aren't recorded at all.
ALTER TABLE suggestions ADD COLUMN neurons REAL NOT NULL DEFAULT 0;
