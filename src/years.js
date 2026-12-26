// Whether first years can apply to an internship or placement. Spring
// weeks, insight days, work experience and events are on the list because
// they're for first years; internships and placements are mostly for
// penultimate-year students, but some take any year. Each listing's own
// words decide: its title, The Trackr's eligibility and notes, Higherin's
// "relevant for", the description a job site sends, or, for listings
// without one, the listing's own page (read once and remembered in
// data/state.json, see readYearsFromPages).
//
// A listing ends up with
//   firstYears: "yes" | "no" | "unclear"
//   firstYearsWhy: one sentence saying how we know, for the card to show.

import { fetchJson, fetchText, mapWithConcurrency } from "./http.js";
import { today as londonToday } from "./dates.js";
import { isSmartRecruitersJob, jobAdvert } from "./smartrecruiters.js";
import { readYears } from "./year-rules.js";

// The rules themselves live in year-rules.js; read them from here as before.
export { readYears };

/** Higherin's "relevant for" ("1st-year and 2nd-year"), which the employer fills in: { first, says } or null. */
export function fromRelevantFor(relevantFor) {
  if (!relevantFor) return null;
  return { first: /1st-year/i.test(relevantFor), says: `For ${relevantFor.replace(/-year/g, "")} years`, from: "higherin" };
}

// ------------------------------------------------------------ the decision

const WIDE_KINDS = new Set(["Summer internship", "Off-cycle internship", "Placement", "Vacation scheme"]);
/** Internships and placements: the kinds where first years being able to apply isn't the usual thing. */
export const isWide = (e) => WIDE_KINDS.has(e.kind);
const PLACEMENT_WHY = "Placement years are taken after second year, so first years apply for them next year.";
const FROM = {
  listing: "The listing says",
  page: "The listing says",
  trackr: "The Trackr’s note says",
};

// What the hand checks of 5 December wrote for "first years can apply" when
// they didn't copy out the advert's own sentence (src/hand-checked-dec.js):
// a note of ours, so never shown in quote marks as the firm's words.
const OUR_NOTES = new Set(["open to first-year students"]);

/**
 * How we know, for a listing checked by hand (src/hand-checked.js): the
 * advert's own words in quote marks, if the check has them. `on`: the day it
 * was checked (YYYY-MM-DD), said only when the check gives it.
 */
