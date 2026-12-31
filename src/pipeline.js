// Steps run on every source's listings together, before anything is reported:
// dropping closed programmes and marking the same programme listed twice.
import { companyKey, firmDisplayName, isForWomen, isSameProgramme, jobPosting, registerInterestTitle, tidyFirmName, titleWords } from "./filters.js";
import { isTrackrLink } from "./links.js";
import { daysUntil, singleDate, today } from "./dates.js";

/** What every source's listings get on arrival: a women's tag, "Register interest", and an event's date out of its details. */
export function tidyEntry(e) {
  const decoded = { ...e, company: firmName(decodeEntities(e.company), e.url), title: decodeEntities(e.title), details: decodeEntities(e.details) };
  return withDateFromDetails(withRegisterInterest({ ...decoded, details: withWomenTag(decoded) }));
}

// Careers sites some job sites name as the firm ("Candidate Experience Site",
// Oracle's default title), and whose they are.
const SITE_TITLE = /^(?:candidate experience(?: site)?|career site|careers site|careers)$/i;
const SITE_FIRMS = { "ecnf.fa.us2.oraclecloud.com": "Tradeweb", "hdhe.fa.em3.oraclecloud.com": "Sainsbury’s" };

/** The firm, where a site gave its careers site's title instead. */
export function firmName(company, url) {
  if (typeof company !== "string" || !SITE_TITLE.test(company.trim())) return company;
  try {
    return SITE_FIRMS[new URL(url).hostname] ?? company;
  } catch {
    return company;
  }
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘" };

/** "Data, Digital &amp; Technology" -> "Data, Digital & Technology": some sites send their titles still HTML-escaped (sometimes twice). */
export function decodeEntities(text) {
  if (typeof text !== "string" || !text.includes("&")) return text;
  let out = text;
  for (let i = 0; i < 3 && /&(#x?[0-9a-f]+|[a-z]+);/i.test(out); i++) {
    out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, name) => {
      if (name[0] === "#") {
        const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[name.toLowerCase()] ?? m;
    });
  }
  return out;
}

/** An event with its one date only in its details ("In person · 20 Oct 26"): the date moves to eventDate, so it sorts and reaches calendars. */
function withDateFromDetails(e) {
  if (e.eventDate || e.kind !== "Event" || !e.details) return e;
  const parts = e.details.split(" · ");
  const i = parts.findIndex((part) => singleDate(part));
  if (i < 0) return e;
  const eventDate = singleDate(parts[i]);
  return { ...e, eventDate, details: parts.filter((_, j) => j !== i).join(" · ") };
}

/**
 * "Register Your Interest - Spring into Deloitte" isn't open: it's shown
 * without the prefix and marked "Register interest", and counts as "Just
 * opened" once the site drops the prefix.
 */
function withRegisterInterest(e) {
  const title = registerInterestTitle(e.title);
  return title ? { ...e, title, opening: { register: true } } : e;
}

/** Programmes for women say so in their details, as The Trackr's eligibility tags do. */
function withWomenTag(e) {
  if (!isForWomen(e.title) || /\b(wom[ae]n|females?)\b/i.test(e.details ?? "")) return e.details;
  return ["Women", e.details].filter(Boolean).join(" · ");
}


/**
 * Listings taken down because the firm asked: they never come back, whichever
 * site lists them. Each names the firm (any of the spellings sites use) and
 * the programme, so another programme at the same firm still shows.
 */
export const REMOVED_ON_REQUEST = [
  // CG Asset Management (Nov 2026): The Trackr files it under Canaccord Genuity, and applications have closed.
  { company: /canaccord|\bcg\s*asset|\bcgam\b/i, title: /investment\s*insights?/i },
];

/** Drops every listing on REMOVED_ON_REQUEST. */
export function dropRemovedOnRequest(results, removed = REMOVED_ON_REQUEST) {
  const isRemoved = (e) => removed.some((r) => r.company.test(`${e.company} ${e.title}`) && r.title.test(e.title));
  for (const r of results) if (!r.error) r.entries = r.entries.filter((e) => !isRemoved(e));
}

/**
 * Takes `dropped` listings out of every source's results. A copy of one on
 * another site (marked as its duplicate) would otherwise vanish with it, so
 * the first copy left takes its place and any others become its copies.
 */
export function dropListings(results, dropped) {
  const gone = new Set(dropped);
  if (gone.size === 0) return;
  for (const r of results) if (!r.error) r.entries = r.entries.filter((e) => !gone.has(e));
  const replacements = new Map();
  for (const e of results.flatMap((r) => (r.error ? [] : r.entries))) {
    let original = e.duplicateOf;
    while (original && gone.has(original) && original.duplicateOf) original = original.duplicateOf;
    if (!original || !gone.has(original)) {
      if (original !== e.duplicateOf) e.duplicateOf = original;
      continue;
    }
    const replacement = replacements.get(original);
    if (replacement) {
      e.duplicateOf = replacement;
    } else {
      replacements.set(original, e);
      e.duplicate = false;
      delete e.duplicateOf;
    }
  }
}

/**
 * The ids of the sources read in full this run: no error, and no part of
 * them left unread (`partial`). Only these sources' missing listings may be
 * retired on the website; a source read only in part keeps its listings.
 */
export function fullyLoaded(results) {
  return results.filter((r) => !r.error && !r.partial?.length).map((r) => r.source.id);
}

/**
 * The sources read except for some named parts (a firm's board that didn't
 * answer): { sourceId: [prefixes of the keys that weren't checked] }. Their
 * other missing listings may be retired too, so one careers page having a bad
 * day doesn't keep every other firm's closed listings up. A source unread as
 * a whole ("trackr:") isn't here.
 */
export function partlyLoaded(results) {
  const partly = results.filter((r) => !r.error && r.partial?.length && !r.partial.includes(`${r.source.id}:`));
  return Object.fromEntries(partly.map((r) => [r.source.id, r.partial]));
}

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

/** Leaves out internships only for people doing a master's or PhD, by their own advert (forPostgraduatesOnly in filters.js). */
export function dropForPostgraduates(results) {
  const dropped = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => e.postgrad)));
  dropListings(results, dropped);
  return dropped;
}

