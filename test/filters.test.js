import { test } from "node:test";
import assert from "node:assert/strict";
import {
  academicStartYear,
  companyKey,
  eligibilityExcludesFirstYears,
  isFirstYearTitle,
  isKnownCompany,
  isSameProgramme,
  isUkLocation,
  isUnwantedTitle,
  isWomenOnly,
  kindFromTitle,
} from "../src/filters.js";

const OCT_2026 = new Date("2026-10-11T12:00:00Z");

test("isFirstYearTitle accepts spring weeks, insight and discovery programmes", () => {
  for (const title of [
    "Trading Spring Week 2027",
    "Spring into Quant Finance 2027",
    "2027 Spring Insights: Analyse & Trade",
    "Discover Nomura Programme - Insight Programme 2027",
    "Discovery Programme: Equity Research",
    "AlphaSights Insight Days, Client Service",
    "Pathways to Practice First Year Insight Scheme",
    "Future Stars - Work Experience & Insight Programme",
    "Spring Internship",
  ]) {
    assert.ok(isFirstYearTitle(title, OCT_2026), title);
  }
});

test("isFirstYearTitle rejects roles that only share a keyword", () => {
  for (const title of [
    "Customer Insights & Discovery Enablement Lead",
    "Strategy Insights & Planning Associate - Intern",
    "Off Cycle Internship - Spring 2027",
    "Campus Quantitative Researcher (Off-Cycle - Winter/Spring 2027 Intern)",
    "Insight Penultimate Year Social Mobility Talent",
    "First Year Associate - 2027",
    "Discover Bloomberg - Graduate Roles",
    "Senior Java Developer",
  ]) {
    assert.ok(!isFirstYearTitle(title, OCT_2026), title);
  }
});

test("isUnwantedTitle drops listings dated to a month that has passed", () => {
  assert.ok(isUnwantedTitle("Marsh Work Experience Programme 6th - 10th July 2026", OCT_2026));
  assert.ok(isUnwantedTitle("Insight Day, 3 Sept 2026", OCT_2026));
  assert.ok(!isUnwantedTitle("Women in STEM Insight Day, London, November 2026", OCT_2026));
  assert.ok(!isUnwantedTitle("Insight Day - October 2026", OCT_2026));
  // "Markets" starts with "Mar" but isn't March.
  assert.ok(!isUnwantedTitle("Women in Financial Markets 2026", OCT_2026));
});

test("isUnwantedTitle drops law and other off-topic listings", () => {
  assert.ok(isUnwantedTitle("Register Your Interest - Law, Unlocked Insight Events 2027", OCT_2026));
  assert.ok(isUnwantedTitle("Launch into Law: Solicitor Apprenticeship Open Day", OCT_2026));
  assert.ok(!isUnwantedTitle("Lawrence Capital Spring Week", OCT_2026));
});

test("eligibilityExcludesFirstYears reads graduation years relative to now", () => {
  assert.equal(academicStartYear(OCT_2026), 2026);
  assert.equal(academicStartYear(new Date("2027-03-01T00:00:00Z")), 2026);
  assert.equal(academicStartYear(new Date("2027-08-01T00:00:00Z")), 2027);

  for (const excluded of ["Class of 2028", "Class of 2026/27", "2027/28 Grads", "STEM & 2027 Grads", "Final Year"]) {
    assert.ok(eligibilityExcludesFirstYears(excluded, OCT_2026), excluded);
  }
  for (const allowed of [null, "Women", "Class of 2029", "Class of 2028/29", "1st Year", "1st/2nd Years", "STEM"]) {
    assert.ok(!eligibilityExcludesFirstYears(allowed, OCT_2026), String(allowed));
  }
});

test("isUkLocation keeps UK, pan-European and unknown locations", () => {
  assert.ok(isUkLocation("London, UK"));
  assert.ok(isUkLocation("Edinburgh"));
  assert.ok(isUkLocation("EMEA"));
  assert.ok(isUkLocation(""));
  assert.ok(!isUkLocation("Hong Kong; Shanghai"));
  assert.ok(!isUkLocation("Philadelphia, United States"));
});

test("isKnownCompany matches the same firm written differently", () => {
  const known = new Set(["J.P. Morgan", "Rothschild & Co.", "MUFG", "Nomura"].map(companyKey));
  assert.ok(isKnownCompany("JPMorgan Chase & Co.", known));
  assert.ok(isKnownCompany("Rothschild & Co", known));
  assert.ok(isKnownCompany("MUFG Bank, Ltd.", known));
  assert.ok(!isKnownCompany("Acturis", known));
  assert.ok(!isKnownCompany("Rede Partners", known));

  // Short names match only as whole leading words.
  const short = new Set(["BDO Global", "GSA Capital", "IG"].map(companyKey));
  assert.ok(isKnownCompany("BDO", short));
  assert.ok(isKnownCompany("GSA", short));
  assert.ok(!isKnownCompany("Ignite Partners", short));
  assert.ok(!isKnownCompany("BDOX Advisory", new Set([companyKey("BDO")])));
});

