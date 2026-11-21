-- The open listings, saved ready-made in a few rows whenever they change
-- (see openListings in src/worker.js), so the pages, trackers and calendar
-- feeds that show them read a handful of rows instead of every listing.
CREATE TABLE IF NOT EXISTS snapshot (
  part INTEGER PRIMARY KEY,
  data TEXT NOT NULL
);
