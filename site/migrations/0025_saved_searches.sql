-- "Save this search" on the list: its search and filters, as the address has
-- them (site/app/src/lib/viewUrl.js), so the list opens on it again and the
-- morning email says when something new matches. Up to five a person.
CREATE TABLE saved_searches (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id),
  query TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (person_id, query)
);
