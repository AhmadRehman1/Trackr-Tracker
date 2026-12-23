import { test } from "node:test";
import assert from "node:assert/strict";
import { describeApplication, fromText, fromTrackr, summariseApplication } from "../src/application.js";

test("fromTrackr maps Trackr's fields and stage codes, leaving out its unchecked figures and notes", () => {
  const app = fromTrackr({
    cv: true,
    coverLetter: "Optional",
    writtenAnswers: "Yes",
    process: ["OA", "HV", "INT", "INT"],
    rolling: true,
    conversionRate: "100% fast-tracked",
    acceptanceRate: "100/10000 (~1%)",
    notes: "2nd years are strongly preferred",
  });
  assert.deepEqual(describeApplication(app), {
    applyWith: "CV · Cover letter (optional) · Written answers",
    then: "Online test → Video interview → 2 interviews",
    flags: [
      { text: "Rolling: reviewed as they arrive, so apply early", tone: "rolling" },
    ],
    practice: [
      { label: "SHL practice tests", url: "https://www.shl.com/shldirect/en/practice-tests/", named: false },
      { label: "Cappfinity practice assessments", url: "https://www.cappfinity.com/practice-assessments/", named: false },
      { label: "HireVue interview tips", url: "https://www.hirevue.com/candidates/interview-tips", named: false },
    ],
    note: null,
    inferred: false,
    credit: "Application steps from The Trackr, not independently checked.",
    assessment: null,
  });
});

test("The Trackr's conversion and acceptance figures are never shown", () => {
  for (const conversionRate of ["100% fast-tracked", "100% AC, 50% offer", "30%", "Very Low", "Non-Convertible"]) {
    const app = describeApplication(fromTrackr({ cv: true, conversionRate, acceptanceRate: "5/100 (~5%)", notes: "Fast-tracked to final round" }));
    assert.deepEqual(app.flags, [], conversionRate);
    assert.equal(app.note, null);
    assert.doesNotMatch(summariseApplication(fromTrackr({ cv: true, conversionRate })), /%|fast-track|offer|low/i);
  }
});

test("fromTrackr handles 'No Process' and missing data", () => {
  assert.equal(describeApplication(fromTrackr({ cv: true, process: ["No Process"] })).then, "No tests or interviews");
  assert.equal(fromTrackr({ cv: null, coverLetter: null, writtenAnswers: null, process: null }), null);
});

const summary = (text) => summariseApplication(fromText(text));

test("fromText picks up materials and stages from a description", () => {
  assert.equal(
    summary(
      "<p>To apply, submit your CV and a cover letter (max 300 words).</p><p>Shortlisted candidates complete an online assessment and a HireVue video interview.</p>",
    ),
    "Apply with: CV · Cover letter | Then: Online test · Video interview | (from the listing text)",
  );
  assert.equal(summary("&lt;p&gt;Please send your CV &amp;amp; cover letter&lt;/p&gt;"), "Apply with: CV · Cover letter | (from the listing text)");
});

test("fromText respects negation and optional wording", () => {
  assert.equal(
    summary("Please upload your CV. No cover letter is required. Applications are not reviewed on a rolling basis."),
    "Apply with: CV | (from the listing text)",
  );
  assert.equal(summary("Submit your CV. A cover letter is optional."), "Apply with: CV · Cover letter (optional) | (from the listing text)");
});

test("fromText ignores what the programme teaches or leads to", () => {
  for (const text of [
    "The week includes a CV writing workshop, interview tips and a case study session.",
    "Strong performers are fast-tracked to final round interviews for our summer internship.",
    // Real eFC listing (Marsh): describes the training, not the selection process.
    "Participate in tailored sessions with our Early Careers team, equipping you with essential skills to excel in recruitment processes, including Assessment Centres and Interviews.",
  ]) {
    assert.equal(fromText(text), null, text);
  }
});

test("fromText reads a 'pre-interview assessment' as an online test", () => {
  // Real Higherin listing (BlackRock).
  assert.equal(
    summary("Once you submit your application, you will receive an email to complete a pre-interview assessment."),
    "Then: Online test | (from the listing text)",
  );
});

test("fromText spots rolling deadlines", () => {
  // Real Greenhouse listing (GSA Capital).
  assert.equal(summary("Please note, applicants will be reviewed on a rolling basis."), "Rolling: reviewed as they arrive, so apply early | (from the listing text)");
});



const rollingIn = (text) => fromText(text)?.rolling ?? null;

test("fromText: no deadline at all is rolling, in the firms' own words (22 Dec 2026)", () => {
  for (const text of [
    // Cambridge Consultants, TTP, Burns & McDonnell, PKF Smith Cooper, StepStone, Arbuthnot Latham
    "There is no deadline for this role, as we recruit on a rolling basis. Once the position is filled, we will close the advert.",
    "We recruit on a rolling basis, so although there is no application deadline, the advert will close once all spaces have been filled.",
    "This job posting will remain open a minimum of 72 hours and on an ongoing basis until filled.",
    "We don’t have set application windows for our work experience opportunities. You can apply at any time.",
    "Applications will be reviewed on an ongoing basis.",
    "Applications for this programme will be open until we receive enough applications.",
  ]) assert.equal(rollingIn(text), true, text);
});

test("fromText: what isn't rolling", () => {
  // Said outright (L.E.K.).
  assert.equal(rollingIn("We do not review applications on a rolling basis, and aim to get back to applicants within four weeks."), false);
  assert.equal(rollingIn("Applications are not reviewed on a rolling basis."), false);
  for (const text of [
    // May close early, but there's a closing date (Nationwide, Bosch).
    "If we receive a high volume of relevant applications, we may close the advert earlier than the advertised date, so please apply as soon as you can.",
    "Please note, we reserve the right to close this vacancy at any time so we encourage candidates to apply as soon as possible.",
    // Another programme on the same page (Capula's graduate scheme, TikTok's MBA roles).
    "On occasion, we consider direct applications for the programme and these are reviewed on a rolling basis.",
    "Our MBA opportunities open from fall through the end of spring and are posted and filled on a rolling basis, so early engagement is encouraged.",
    "Our graduate programme recruits on a rolling basis.",
    // Not about applying.
    "You will get feedback on an ongoing basis.",
    "She talks about the support she has received from her colleagues.",
    "No closing date has been set yet.",
  ]) assert.equal(rollingIn(text), null, text);
});
