// "Find programmes for you": matching a search to listings. The Worker
// (site/src/suggest.js) turns someone's question into a search ({ firms:
// [{ name, why }], words, openNow }); the page, which has every listing
// already, picks the listings that fit with `choose`, so the Worker stays
// within the free plan's CPU time and what's on your tracker stays on your
// device. `normalise` is shared with the Worker, so both read names alike.

import { campusOf, sameUniversity } from "./universities.js";

export const MAX_PICKS = 8;

/**
 * Lower case, without accents, dots and apostrophes; "&" as "and"; one space
 * between words: "J.P. Morgan’s M&A" is "jp morgans m and a".
 */
export function normalise(text) {
  const lower = String(text ?? "").toLowerCase();
  // Taking accents off is slow, and almost every name is plain ASCII.
  return (/[^\x00-\x7f]/.test(lower) ? lower.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : lower)
    .replace(/[.'\u2019]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Each listing's text and firm, normalised once (the listings are the same objects until they reload).
const normalised = new WeakMap();
function textsOf(l) {
  let t = normalised.get(l);
  if (!t) normalised.set(l, (t = { text: ` ${normalise([l.title, l.details, l.kind].join(" "))} `, firm: normalise(l.company) }));
  return t;
}

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The listings that fit the search, best first: the firms it named (in its
 * order), then ones whose title mentions its words; open ones and ones
 * closing within two weeks a little ahead. At most two a firm, unless one
 * firm was asked for. Leaves out `skip` (keys already on their tracker),
 * campus events at other universities, and, if the search says so, ones
 * not open yet. `isOpen(listing)` says whether one is taking applications;
 * `today` is YYYY-MM-DD. Returns [{ listing, why }].
 */
export function choose(listings, plan, { skip = [], university = null, isOpen, today }) {
  const skipped = new Set(skip);
  const firmAt = new Map(plan.firms.map((f, i) => [normalise(f.name), i]));
  const words = plan.words.map((w) => ({ word: w, n: ` ${normalise(w)} ` })).filter((w) => w.n.trim());
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10);
  const scored = [];
  for (const l of listings) {
    if (skipped.has(l.key)) continue;
    const campus = campusOf(l);
    if (campus && !sameUniversity(campus, university)) continue;
    const { text, firm } = textsOf(l);
    const at = firmAt.get(firm);
    const hits = words.filter((w) => text.includes(w.n));
    if (at === undefined && hits.length === 0) continue;
    const open = isOpen(l);
    if (plan.openNow && !open) continue;
    const score = (at === undefined ? 0 : 100 - at * 5) + Math.min(hits.length, 3) * 20 + (open ? 8 : 0) + (l.deadline && l.deadline >= today && l.deadline <= soon ? 3 : 0);
    const why = at !== undefined && plan.firms[at].why ? plan.firms[at].why : `It mentions “${hits[0]?.word}”, which fits what you asked.`;
    scored.push({ l, score, why });
  }
  scored.sort((a, b) => b.score - a.score || order(a.l.deadline ?? a.l.eventDate ?? "9999", b.l.deadline ?? b.l.eventDate ?? "9999") || order(a.l.key, b.l.key));
  const perFirm = plan.firms.length === 1 ? MAX_PICKS : 2;
  const taken = new Map();
  const picks = [];
  for (const { l, why } of scored) {
    const n = taken.get(l.company) ?? 0;
    if (n >= perFirm) continue;
    taken.set(l.company, n + 1);
    picks.push({ listing: l, why });
    if (picks.length === MAX_PICKS) break;
  }
  return picks;
}
