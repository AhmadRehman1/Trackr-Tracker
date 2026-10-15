import { FINISHED, IN_PROGRESS, NEW_DAYS, SOON_DAYS, TYPES } from "./constants.js";
import { closesWithin, dateOf, isOpenNow, nextDateOf } from "./dates.js";

// Short names people search for.
const ALIASES = {
  jpm: "jp morgan",
  jpmc: "jp morgan",
  jpmorgan: "jp morgan",
  gs: "goldman",
  ms: "morgan stanley",
  boa: "bank of america",
  bofa: "bank of america",
  baml: "bank of america",
  db: "deutsche",
  sig: "susquehanna",
  hrt: "hudson river",
};

/** Lower case, without the dots and apostrophes in names like "J.P. Morgan". */
export function normalise(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

export function searchWords(query) {
  return normalise(query)
    .split(" ")
    .filter(Boolean)
    .map((w) => ALIASES[w] ?? w);
}

export function statusMatches(status, filter) {
  if (filter === "all") return true;
  if (filter === "todo") return status === "not_started";
  if (filter === "active") return IN_PROGRESS.includes(status);
  if (filter === "finished") return FINISHED.includes(status);
  return status === filter;
}

/** Taking applications now (0), opening later (1), or closed (2: shown only if you're tracking it). */
export const openRank = (l) => (!l.active ? 2 : isOpenNow(l) ? 0 : 1);

export const SORTS = {
  // Default: open ones first, each group by its next date (closing soonest first), undated last.
  open: (a, b) => openRank(a) - openRank(b) || (nextDateOf(a) ?? "9999").localeCompare(nextDateOf(b) ?? "9999") || a.company.localeCompare(b.company),
  date: (a, b) => (dateOf(a) ?? "9999").localeCompare(dateOf(b) ?? "9999") || a.company.localeCompare(b.company),
  new: (a, b) => (b.firstSeen ?? "").localeCompare(a.firstSeen ?? "") || SORTS.date(a, b),
  firm: (a, b) => a.company.localeCompare(b.company, "en", { sensitivity: "base" }) || SORTS.date(a, b),
};

/** Listed in the last week, and not part of the very first upload (when everything was "first seen"). */
export function isNew(l, firstUpload) {
  if (!l.firstSeen || l.firstSeen === firstUpload) return false;
  return Date.now() - Date.parse(l.firstSeen) < NEW_DAYS * 86_400_000;
}

/** True when anything narrows the list beyond the defaults (all types, to do). */
export function filtersOn(v) {
  return !!(v.q.trim() || v.type !== "all" || v.smaller || v.openNow || v.soon || v.fresh || v.status !== "todo");
}

/** The listings the Opportunities tab shows for these filters, sorted. */
export function matchingListings(data, view) {
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const type = TYPES.find((t) => t.id === view.type) ?? TYPES[0];
  const words = searchWords(view.q);
  return data.listings
    .filter((l) => {
      if (!l.active && statusOf(l.key) === "not_started") return false;
      if (type.kinds && !type.kinds.includes(l.kind)) return false;
      if (view.smaller && !l.notOnTrackr) return false;
      if (view.openNow && !isOpenNow(l)) return false;
      if (view.soon && !closesWithin(l, SOON_DAYS)) return false;
      if (view.fresh && !isNew(l, data.firstUpload)) return false;
      // Your university: other universities' campus events are hidden.
      if (view.uni && campusOf(l) && campusOf(l) !== view.uni) return false;
      if (!statusMatches(statusOf(l.key), view.status)) return false;
      if (words.length) {
        const hay = normalise([l.company, l.title, l.kind, l.details, l.via, data.progress[l.key]?.note ?? ""].join(" "));
        const squashed = hay.replace(/ /g, "");
        if (!words.every((w) => hay.includes(w) || squashed.includes(w.replace(/ /g, "")))) return false;
      }
      return true;
    })
    .sort(SORTS[view.sort] ?? SORTS.date);
}

// "Durham University", "University of Leeds", "Queen Mary University of London", "LSE".
const CAMPUS = /\b(?:universit(?:y|ies)|college|school of economics|\bLSE\b|\bUCL\b)\b/i;

/**
 * The university a campus event is at ("Meet PwC at Durham University"), from
 * its details or the end of its title, or null for everything else.
 */
export function campusOf(l) {
  if (l.kind !== "Event") return null;
  const part = (l.details ?? "").split(" · ").find((p) => CAMPUS.test(p) && p.length < 60);
  const atTitle = /\bat (?:the )?(.+)$/i.exec(l.title)?.[1];
  const name = part ?? (atTitle && CAMPUS.test(atTitle) ? atTitle : null);
  return name ? name.trim().replace(/^the /i, "") : null;
}

/** Every university with a campus event in the list, A to Z. */
export function campuses(listings) {
  return [...new Set(listings.map(campusOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
