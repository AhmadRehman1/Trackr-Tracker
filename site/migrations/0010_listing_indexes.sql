-- Every page reads the open listings, and the table keeps every listing ever
-- seen (closed ones too). Without these, each read scanned the whole table,
-- and D1's free plan stops answering for the rest of the day after 5 million
-- rows read: once search engines crawled the firm pages, that included
-- sign-ins ("Something went wrong").
CREATE INDEX IF NOT EXISTS listings_by_active ON listings (active);
CREATE INDEX IF NOT EXISTS listings_by_first_seen ON listings (first_seen);
CREATE INDEX IF NOT EXISTS listings_by_last_seen ON listings (last_seen);
