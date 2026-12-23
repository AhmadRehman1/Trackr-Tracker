// "Register your interest" listings and the hand checks (src/hand-checked.js,
// src/checked-dates.js). The checks are written with a listing's title as the
// site has it; by the time they run, those words are off the title
// (src/pipeline.js), so they're taken off the checks' titles too.
import { applyHandChecks, HAND_CHECKS } from "./hand-checked.js";
import { CHECKED_DATES } from "./checked-dates.js";
import { registerInterestTitle } from "./filters.js";
import { daysUntil } from "./dates.js";

const asListed = (checks) => checks.map((c) => ({ ...c, title: registerInterestTitle(c.title) ?? c.title }));
const CHECKS = asListed(HAND_CHECKS);
const DATES = asListed(CHECKED_DATES);

/**
 * The hand checks, onto listings whose titles have been tidied. An opening
 * date found by hand says more than "Register interest": it's "Opens 11 Jan"
 * until the day, and open from then on, so "Tell me when it opens" goes out.
 * Returns what was dropped as closed.
 */
export function checkByHand(results, { now = new Date() } = {}) {
  const entries = results.flatMap((r) => (r.error ? [] : r.entries));
  const before = new Map(entries.map((e) => [e, e.opening]));
  const dropped = applyHandChecks(results, { checks: CHECKS, dates: DATES, now });
  for (const e of entries) {
    const opens = e.opening !== before.get(e) && e.opening?.opens;
    if (opens) e.opening = daysUntil(opens, now) > 0 ? { opens } : null;
  }
  return dropped;
}
