import { daysUntil } from "./dates.js";

// Making every listing link somewhere useful. The Trackr only has an
// application link once a programme opens; before that, a listing links to
// the firm's careers page and says it isn't open yet, unless another site
// already has the programme's own page.

/** The Trackr's spring weeks page: only for a listing with no link at all. */
export const TRACKR_PAGE = "https://app.the-trackr.com/uk-finance/spring-weeks";

/** The URL without tracking parameters (utm_*), or null if it isn't a web address. */
export function cleanUrl(url) {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const u = new URL(raw);
    for (const key of [...u.searchParams.keys()]) {
      if (/^utm_/i.test(key)) u.searchParams.delete(key);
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
  return opening.lastYear ? `Not open yet (last year it opened ${dayMonth(opening.lastYear)})` : "Not open yet";
}

function dayMonth(iso) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * After duplicates are marked (`e.duplicateOf`): a listing that isn't open
 * yet on The Trackr takes the programme's own page from another site, when
 * one has it (a firm's careers site first). Then each not-yet-open listing
 * says so in its details. Returns the keys of listings still not open.
 */
export function settleLinks(entries, now = new Date()) {
  for (const e of entries) {
    const s = e.duplicateOf;
    if (!s?.opening || !e.url || e.url === TRACKR_PAGE) continue;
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

const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/**
 * Checks the links most likely to break (careers pages, and listings with a
 * backup link) and swaps a dead one (404/410, or the site doesn't answer)
 * for its first working backup: `e.fallbacks`, then the site's home page.
 * Bot walls (403 and the like) count as working, since people get through.
 * Returns how many links were swapped.
 */
export async function repairLinks(entries, { fetchImpl = fetch, concurrency = 8, timeoutMs = 15_000 } = {}) {
  const status = new Map();
  const works = async (url) => {
    if (!status.has(url)) {
      status.set(
        url,
        fetchImpl(url, { redirect: "follow", headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(timeoutMs) })
          .then((res) => {
            res.body?.cancel?.().catch(() => {});
            return res.status !== 404 && res.status !== 410;
          })
          // A timeout is a slow site rather than a dead one.
          .catch((err) => err?.name === "TimeoutError"),
      );
    }
    return status.get(url);
  };

  const toCheck = entries.filter((e) => !e.duplicate && (e.opening || e.fallbacks?.length));
  let swapped = 0;
  let next = 0;
  const worker = async () => {
    while (next < toCheck.length) {
      const e = toCheck[next++];
      if (await works(e.url)) continue;
      const home = cleanUrl(e.url) && new URL(e.url).origin + "/";
      for (const candidate of [...(e.fallbacks ?? []), home].filter((u) => u && u !== e.url)) {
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
