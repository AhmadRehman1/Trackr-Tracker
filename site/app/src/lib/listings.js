import { DEFAULT_TYPES, FINISHED, IN_PROGRESS, NEW_DAYS, OPENING_DAYS, SOON_DAYS, TYPES } from "./constants.js";
import { citiesOf, closesWithin, dateOf, isOpenNow, isOver, isRolling, nextDateOf, openState, opensWithin } from "./dates.js";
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

// Old and longer names (normalised, whole phrases), as the firm is listed now.
const OLD_NAMES = [
  [/\bprice ?waterhouse(?: ?coopers)?\b/g, "pwc"],
  [/\bernst (?:and )?young\b/g, "ey"],
  [/\bmerrill(?: lynch)?\b/g, "bank of america"],
  [/\bcredit suisse\b/g, "ubs"],
  [/\b(?:the )?bank of new york(?: mellon)?\b/g, "bny"],
  [/\bgunvor\b/g, "centalion"],
  [/\bsiemens energy\b/g, "omterra"],
  [/\bprocter (?:and )?gamble\b/g, "p and g"],
  [/\bjp ?morgan ?chase\b/g, "jp morgan"],
];

/** Lower case, without the dots and apostrophes in names like "J.P. Morgan". */
export function normalise(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * The search's words. A short name joined by "&" or "and" ("M&G", "m and
 * g", "P & G") stays one phrase, so it finds M&G, not every listing with an
 * m, a g and an "and" somewhere in it.
 */
export function searchWords(query) {
  // "M&A" and "S&T" are one thing each, not the letters m and a.
  let text = normalise(String(query ?? "").replace(/\bm\s*&\s*a\b/gi, " mergers ").replace(/\bs\s*&\s*t\b/gi, " trading "));
  for (const [old, now] of OLD_NAMES) text = text.replace(old, now);
  // Held together with "_" until the words are split.
  text = text.replace(/\b([a-z]{1,2}) and ([a-z]{1,2})\b/g, (m, a, b) => (ALIASES[a] || ALIASES[b] ? m : `${a}_and_${b}`));
  const words = text
    .split(" ")
    .filter(Boolean)
    .map((w) => ALIASES[w] ?? w.replace(/_/g, " "));
  // A lone "and" ("sales and trading") adds nothing: listings write "&", "and" or a comma.
  const kept = words.filter((w) => w !== "and");
  return kept.length ? kept : words;
}

// The words each kind of listing is called by, so "spring week" finds every
// spring week (as the tab does), whatever its title says.
const KIND_WORDS = {
  "Spring week": "spring week spring weeks",
  "Insight day": "insight day insight days",
  "Insight programme": "insight programme insight programmes",
  "Summer internship": "summer internship internships",
  "Off-cycle internship": "off cycle internship internships",
  Internship: "internship internships",
  Placement: "placement placements placement year industrial placement",
  "Work experience": "work experience",
  Event: "event events",
};

export function statusMatches(status, filter) {
  if (filter === "all") return true;
  if (filter === "todo") return status === "not_started";
  if (filter === "active") return IN_PROGRESS.includes(status);
  if (filter === "finished") return FINISHED.includes(status);
  return status === filter;
}

/**
 * The listings with any that have closed since the morning's update marked
 * closed (`active: false`): many close the day before, and the update runs
 * once a day. Closed ones then show only if you're tracking them, under
 * "Closed". The same listing objects when nothing has changed.
 */
export function closeExpired(listings) {
  return listings.map((l) => (l.active && isOver(l) ? { ...l, active: false } : l));
}

/** Taking applications (0), no closing date confirmed (1), may be open now (2), opening later (3), or closed (4: shown only if you're tracking it). See openState in dates.js. */
export const openRank = (l) => openState(l);

export const SORTS = {
  // Default: open ones first, each group by its next date (closing soonest first), undated last.
  open: (a, b) => openRank(a) - openRank(b) || (nextDateOf(a) ?? "9999").localeCompare(nextDateOf(b) ?? "9999") || a.company.localeCompare(b.company),
  // Closed ones (shown only when you're tracking them) after everything still open.
  date: (a, b) => Number(!a.active) - Number(!b.active) || (dateOf(a) ?? "9999").localeCompare(dateOf(b) ?? "9999") || a.company.localeCompare(b.company),
  new: (a, b) => (b.firstSeen ?? "").localeCompare(a.firstSeen ?? "") || SORTS.date(a, b),
  firm: (a, b) => a.company.localeCompare(b.company, "en", { sensitivity: "base" }) || SORTS.date(a, b),
};

/** The listing with the soonest date still ahead (else the first one), for a firm's folded row. */
export function soonestOf(listings) {
  let best = null;
  for (const l of listings) {
    const next = nextDateOf(l);
    if (next && (!best || next < nextDateOf(best))) best = l;
  }
  return best ?? listings[0] ?? null;
}

/** How many listings name each city (Map<city, n>), most first. */
export function cityCounts(listings) {
  const counts = new Map();
  for (const l of listings) for (const c of citiesOf(l)) counts.set(c, (counts.get(c) ?? 0) + 1);
  return new Map([...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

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
  // A saved or linked "insight" view opens Spring weeks, where those now are.
  if (view.type === "insight") return "spring";
  if (view.type !== "auto" && TYPES.some((t) => t.id === view.type)) return view.type;
  if (view.q.trim()) return "all";
  const mine = (me?.types ?? DEFAULT_TYPES).map((id) => (id === "insight" ? "spring" : id));
  return TYPES.find((t) => t.tab !== false && mine.includes(t.id))?.id ?? "spring";
}

/** The kinds of listing someone is applying for (from their types), as the tabs group them. */
export function kindsFor(types = DEFAULT_TYPES) {
  return new Set(TYPES.filter((t) => t.kinds && types.includes(t.id)).flatMap((t) => t.kinds));
}

/** True when anything narrows the list beyond the defaults (your own tab, to do). */
export function filtersOn(v) {
  return !!(v.q.trim() || v.allCampuses || v.myCampus || v.firstYears || v.area || v.firm || v.group || v.city || v.early || v.opening || v.openNow || v.soon || v.fresh || v.status !== "todo");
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
    hay = normalise([l.company, l.title, KIND_WORDS[l.kind] ?? l.kind, l.details, l.via, tagWords(l.tags), firstYears].join(" "));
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
  let words = searchWords(view.q);
  const keep = (l) => {
    if (!l.active && statusOf(l.key) === "not_started") return false;
    if (type.kinds && !type.kinds.includes(l.kind)) return false;
    if (view.firstYears && firstYearsOf(l) !== "yes") return false;
    if (view.area && !l.tags?.includes(view.area)) return false;
    if (view.firm && !l.tags?.includes(view.firm)) return false;
    if (view.group && !l.tags?.includes(view.group)) return false;
    if (view.city && !citiesOf(l).includes(view.city)) return false;
    if (view.early && !isRolling(l)) return false;
    if (view.opening && !opensWithin(l, OPENING_DAYS)) return false;
    if (view.openNow && !isOpenNow(l)) return false;
    if (view.soon && !closesWithin(l, SOON_DAYS)) return false;
    if (view.fresh && !isNew(l, data.firstUpload)) return false;
    // Campus events: only at your university, unless you ask for them all.
    const uni = data.me?.university;
    if (!view.allCampuses && !campusAllowed(l, uni)) return false;
    if (view.myCampus && !(campusOf(l) && sameUniversity(campusOf(l), uni))) return false;
    if (!statusMatches(statusOf(l.key), view.status)) return false;
    if (words.length && !words.every(wordMatcher(haystack(l, data.progress[l.key]?.note ?? "")))) return false;
    return true;
  };
  let found = data.listings.filter(keep);
  // A typo ("londn", "goldmn"): the nearest words the listings use instead, said under the search.
  let respelt = null;
  if (!found.length && words.length) {
    const near = respell(words, data.listings);
    if (near) {
      words = near;
      found = data.listings.filter(keep);
      if (found.length) respelt = near.join(" ");
    }
  }
  if (respelt) found.respelt = respelt;
  const sort = SORTS[view.sort] ?? SORTS.date;
  if (!words.length) return found.sort(sort);
  // A search for a firm puts that firm first ("ey": EY before Keyrock and
  // BDO); sorted "Open first", within each of its groups, so they stay together.
  const rel = new Map(found.map((l) => [l, relevance(l, words)]));
  const byRel = (a, b) => rel.get(a) - rel.get(b);
  return found.sort(view.sort === "open" ? (a, b) => openRank(a) - openRank(b) || byRel(a, b) || sort(a, b) : (a, b) => byRel(a, b) || sort(a, b));
}

// Up to this long, a search word matches only the start of a word ("ey"
// finds EY, not Keyrock or "money"); longer ones match anywhere ("morgan"
// finds JPMorgan).
const SHORT_WORD = 3;

/** Whether a search word is in this normalised text. */
function wordMatcher(hay) {
  const spaced = ` ${hay}`;
  let squashed;
  return (w) => {
    if (w.length <= SHORT_WORD && !w.includes(" ")) return spaced.includes(` ${w}`);
    // "m and g": the whole name, or run together ("mandg"), never inside other words.
    if (w.includes(" and ") && w.length <= 9) return `${spaced} `.includes(` ${w} `) || `${spaced} `.includes(` ${w.replace(/ /g, "")} `);
    squashed ??= hay.replace(/ /g, "");
    return hay.includes(w) || squashed.includes(w.replace(/ /g, ""));
  };
}

// Every word the listings use, with how many use it, once per list.
const vocabularies = new WeakMap();
function vocabularyOf(listings) {
  let vocab = vocabularies.get(listings);
  if (!vocab) {
    vocab = new Map();
    for (const l of listings) for (const w of new Set(haystack(l).split(" "))) if (w.length >= 3 && !/\d/.test(w)) vocab.set(w, (vocab.get(w) ?? 0) + 1);
    vocabularies.set(listings, vocab);
  }
  return vocab;
}

/**
 * The search with each misspelt word (one no listing has) swapped for the
 * closest word that some do: one letter out for words up to 6 letters, two
 * for longer ones. Null when there's nothing close.
 */
export function respell(words, listings) {
  const vocab = vocabularyOf(listings);
  const known = (w) => w.includes(" ") || w.length <= SHORT_WORD || [...vocab.keys()].some((v) => v.includes(w));
  let changed = false;
  const out = words.map((w) => {
    if (known(w)) return w;
    const most = w.length <= 6 ? 1 : 2;
    let best = null;
    for (const [v, n] of vocab) {
      if (Math.abs(v.length - w.length) > most) continue;
      const d = distance(w, v, most);
      if (d <= most && (!best || d < best.d || (d === best.d && n > best.n))) best = { v, d, n };
    }
    if (!best) return w;
    changed = true;
    return best.v;
  });
  return changed ? out : null;
}

/** Edit distance (a swap of two letters counts as one), or more than `most` once it's clearly over. */
function distance(a, b, most) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
      least = Math.min(least, row[j]);
    }
    if (least > most) return most + 1;
    rows.push(row);
  }
  return rows[a.length][b.length];
}

/** 0: the search is the firm's name; 1: every word is in the firm's name; 2: found elsewhere. */
function relevance(l, words) {
  const firm = normalise(l.company ?? "");
  const query = words.join(" ");
  if (firm === query || firm.replace(/ /g, "") === query.replace(/ /g, "")) return 0;
  return words.every(wordMatcher(firm)) ? 1 : 2;
}
