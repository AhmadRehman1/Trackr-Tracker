import { detectTests, practiceLinks } from "./practice.js";

// What applying involves: what to submit (CV, cover letter, written
// answers) and the selection stages after that (online test, video
// interview, interviews, assessment centre).
//
// An application is
//   { basis, materials: [{ name, optional }], stages: [name], noProcess,
//     rolling, conversion, acceptance, note, tests }
// where basis is "trackr" (The Trackr's own researched data) or "listing"
// (inferred from the job description's wording, so less certain).

const STAGE_NAMES = {
  OA: "Online test",
  HV: "Video interview",
  CS: "Case study",
  INT: "Interview",
  AC: "Assessment centre",
};

/** From a Trackr programme's cv / coverLetter / writtenAnswers / process fields. */
export function fromTrackr(p) {
  const materials = [];
  if (p.cv === true) materials.push({ name: "CV", optional: false });
  addYesNo(materials, "Cover letter", p.coverLetter);
  addYesNo(materials, "Written answers", p.writtenAnswers);

  const process = Array.isArray(p.process) ? p.process : [];
  const noProcess = process.includes("No Process");
  const stages = noProcess ? [] : process.map((code) => STAGE_NAMES[code] ?? code);

  const application = {
    basis: "trackr",
    materials,
    stages,
    noProcess,
    rolling: p.rolling ?? null,
    conversion: p.conversionRate ?? null,
    acceptance: /\((~?[\d.]+%)\)/.exec(p.acceptanceRate ?? "")?.[1] ?? null,
    note: p.notes?.trim() || null,
    tests: detectTests(p.notes),
  };
  return isEmpty(application) ? null : application;
}

function addYesNo(materials, name, value) {
  if (value === "Yes") materials.push({ name, optional: false });
  else if (value === "Optional") materials.push({ name, optional: true });
}

// --------------------------------------------------------- listing text

const MATERIALS = [
  // "CV writing workshop" or "CV tips" describe the programme, not the application.
  { name: "CV", pattern: /\b(cv|curriculum vitae|r[ée]sum[ée])\b(?!\s*(writing|workshop|tips|skills|clinic|review|building|advice))/ },
  { name: "Cover letter", pattern: /\bcover(ing)? letter|motivation(al)? letter|letter of motivation/ },
  {
    name: "Written answers",
    pattern:
      // Word counts only when about answers ("300 words" alone may be a cover letter limit).
      /written (answers?|questions?|responses?)|application questions|short[- ]answer|motivational questions|personal statement|supporting statement|\b\d{2,4}[- ]words? (answer|response|statement)|\b(answer|question|response)s?\b[^.]{0,60}\b\d{2,4}[- ]words?/,
  },
];

// In the usual order of a selection process.
const STAGES = [
  {
    name: "Online test",
    pattern:
      /online (assessment|test)|pre-?interview (assessment|test)|numerical reasoning|verbal reasoning|logical reasoning|situational judge?ment|\bsjt\b|psychometric|aptitude test|game[- ]based|pymetrics|arctic shores|cappfinity|codility|hackerrank|coding (test|challenge|assessment)/,
  },
  { name: "Video interview", pattern: /video interview|hirevue|pre-?recorded (video )?interview|one[- ]way (video )?interview/ },
  // Programmes often include case studies as an activity; only count them as
  // a selection stage when described as one.
  { name: "Case study", pattern: /case interview|case stud(y|ies) (interview|assessment|exercise|round|stage)/ },
  {
    // Video interviews are removed from the text first, so they don't count here.
    name: "Interview",
    pattern: /(?<!mock |pre-|pre)\binterviews?\b(?!\s*(tips|skills|practice|prep|preparation|workshop|technique|advice|training|guidance))/,
  },
  { name: "Assessment centre", pattern: /assessment (centre|center|day)|super ?day/ },
];

const VIDEO_INTERVIEW = new RegExp(STAGES[1].pattern.source, "g");
const FOLLOW_ON = /fast[- ]?track|following (year|summer)|next (year|summer)|summer internship|full[- ]time (role|offer)|internship offer/;
// Sentences describing what the programme teaches ("sessions equipping you to
// excel at assessment centres and interviews").
const PROGRAMME_CONTENT = /session|workshop|equip|tips|learn (about|how)|prepare you|preparing for|excel (in|at)|guidance on|insight into/;

