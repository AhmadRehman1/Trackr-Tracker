import { SOON_DAYS } from "./constants.js";

/** Whole days from today (on this device) until a YYYY-MM-DD date; negative when past. */
export function daysUntil(iso) {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

/** "6 Nov", or "6 Nov 2027" in another year. */
export function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const opts = { day: "numeric", month: "short", timeZone: "UTC" };
  if (y !== new Date().getFullYear()) opts.year = "numeric";
  return date.toLocaleDateString("en-GB", opts);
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

const REGISTER_TITLE = /^\s*register\s+(?:your\s+)?interest\s*[-–:]\s*/i;

/** A register-your-interest listing: marked so by the daily run, or still titled so. */
export function isRegisterInterest(l) {
  return /^Register interest\b/.test(l.details ?? "") || REGISTER_TITLE.test(l.title ?? "");
}

/** The title without a "Register Your Interest -" prefix. */
export function displayTitle(l) {
  return (l.title ?? "").replace(REGISTER_TITLE, "");
}

/** Taking applications now: not closed, not "Not open yet" / "Opens 3 Nov", and not register-interest only. */
export function isOpenNow(l) {
  if (l.deadline && daysUntil(l.deadline) < 0) return false;
  return !/^(Not open yet|Opens \d)/.test(l.details ?? "") && !isRegisterInterest(l);
}

/** "Checked today", "Checked yesterday" or "Checked 3 days ago": when the morning update last found the listing still up. */
export function checkedLabel(l) {
  if (!l.active || !l.lastSeen) return null;
  const days = -daysUntil(String(l.lastSeen).slice(0, 10));
  if (days <= 0) return "Checked today";
  return days === 1 ? "Checked yesterday" : `Checked ${days} days ago`;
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
  if (isOpenNow(l) || isOver(l)) return null;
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

/** Rolling: applications are read as they arrive, so it's worth applying early. */
export const isRolling = (l) => !!l.apply?.flags?.some((f) => f.tone === "rolling");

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
