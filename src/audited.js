// What the audit of every live listing found (26 December 2026): each page
// was opened and read against what the site says. By the listing's own key,
// with its firm and title as a check that it's still the same one. Fields as
// in src/checked-dates.js and src/hand-checked.js (deadline, open, opens,
// closed, verified, newUrl, company, kind, years, details), and:
//   sectors      the lists it belongs in, instead of the ones worked out
//   duplicateOf  the key of the listing it repeats: people tracking it move there
//   newTitle     what the firm calls it, where a site had last year's name or another role's
//   why          what the page said, for whoever checks it next
// They stop applying after AUDITED_UNTIL, as the next round reuses titles.
import { applyDate } from "./hand-checked.js";
import { inOrder } from "./sectors.js";
import { registerInterestTitle, titleWords } from "./filters.js";
import { today } from "./dates.js";
import { AUDITED } from "./audited-dec-26.js";

export const AUDITED_UNTIL = "2027-03-31";

const same = (a, b) => [...titleWords(registerInterestTitle(a) ?? a ?? "")].sort().join(" ") === [...titleWords(registerInterestTitle(b) ?? b ?? "")].sort().join(" ");
const found = (e, audited, now) => {
  const a = today(now) <= AUDITED_UNTIL ? audited[e.key] : null;
  return a && (same(a.title, e.title) || (a.newTitle && same(a.newTitle, e.title))) ? a : null;
};
const dayBefore = (now) => new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);

/**
 * The audit's fixes, onto the listings (run before and after the links are
 * tidied, like the hand checks). A closed one is dated yesterday the first
 * time, so dropClosed takes other sites' copies of it too, and is dropped the
 * second time (`last`). Returns what was dropped.
 */
export function applyAudit(results, { audited = AUDITED, now = new Date(), last = false } = {}) {
  const dropped = [];
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => {
      const a = found(e, audited, now);
      if (!a) return true;
      if (a.closed) {
        if (last) {
          dropped.push(e);
          return false;
        }
        e.deadline = dayBefore(now);
        return true;
      }
      if (a.newUrl) e.url = a.newUrl;
      if (a.company) e.company = a.company;
      if (a.newTitle && last) e.title = a.newTitle;
      if (a.kind) e.kind = a.kind;
      if (a.years) e.years = { first: a.years.first, quote: a.years.quote, from: "hand" };
      if (a.details && !e.details?.includes(a.details)) e.details = [e.details, a.details].filter(Boolean).join(" · ");
      applyDate(e, a);
      return true;
    });
  }
  return dropped;
}

/**
 * The keys of what the audit found closed, for the website to take off by
 * name: a listing whose page isn't read any more (Bosch's adverts) is never
 * in a run, so nothing above reaches it and it would stay up for good.
 * Leaves out any key in `results`: that's a new programme under the same one.
 */
export function auditedClosed(results, { audited = AUDITED, now = new Date() } = {}) {
  if (today(now) > AUDITED_UNTIL) return [];
  const here = new Set(results.flatMap((r) => r.entries ?? []).map((e) => e.key));
  return Object.keys(audited).filter((key) => audited[key].closed && !here.has(key));
}

/** The repeats the audit found, marked as copies once the usual checks have run. */
export function applyAuditedCopies(results, { audited = AUDITED, now = new Date() } = {}) {
  const all = results.flatMap((r) => (r.error ? [] : r.entries));
  const byKey = new Map(all.map((e) => [e.key, e]));
  for (const e of all) {
    let to = byKey.get(found(e, audited, now)?.duplicateOf);
    while (to?.duplicateOf) to = to.duplicateOf;
    if (!to || to === e || e.duplicate) continue;
    e.duplicateOf = to;
    e.duplicate = true;
  }
}

/** The lists the audit put a listing in, over the ones worked out from its tags. */
export function auditedSectors(e, { audited = AUDITED, now = new Date() } = {}) {
  const a = found(e, audited, now);
  if (a?.sectors) e.sectors = inOrder(a.sectors);
}