const NEGATION = /\b(no|not|n't|without|never|nor)\b|\bisn't|\baren't|\bdon't|\bdoesn't/;
const OPTIONAL = /optional|if you wish|you may (also )?(include|attach|add|submit)|not (mandatory|compulsory|essential)/;

/**
 * Scans a job description for what applying involves. Returns null when
 * nothing is mentioned. Sentences that negate a requirement ("no cover
 * letter required", "not on a rolling basis") don't count.
 */
export function fromText(text) {
  if (!text) return null;
  const sentences = htmlToText(text)
    .toLowerCase()
    .split(/(?<=[.!?;:])\s+|\n+|\s[•·▪●-]\s/)
    .map((s) => s.trim())
    .filter(Boolean);

  const materials = [];
  for (const { name, pattern } of MATERIALS) {
    const hits = sentences.filter((s) => pattern.test(s));
    // "not mandatory" reads as optional, not as a negation.
    const positive = hits.filter((s) => !NEGATION.test(s.replace(OPTIONAL, "")) || OPTIONAL.test(s));
    if (positive.length > 0) materials.push({ name, optional: positive.every((s) => OPTIONAL.test(s)) });
  }

  // Sentences about what follows the programme ("strong performers are
  // fast-tracked to final-round interviews") describe the summer internship's
  // process, not this one's; nor do ones about what the programme teaches.
  const processSentences = sentences.filter((s) => !FOLLOW_ON.test(s) && !PROGRAMME_CONTENT.test(s));
  const stages = [];
  for (const { name, pattern } of STAGES) {
    const scope = name === "Interview" ? processSentences.map((s) => s.replace(VIDEO_INTERVIEW, "")) : processSentences;
    if (scope.some((s) => pattern.test(s) && !NEGATION.test(s))) stages.push(name);
  }

  const rollingSentences = sentences.filter((s) => /rolling basis|on a rolling|as (they are )?received|apply early/.test(s));
  const rolling =
    rollingSentences.length === 0 ? null : rollingSentences.some((s) => !/\bnot\b|\bno\b/.test(s));

  const application = {
    basis: "listing",
    materials,
    stages,
    noProcess: false,
    rolling,
    conversion: null,
    acceptance: null,
    note: null,
    tests: detectTests(processSentences.join("\n")),
  };
  return isEmpty(application) ? null : application;
}

/** Strips tags (decoding entities first, since some APIs double-encode HTML). */
export function htmlToText(html) {
  const decode = (s) =>
    s
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&amp;/g, "&");
  return decode(decode(html))
    .replace(/<\s*(br|\/p|\/li|\/h\d|\/div|li|p)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function isEmpty(a) {
  return (
    a.materials.length === 0 &&
    a.stages.length === 0 &&
    !a.noProcess &&
    a.rolling === null &&
    !a.conversion &&
    !a.acceptance &&
    !a.note &&
    a.tests.length === 0
  );
}

// ------------------------------------------------------------ display

/**
 * Display strings for an application, or null:
 *   { applyWith: "CV · Cover letter (optional)",
 *     then: "Online test → 2 interviews",
 *     flags: [{ text: "Rolling – apply early", tone: "rolling" }, ...],
 *     practice: [{ label: "SHL practice tests", url, named }],
 *     note, inferred }
 */
export function describeApplication(app) {
  if (!app) return null;

  const applyWith = app.materials.map((m) => (m.optional ? `${m.name} (optional)` : m.name)).join(" · ") || null;

  let then = null;
  if (app.noProcess) {
    then = "No tests or interviews";
  } else if (app.stages.length > 0) {
    // Collapse repeats: Interview, Interview -> "2 interviews".
    const steps = [];
    for (const stage of app.stages) {
      const last = steps[steps.length - 1];
      if (last?.stage === stage) last.count++;
      else steps.push({ stage, count: 1 });
    }
    then = steps
      .map(({ stage, count }) => (count > 1 ? `${count} ${stage.toLowerCase()}s` : stage))
      .join(app.basis === "trackr" ? " → " : " · ");
  }

  // tone: "rolling" (act early), "good" (fast-track/conversion), "neutral".
  const flags = [];
  if (app.rolling === true) flags.push({ text: "Rolling: reviewed as they arrive, so apply early", tone: "rolling" });
  if (app.conversion) {
    // A bare figure ("30%", "Very Low") is how often it leads to an internship offer.
    const rate = /^\s*~?[\d.]+%\s*$|^\s*(?:very\s+)?(?:low|medium|high)\s*$/i.test(app.conversion);
    flags.push({
      text: rate ? `Chance of an internship offer afterwards: ${app.conversion.trim().replace(/^~/, "about ").toLowerCase()}` : plainConversion(app.conversion),
      tone: rate || /non[- ]?convert/i.test(app.conversion) ? "neutral" : "good",
    });
  }
  if (app.acceptance) flags.push({ text: `About ${app.acceptance.replace(/^~/, "")} of applicants accepted`, tone: "neutral" });

  // The firm's own preparation pages first, then the test providers' practice.
  const prep = (app.firm?.prep ?? []).map((p) => ({ label: p.label, url: p.url, named: true }));
  const practice = [...prep, ...practiceLinks(app)];
  const assessment = app.firm?.what ?? null;
  if (!applyWith && !then && flags.length === 0 && !app.note && practice.length === 0 && !assessment) return null;
  // The Trackr's acceptance and conversion figures and notes aren't checked by us.
  const credit = app.basis === "trackr" && (app.conversion || app.acceptance || app.note) ? "Figures and notes from The Trackr, not independently checked." : null;
  return { applyWith, then, assessment, flags, practice, note: app.note, inferred: app.basis === "listing", credit };
}

/** The Trackr's shorthand in plain words: "100% AC" -> "100% get an assessment centre". */
function plainConversion(text) {
  if (/non[- ]?convert/i.test(text)) return "Doesn't lead straight to an internship offer";
  return text.replace(/\bAC\b/g, "reach the assessment centre").replace(/fast[- ]?tracked/i, "fast-tracked to the next stage");
}

/** One-line summary for the plain-text email and the Markdown report. */
export function summariseApplication(app) {
  const d = describeApplication(app);
  if (!d) return "";
  return [
    d.applyWith && `Apply with: ${d.applyWith}`,
    d.then && `Then: ${d.then}`,
    d.assessment && `Assessments: ${d.assessment}`,
    ...d.flags.map((f) => f.text),
    d.inferred && "(from the listing text)",
  ]
    .filter(Boolean)
    .join(" | ");
}
