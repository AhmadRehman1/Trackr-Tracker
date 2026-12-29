import { SOON_DAYS } from "./constants.js";

/** Whole days from today (on this device) until a YYYY-MM-DD date; negative when past. */
export function daysUntil(iso) {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

// Two formatters, made once: toLocaleDateString makes a new one for every
// date, and the list formats a few thousand, which was most of its start-up
// time (the same fix as site/src/seo.js's `day`).
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "6 Nov", or "6 Nov 2027" in another year. */
export function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (y !== new Date().getFullYear() ? DAY_MONTH_YEAR : DAY_MONTH).format(date);
}

/** A next step's date as how urgent it is: "Overdue", "Today", "Tomorrow", "In 3 days", or "17 Oct". */
export function dueLabel(iso) {
  const days = daysUntil(iso);
  return days < 0 ? "Overdue" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : days <= SOON_DAYS ? `In ${days} days` : formatDate(iso);
}

/** "today", "tomorrow", "in 3 days", "17 Oct", or "was 12 Oct". */
export function relativeDay(iso) {
  const days = daysUntil(iso);
  if (days < 0) return `was ${formatDate(iso)}`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= SOON_DAYS) return `in ${days} days`;
  return formatDate(iso);
}

/** "Closes in 3 days", "Closes 1 Nov", "Tomorrow", "6 Nov", or null. */
export function describeWhen(l) {
  if (l.deadline) {
    const days = daysUntil(l.deadline);
    if (days < 0) return { label: `Closed ${formatDate(l.deadline)}` };
    const label = days === 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : days <= SOON_DAYS ? `Closes in ${days} days` : `Closes ${formatDate(l.deadline)}`;
    return { label, urgent: days <= SOON_DAYS };
  }
  if (l.eventDate) {
    const days = daysUntil(l.eventDate);
    if (days < 0) return { label: `Was ${formatDate(l.eventDate)}` };
    const label = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days <= SOON_DAYS ? `In ${days} days` : formatDate(l.eventDate);
    return { label: l.kind === "Event" ? label : `Starts ${label.toLowerCase().startsWith("in ") ? label.toLowerCase() : label}`, soon: days <= SOON_DAYS };
  }
  return null;
}

export function dateOf(l) {
  return l.deadline ?? l.eventDate ?? null;
}

export function closesWithin(l, days) {
  return !!l.deadline && daysUntil(l.deadline) <= days && daysUntil(l.deadline) >= 0;
}

/** Closed (its closing date has passed) or, with no closing date, its event has happened, on this device's calendar. */
export function isOver(l) {
  const last = l.deadline ?? l.eventDate;
  return !!last && daysUntil(last) < 0;
}

/** The listing's next date still ahead (closing date, else event date), or null. */
export function nextDateOf(l) {
  return [l.deadline, l.eventDate].find((d) => d && daysUntil(d) >= 0) ?? null;
}

// Before the title or after it, as the daily run reads it (src/filters.js).
const REGISTER_TITLE = /^\s*register\s+(?:your\s+)?interest\s*[-–:]\s*|\s*[-–:]\s*register\s+(?:your\s+)?interest\s*$/i;

/** A register-your-interest listing: marked so by the daily run, or still titled so. */
export function isRegisterInterest(l) {
  return /^Register interest\b/.test(l.details ?? "") || REGISTER_TITLE.test(l.title ?? "");
}

// Misspelt where they come from. The run knows some programmes by those very
// words (src/hand-checked-dec.js), so they're put right only where they're shown.
const SPELLING = { Programe: "Programme", Reseacher: "Researcher" };

/** The title as shown: without "Register your interest" before or after it, tidied if it's pipe-separated, and spelt right. The stored title is unchanged. */
export function displayTitle(l) {
  return tidyTitle((l.title ?? "").replace(REGISTER_TITLE, "")).replace(/\b(?:Programe|Reseacher)\b/g, (word) => SPELLING[word]);
}

// Parts of a pipe-separated title ("2027 | EMEA | London | Engineering | Summer Analyst",
// as some firms' careers sites write them) that say something shown elsewhere.
const TITLE_YEAR = /^20\d\d(?:\s*[/–-]\s*\d{2,4})?$/;
const TITLE_REGION = /^(?:EMEA|APAC|AMER|Americas|Europe|Global)$/i;
const TITLE_PLACE = /^(?:London|Birmingham|Manchester|Edinburgh|Glasgow|Leeds|Bristol|Belfast|Cardiff|Dublin|Paris|Frankfurt|Milan|Madrid|Zurich|Geneva|Amsterdam|Luxembourg|New York|Hong Kong|Singapore)$/i;
// The programme itself, when it comes last: "Summer Analyst", "Seasonal/Off-Cycle", "Internship".
const TITLE_ROLE = /\b(?:analyst|intern|internship|placement|programme|program|off[\s-]?cycle|insight|spring week)s?$/i;