/**
 * Leaves out programmes for pupils still at school ("aimed at students in
 * year 13"): the site is for university students. Only when the advert says
 * so and has nothing for university students (`years.pupils`, from
 * year-rules.js); a hand check of who it's for wins, as it replaces `years`.
 * Another site's copy goes too when it says nothing itself about who it's for
 * (The Trackr's row for it): the same page, or the same title at the same
 * firm, by the strict match dropClosed uses. Returns what was dropped.
 */
export function dropForPupils(results) {
  const all = results.flatMap((r) => (r.error ? [] : r.entries));
  const forPupils = all.filter((e) => e.years?.pupils);
  if (forPupils.length === 0) return [];
  const samePage = (e, p) => page(e.url) === page(p.url) && jobPage(e.url);
  const isCopy = (e) => typeof e.years?.first !== "boolean" && forPupils.some((p) => samePage(e, p) || isSameProgramme(e, p, { strict: true }));
  const dropped = all.filter((e) => e.years?.pupils || isCopy(e));
  dropListings(results, dropped);
  return dropped;
}

/**
 * The recruiting round students are applying for now: from September,
 * next year's (in December 2026 that's the 2027 round).
 */
export function currentRound(now = new Date()) {
  return now.getUTCMonth() >= 8 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/**
 * True when a title names only years before the current round: "London
 * Open House 2026", "2026 STEM into Spring", "Summer Academy 2026/6" or
 * "Private Credit Intern - December 2026", in December 2026. An academic
 * year counts by its later year ("Placement 2026/27" is the 2027 round).
 */
export function namesPastRound(title, now = new Date()) {
  const years = [];
  for (const m of String(title ?? "").matchAll(/\b20(\d\d)(?:\s*[/–-]\s*(?:20)?(\d\d)\b)?/g)) {
    years.push(2000 + Number(m[1]));
    if (m[2] && Number(m[2]) === Number(m[1]) + 1) years.push(2000 + Number(m[2]));
  }
  return years.length > 0 && Math.max(...years) < currentRound(now);
}

/**
 * Drops listings named for a round that's over (see namesPastRound), unless
 * they have a closing or event date still ahead. The Trackr keeps some under
 * last year's name all season. Returns what was dropped.
 */
export function dropPastRounds(results, now = new Date()) {
  const day = today(now);
  const dropped = [];
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => {
      const ahead = [e.deadline, e.eventDate].some((d) => d && d >= day);
      if (ahead || !namesPastRound(e.title, now)) return true;
      dropped.push(e);
      return false;
    });
  }
  return dropped;
}

