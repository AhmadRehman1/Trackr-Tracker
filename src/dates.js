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
