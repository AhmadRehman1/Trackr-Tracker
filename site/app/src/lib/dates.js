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