/**
 * The same programme under a different title, given away by the other
 * listing's link: Higherin's "Global Advisory Spring Insight Programme" is
 * The Trackr's "2027 Spring Insight Programme" at
 * .../994-2027-UK-Global-Advisory-Spring-Insight-Programme, and The
 * Trackr's own "Future Leaders Program" (not open yet) is its open "Spring
 * Insight Programme" at .../2027-EMEA-Future-Leaders-Spring-Insight-Programme.
 * A listing is a copy of another at the same firm when the other's title
 * plus link cover all its words, and the link is what makes them match (a
 * generic "Spring Insight Programme" is never a copy of "Technology Spring
 * Insight Programme" on titles alone). Also the same job page listed twice.
 * The copy kept is the earlier source's, or the one with a date.
 */
function dropCopiesNamedInLinks(results) {
  const kept = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  const yearsOf = (t) => (t.match(/\b20\d\d\b/g) ?? []).join(",");
  const firmWords = (e) => new Set(companyKey(e.company).split(" "));
  const words = (e) => new Set([...titleWords(e.title)].filter((w) => !firmWords(e).has(w)));
  const linkWords = (e) => titleWords(decodeURIComponent(page(e.url).replace(/^https?:\/\/[^/]+/, "")).replace(/[-_/]+/g, " "));
  // A job's own page (it has an id or a slug of several words), not a careers home page.
  const jobPage = (e) => /\d{3,}|[a-z]+-[a-z]+-[a-z]+/i.test(page(e.url).replace(/^https?:\/\/[^/]+/, ""));
  const covers = (y, x) => {
    if (companyKey(x.company) !== companyKey(y.company) || !jobPage(y)) return false;
    const yx = yearsOf(x.title);
    const yy = yearsOf(y.title);
    if (yx && yy && yx !== yy) return false;
    const wx = words(x);
    const byTitle = words(y);
    if (wx.size === 0 || [...wx].every((w) => byTitle.has(w))) return false;
    const byLink = linkWords(y);
    return [...wx].every((w) => byTitle.has(w) || byLink.has(w));
  };
  const hasDate = (e) => !!(e.deadline || e.eventDate);
  for (const x of kept) {
    if (x.duplicate) continue;
    const y = kept.find((y) => {
      if (y === x || y.duplicate || companyKey(y.company) !== companyKey(x.company)) return false;
      if (page(y.url) === page(x.url) && jobPage(y) && /\d{3,}/.test(page(y.url))) return kept.indexOf(y) < kept.indexOf(x);
      if (!covers(y, x)) return false;
      // Both cover each other: keep the dated one, else the earlier source's.
      if (covers(x, y)) return hasDate(y) !== hasDate(x) ? hasDate(y) : kept.indexOf(y) < kept.indexOf(x);
      return true;
    });
    if (y) {
      x.duplicateOf = y;
      x.duplicate = true;
    }
  }
}

// Words every programme name shares, so they don't tell two programmes apart.
const GENERIC = new Set(["spring", "insight", "programme", "week", "scheme", "day", "event", "series", "experience", "into", "intern", "internship", "summer", "uk", "london", "emea", "europe"]);

