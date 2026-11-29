import { DEFAULT_TYPES, FINISHED, IN_PROGRESS, NEW_DAYS, SOON_DAYS, TYPES } from "./constants.js";
import { closesWithin, dateOf, isOpenNow, nextDateOf } from "./dates.js";
import { campusAllowed, campusOf, sameUniversity } from "./universities.js";
import { firstYearsOf, tagWords } from "./tags.js";

export { campusOf };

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
  // "M&A" and "S&T" are one thing each, not the letters m and a.
  const whole = String(query ?? "").replace(/\bm\s*&\s*a\b/gi, " mergers ").replace(/\bs\s*&\s*t\b/gi, " trading ");
  return normalise(whole)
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

/**
 * The tab the list is on. Until you pick one it's the first of what you're
 * applying for (spring weeks, unless you said otherwise); a search with no
 * tab picked looks through everything.
 */
export function resolveType(view, me) {
  if (view.type !== "auto" && TYPES.some((t) => t.id === view.type)) return view.type;
  if (view.q.trim()) return "all";
  const mine = me?.types ?? DEFAULT_TYPES;
  return TYPES.find((t) => mine.includes(t.id))?.id ?? "spring";
}

/** The kinds of listing someone is applying for (from their types), as the tabs group them. */
export function kindsFor(types = DEFAULT_TYPES) {
  return new Set(TYPES.filter((t) => t.kinds && types.includes(t.id)).flatMap((t) => t.kinds));
}

/** True when anything narrows the list beyond the defaults (your own tab, to do). */
export function filtersOn(v) {
  return !!(v.q.trim() || v.allCampuses || v.myCampus || v.firstYears || v.area || v.firm || v.smaller || v.openNow || v.soon || v.fresh || v.status !== "todo");
}

/** Each tag's count among these listings (open ones, and closed ones being tracked): Map<tag, n>. */
export function tagCounts(listings) {
  const counts = new Map();
  for (const l of listings) for (const t of l.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

/**
 * The words a listing is found by: its own, its tags' and, when first years
 * can apply, that; then your note on it. Worked out once per listing (a
 * listing is replaced, not changed, when it updates), so typing stays quick.
 */
const hays = new WeakMap();
function haystack(l, note) {
  let hay = hays.get(l);
  if (hay === undefined) {
    const firstYears = firstYearsOf(l) === "yes" ? "open to first years first year" : "";
    hay = normalise([l.company, l.title, l.kind, l.details, l.via, tagWords(l.tags), firstYears].join(" "));
    hays.set(l, hay);
  }
  return note ? `${hay} ${normalise(note)}` : hay;
}

/** How many listings each tab would show with the other filters as they are. */
export function typeCounts(data, view) {
  const all = matchingListings(data, { ...view, type: "all" });
  return Object.fromEntries(TYPES.map((t) => [t.id, t.kinds ? all.filter((l) => t.kinds.includes(l.kind)).length : all.length]));
}

/** Listings in their sorted order, gathered by firm: a firm sits where its first listing was. */
export function byFirm(rows) {
  const firms = new Map();
  for (const row of rows) {
    const name = row.item.company;
    if (!firms.has(name)) firms.set(name, { company: name, rows: [] });
    firms.get(name).rows.push(row);
  }
  return [...firms.values()];
}

/** The listings the Opportunities tab shows for these filters, sorted. */
export function matchingListings(data, view) {
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const type = TYPES.find((t) => t.id === view.type) ?? TYPES.at(-1);
  const words = searchWords(view.q);
  return data.listings
    .filter((l) => {
      if (!l.active && statusOf(l.key) === "not_started") return false;
      if (type.kinds && !type.kinds.includes(l.kind)) return false;
      if (view.firstYears && firstYearsOf(l) !== "yes") return false;
      if (view.area && !l.tags?.includes(view.area)) return false;
      if (view.firm && !l.tags?.includes(view.firm)) return false;
      if (view.smaller && !l.notOnTrackr) return false;
      if (view.openNow && !isOpenNow(l)) return false;
      if (view.soon && !closesWithin(l, SOON_DAYS)) return false;
      if (view.fresh && !isNew(l, data.firstUpload)) return false;
      // Campus events: only at your university, unless you ask for them all.
      const uni = data.me?.university;
      if (!view.allCampuses && !campusAllowed(l, uni)) return false;
      if (view.myCampus && !(campusOf(l) && sameUniversity(campusOf(l), uni))) return false;
      if (!statusMatches(statusOf(l.key), view.status)) return false;
      if (words.length) {
        const hay = haystack(l, data.progress[l.key]?.note ?? "");
        const squashed = hay.replace(/ /g, "");
        if (!words.every((w) => hay.includes(w) || squashed.includes(w.replace(/ /g, "")))) return false;
      }
      return true;
    })
    .sort(SORTS[view.sort] ?? SORTS.date);
}
