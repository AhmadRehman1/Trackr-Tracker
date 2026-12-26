-- Which of the site's lists someone's on: ["finance","law"], from SECTORS in
-- site/app/src/lib/sectors.js. Asked when they set up, and in Settings.
-- Everyone who joined before there was a choice is on UK Finance (null).
ALTER TABLE people ADD COLUMN sectors TEXT;
