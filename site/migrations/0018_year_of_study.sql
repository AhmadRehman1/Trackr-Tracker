-- The year someone's in (first, second, ... see YEARS in
-- site/app/src/lib/types.js), asked once after they first open their link,
-- along with what to email them about and how often. It ticks the types that
-- year usually applies for, and the owner's stats count sign-ups by year.
ALTER TABLE people ADD COLUMN year_of_study TEXT;