test("isSameProgramme matches cross-posted listings but not different ones", () => {
  const same = (a, b) =>
    isSameProgramme({ company: a[0], title: a[1] }, { company: b[0], title: b[1] });

  assert.ok(same(["BlackRock", "2027 Spring Insight Event - EMEA"], ["BlackRock", "Spring Insight Event - EMEA 2027"]));
  assert.ok(same(["GSA Capital", "Women in Trading Insight Programme - 2027"], ["GSA Capital", "Women in Trading & Technology Insight Programme - 2027"]));
  assert.ok(
    same(["J.P. Morgan", "2027 Spring Insights: Analyse & Trade"], ["JPMorgan Chase & Co.", "2027 Spring Insights: Analyse & Trade - London"]),
  );
  // Posted by a recruiting platform on the firm's behalf.
  assert.ok(same(["Evercore", "Spring Insight (2027)"], ["Evercore", "Spring Insight (2027) (via Wiser)"]));

  assert.ok(!same(["J.P. Morgan", "2027 Spring Insights: Analyse & Trade"], ["J.P. Morgan", "2027 Spring Insights: Advise & Invest"]));
  assert.ok(!same(["Deloitte", "Audit Summer Vacation Scheme - Bristol"], ["Deloitte", "Audit Summer Vacation Scheme - Aberdeen"]));
  assert.ok(!same(["Nomura", "Spring Insight Programme"], ["Rothschild & Co", "Spring Insight Programme"]));
});

test("kindFromTitle labels listings for the email", () => {
  assert.equal(kindFromTitle("Client and Product Spring Insight Event - EMEA 2027"), "Spring week");
  assert.equal(kindFromTitle("Careers in 'Strategic Communications' Insight Event"), "Event");
  assert.equal(kindFromTitle("Women in STEM Insight Day, London"), "Insight day");
  assert.equal(kindFromTitle("Future Stars - Work Experience & Insight Programme"), "Work experience");
  assert.equal(kindFromTitle("Discover Nomura Programme"), "Insight programme");
  assert.equal(kindFromTitle("Venture Capital Micro-Internship", "Spring week"), "Work experience");
  assert.equal(kindFromTitle("Fixed Income and Macro Central Bank Challenge", "Spring week"), "Event");
  assert.equal(kindFromTitle("Spring Insight Day 2027"), "Insight day");
  assert.equal(kindFromTitle("2027 Spring Insight Event"), "Spring week");
  // Summer internships and the like that sites file with spring weeks.
  for (const title of ["Quantitative Researcher, Intern (Summer 2028)", "IB Summer Intern", "Millennium Investment Internship 2028", "Summer Vacation Schemes 2027", "2027 Off-Cycle Placement"]) {
    assert.equal(kindFromTitle(title, "Spring week"), "Internship", title);
  }
  assert.equal(kindFromTitle("Accenture Spring Internship 2027"), "Spring week");
});

test("titles dated to a past year, or to a spring that's over, are dropped", () => {
  const now = new Date("2026-10-13T06:00:00Z");
  for (const title of ["2026 STEM into Spring", "Insight Week 2025", "2025/26 Discovery Programme"]) assert.ok(isUnwantedTitle(title, now), title);
  for (const title of ["London Open House 2026", "Spring Insight 2027", "2026/27 Insight Series", "Discover Nomura"]) assert.ok(!isUnwantedTitle(title, now), title);
  assert.ok(!isUnwantedTitle("2026 STEM into Spring", new Date("2026-03-01T00:00:00Z")), "still ahead in March");
});

test("isWomenOnly drops women-only programmes but keeps mixed diversity ones", () => {
  for (const title of [
    "2027 - Women’s Immersion Programme - Global Markets",
    "Women's Insight Day 2027",
    "Womens Trading Spring Week",
    "Females into Finance 2027",
    "Girls Who Invest Summer Programme",
  ]) {
    assert.ok(isWomenOnly(title), title);
  }
  assert.ok(isWomenOnly("Insight Day", "Women"));
  assert.ok(isWomenOnly("Insight Day", "Female"));
  assert.ok(!isWomenOnly("Insight Day", "Black/Women"));
  assert.ok(!isWomenOnly("Insight Day", "BAME/LGBT/Women"));
  assert.ok(!isWomenOnly("2027 Spring Insight Programme", null));
  assert.ok(!isWomenOnly("Discover Nomura Programme"));
});

