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

import { htmlToText } from "./application.js";
import { academicStartYear } from "./filters.js";
import { fetchJson, fetchText, mapWithConcurrency } from "./http.js";
import { today as londonToday } from "./dates.js";

// ------------------------------------------------------------ the words

const FIRST = /\b(?:first|1st)[\s-]*(?:year|yr)s?\b|\bfreshers?\b|\bfreshm[ae]n\b|\brising sophomores?\b/;
// American words for a first year, which only ever mean a student.
const FRESHMEN = /\bfreshm[ae]n\b|\brising sophomores?\b/;
// "First year" about the job, not the student ("your first year at the
// firm", "first-year analyst"), or about a masters.
const FIRST_OF_JOB =
  /\b(?:first|1st)[\s-]*years?\s+(?:analysts?|associates?|trainees?|graduates?|salary|of (?:the|this|our|your|employment|work) ?(?:programme|program|scheme|role|job|contract|training|placement|internship|employment|career)?|at (?!(?:a |an |the |your |their )?(?:[\w'’-]+ ){0,2}(?:uni|university|college|school|institution))|in (?:the|this) (?:role|job|team|business)|here|with us)|\b(?:first|1st)[\s-]*years?\s+(?:of\s+)?(?:a |an |your |their |the )?(?:(?:one|two|1|2)[\s-]*year )?(?:masters?|master['’]s|msc|m\.sc|mres|mphil|meng|mba|ph\.?d|doctora\w*|postgrad\w*|post-grad\w*|graduate (?:programme|program|scheme|degree|study))/g;
// What a student is: words that make "first year" mean a student's year.
const STUDY = /student|undergrad|universit|\buni\b|degree|stud(?:y|ies|ying)|course|college|applicants?|apply|eligible|welcome|open to|open for|applications? from|we accept|suitable|candidates?/;
// "First years should look at our Spring Week instead": sent elsewhere.
const ELSEWHERE = /\bspring (?:week|insight|programme|program|into)|\binsight (?:day|week|programme|program|event|series)|\bdiscover(?:y)? (?:day|week|programme|program)|open days?\b|taster|instead|other (?:programmes?|opportunities)|our (?:early|first[\s-]*year) (?:programmes?|opportunities)|check out|have a look at|see our|look out for/;
// A sentence about something other than the job: "Pre-internship events
// ... are meant for college freshmen" says nothing about who the job takes.
const ABOUT_OTHER =
  /\b(?:pre[\s-]*internship|events?|webinars?|workshops?|open (?:days?|evenings?)|insight (?:days?|evenings?|events?|sessions?|programmes?)|networking|mentoring|scholarships?|bursar(?:y|ies)|society|societies|ambassadors?)\b[^.]{0,80}?\b(?:are|is|were|was)\s+(?:\w+\s+)?(?:meant|designed|aimed|open|intended|available|tailored|for)\b/;

// Negation close to what it negates: up to four words before, or just after.
const NOT_BEFORE = /\b(?:not|no longer|unable to (?:accept|consider)|cannot (?:accept|consider)|can['’]?t (?:accept|consider)|do not (?:accept|consider)|don['’]?t (?:accept|consider)|aren['’]?t|isn['’]?t|not open to|not available to|not suitable for|excluding|except(?: for)?|other than)\s+(?:[\w'’-]+\s+){0,4}$/;
const NOT_AFTER =
  /^[\s,]*(?:[\w'’-]+\s+){0,4}?(?:are|is|will be)?\s*(?:not|ineligible|unable|cannot|can['’]?t|excluded|won['’]?t)\b|^(?:[\s,/&]+(?:and|or|nor)?\s*(?:sophomores?|juniors?|seniors?|(?:second|2nd|third|3rd|fourth|4th|final|penultimate)[\s-]*(?:years?|yrs?)|postgrad\w*|masters?|graduates?|students?))*[\s,]*(?:students\s+)?(?:are|is|will|should|may|must)?\s*(?:not|never|ineligible|unable|cannot|can['’]?t|won['’]?t)\b/;

const YEAR_RANGE = /\b(?:first|1st)[\s-]*(?:,|and|&|or|\/|to|through|-|–)\s*(?:(?:second|2nd)[\s-]*(?:,|and|&|or|\/)\s*)?(?:second|2nd|third|3rd|final|penultimate|fourth|4th)[\s-]*(?:and\s*(?:third|3rd|final)\s*)?(?:years?|yrs?)\b/;
const ANY_YEAR =
  /\b(?:all|any|every)\s+(?:year groups?|years? of (?:study|university|uni|your degree|undergraduate study|their degree)|(?:university |undergraduate |academic )?years?\b(?! of (?:experience|work))|stages? of (?:your |their )?(?:degree|studies|study|university))|regardless of (?:your |their )?(?:year|stage)(?: of (?:study|university))?|whatever (?:year|stage) (?:you['’]re|you are|of)|students (?:of|from|in) all years|open to all (?:students|undergraduates|university students)\b/;

const PENULTIMATE = /\bpenultimate\b|\bpre[\s-]*final\b|\bsecond[\s-]*to[\s-]*last\b/;
const FINAL = /\bfinal[\s-]*(?:year|yr)s?\b|\blast year of (?:your|their) (?:degree|studies)|\bentering (?:your|their) final\b/;
const SECOND = /\b(?:second|2nd)[\s-]*(?:year|yr)s?\b|\brising (?:juniors?|seniors?)\b|\bsophomores?\b/;
const POSTGRAD_ONLY =
  /\b(?:masters?|msc|mba|ph\.?d|postgraduate|post-graduate)\b[^.]{0,40}\b(?:only|required|essential)\b|\b(?:must|should) (?:be|have)[^.]{0,30}\b(?:masters?|msc|ph\.?d|postgraduate)\b|\brequires? (?:an? )?(?:masters?|msc|ph\.?d)\b|\b(?:masters?|msc|ph\.?d) students only\b/;
const COMPLETED_TWO = /\b(?:completed|finished|complete)\s+(?:at least\s+)?(?:two|2|your second|the second|second)\s+(?:full\s+)?years?\b/;

// "Graduating in 2028", "Class of 2029", "2028/29 graduates".
const GRAD_AFTER = /\b(?:graduat(?:ing|ion|es)|grads|class of|expected to graduate|due to graduate|will graduate|graduate (?:in|between|from university in|by)|complet(?:ing|ion of) (?:your|their) (?:degree|studies)|finish(?:ing)? (?:your|their) (?:degree|studies))\b([^.;,]{0,50})/g;
const GRAD_BEFORE = /\b(20\d\d)(?:\s*[/–-]\s*(?:20)?(\d\d))?\s+(?:graduates|grads|graduation|graduating|leavers)\b/g;

// A degree that takes four years: with a placement year, or a four-year course.
const LONG_DEGREE =
  /\bsandwich\b|\bplacement year\b|\byear[\s-]+(?:in|of) industry\b|\bindustrial placement\b|\b(?:12|twelve)[\s-]*months?[\s-]+placement\b|\byear[\s-]*long placement\b|\bincludes? (?:a |an )?(?:placement|industrial|year abroad)|\bfour[\s-]*year (?:degree|course|programme)|\b4[\s-]*year (?:degree|course|programme)|\bintegrated master|\bmeng\b|\bmphys\b|\bmchem\b|\bmmath\b/;

/** The years a sentence says applicants graduate in ([] if it doesn't). */
function graduationYears(sentence) {
  const years = [];
  for (const m of sentence.matchAll(GRAD_AFTER)) for (const y of m[1].matchAll(/\b20(\d\d)\b/g)) years.push(2000 + Number(y[1]));
  for (const m of sentence.matchAll(GRAD_BEFORE)) {
    years.push(Number(m[1]));
    if (m[2]) years.push(2000 + Number(m[2]));
  }
  return years;
}

/** True when `re` matches in `s` without a "not" right before or after it. */
function said(re, s) {
  const m = re.exec(s);
  if (!m) return false;
  return !NOT_BEFORE.test(s.slice(0, m.index)) && !NOT_AFTER.test(s.slice(m.index + m[0].length));
}

/**
 * What one sentence says: true (first years can apply), false (they
 * can't), or null (nothing either way).
 */
function sentenceSays(s, now, { longDegree = false } = {}) {
  // "First year" about the job or a master's taken out, so what's left is about undergraduates.
  const plain = s.replace(FIRST_OF_JOB, " ");
  const firstYears = FRESHMEN.test(plain) || (FIRST.test(plain) && STUDY.test(plain));
  if (firstYears) {
    if (ABOUT_OTHER.test(plain)) return null;
    if (!said(FIRST, plain) || (ELSEWHERE.test(plain) && !YEAR_RANGE.test(plain))) return false;
    return true;
  }
  if (said(YEAR_RANGE, plain) || said(ANY_YEAR, plain)) return true;
  const grads = graduationYears(s);
  if (grads.length) {
    // First years graduate three years after the year they started, or four
    // on a course with a placement year (a sandwich degree) or a four-year
    // degree: then "graduating in 2029" means today's second years.
    const firstYearsGraduate = academicStartYear(now) + (longDegree || LONG_DEGREE.test(s) ? 4 : 3);
    return grads.some((y) => y >= firstYearsGraduate);
  }
  if (PENULTIMATE.test(s) || POSTGRAD_ONLY.test(s) || COMPLETED_TWO.test(s)) return false;
  // "Final year" and "second year" only when they're a student's year, not the programme's.
  if ((FINAL.test(s) || SECOND.test(s)) && STUDY.test(s)) return false;
  return null;
}

/** Plain sentences, cut where a list item, line or sentence ends. */
function sentencesOf(text) {
  return htmlToText(String(text ?? ""))
    .split(/(?<=[.!?;])\s+|\n+|\s[•·▪●]\s|\s[-–]\s(?=[A-Z])/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 3);
}

/** A sentence short enough to quote on a card. */
function quote(sentence) {
  const s = sentence.replace(/^[\s,;:•·*-]+/, "").replace(/\s+/g, " ").trim();
  return s.length <= 180 ? s : `${s.slice(0, 177).replace(/\s+\S*$/, "")}…`;
}

/**
 * What a listing's text says about first years: { first: true | false,
 * quote, from } (the sentence that says so, and `from`: "listing" for a
 * description, "trackr" for The Trackr's notes), or null when it doesn't say. A
 * sentence that lets them in wins over one that doesn't ("for penultimate
 * years; first years on four-year courses are welcome too"), unless it
 * sends them to another programme.
 */
export function readYears(text, now = new Date(), from = "listing") {
  if (!text) return null;
  let no = null;
  // A placement year or four-year course anywhere in it moves the graduation years on by one.
  const longDegree = LONG_DEGREE.test(htmlToText(String(text)).toLowerCase());
  for (const s of sentencesOf(text)) {
    const says = sentenceSays(s.toLowerCase(), now, { longDegree });
    if (says === true) return { first: true, quote: quote(s), from };
    if (says === false && !no) no = { first: false, quote: quote(s), from };
  }
  return no;
}

/** Higherin's "relevant for" ("1st-year and 2nd-year"), which the employer fills in: { first, says } or null. */
export function fromRelevantFor(relevantFor) {
  if (!relevantFor) return null;
  return { first: /1st-year/i.test(relevantFor), says: `For ${relevantFor.replace(/-year/g, "")} years`, from: "higherin" };
}

// ------------------------------------------------------------ the decision

const WIDE_KINDS = new Set(["Summer internship", "Off-cycle internship", "Placement"]);
const PLACEMENT_WHY = "Placement years are taken after second year, so first years apply for them next year.";
const FROM = {
  listing: "The listing says",
  page: "The listing says",
  trackr: "The Trackr’s note says",
  hand: "The firm’s advert says (checked by hand, 5 Dec 2026)",
};

/**
 * { firstYears, firstYearsWhy } for a listing, from what was found
 * (`e.years`, set by its source, by another site's copy, by reading its
 * page or by hand) and its title; a hand check wins over the title. Everything that isn't an internship or placement is
 * for first years. A placement year is never for first years: it's taken
 * after second year, whatever the listing's page says (pages that "welcome
 * all years" mean all years can apply, in time).
 */
export function firstYearsOf(e, now = new Date()) {
  if (!WIDE_KINDS.has(e.kind)) return { firstYears: "yes", firstYearsWhy: null };
  if (e.kind === "Placement") return { firstYears: "no", firstYearsWhy: PLACEMENT_WHY };
  // Checked by hand on the firm's own advert (src/hand-checked.js): that wins.
  const fromTitle = e.years?.from === "hand" ? null : readYears(e.title, now);
  const found = fromTitle ? { ...fromTitle, from: "title" } : e.years;
  if (found && typeof found.first === "boolean") {
    const how =
      found.from === "higherin"
        ? `Higherin, where the firm lists it: “${found.says}”.`
        : found.from === "title"
          ? `Its title says “${e.title}”.`
          : `${FROM[found.from] ?? FROM.listing}: “${found.quote}”`;
    return { firstYears: found.first ? "yes" : "no", firstYearsWhy: how };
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
// years, sentences about events, four-year degrees), older answers are read
// again from their page, and judged again from their quote meanwhile.
export const YEARS_RULES = 2;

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
  if (/^jobs\.smartrecruiters\.com$/i.test(u.hostname) && parts.length >= 2) {
    const sections = (await fetchJson(`https://api.smartrecruiters.com/v1/companies/${parts[0]}/postings/${parts[1].split("-")[0]}`)).jobAd?.sections ?? {};
    return Object.values(sections).map((s) => s?.text ?? "").join("\n");
  }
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
