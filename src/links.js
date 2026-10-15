import { daysUntil } from "./dates.js";
import { fetchStatus } from "./http.js";

// Making every listing link somewhere useful. The Trackr only has an
// application link once a programme opens; before that, a listing links to
// the firm's careers page and says it isn't open yet, unless another site
// already has the programme's own page.

/** The Trackr's spring weeks page: only for a listing with no link at all. */
export const TRACKR_PAGE = "https://app.the-trackr.com/uk-finance/spring-weeks";

/** The URL without tracking parameters (utm_*, The Trackr's), or null if it isn't a web address. */
export function cleanUrl(url) {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const u = new URL(raw);
    // utm_* tags, and The Trackr's own (iis=Trackr, source=Trackr, gh_src=Trackr...).
    for (const [key, value] of [...u.searchParams]) {
      if (/^(utm_|_hs|hsa_|mc_[ce]id$|gclid$|fbclid$|_ga$)/i.test(key) || /trackr/i.test(value)) u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * "Opens 3 Nov" when the opening date is known and ahead, else "Not open
 * yet", with last year's opening date as a guide when there is one.
 * `opening` is { opens, lastYear } (ISO dates or null).
 */
export function openingNote(opening, now = new Date()) {
  if (!opening) return null;
  if (opening.opens && daysUntil(opening.opens, now) > 0) return `Opens ${dayMonth(opening.opens)}`;
  if (!opening.lastYear) return "Not open yet";
  // A year on from last year's opening is already past: it may be open, the listing just doesn't know.
  const yearOn = new Date(`${opening.lastYear.slice(0, 10)}T00:00:00Z`);
  yearOn.setUTCFullYear(yearOn.getUTCFullYear() + 1);
  if (daysUntil(yearOn.toISOString().slice(0, 10), now) < 0) return `Not open yet here (last year it opened ${dayMonth(opening.lastYear)}), so check the firm's site`;
  return `Not open yet (last year it opened ${dayMonth(opening.lastYear)})`;
}

function dayMonth(iso) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** A link to a careers site's search results rather than one programme. */
export function isSearchPage(url) {
  return /[?&](keyword|keywords|q|query|search|searchText)=/i.test(url ?? "");
}

/**
 * After duplicates are marked (`e.duplicateOf`): a listing that isn't open
 * yet on The Trackr takes the programme's own page from another site, when
 * one has it (a firm's careers site first), as does one that only links to
 * search results, when the firm's own site has the programme's page. Then each not-yet-open listing
 * says so in its details. Returns the keys of listings still not open.
 */
export function settleLinks(entries, now = new Date()) {
  for (const e of entries) {
    const s = e.duplicateOf;
    if (!s || !e.url || e.url === TRACKR_PAGE) continue;
    // A link to search results is improved on by the firm's own page for it.
    if (!s.opening && !(isSearchPage(s.url) && e.direct && !isSearchPage(e.url))) continue;
    if (!s.takenFrom || (e.direct && !s.takenFrom.direct)) {
      s.url = e.url;
      s.takenFrom = e;
    }
  }
  const notOpen = new Set();
  for (const e of entries) {
    if (e.duplicate) continue;
    if (e.takenFrom) e.opening = null;
    if (e.opening) notOpen.add(e.key);
    const note = openingNote(e.opening, now);
    if (note) e.details = [note, e.details].filter(Boolean).join(" · ");
    delete e.takenFrom;
  }
  return notOpen;
}

/**
 * Checks the links most likely to break (careers pages, and listings with a
 * backup link) and swaps a dead one (404/410, or the site doesn't answer)
 * for its first working backup: `e.fallbacks`, then the pages above it on
 * the same site (".../careers/students/x" -> ".../careers/students/" -> ...).
 * Bot walls (403 and the like) and slow sites count as working, since people
 * get through. `statusOf(url)` is fetchStatus (src/http.js) or a stand-in.
 * Returns how many links were swapped.
 */
export async function repairLinks(entries, { statusOf = fetchStatus, concurrency = 8 } = {}) {
  const checked = new Map();
  const works = (url) => {
    if (!checked.has(url)) checked.set(url, statusOf(url).then((s) => s !== null && s !== 404 && s !== 410));
    return checked.get(url);
  };

  const toCheck = entries.filter((e) => !e.duplicate && (e.opening || e.fallbacks?.length));
  let swapped = 0;
  let next = 0;
  const worker = async () => {
    while (next < toCheck.length) {
      const e = toCheck[next++];
      if (await works(e.url)) continue;
      for (const candidate of [...(e.fallbacks ?? []), ...parentPages(e.url)].filter((u) => u !== e.url)) {
        if (await works(candidate)) {
          e.url = candidate;
          swapped++;
          break;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  for (const e of entries) delete e.fallbacks;
  return swapped;
}

/** The pages above a URL, nearest first, ending with the home page. */
function parentPages(url) {
  if (!cleanUrl(url)) return [];
  const { origin, pathname } = new URL(url);
  const parts = pathname.split("/").filter(Boolean);
  const pages = [];
  for (let n = parts.length - 1; n >= 0; n--) pages.push(`${origin}/${parts.slice(0, n).map((p) => `${p}/`).join("")}`);
  return pages.slice(0, 4).concat(pages.length > 4 ? [`${origin}/`] : []);
}