/**
 * "2027 | EMEA | Birmingham | Engineering | Summer Analyst" becomes
 * "Engineering Summer Analyst 2027 - Birmingham": the year goes after the
 * programme, the region is dropped, and the place goes last. Titles without
 * pipes are left as they are.
 */
export function tidyTitle(title) {
  if (!title.includes("|")) return title;
  const parts = title.split("|").map((p) => p.trim()).filter(Boolean);
  const year = parts.find((p) => TITLE_YEAR.test(p));
  const place = parts.find((p) => TITLE_PLACE.test(p));
  let rest = parts.filter((p) => p !== year && p !== place && !TITLE_REGION.test(p));
  if (!rest.length) return title;
  rest = rest.map((p) => p.replace(/^seasonal\s*\/\s*off[\s-]?cycle(?:\s+internship)?$/i, "Off-cycle Internship"));
  let name;
  if (rest.length > 1 && TITLE_ROLE.test(rest.at(-1))) {
    // "Asset Management | Private Credit | Off-cycle Internship" → "Asset Management (Private Credit) Off-cycle Internship"
    const [team, ...focus] = rest.slice(0, -1);
    name = `${team}${focus.length ? ` (${focus.join(", ")})` : ""} ${rest.at(-1)}`;
  } else {
    name = rest.join(" - ");
  }
  return [`${name}${year && !name.includes(year) ? ` ${year}` : ""}`, place].filter(Boolean).join(" - ");
}

/** Not taking applications yet: "Not open yet", "Opens 3 Nov", an opening date still ahead, or register-interest only. */
export function notOpenYet(l) {
  if (l.opening?.opens && daysUntil(l.opening.opens) > 0) return true;
  return /^(Not open yet|Opens \d)/.test(l.details ?? "") || isRegisterInterest(l);
}

/** Rolling: applications are read as they arrive, so it's worth applying early. */
export const isRolling = (l) => !!l.mayCloseEarly || !!l.apply?.flags?.some((f) => f.tone === "rolling") || /\bRolling\b/i.test(l.details ?? "");

/**
 * Where a listing stands, as one of:
 *   open         a closing date still ahead
 *   closingEarly a closing date ahead, but the firm reads applications as they
 *                arrive and may close before it
 *   rolling      no closing date: the firm reads them as they arrive
 *   unconfirmed  not known to be closed, but no closing date anywhere: check
 *                the firm's page (a missing date is not a promise it's open)
 *   due          listed as not open yet, but by this date last year it had opened
 *                ("May be open now"): the site we read may be behind, so check
 *                (unless someone has, `checkedNotOpen`)
 *   opening      not open yet ("Opening soon"), with when it opens, or opened last year
 *   closed       its closing date has passed, or the morning update found it gone
 * Returns { id, label }.
 */
export function deadlineStatus(l) {
  if (l.active === false || isOver(l)) return { id: "closed", label: "Closed" };
  if (notOpenYet(l)) {
    const at = expectedOpening(l);
    const lastYear = !l.opening?.opens && l.opening?.lastYear;
    if (lastYear && at && daysUntil(at) < 0 && !l.checkedNotOpen) return { id: "due", label: `May be open now · last year it opened ${formatDate(lastYear.slice(0, 10))}` };
    const label = at ? (lastYear ? `Opening soon · last year ${formatDate(l.opening.lastYear.slice(0, 10))}` : `Opens ${formatDate(at)}`) : "Opening soon";
    return { id: "opening", label };
  }
  if (l.deadline) return isRolling(l) ? { id: "closingEarly", label: "Open · may close early" } : { id: "open", label: "Open" };
  if (isRolling(l)) return { id: "rolling", label: "Rolling · no fixed deadline" };
  return { id: "unconfirmed", label: "Closing date not confirmed" };
}

/** Open with no closing date found yet, and not rolling or an event's own day: a date may still turn up. */
export const awaitsDate = (l) => !l.eventDate && deadlineStatus(l).id === "unconfirmed";

/** Taking applications as far as anyone can say: a closing date still ahead, or rolling with none. */
export function isOpenNow(l) {
  return ["open", "closingEarly", "rolling"].includes(deadlineStatus({ ...l, active: l.active ?? true }).id);
}