function handWhy({ first, quote, on }) {
  const when = on ? `, ${new Date(`${on}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })}` : "";
  if (quote && !OUR_NOTES.has(quote)) return `The firm’s advert says (checked by hand${when}): “${quote}”`;
  return `Checked by hand on the firm’s advert${when}: first years ${first ? "can" : "can’t"} apply.`;
}

/** One sentence saying how we know, from what was found. */
function whyOf(found, e) {
  if (found.from === "higherin") return `Higherin, where the firm lists it: “${found.says}”.`;
  if (found.from === "title") return `Its title says “${e.title}”.`;
  if (found.from === "hand") return handWhy(found);
  return `${FROM[found.from] ?? FROM.listing}: “${found.quote}”`;
}

/**
 * { firstYears, firstYearsWhy } for a listing, from what was found
 * (`e.years`, set by its source, by another site's copy, by reading its
 * page or by hand) and its title; a hand check wins over the title. Everything
 * that isn't an internship or placement is for first years unless what was
 * found says it isn't ("2027 and 2028 grads only" on a spring week). A placement year is never for first years: it's taken
 * after second year, whatever the listing's page says (pages that "welcome
 * all years" mean all years can apply, in time).
 */
export function firstYearsOf(e, now = new Date()) {
  if (!isWide(e)) {
    // A spring week that says it's for second years (G-Research's "must graduate in 2028").
    if (e.years?.first === false) return { firstYears: "no", firstYearsWhy: whyOf(e.years, e) };
    return { firstYears: "yes", firstYearsWhy: null };
  }
  if (e.kind === "Placement") return { firstYears: "no", firstYearsWhy: PLACEMENT_WHY };
  // Checked by hand on the firm's own advert (src/hand-checked.js): that wins.
  const fromTitle = e.years?.from === "hand" ? null : readYears(e.title, now);
  const found = fromTitle ? { ...fromTitle, from: "title" } : e.years;
  if (found && typeof found.first === "boolean") {
    return { firstYears: found.first ? "yes" : "no", firstYearsWhy: whyOf(found, e) };
  }
  if (e.kind === "Vacation scheme") {
    return {
      firstYears: "unclear",
      firstYearsWhy: "The listing doesn’t say which years can apply. Most vacation schemes are for penultimate-year law students and final-year students of other subjects, so check with the firm.",
    };
  }
  return {
    firstYears: "unclear",
    firstYearsWhy: "The listing doesn’t say which years can apply. Most summer and off-cycle internships are for penultimate-year students, so check with the firm.",
  };
}

/**
 * Before the decision: a listing shown under another site's copy gives that
 * copy what it said, when the copy says nothing itself (The Trackr's
 * listing of a programme a firm's own board describes).
 */
export function shareYears(entries) {
  for (const e of entries) {
    const s = e.duplicateOf;
    if (s && typeof s.years?.first !== "boolean" && typeof e.years?.first === "boolean") s.years = e.years;
  }
}

/**
 * The internships and placements first years can apply to, by key, with
 * the day each was first found to (YYYY-MM-DD): `known` is the last run's.
 * First years' emails announce the ones found today (or this week, in a
 * weekly roundup) that were already listed (src/personal.js), since most
 * are only found to take first years once their page has been read.
 */
export function firstYearsSince(entries, known = {}, day) {
  const since = {};
  for (const e of entries) {
    if (e.duplicate || !e.firstYearsWhy || e.firstYears !== "yes") continue;
    since[e.key] = Object.hasOwn(known, e.key) ? known[e.key] : day;
  }
  return since;
}

// ------------------------------------------------------------ the pages

// Pages read each run at most, and how long an answer is kept.
export const PAGES_PER_RUN = 150;
const RECHECK_DAYS = 30;
// Which version of the rules above an answer was read with. When the rules
// change (2: December 2026, a master's first year, "not" after a list of
// years, sentences about events, four-year degrees; 3: later that month,
// "open to all undergraduates, no matter the subject", master's and doctorate
// students, more ways of giving a graduation date), older answers are read
// again from their page, and judged again from their quote meanwhile.
export const YEARS_RULES = 3;

/**
 * The internships and placements that no site described (The Trackr's,
 * mostly): each one's own page is read for who can apply, once, and the
 * answer kept in `memory` (data/state.json's `years`, by listing key: {
 * at, first, quote }). A page that said nothing is read again after 30
 * days; at most PAGES_PER_RUN pages a run, newest listings first, so the
 * first runs catch up over a few days. Best effort: a page that won't load
 * is tried another day. Returns the memory to save (current listings only).
 */
export async function readYearsFromPages(entries, memory = {}, { pageOf = listingText, now = new Date(), limit = PAGES_PER_RUN } = {}) {
  const today = londonToday(now);
  const kept = {};
  const due = [];
  for (const e of entries) {
    if (e.duplicate || !WIDE_KINDS.has(e.kind) || typeof e.years?.first === "boolean") continue;
    let known = memory[e.key];
    if (known && known.v !== YEARS_RULES && typeof known.first === "boolean") {
      // Read with older rules: judged again from what it quoted, and its page read again (below).
      // A quote cut short ("…") can't be judged on its own: unclear until the page is read.
      const again = known.quote && !known.quote.endsWith("…") ? readYears(known.quote, now, "page") : null;
      known = { at: known.at, first: again ? again.first : null, quote: again?.quote ?? known.quote, stale: true };
    }
    if (known) kept[e.key] = known.stale ? { at: known.at, first: known.first, quote: known.quote } : known;
    if (typeof known?.first === "boolean") e.years = { first: known.first, quote: known.quote, from: "page" };
    if (typeof known?.first === "boolean" && !known.stale) continue;
    // Already read (a source's description) and nothing said, or no page of its own.
    if (e.described || !readablePage(e.url)) continue;
    if (known && !known.stale && daysBetween(known.at, today) < RECHECK_DAYS) continue;
    due.push(e);
  }
  await mapWithConcurrency(due.slice(0, limit), 4, async (e) => {
    let text;
    try {
      text = await pageOf(e.url);
    } catch {
      return; // tried again next run
    }
    const found = readYears(text, now, "page");
    kept[e.key] = found ? { at: today, first: found.first, quote: found.quote, v: YEARS_RULES } : { at: today, first: null, v: YEARS_RULES };
    // The page says nothing now: an answer judged from an old quote doesn't stand either.
    if (found) e.years = found;
    else if (e.years?.from === "page") delete e.years;
  });
  return kept;
}

const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** A job's own page (not a careers home page or search results), on the web. */
function readablePage(url) {
  if (!/^https:\/\//i.test(url ?? "")) return false;
  const path = url.replace(/^https:\/\/[^/]+/, "");
  if (/[?&](keyword|keywords|q|query|search|searchText)=/i.test(url)) return false;
  return /\d{4,}|[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i.test(path) || /[?&][a-z]*id=\d{3,}/i.test(url);
}

/**
 * The words of a listing's page: from its job board's own API where there
 * is one (Workday, Oracle, Greenhouse, Lever, SmartRecruiters), else the
 * page's JobPosting data or, failing that, its text.
 */
export async function listingText(url) {
  const u = new URL(url);
  const parts = u.pathname.split("/").filter(Boolean);
  const workday = /^([^.]+)\.wd\d+\.myworkdayjobs\.com$/i.exec(u.hostname);
  if (workday) {
    const at = parts.findIndex((p) => p === "job" || p === "details");
    const site = parts[at - 1];
    if (at > 0 && site) {
      const info = (await fetchJson(`${u.origin}/wday/cxs/${workday[1]}/${site}/${parts.slice(at).join("/")}`, { slowDownRetries: 0 })).jobPostingInfo ?? {};
      return info.jobDescription ?? "";
    }
  }
  const oracle = /\/sites\/([^/]+)\/job\/(\d+)/.exec(u.pathname);
  if (/oraclecloud\.com$/i.test(u.hostname) && oracle) {
    const finder = encodeURI(`ById;Id="${oracle[2]}",siteNumber=${oracle[1]}`);
    const item = (await fetchJson(`${u.origin}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`)).items?.[0];
    return item?.ExternalDescriptionStr ?? "";
  }
  if (/(?:^|\.)greenhouse\.io$/i.test(u.hostname) && parts.includes("jobs")) {
    const slug = parts[0] === "embed" ? u.searchParams.get("for") : parts[0];
    const id = parts.at(-1);
    if (slug && /^\d+$/.test(id)) return (await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}`)).content ?? "";
  }
  if (/^jobs\.(?:eu\.)?lever\.co$/i.test(u.hostname) && parts.length >= 2) {
    const j = await fetchJson(`https://api.${u.hostname.includes(".eu.") ? "eu." : ""}lever.co/v0/postings/${parts[0]}/${parts[1]}`);
    return [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${l.content}`), j.additionalPlain].filter(Boolean).join("\n");
  }
  if (isSmartRecruitersJob(url)) return jobAdvert(url); // its page: its API asks to be left alone
  return pageWords(await fetchText(url));
}

/** A page's JobPosting description if it has one, else its visible text. */
export function pageWords(html) {
  const page = String(html ?? "");
  for (const m of page.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      for (const item of [data, ...(Array.isArray(data) ? data : []), ...(data?.["@graph"] ?? [])]) {
        if (item?.["@type"] === "JobPosting" && item.description) return item.description;
      }
    } catch {
      // not JSON we can use
    }
  }
  return page
    .replace(/<(script|style|noscript|svg|nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .slice(0, 200_000);
}
