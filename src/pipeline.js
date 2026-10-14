// Steps run on every source's listings together, before anything is reported:
// dropping closed programmes and marking the same programme listed twice.
import { companyKey, isSameProgramme } from "./filters.js";
import { daysUntil, today } from "./dates.js";

/**
 * Drops listings whose closing date has passed (some sites keep closed
 * postings up), and the same programme on any other site, which may not
 * say it's closed.
 */
export function dropClosed(results, now = new Date()) {
  const isOver = (e) => (e.deadline && e.deadline < today(now)) || (!e.deadline && e.eventDate && e.eventDate < today(now));
  const closed = results.flatMap((r) => (r.error ? [] : r.entries.filter(isOver)));
  if (closed.length === 0) return;
  // Another site's copy goes too, unless it has its own date still ahead
  // (it may be this year's). It must be the same posting: the same page or
  // closing date, or (for a copy with no date of its own) one that closed
  // recently, not last year's round of the programme.
  const ahead = (e) => [e.deadline, e.eventDate].some((d) => d && d >= today(now));
  const recent = (c) => daysUntil(c.deadline ?? c.eventDate, now) >= -120;
  const samePosting = (e, c) => page(e.url) === page(c.url) || (e.deadline && e.deadline === c.deadline) || (!e.deadline && !e.eventDate && recent(c));
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter(
      (e) => !closed.includes(e) && (ahead(e) || !closed.some((c) => samePosting(e, c) && isSameProgramme(e, c, { strict: true }))),
    );
  }
}

/** A link without its query, fragment or trailing slash, for comparing pages. */
function page(url) {
  return (url ?? "").split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
}

export function dropCrossSourceDuplicates(results) {
  const seen = [];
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
      // Exactly the same name, or one with a generic extra word ("BDO" / "BDO Global"),
      // not a different business ("EY" / "EY Parthenon").
      const generic = (longer, shorter) => longer.startsWith(`${shorter} `) && /^(global|group|international|uk|europe|emea)$/.test(longer.slice(shorter.length + 1));
      const known = names.get(key) ?? [...names.entries()].find(([k]) => generic(k, key) || generic(key, k))?.[1];
      if (known) e.company = known;
      else names.set(key, e.company);
    }
  }
}