/**
 * The list's sections, in order: taking applications (0), open with no
 * closing date confirmed (1), may be open now (2: it had opened by now last
 * year), opening later (3), and closed (4: shown only if you're tracking it).
 */
export function openState(l) {
  const id = deadlineStatus({ ...l, active: l.active ?? true }).id;
  return { closed: 4, opening: 3, due: 2, unconfirmed: 1 }[id] ?? 0;
}
export const OPEN_SECTIONS = ["Taking applications", "Closing date not confirmed", "May be open now", "Opening later", "Closed"];

/** "12 days left", "1 day left", "Last day", or null: for any closing date still ahead. */
export function countdown(l) {
  if (!l.deadline) return null;
  const days = daysUntil(l.deadline);
  if (days < 0) return null;
  return days === 0 ? "Last day" : days === 1 ? "1 day left" : `${days} days left`;
}

/** "Opened 27 Nov", when the firm's own page said when applications opened. */
export function openedLabel(l) {
  return l.opened && daysUntil(l.opened) <= 0 ? `Opened ${formatDate(l.opened)}` : null;
}

/**
 * Who last confirmed the date, and when: "Date checked on the firm's page 7 Dec",
 * or "Date from other trackers, not yet confirmed by the firm". Null when nobody has.
 */
export function verifiedLabel(l) {
  const v = l.verified;
  if (!v?.on) return null;
  return v.by === "firm" ? `Date checked on the firm’s page ${formatDate(v.on)}` : "Date from other trackers, not yet confirmed by the firm";
}

/** "Last seen today", "Last seen yesterday" or "Last seen 3 days ago": when the morning update last found the listing still up. */
export function checkedLabel(l) {
  if (!l.active || !l.lastSeen) return null;
  const days = -daysUntil(String(l.lastSeen).slice(0, 10));
  if (days <= 0) return "Last seen today";
  return days === 1 ? "Last seen yesterday" : `Last seen ${days} days ago`;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The next YYYY-MM-DD on or after today for a day and month ("14", "Oct"), or null. */
function nextOccurrence(day, month) {
  const m = MONTHS.indexOf(month.slice(0, 3).toLowerCase());
  if (m < 0) return null;
  const now = new Date();
  for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
    const iso = new Date(Date.UTC(y, m, Number(day))).toISOString().slice(0, 10);
    if (daysUntil(iso) >= 0) return iso;
  }
  return null;
}

/**
 * When a programme not open yet is expected to open (YYYY-MM-DD), or null:
 * its own opening date when it has one, else a year on from last year's.
 * From the listing's `opening` ({ opens, lastYear }), or for older uploads
 * its details ("Opens 3 Nov", "last year it opened 14 Oct").
 */
export function expectedOpening(l) {
  if (!notOpenYet(l) || isOver(l)) return null;
  const { opens, lastYear } = l.opening ?? {};
  if (opens && daysUntil(opens) >= 0) return opens;
  if (lastYear) {
    const [y, m, d] = lastYear.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10);
  }
  const said = /\bOpens (\d{1,2}) ([A-Za-z]{3,})/.exec(l.details ?? "") ?? /last year it opened (\d{1,2}) ([A-Za-z]{3,})/.exec(l.details ?? "");
  return said ? nextOccurrence(said[1], said[2]) : null;
}

/** Expected to open within `days` days from today (not one already overdue). */
export function opensWithin(l, days) {
  const at = expectedOpening(l);
  return !!at && daysUntil(at) >= 0 && daysUntil(at) <= days;
}


// Places listings name, in their title or details, for the Location menu.
export const CITIES = ["London", "Edinburgh", "Glasgow", "Manchester", "Birmingham", "Leeds", "Bristol", "Belfast", "Cardiff", "Newcastle", "Nottingham", "Reading", "Sheffield", "Liverpool", "Cambridge", "Oxford", "Bournemouth", "Leicester", "Brighton"];
const CITY_WORDS = new RegExp(`\\b(${CITIES.join("|")})\\b`, "gi");
const ONLINE = /\b(online|virtual|remote)\b/i;
const cities = new WeakMap();

/** The cities a listing names ("London", "Leeds"), plus "Online" for virtual ones. */
export function citiesOf(l) {
  let found = cities.get(l);
  if (!found) {
    const text = `${l.title ?? ""} ${l.details ?? ""}`;
    found = [...new Set([...text.matchAll(CITY_WORDS)].map((m) => CITIES.find((c) => c.toLowerCase() === m[1].toLowerCase())))];
    if (ONLINE.test(text)) found.push("Online");
    cities.set(l, found);
  }
  return found;
}
