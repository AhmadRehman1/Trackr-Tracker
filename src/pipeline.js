// Steps run on every source's listings together, before anything is reported:
// dropping closed programmes and marking the same programme listed twice.
import { companyKey, isSameProgramme } from "./filters.js";
import { today } from "./dates.js";

/**
 * Drops listings whose closing date has passed (some sites keep closed
 * postings up), and the same programme on any other site, which may not
 * say it's closed.
 */
export function dropClosed(results, now = new Date()) {
  const isOver = (e) => (e.deadline && e.deadline < today(now)) || (!e.deadline && e.eventDate && e.eventDate < today(now));
  const closed = results.flatMap((r) => (r.error ? [] : r.entries.filter(isOver)));
  if (closed.length === 0) return;
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => !closed.includes(e) && !closed.some((c) => isSameProgramme(e, c, { strict: true })));
  }
}

export function dropCrossSourceDuplicates(results) {
  const seen = [];
  const page = (url) => (url ?? "").split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
  for (const r of results) {
    if (r.error) continue;
    const here = [];
    for (const e of r.entries) {
      // Another site's copy, or the same site listing it twice (same page,
      // same closing date: "Spring Insight Event" and "... - EMEA").
      e.duplicateOf =
        seen.find((s) => isSameProgramme(e, s)) ??
        here.find((s) => page(s.url) === page(e.url) && s.deadline === e.deadline && isSameProgramme(e, s, { strict: true }));
      e.duplicate = !!e.duplicateOf;
      if (!e.duplicate) here.push(e);
    }
    seen.push(...here);
  }
  // One spelling per firm: other sites' names follow the first source's
  // ("Rothschild & Co" -> "Rothschild & Co.", "BDO" -> "BDO Global").
  const names = new Map();
  for (const r of results) {
    if (r.error) continue;
    for (const e of r.entries) {
      const key = companyKey(e.company);
      const known = names.get(key) ?? [...names.entries()].find(([k]) => k.startsWith(`${key} `) || key.startsWith(`${k} `))?.[1];
      if (known) e.company = known;
      else names.set(key, e.company);
    }
  }
}