/**
 * A "not open yet" placeholder (a link to a careers page, no date) gives way
 * to a live listing at the same firm for the same programme: the same kind
 * and years, the placeholder's own words all in the live one's title or
 * link, and nothing in the live one's title that the placeholder lacks.
 * The Trackr's "2027 Future Leaders Program" (not open) is its "2027 Spring
 * Insight Programme" at .../2027-EMEA-Future-Leaders-Spring-Insight-Programme.
 */
function dropPlaceholders(results) {
  const kept = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  const yearsOf = (t) => (t.match(/\b20\d\d\b/g) ?? []).join(",");
  const firm = (e) => new Set(companyKey(e.company).split(" "));
  const own = (words, e) => new Set([...words].filter((w) => !GENERIC.has(w) && !firm(e).has(w)));
  const linkWords = (e) => titleWords(decodeURIComponent(page(e.url).replace(/^https?:\/\/[^/]+/, "")).replace(/[-_/]+/g, " "));
  const live = (e) => !e.opening && (e.deadline || /\d{3,}|[a-z]+-[a-z]+-[a-z]+/i.test(page(e.url).replace(/^https?:\/\/[^/]+/, "")));
  for (const x of kept) {
    if (!x.opening || x.duplicate) continue;
    const mine = own(titleWords(x.title), x);
    const y = kept.find((y) => {
      if (y === x || y.duplicate || !live(y) || companyKey(y.company) !== companyKey(x.company)) return false;
      if (y.kind !== x.kind || yearsOf(y.title) !== yearsOf(x.title)) return false;
      const theirs = own(titleWords(y.title), y);
      const seen = new Set([...titleWords(y.title), ...linkWords(y)]);
      return [...mine].every((w) => seen.has(w)) && [...theirs].every((w) => mine.has(w));
    });
    if (y) {
      x.duplicateOf = y;
      x.duplicate = true;
    }
  }
}

/**
 * One listing for a whole programme next to its streams' own listings:
 * PwC's "Women in Business Programme 2027" beside "Women in Business
 * Programme 2027 - Tax Services", "... - Actuarial Services" and so on, or
 * The Trackr's "Women in Business" (a search page) beside them. With two or
 * more streams listed at the same firm, the umbrella is a copy of the first.
 * One stream is enough when the umbrella only points at the firm's careers
 * search (no date, not a job's own page) and another site lists the stream:
 * The Trackr's "Discover EY – Black Heritage in Business – 2027" (EY's
 * search page, rolling) is Higherin's "Discover EY – Black Heritage in
 * Business (Assurance) – April 2027 intake", which has the closing date.
 * The same site listing both is left alone: it lists them as two programmes
 * (Visa's "Spring Insight Day" and "Spring Insight Day - Technology").
 */