test("isSameProgramme ignores the firm's own name in a title", () => {
  const jpm = (title) => ({ company: "J.P. Morgan", title });
  assert.ok(isSameProgramme(jpm("2027 Spring Insights: Shape & Advance at JPMorganChase – Bournemouth"), jpm("2027 Spring Insights: Shape & Advance")));
  assert.ok(isSameProgramme({ company: "Barclays", title: "Barclays Spring Insight Programme" }, { company: "Barclays", title: "Spring Insight Programme" }));
  assert.ok(!isSameProgramme(jpm("2027 Spring Insights: Analyse & Trade"), jpm("2027 Spring Insights: Advise & Invest")));
});

test("closing dates are read from listing text, and month ranges end", async () => {
  const { deadlineFromText, monthRangeIsOver } = await import("../src/dates.js");
  const now = new Date("2026-10-13T06:00:00Z");
  assert.equal(deadlineFromText("Please apply by 5 October. You will be notified by 12 Oct.", now), "2026-10-05");
  assert.equal(deadlineFromText("<p>Applications close on Monday 3rd November 2026.</p>", now), "2026-11-03");
  assert.equal(deadlineFromText("Closing date: 20 Jan", now), "2027-01-20");
  assert.equal(deadlineFromText("Application Process: Submit your application by  October 5, 2026 . Successful candidates", now), "2026-10-05");
  assert.equal(deadlineFromText("We review applications all year", now), null);
  assert.equal(monthRangeIsOver("Aug - Sep", now), true);
  assert.equal(monthRangeIsOver("Sep - Oct", now), false, "October isn't over");
  assert.equal(monthRangeIsOver("Jan - Mar", now), false, "next spring");
  assert.equal(monthRangeIsOver("Ongoing", now), false);
});

test("audit fixes: dates, years, kinds and closing-date matches", async () => {
  const { deadlineFromText, monthRangeIsOver } = await import("../src/dates.js");
  const now = new Date("2026-10-13T06:00:00Z");
  // "December 2026" isn't the 20th of December.
  assert.equal(deadlineFromText("Applications close December 2026, so apply early", now), null);
  // Without a year: up to two months ago is this year's; earlier rolls to next year.
  assert.equal(deadlineFromText("Apply by 5 August", now), "2026-08-05");
  assert.equal(deadlineFromText("Apply by 1 April", now), "2027-04-01");
  assert.equal(deadlineFromText("Apply by 20 Dec", new Date("2027-01-10T06:00:00Z")), "2026-12-20");
  // A range that wraps past August is next summer's.
  assert.equal(monthRangeIsOver("Jun - Aug", now), false);

  // "2027 – 24 March" isn't an academic year; "2025/26" is, and it's over.
  assert.equal(isUnwantedTitle("Spring Week 2027 – 24 March", now), false);
  assert.equal(isUnwantedTitle("Spring Insight 2025/26", now), true);

  assert.equal(isUnwantedTitle("Legal & General Spring Insight 2027", now), false);
  assert.equal(isUnwantedTitle("Legal and General Discovery Day", now), false);
  assert.equal(isUnwantedTitle("Legal Spring Week", now), true);

  assert.equal(kindFromTitle("Summer Insight Programme"), "Insight programme");
  assert.equal(kindFromTitle("Placement Year Open Day"), "Insight day");
  assert.equal(kindFromTitle("Summer Internship 2027"), "Internship");

  // Different years are different programmes; strict needs near-identical titles.
  const gs = (title) => ({ company: "Goldman Sachs", title });
  assert.ok(!isSameProgramme(gs("Spring Programme 2025"), gs("Spring Programme 2027")));
  assert.ok(isSameProgramme(gs("2027 Spring Programme"), gs("Spring Programme 2027"), { strict: true }));
  assert.ok(!isSameProgramme(gs("Spring Insight Programme Engineering"), gs("Spring Insight Programme Engineering Markets Operations"), { strict: true }));
});

test("isKnownCompany: run-together names match only at a word break", () => {
  const keys = (...names) => new Set(names.map(companyKey));
  assert.ok(isKnownCompany("JPMorgan Chase", keys("JP Morgan")));
  assert.ok(isKnownCompany("MUFG Bank", keys("MUFG")));
  assert.ok(!isKnownCompany("Marshall Wace", keys("Marsh")));
  assert.ok(!isKnownCompany("Citizens Advice", keys("Citi")));
});

test("The Trackr's own course is dropped, and a free accelerator is work experience", async () => {
  const { isUnwantedTitle, kindFromTitle } = await import("../src/filters.js");
  assert.ok(isUnwantedTitle("Trackr Academy - Autumn 2026"));
  assert.equal(kindFromTitle("Market & Banking Finance Accelerator", "Spring week"), "Work experience");
});
