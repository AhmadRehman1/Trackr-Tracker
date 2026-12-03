// Date helpers shared by the sources, email and report. Dates are passed
// around as ISO "YYYY-MM-DD" strings (UTC).

const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";

/** "2026-11-01T00:00:00.000Z" or a Date or unix seconds -> "2026-11-01". */
export function toIsoDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/**
 * Parses free-text single dates: "30 Nov 26", "27 Aug 2026",
 * "31st January 2027". Anything else (ranges, "Ongoing") gives null.
 */
export function parseDayMonthYear(text) {
  const m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{2}|\d{4})$/.exec(text?.trim() ?? "");
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toLowerCase()) / 3;
  if (!Number.isInteger(month) || month < 0) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return new Date(Date.UTC(year, month, Number(m[1]))).toISOString().slice(0, 10);
}

/** The hour (0-23) in London: the morning email goes out at 6am there. */
export function londonHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(now));
}

/**
 * A run from GitHub's backup schedule (06:15 and 07:00 UTC) that starts
 * before 6am in London is yesterday's backup arriving late: GitHub ran one
 * of 1 December's at 02:09 the next day, and it sent that day's email at
 * 2am. Today's 6am start hasn't happened yet, so it should do nothing.
 */
export function isLateBackup(reason, now = new Date()) {
  return reason === "schedule" && londonHour(now) < 6;
}

export function today(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** Whole days from today until `iso` (0 = today, negative = past). */
export function daysUntil(iso, now = new Date()) {
  return Math.round((Date.parse(iso) - Date.parse(today(now))) / 86_400_000);
}

/** "2026-11-01" -> "1 Nov 2026", or "1 Nov" when it's this year. */
export function formatDate(iso, now = new Date()) {
  const date = new Date(`${iso}T00:00:00Z`);
  const sameYear = date.getUTCFullYear() === now.getUTCFullYear();
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

const MONTH_NAME = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DEADLINE_LEAD =
  "(?:apply by|apply before|applications? (?:will )?(?:close|closes|closing|are due)(?: on| at)?|closing date(?: for applications)?(?: is)?:?|" +
  "deadline(?: for applications)?(?: is)?:?|submit (?:your application |applications )?by)\\s*" +
  "(?:midnight |23:59 |\\d{1,2}(?::\\d{2})?\\s*(?:am|pm) )?(?:on )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?(?:the\\s+)?";
// "5 October 2026", "3rd of November"
const DAY_FIRST = new RegExp(DEADLINE_LEAD + "(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:\\s+of)?\\s+" + MONTH_NAME + "(?:,?\\s*(20\\d\\d))?", "i");
// "October 5, 2026" (US style, as on Workday postings)
const MONTH_FIRST = new RegExp(DEADLINE_LEAD + MONTH_NAME + "\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s*(20\\d\\d))?", "i");

/**
 * A closing date written in a listing's description: "apply by 5 October",
 * "applications close on Monday 3rd November 2026", "Closing date: 5 Oct",
 * "Submit your application by October 5, 2026". Without a year, a date up to
 * two months ago is this year's (just passed); earlier ones are next year's.
 * Returns "YYYY-MM-DD" or null.
 */
export function deadlineFromText(text, now = new Date()) {
  const plain = String(text ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  let day, monthName, yearText;
  const d = DAY_FIRST.exec(plain);
  const m = MONTH_FIRST.exec(plain);
  if (d && (!m || d.index <= m.index)) [, day, monthName, yearText] = d;
  else if (m) [, monthName, day, yearText] = m;
  else return null;
  day = Number(day);
  const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) / 3;
  if (day < 1 || day > 31 || !Number.isInteger(month)) return null;
  let year = yearText ? Number(yearText) : now.getUTCFullYear();
  if (!yearText) {
    const months = (year - now.getUTCFullYear()) * 12 + month - now.getUTCMonth();
    // A date up to two months ago has just passed; anything earlier means next year.
    if (months < -2) year += 1;
    else if (months > 9) year -= 1;
  }
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

/** True when a month and two-digit year like "Oct 26" has fully passed. */
export function monthYearIsOver(text, now = new Date()) {
  const m = /^\s*([a-z]{3})[a-z]*\.?\s+(\d{2})\s*$/i.exec(text ?? "");
  if (!m) return false;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[1].toLowerCase());
  if (month < 0) return false;
  return Date.UTC(2000 + Number(m[2]), month + 1, 1) <= now.getTime();
}

const SHORT_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * True when a month range like "Sep - Oct" or "Sept-Nov" has fully passed:
 * its last month is before this month, counting from the start of the
 * recruiting season (August), so "Jan - Mar" in October is still ahead.
 */
export function monthRangeIsOver(text, now = new Date()) {
  const m = /^\s*([a-z]{3})[a-z]*\.?\s*[-–]\s*([a-z]{3})[a-z]*\.?\s*$/i.exec(text ?? "");
  if (!m) return false;
  const end = SHORT_MONTHS.indexOf(m[2].toLowerCase());
  if (end < 0 || SHORT_MONTHS.indexOf(m[1].toLowerCase()) < 0) return false;
  const seasonMonth = (month) => (month - 7 + 12) % 12; // August = 0
  // "Jun - Aug" wraps past August, so it's next summer's.
  if (seasonMonth(end) < seasonMonth(SHORT_MONTHS.indexOf(m[1].toLowerCase()))) return false;
  return seasonMonth(end) < seasonMonth(now.getUTCMonth());
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * One clear date in free text: "20 Oct 26", "3 November 2026", "Thursday
 * 23rd October 2026", or "25 Mar" (the next 25 March, allowing two months
 * back for one just passed). Ranges and months alone give null.
 */
export function singleDate(text, now = new Date()) {
  const plain = String(text ?? "").trim().replace(/^(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s+/i, "");
  const full = parseDayMonthYear(plain);
  if (full) return full;
  const m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[A-Za-z]*\.?$/.exec(plain);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toLowerCase()) / 3;
  if (!Number.isInteger(month) || month < 0 || Number(m[1]) < 1 || Number(m[1]) > 31) return null;
  let year = now.getUTCFullYear();
  if ((year - now.getUTCFullYear()) * 12 + month - now.getUTCMonth() < -2) year += 1;
  return new Date(Date.UTC(year, month, Number(m[1]))).toISOString().slice(0, 10);
}

/** "Oct 26" (The Trackr's month and year) -> "October 2026"; anything else as it is. */
export function spellMonthYear(text) {
  const m = /^\s*([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{2})\s*$/.exec(text ?? "");
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) / 3 : -1;
  return Number.isInteger(month) && month >= 0 ? `${MONTH_NAMES[month]} 20${m[2]}` : text;
}