function dropUmbrellas(results) {
  const kept = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  // Without years or "programme", and without the dash a year leaves at the end ("Discover EY – ... – 2027").
  const bare = (t) =>
    String(t ?? "")
      .replace(/\b20\d\d(?:\s*[/–-]\s*(?:20)?\d\d\b)?/g, " ")
      .replace(/\b(programmes?|programs?|schemes?)\b/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/[\s\-–—:|]+$/, "")
      .trim()
      .toLowerCase();
  const yearsOf = (t) => (String(t ?? "").match(/\b20\d\d\b/g) ?? []).join(",");
  const sourceOf = (e) => String(e.key).split(":")[0];
  const pointer = (e) => !e.deadline && !e.eventDate && !jobPage(e.url);
  const byFirm = new Map();
  for (const e of kept) {
    const key = companyKey(e.company);
    if (!byFirm.has(key)) byFirm.set(key, []);
    byFirm.get(key).push(e);
  }
  for (const group of byFirm.values()) {
    if (group.length < 2) continue;
    for (const x of group) {
      if (x.duplicate) continue;
      const head = bare(x.title);
      if (head.split(" ").length < 2) continue;
      const streams = group.filter((y) => y !== x && !y.duplicate && bare(y.title).startsWith(`${head} `) && /^\s*[-–:|(]/.test(bare(y.title).slice(head.length)));
      const [only] = streams;
      const oneElsewhere =
        streams.length === 1 && pointer(x) && sourceOf(only) !== sourceOf(x) && only.kind === x.kind && (!yearsOf(x.title) || yearsOf(x.title) === yearsOf(only.title));
      if (streams.length < 2 && !oneElsewhere) continue;
      x.duplicateOf = streams[0];
      x.duplicate = true;
    }
  }
}

/** Whether a link is a job's own page (it has an id or a slug of several words), not a careers home or search page. */
function jobPage(url) {
  return /\d{3,}|[a-z]+-[a-z]+-[a-z]+/i.test(page(url).replace(/^https?:\/\/[^/]+/, ""));
}

/**
 * The firm's own closing date wins: where a listing kept from an aggregator
 * has a copy read from the firm's own careers board (`direct`) with a
 * different date, or the kept one has none, it takes the firm's.
 */
function preferFirmDates(results) {
  for (const r of results) {
    if (r.error) continue;
    for (const e of r.entries) {
      if (!e.duplicate || !e.direct || !e.deadline) continue;
      let root = e.duplicateOf;
      for (let hops = 0; root?.duplicateOf && hops < 10; hops++) root = root.duplicateOf;
      if (!root || root.direct || root.deadline === e.deadline) continue;
      root.deadline = e.deadline;
    }
  }
}

/** The same firm and the same title, give or take punctuation ("Student-ESG" / "Student–ESG"). */
function sameTitle(a, b) {
  if (companyKey(a.company) !== companyKey(b.company)) return false;
  const wa = titleWords(a.title);
  const wb = titleWords(b.title);
  return wa.size > 0 && wa.size === wb.size && [...wa].every((w) => wb.has(w));
}

/**
 * The firm's own board has `e`, and beside it a job with exactly `s`'s title:
 * so `s` is that other job, and `e` isn't a copy of it, however alike the
 * titles. (Cambridge Consultants' board has "Software Engineering Internship"
 * and "Software Engineering Internship - Healthcare"; The Trackr has the first.)
 */
function firmListsBoth(e, s, board) {
  return !!e.direct && !sameTitle(e, s) && board.some((other) => other !== e && other.direct && sameTitle(other, s));
}

// Where a listing is, as the sites write it first in its details ("Watford", "Belfast City · Posted 16 Dec").
const placeOf = (e) => (e.details ?? "").split(" · ")[0].trim().toLowerCase();
/** The same office: both name the same place, or the title says it's in several. */
function samePlace(a, b) {
  if (/multiple locations/i.test(a.title ?? "")) return true;
  return !!placeOf(a) && placeOf(a) === placeOf(b);
}

/** A link without its query, fragment or trailing slash, for comparing pages. */
function page(url) {
  return (url ?? "").split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
}

export function dropCrossSourceDuplicates(results) {
  // Before copies are paired up, so a pupils' programme can't stay on under another site's row.
  const forPupils = dropForPupils(results);
  if (forPupils.length > 0) console.log(`Dropped ${forPupils.length} listing${forPupils.length === 1 ? "" : "s"} for school pupils: ${forPupils.map((e) => `${e.company} (${e.title})`).join(", ")}.`);
  const postgrads = dropForPostgraduates(results);
  if (postgrads.length > 0) console.log(`Dropped ${postgrads.length} listing${postgrads.length === 1 ? "" : "s"} only for master's or PhD students: ${postgrads.map((e) => `${e.company} (${e.title})`).join(", ")}.`);
  const seen = [];
  for (const r of results) {
    if (r.error) continue;
    const here = [];
    for (const e of r.entries) {
      // Another site's copy, or the same site listing it twice (same page,
      // same closing date: "Spring Insight Event" and "... - EMEA"; or the
      // very same title and closing date on two pages: TargetJobs' two
      // "Placement Student-ESG ... Regulatory Compliance" at KPIT).
      // The same job on a firm's job board is the same listing, however a site spells the firm.
      const job = jobPosting(e.url);
      e.duplicateOf =
        (job && [...seen, ...here].find((s) => jobPosting(s.url) === job)) ??
        // Its very own title first, before one that's only like it.
        seen.find((s) => sameTitle(e, s) && isSameProgramme(e, s)) ??
        seen.find((s) => isSameProgramme(e, s) && !firmListsBoth(e, s, r.entries)) ??
        here.find((s) => page(s.url) === page(e.url) && s.deadline === e.deadline && isSameProgramme(e, s, { strict: true })) ??
        here.find((s) => !!e.deadline && s.deadline === e.deadline && (s.eventDate ?? null) === (e.eventDate ?? null) && s.kind === e.kind && sameTitle(s, e)) ??
        // Reposted with no dates (TargetJobs' two TJX "Risk & Compliance Placement Programme"
        // in Watford): one listing only when it's clearly the same office, as both name the
        // same place, or the title says it's in several.
        here.find((s) => !e.deadline && !s.deadline && !e.eventDate && !s.eventDate && s.kind === e.kind && sameTitle(s, e) && samePlace(s, e));
      e.duplicate = !!e.duplicateOf;
      if (!e.duplicate) here.push(e);
    }
    seen.push(...here);
  }
  dropCopiesNamedInLinks(results);
  dropPlaceholders(results);
  dropUmbrellas(results);
  preferFirmDates(results);
  noteCopies(results);
  // One spelling per firm: other sites' names follow the first source's
  // ("Rothschild & Co" -> "Rothschild & Co.", "BDO" -> "BDO Global").
  const names = new Map();
  for (const r of results) {
    if (r.error) continue;
    for (const e of r.entries) {
      const key = companyKey(e.company);
      // A firm whose name sites spell several ways has one name (src/filters.js FIRM_NAMES).
      const canonical = firmDisplayName(key);
      if (canonical) {
        e.company = canonical;
        continue;
      }
      e.company = tidyFirmName(e.company);
      // Exactly the same name, or one with a generic extra word ("BDO" / "BDO Global"),
      // not a different business ("EY" / "EY Parthenon").
      const generic = (longer, shorter) => longer.startsWith(`${shorter} `) && /^(global|group|international|uk|europe|emea)$/.test(longer.slice(shorter.length + 1));
      const known = names.get(key) ?? [...names.entries()].find(([k]) => generic(k, key) || generic(key, k))?.[1];
      if (known) e.company = known;
      else names.set(key, e.company);
    }
  }
}

/**
 * Each listing kept gets `alsoOn`: the other sites listing the same
 * programme, as [{ source, url }] (source ids, one each, not its own), so
 * the site shows one row saying "Also on TargetJobs" instead of two.
 */
export function noteCopies(results) {
  const sourceOf = (e) => String(e.key).split(":")[0];
  for (const r of results) {
    if (r.error) continue;
    for (const e of r.entries) {
      if (!e.duplicateOf) continue;
      let root = e.duplicateOf;
      for (let hops = 0; root.duplicateOf && hops < 10; hops++) root = root.duplicateOf;
      if (sourceOf(e) === sourceOf(root)) continue;
      root.alsoOn ??= [];
      if (!root.alsoOn.some((c) => c.source === sourceOf(e))) root.alsoOn.push({ source: sourceOf(e), url: e.url });
    }
  }
}

/**
 * A programme already on the site through another site's copy, which this
 * listing now stands in for (a firm's own board read for the first time):
 * people have seen it, so it's added quietly, not announced as new. Not one
 * whose copy wasn't open yet (`wasNotOpen`). Returns how many.
 */
export function quietTakeovers(results, { previous, wasNotOpen = new Set() }) {
  const taken = new Set();
  for (const e of previous ? results.flatMap((r) => (r.error ? [] : r.entries)) : []) {
    if (!e.duplicateOf || !previous.has(e.key) || wasNotOpen.has(e.key)) continue;
    let root = e.duplicateOf;
    for (let hops = 0; root.duplicateOf && hops < 10; hops++) root = root.duplicateOf;
    if (previous.has(root.key)) continue;
    root.quietly = true;
    taken.add(root);
  }
  return taken.size;
}

// A date further off than this is nobody's reason to hurry (days).
const SOON_ENOUGH = 60;
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/**
 * Sites don't always agree on a closing date (PwC's Women in Business, 24 Dec
 * 2026: 15 January on one, 31 December on another). The date a listing has
 * stays, but where another site's copy gives an earlier one, or the only one,
 * the listing says so, and a student can play it safe. Not where the firm has
 * settled it: a date (or "rolling") read on its own page, or from its own job
 * board. A copy counts when it's about this programme: every word of its
 * title is in the listing's ("Summer Internship" covers "Summer Internship -
 * Consulting", never the other way round). Returns [{ entry, date }].
 */
export function noteOtherDates(results, now = new Date()) {
  const all = results.flatMap((r) => (r.error ? [] : r.entries));
  const listed = new Set(all.filter((e) => !e.duplicate));
  const earliest = new Map();
  for (const e of all) {
    if (!e.duplicateOf || !e.deadline || daysUntil(e.deadline, now) < 0 || daysUntil(e.deadline, now) > SOON_ENOUGH) continue;
    let root = e.duplicateOf;
    for (let hops = 0; root.duplicateOf && hops < 10; hops++) root = root.duplicateOf;
    // Dropped since: a dead link, or found closed by hand.
    if (!listed.has(root)) continue;
    if (root.opening || root.verified?.by === "firm" || (root.direct && root.deadline)) continue;
    if (root.deadline && root.deadline <= e.deadline) continue;
    const own = titleWords(`${root.title} ${root.details ?? ""}`);
    if (![...titleWords(e.title)].every((w) => own.has(w))) continue;
    if (!earliest.has(root) || e.deadline < earliest.get(root)) earliest.set(root, e.deadline);
  }
  const noted = [];
  for (const [entry, date] of earliest) {
    // A person has written it in already.
    if (/Another job site gives/.test(entry.details ?? "")) continue;
    entry.details = [entry.details, `Another job site gives ${DAY_MONTH.format(new Date(`${date}T00:00:00Z`))}, so apply by then if you can`].filter(Boolean).join(" · ");
    noted.push({ entry, date });
  }
  return noted;
}

/**
 * The morning's checks on everything about to go live, after every other
 * step. What's safe to fix is fixed here: a closing date (or, with none, an
 * event date) already past is dropped, and HTML codes left in a name or
 * title ("&amp;") are decoded. What needs a person is returned as warnings
 * for the owner's email: a firm under more than one name, the same job
 * listed twice, and a name that is a job title. Returns { fixed, warnings }.
 */
export function checkListings(results, now = new Date()) {
  const day = today(now);
  const fixed = { past: [], decoded: [], trackrLinks: [] };
  const warnings = [];
  const listed = () => results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => {
      const last = e.deadline ?? e.eventDate;
      if (!e.duplicate && last && last < day) {
        fixed.past.push(e);
        return false;
      }
      return true;
    });
    // Never a link to The Trackr's own pages: another site's copy, if there is one, else left out.
    r.entries = r.entries.filter((e) => {
      if (e.alsoOn) e.alsoOn = e.alsoOn.filter((c) => !isTrackrLink(c.url));
      if (!isTrackrLink(e.url)) return true;
      const other = e.alsoOn?.[0];
      if (other) {
        e.url = other.url;
        return true;
      }
      if (!e.duplicate) fixed.trackrLinks.push(e);
      return false;
    });
    for (const e of r.entries) {
      for (const field of ["company", "title", "details"]) {
        const clean = decodeEntities(e[field]);
        if (clean !== e[field]) {
          e[field] = clean;
          fixed.decoded.push(e);
        }
      }
    }
  }
  const examples = (list, show) => list.slice(0, 5).map(show).join("; ") + (list.length > 5 ? `; and ${list.length - 5} more` : "");
  const label = (e) => `${e.company}: ${e.title}`;
  if (fixed.past.length) warnings.push(`Check: ${fixed.past.length} listing${fixed.past.length === 1 ? "" : "s"} still up past ${fixed.past.length === 1 ? "its" : "their"} date, left out (${examples(fixed.past, label)}).`);
  if (fixed.trackrLinks.length) warnings.push(`Check: ${fixed.trackrLinks.length} listing${fixed.trackrLinks.length === 1 ? "" : "s"} only linked to The Trackr's own site, left out (${examples(fixed.trackrLinks, label)}). Add the firm's page in src/hand-checked.js to list ${fixed.trackrLinks.length === 1 ? "it" : "them"}.`);
  if (fixed.decoded.length) warnings.push(`Check: ${fixed.decoded.length} name${fixed.decoded.length === 1 ? "" : "s"} or title${fixed.decoded.length === 1 ? "" : "s"} had HTML codes like "&amp;", decoded (${examples([...new Set(fixed.decoded)], label)}).`);

  const live = listed();
  // One firm, several names: the same firm by companyKey (and src/filters.js's SAME_FIRM), spelled differently.
  const names = new Map();
  for (const e of live) {
    const key = companyKey(e.company);
    if (!key) continue;
    if (!names.has(key)) names.set(key, new Map());
    names.get(key).set(e.company, (names.get(key).get(e.company) ?? 0) + 1);
  }
  const split = [...names.values()].filter((m) => m.size > 1);
  if (split.length) warnings.push(`Check: ${split.length} firm${split.length === 1 ? " is" : "s are"} listed under more than one name (${examples(split, (m) => [...m].map(([n, c]) => `"${n}" (${c})`).join(" / "))}). Add the spellings to SAME_FIRM in src/filters.js.`);

  // Likely duplicates the de-duplication didn't catch: the same job's page, or near-identical titles with the same date.
  const pairs = [];
  const byFirm = new Map();
  for (const e of live) {
    const key = companyKey(e.company);
    if (!byFirm.has(key)) byFirm.set(key, []);
    byFirm.get(key).push(e);
  }
  for (const group of byFirm.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i], group[j]];
        const job = jobPosting(a.url);
        const sameJob = !!job && job === jobPosting(b.url);
        const sameDates = (a.deadline ?? null) === (b.deadline ?? null) && (a.eventDate ?? null) === (b.eventDate ?? null);
        if (sameJob || (a.kind === b.kind && sameDates && isSameProgramme(a, b, { strict: true }))) pairs.push([a, b]);
      }
    }
  }
  if (pairs.length) warnings.push(`Check: ${pairs.length} likely duplicate${pairs.length === 1 ? "" : "s"} still listed twice (${examples(pairs, ([a, b]) => `${label(a)} [${a.key}] and [${b.key}]`)}).`);

  // A job title where the firm's name should be ("Seasonal/Off Cycle Internship"): no firm page, and it hides a duplicate.
  const noFirm = live.filter((e) => /\b(internships?|analysts?|placements?|programmes?|graduates?|off-cycle|seasonal)\b/i.test(e.company ?? ""));
  if (noFirm.length) warnings.push(`Check: ${noFirm.length} listing${noFirm.length === 1 ? " has" : "s have"} a job title as the firm's name (${examples(noFirm, label)}).`);
  return { fixed, warnings };
}

/**
 * How each source fared today, for the owner's Stats tab: loaded ("ok"),
 * partly (a firm's board or a feed couldn't be read), "empty" (answered with
 * nothing, so most likely changed) or "failed", with what it said.
 */
export function runHealth(results, empty = []) {
  return results.map((r) => ({
    name: r.source.name,
    status: r.error ? "failed" : empty.includes(r) ? "empty" : r.partial?.length && (r.warnings?.length || r.partial.includes(`${r.source.id}:`)) ? "partial" : "ok",
    listed: r.error ? null : r.entries.filter((e) => !e.duplicate).length,
    note: r.error ? r.error.message : (r.warnings ?? []).map(String)[0] ?? r.note ?? null,
  }));
}
