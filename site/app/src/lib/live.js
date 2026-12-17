import { closeExpired, campusOf, isNew } from "./listings.js";
import { isOpenNow } from "./dates.js";
import { FAMOUS } from "./constants.js";

// The front page's live numbers and the line of proof under the sign-up
// button, worked out the same way by the Worker (in the HTML it sends, so
// they're there at first paint: site/src/seo.js) and by the app.

/**
 * { fresh, listed, taking, firms } from the open listings: new this week,
 * listed, taking applications, and firms. Campus events are left out, as
 * in the list (until you pick that university).
 */
export function liveNumbers(listings, firstUpload) {
  const listed = closeExpired(listings ?? []).filter((l) => l.active && !campusOf(l));
  return {
    fresh: listed.filter((l) => isNew(l, firstUpload)).length,
    listed: listed.length,
    taking: listed.filter(isOpenNow).length,
    firms: new Set(listed.map((l) => l.company)).size,
  };
}

const fame = (name) => (FAMOUS.test(name) ? 1 : 0);

/**
 * The listings for the "New this week" card: up to six that opened this
 * week and are taking applications, well-known firms first, then closing
 * soonest, one per firm.
 */
export function justInPicks(listings, firstUpload) {
  return closeExpired(listings ?? [])
    .filter((l) => l.active && !campusOf(l) && isNew(l, firstUpload) && isOpenNow(l) && l.deadline)
    .sort((a, b) => fame(b.company) - fame(a.company) || a.deadline.localeCompare(b.deadline))
    .filter((l, i, all) => all.findIndex((o) => o.company === l.company) === i)
    .slice(0, 6);
}

/**
 * Real listings for the front page's "how it works" picture: up to six
 * taking applications with a closing date still ahead, well-known firms
 * first, then closing soonest, one per firm. The picture shows real
 * programmes and dates, never made-up ones.
 */
export function storyPicks(listings, now = new Date()) {
  const day = londonDay(now);
  return closeExpired(listings ?? [])
    .filter((l) => l.active && !campusOf(l) && isOpenNow(l) && l.deadline && l.deadline >= day)
    .sort((a, b) => fame(b.company) - fame(a.company) || a.deadline.localeCompare(b.deadline))
    .filter((l, i, all) => all.findIndex((o) => o.company === l.company) === i)
    .slice(0, 6);
}

const LONDON_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const LONDON_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "2-digit", hour12: true });
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });
const COUNT = new Intl.NumberFormat("en-GB");

/** The date in London (YYYY-MM-DD), where "today" means what it does to the people reading it. */
export const londonDay = (date = new Date()) => LONDON_DAY.format(date);

/** "5:52am", "6am": the time in London. */
function clock(date) {
  const parts = Object.fromEntries(LONDON_TIME.formatToParts(date).map((p) => [p.type, p.value]));
  const minutes = parts.minute === "00" ? "" : `:${parts.minute}`;
  return `${parts.hour}${minutes}${String(parts.dayPeriod ?? "").replace(/[^a-z]/gi, "").toLowerCase()}`;
}

/**
 * "1,433 listed programmes, checked at 5:52am today": the live count and when
 * the listings were last checked (the morning update's upload). Says
 * "yesterday" or the date when that wasn't today in London, never "today"
 * when it isn't. Null without a count.
 */
export function proofLine(count, lastChecked, now = new Date()) {
  if (!count) return null;
  const what = `${COUNT.format(count)} listed ${count === 1 ? "programme" : "programmes"}`;
  const at = lastChecked ? new Date(lastChecked) : null;
  if (!at || Number.isNaN(at.getTime())) return what;
  const day = londonDay(at);
  const today = londonDay(now);
  const yesterday = londonDay(new Date(now.getTime() - 86_400_000));
  if (day === today) return `${what}, checked at ${clock(at)} today`;
  if (day === yesterday) return `${what}, checked yesterday at ${clock(at)}`;
  return `${what}, checked on ${SHORT_DATE.format(at)} at ${clock(at)}`;
}
