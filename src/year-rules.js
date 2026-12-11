// The rules that read whether first years can apply from a listing's own
// words (readYears). Plain text rules with no network access, so the
// website's Worker can use them too (through filters.js); years.js adds the
// page reading and the decision for each listing.

import { htmlToText } from "./application.js";
import { academicStartYear } from "./filters.js";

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
