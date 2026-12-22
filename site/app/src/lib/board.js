import { NEXT_STEP_LABELS, PIPELINE, SOON_DAYS } from "./constants.js";
import { daysUntil, dueLabel, formatDate } from "./dates.js";

// The My applications board's rules, apart from its drawing (Pipeline.jsx).

/** Out of the way, behind one quiet button under the board. */
export const CLOSED = ["rejected", "not_interested"];
/** Still in play, furthest along first: the order on phones. Read left to right on wide screens (styles.css orders them). */
export const ACTIVE = PIPELINE.filter((s) => !CLOSED.includes(s));

/**
 * What a move from one stage to another does to the next-step date. A test's
 * date isn't the interview's: carried over, it said "Interview: overdue" the
 * moment you moved on. So it goes when a test or an interview is behind you,
 * or when an application's date has already passed. A date still ahead on
 * something you've applied to is kept (it's usually when the test is due), and
 * so is any date on something that's over, where it does no harm and
 * is there again if you move it back.
 */
export function dateAfterMove(from, to, date) {
  if (!date || from === to || !NEXT_STEP_LABELS[from] || !NEXT_STEP_LABELS[to]) return date ?? null;
  return from === "applied" && daysUntil(date) >= 0 ? date : null;
}

/** A whole date someone means: typing "2027" passes through the years 0002, 0020 and 0202 on the way. */
export const isWholeDate = (iso) => /^20\d\d-\d\d-\d\d$/.test(iso);

/**
 * A dated next step in words: { what: "Test due", when: "Today", urgent }.
 * An interview that has been isn't overdue, it's been.
 */
export function stepWords(status, date) {
  const days = daysUntil(date);
  return {
    what: NEXT_STEP_LABELS[status][1],
    when: days < 0 && status !== "online_test" ? `Was ${formatDate(date)}` : dueLabel(date),
    urgent: days <= 1,
  };
}

/** An application as a floor of its stage: 2 has a date within a week (or one that has passed), 1 a later date or an offer, 0 nothing dated yet. */
export function floorOf({ status, nextStep } = {}) {
  if (status === "offer") return 1;
  if (!nextStep || !NEXT_STEP_LABELS[status]) return 0;
  return daysUntil(nextStep) <= SOON_DAYS ? 2 : 1;
}

/** Your dated next steps within a week, soonest first, then the ones that have passed (latest first). */
export function stepsDue(listings, progress) {
  const dated = listings.filter((l) => NEXT_STEP_LABELS[progress[l.key]?.status] && progress[l.key].nextStep && daysUntil(progress[l.key].nextStep) <= SOON_DAYS);
  const at = (l) => progress[l.key].nextStep;
  const ahead = dated.filter((l) => daysUntil(at(l)) >= 0).sort((a, b) => at(a).localeCompare(at(b)));
  return [...ahead, ...dated.filter((l) => !ahead.includes(l)).sort((a, b) => at(b).localeCompare(at(a)))];
}

/** Rows with the same firm and day folded into one, in their first one's place: { l, day, n }. */
export function byFirm(rows) {
  const out = new Map();
  for (const l of rows) {
    const id = `${l.company}|${l.deadline}`;
    if (out.has(id)) out.get(id).n++;
    else out.set(id, { l, day: l.deadline, n: 1 });
  }
  return [...out.values()];
}

// How long without news before an application counts as gone quiet.
const QUIET_DAYS = { applied: 21, online_test: 14, interview: 10 };
const DAY_MS = 86_400_000;

/**
 * Applications with no news for a while: [{ l, status, days, since }], the
 * quietest first. Counted from when it was last changed on the tracker, or
 * from its test or interview if that's later. One with a date still ahead
 * isn't quiet. "Still waiting" saves it again, which starts the count afresh.
 */
export function quietOnes(listings, progress, now = Date.now()) {
  const out = [];
  for (const l of listings) {
    const p = progress[l.key];
    const limit = QUIET_DAYS[p?.status];
    if (!limit || !p.updatedAt) continue;
    if (p.nextStep && daysUntil(p.nextStep) >= 0) continue;
    const date = p.nextStep ? Date.parse(`${p.nextStep}T00:00:00Z`) : 0;
    const from = Math.max(Date.parse(p.updatedAt), date);
    const days = Math.floor((now - from) / DAY_MS);
    if (days >= limit) out.push({ l, status: p.status, days, since: date && date >= Date.parse(p.updatedAt) ? p.status : "news" });
  }
  return out.sort((a, b) => b.days - a.days);
}

/** "3 weeks", "10 days", "2 months". */
export const spell = (days) => (days < 14 ? `${days} days` : days < 63 ? `${Math.floor(days / 7)} weeks` : `${Math.floor(days / 30.4)} months`);
