// Programmes the twice-weekly search found (docs/firm-search.md): each read on
// the firm's own page, and on none of the job sites or boards we read.
// programmePages in src/sources/firm-boards.js lists them, and the daily run
// drops one when its page goes or says it has closed.
//
//   id, company, title, url (the firm's own page to apply on), kind, sectors
//   details     where, how long and what's paid, in the site's short style
//   years       { first, quote, from: "hand" }, in the firm's words; left out when it doesn't say
//   deadline    the firm's closing date; left out when it doesn't give one
//   opening     { opens, lastYear: null }, for one that isn't open yet
//   eventDate   the day it runs or starts
//   verified    { on, by: "firm" }: the day its page was read
//   until       the last day to list it: its closing date, or the end of the season without one
//   says        the firm's own words for each date above: never a date without them
//               (`node scripts/firm-search.mjs check` looks for every quote on the page)
//   page        where those words are, when that isn't `url`
//   checkedOpen true when the page says something else on it has closed, which would
//               otherwise make the daily run drop this too (src/links.js)
import { isWide } from "./years.js";

const found = (p) => ({ ...(isWide(p) && { wide: true }), until: p.deadline, ...p });

export const FOUND_PROGRAMMES = [
].map(found);
