// The calendar feed (/cal/<token>.ics) that calendar apps subscribe to:
// each person's test and interview dates, with a reminder the evening
// before, and the closing and event dates of programmes they're tracking
// (with ?all=1, every open listing's closing date too). Plain iCalendar
// (RFC 5545), so Apple Calendar, Google Calendar and Outlook all read it.

const STEP_LABELS = { applied: "Next step", online_test: "Test due", interview: "Interview" };
// Ruled out or finished: their dates no longer matter.
const DONE = ["not_interested", "rejected", "offer"];
// Dates longer ago than this are left out, to keep the feed small.
const KEEP_PAST_DAYS = 30;

/**
 * `listings` are the page's listing objects (key, company, title, url,
 * deadline, eventDate, active); `progress` maps key -> { status, nextStep }.
 * Returns the .ics text.
 */
export function calendarFeed({ personId, listings, progress, all = false, host, now = new Date() }) {
  const since = isoDay(new Date(now.getTime() - KEEP_PAST_DAYS * 86_400_000));
  const today = isoDay(now);
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const events = [];
  const add = (kind, date, l, summary, alarm) => {
    if (!isDate(date) || date < since) return;
    events.push({ uid: `${kind}-${personId}-${l.key.replace(/[^A-Za-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}`)}@${host}`, date, summary, l, alarm });
  };
  for (const l of listings) {
    const p = progress[l.key];
    const status = p?.status ?? "not_started";
    if (DONE.includes(status)) continue;
    const name = `${l.company}: ${l.title}`;
    if (p?.nextStep && STEP_LABELS[status]) add("step", p.nextStep, l, `${STEP_LABELS[status]}: ${name}`, true);
    const tracked = !!p;
    if (!l.active || !(tracked || all)) continue;
    // Closing dates still ahead only: a past one on an open listing is stale.
    if (l.deadline >= today && status === "not_started") add("closes", l.deadline, l, `Closes: ${name}`, tracked);
    if (tracked) add("event", l.eventDate, l, `${l.kind || "Event"}: ${name}`, true);
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid));

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${host}//Ahmad's Trackr//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(all ? "Trackr: my dates and every closing date" : "Trackr: my dates")}`,
    "X-WR-TIMEZONE:Europe/London",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${e.date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${isoDay(new Date(Date.parse(`${e.date}T00:00:00Z`) + 86_400_000)).replace(/-/g, "")}`,
      `SUMMARY:${text(e.summary)}`,
      "TRANSP:TRANSPARENT",
    );
    if (/^https?:\/\//i.test(e.l.url ?? "")) lines.push(`URL:${e.l.url}`, `DESCRIPTION:${text(`${e.l.url}\n\nFrom your tracker: https://${host}/`)}`);
    if (e.alarm) {
      // 18:00 the evening before (an all-day event starts at midnight).
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(e.summary)}`, "TRIGGER:-PT6H", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** TEXT value escaping (RFC 5545 3.3.11). */
export function text(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets continue on the next line after a space, without splitting a character. */
export function fold(line) {
  const encoder = new TextEncoder();
  const out = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    // The first line holds 75 octets; continuation lines 74 plus the leading space.
    if (size + n > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join("\r\n ");
}

function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}
