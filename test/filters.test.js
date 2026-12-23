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
  isUnwantedForAnyYear,
  studentRoleKind,
  isUnwantedTitle,
  isForWomen,
  hasFirstYearSignal,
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

test("isForWomen spots programmes for women, which are kept and tagged", () => {
  for (const title of [
    "2027 - Women’s Immersion Programme - Global Markets",
    "Women's Insight Day 2027",
    "Womens Trading Spring Week",
    "Females into Finance 2027",
    "Girls Who Invest Summer Programme",
  ]) {
    assert.ok(isForWomen(title), title);
  }
  assert.ok(isForWomen("Adventure: Exploring Reinsurance", "Women"));
  assert.ok(isForWomen("Insight Day", "Female"));
  assert.ok(!isForWomen("2027 Spring Insight Programme", null));
  assert.ok(!isForWomen("Discover Nomura Programme"));
  // Nothing about women in a title rules it out any more.
  assert.ok(!isUnwantedTitle("Women in Trading Spring Week 2027", OCT_2026));
});

test("hasFirstYearSignal: internships need something saying first years can apply", () => {
  for (const [title, extra] of [
    ["Summer Internship 2027", "Open to first-year students"],
    ["2027 Summer Internship", "Only open for first-year students"],
    ["Summer Associate Consultant – Internship Program (2029 Grads)", ""],
    ["2028 Academy Investment Summer Internship", ""],
    ["Women who Audit: Step into Summer", ""],
    ["Summer Internship Programme 2027", "Open to all year groups; first-year students have previously received offers"],
  ]) {
    assert.ok(hasFirstYearSignal(title, extra, OCT_2026), title);
  }
  for (const title of ["2027 Investment Banking Summer Intern", "Investment Banking Summer Internship 2027", "Investment Analyst Internship 2026-2027", "Mergers & Acquisitions Intern"]) {
    assert.ok(!hasFirstYearSignal(title, "", OCT_2026), title);
  }
});

test("a season-filtered site's stale year in a name doesn't drop it", () => {
  const now = new Date("2026-10-13T06:00:00Z");
  assert.ok(isUnwantedTitle("2026 STEM into Spring", now));
  assert.ok(!isUnwantedTitle("2026 STEM into Spring", now, { season: "2027" }));
  // Other rules still apply.
  assert.ok(isUnwantedTitle("Trackr Academy - Autumn 2026", now, { season: "2027" }));
  assert.ok(isUnwantedTitle("Insight Day, 3 Sept 2026", now, { season: "2027" }));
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

test("register-interest prefixes come off titles", async () => {
  const { registerInterestTitle } = await import("../src/filters.js");
  assert.equal(registerInterestTitle("Register Your Interest - Discover BA Programme 2027"), "Discover BA Programme 2027");
  assert.equal(registerInterestTitle("Register interest: Spring into Deloitte"), "Spring into Deloitte");
  assert.equal(registerInterestTitle("Spring Insight Programme"), null);
});

test("register-interest comes off the end of a title too, and nothing else about interest does", async () => {
  const { registerInterestTitle } = await import("../src/filters.js");
  assert.equal(registerInterestTitle("Audit Placement - Register your interest"), "Audit Placement");
  assert.equal(registerInterestTitle("Accounting & Business Services Placement - Register your interest"), "Accounting & Business Services Placement");
  assert.equal(registerInterestTitle("Summer Internship Programme – Register Interest "), "Summer Internship Programme");
  assert.equal(registerInterestTitle("4-Week Internship – London - Register your interest"), "4-Week Internship – London");
  for (const title of [
    "Interest Rates Trading Internship",
    "Summer Internship - Interest Rate Derivatives",
    "Internship - Conflicts of Interest",
    "Placement - Register of Interests",
    "Cash Register Interest Analyst",
    "Register your interest",
    " - Register your interest",
    "Placement: how to register your interest",
    "We'd love you to register your interest",
    "Placement - Register your interest in Audit",
    "Placement (register your interest by Friday)",
    "",
    null,
  ]) assert.equal(registerInterestTitle(title), null, String(title));
});

test("single dates in free text, and The Trackr's month-year dates spelled out", async () => {
  const { singleDate, spellMonthYear } = await import("../src/dates.js");
  const now = new Date("2026-10-15T06:00:00Z");
  assert.equal(singleDate("20 Oct 26", now), "2026-10-20");
  assert.equal(singleDate("Thursday 23rd October 2026", now), "2026-10-23");
  assert.equal(singleDate("25 Mar", now), "2027-03-25");
  for (const text of ["Oct 26", "Sep - Nov", "23-24 Oct", "October", "2026-27"]) assert.equal(singleDate(text, now), null, text);
  assert.equal(spellMonthYear("Oct 26"), "October 2026");
  assert.equal(spellMonthYear("Sep - Nov"), "Sep - Nov");
});

test("Goldman's Get Set for GS is listed from its own page until the season ends", async () => {
  const { programmePages } = await import("../src/sources/firm-boards.js");
  const [gs] = programmePages(new Date("2026-10-15T06:00:00Z"));
  assert.equal(gs.company, "Goldman Sachs");
  assert.equal(gs.title, "Get Set for GS Spring Insight Programme");
  // Goldman is on The Trackr: not one of the "firms the big trackers miss".
  assert.equal(gs.notOnTrackr, undefined);
  assert.match(gs.details, /3-year degree · London, Birmingham · Rolling deadline/);
  assert.equal(programmePages(new Date("2027-04-01T06:00:00Z")).some((p) => p.company === "Goldman Sachs"), false);
});

test("isUnwantedForAnyYear keeps penultimate-year and graduate titles, but not apprenticeships, senior roles or law", () => {
  for (const title of ["2027 Summer Internship (Penultimate Year)", "Investment Banking Summer Analyst", "Industrial Placement 2027/28", "Off-Cycle Internship for Graduates"]) {
    assert.equal(isUnwantedForAnyYear(title, new Date("2026-11-01T00:00:00Z"), { season: "2027" }), false, title);
  }
  for (const title of ["Degree Apprenticeship", "Senior Associate Internship Manager", "Legal Summer Vacation Scheme", "Summer Internship July 2026"]) {
    assert.equal(isUnwantedForAnyYear(title, new Date("2026-11-01T00:00:00Z"), { season: "2027" }), true, title);
  }
});

test("studentRoleKind names student internships and placements, and nothing else", () => {
  const now = new Date("2026-11-01T00:00:00Z");
  const cases = {
    "2027 Summer Internship - Investment Banking": "Summer internship",
    "Markets Summer Analyst Programme": "Summer internship",
    "Quant Research Intern (Summer 2027)": "Summer internship",
    "Off-Cycle Internship - Equity Research": "Off-cycle internship",
    "Industrial Placement 2027/28 - Risk": "Placement",
    "12 Month Placement - Finance": "Placement",
    "Year in Industry: Technology": "Placement",
    "Graduate Analyst Programme": null,
    "Graduate Summer Internship": null,
    "MBA Summer Associate": null,
    "PhD Quant Research Intern": null,
    "Senior Internship Coordinator": null,
    "Internal Audit Manager": null,
    "International Payments Analyst": null,
    "Degree Apprenticeship": null,
    "Legal Summer Vacation Scheme": null,
  };
  for (const [title, kind] of Object.entries(cases)) assert.equal(studentRoleKind(title, now), kind, title);
});

test("a firm the sites spell several ways is one firm, under the name it uses itself", async () => {
  const { firmDisplayName, tidyFirmName } = await import("../src/filters.js");
  const shown = (name) => firmDisplayName(companyKey(name)) ?? tidyFirmName(name);
  const same = [
    ["J.P. Morgan", "Jpmorganchase", "JPMorgan Chase & Co."],
    ["Aon", "Aon Corporation"],
    ["Quadrature", "Quadrature Capital"],
    ["Paragon", "Paragon Banking Group"],
    ["TD Securities", "TD Bank Group"],
    ["MUFG", "MUFG Bank, Ltd."],
    ["Amazon", "Aws Emea Sarl (Uk Branch)"],
  ];
  for (const names of same) for (const name of names) assert.equal(shown(name), names[0], name);
  assert.equal(shown("Knorr-Bremse Rail Systems (UK) Ltd."), "Knorr-Bremse");
  assert.equal(shown("Platinum Peak Holdings Ltd"), "Platinum Peak");
  assert.equal(shown("Crowdstrike"), "CrowdStrike");
  assert.equal(shown("bp"), "BP");
  // Legal endings go; names that are the firm's own stay.
  assert.equal(shown("PRGX Global, Inc"), "PRGX Global");
  assert.equal(shown("Upvest GmbH"), "Upvest");
  assert.equal(shown("Waters Corporation"), "Waters Corporation");
  assert.equal(shown("Rothschild & Co"), "Rothschild & Co");
});

test("locationCountry: UK places win, look-alikes abroad aren't the UK, vague places are unknown", async () => {
  const { locationCountry } = await import("../src/filters.js");
  for (const l of ["London, UK", "Stirling", "Knutsford, Cheshire", "EC2M 4AA", "Belfast, Northern Ireland", "London; New York", "Swansea, GB"]) assert.equal(locationCountry(l), "uk", l);
  for (const l of ["Sydney, New South Wales", "Paris, Europe", "Frankfurt, EMEA", "Cambridge, MA", "Boston, New England", "London, Ontario, Canada", "Dublin, Ireland", "New York, NY"]) assert.equal(locationCountry(l), "abroad", l);
  for (const l of ["", "EMEA", "Europe", "Remote", "Multiple Locations"]) assert.equal(locationCountry(l), "unknown", l);
});

test("hasFirstYearSignal: a 'not', a master's first year, a graduation year or an academic year isn't a signal", () => {
  for (const [title, extra] of [
    ["Summer Internship 2027", "Not open to first years"],
    ["Summer Internship 2027", "Expected graduation 2028"],
    ["Off-Cycle Internship 2027/28", ""],
    ["Summer Internship 2027", "1st year master's students"],
    ["2028 Grads Summer Internship", ""],
  ]) {
    assert.ok(!hasFirstYearSignal(title, extra, OCT_2026), `${title} | ${extra}`);
  }
  assert.ok(hasFirstYearSignal("Summer Analyst 2028", "", OCT_2026));
});

test("CD&R's Spring Insight is listed from its own page, open, and not for first years", async () => {
  const { programmePages } = await import("../src/sources/firm-boards.js");
  const cdr = programmePages(new Date("2026-12-23T06:00:00Z")).find((p) => p.company === "CD&R");
  // The page's own heading, and The Trackr's name for it, so the two are one listing.
  assert.equal(cdr.title, "Private Equity Spring Insight 2027");
  assert.equal(cdr.opened, "2026-12-18");
  assert.equal(cdr.eventDate, "2027-04-07");
  assert.match(cdr.details, /London, 7–9 April 2027 · Travel and accommodation covered · For students finishing in 2027 or 2028 · Needs 8 weeks of internships/);
  assert.equal(cdr.url, "https://apptrkr.io/cdr/cdr-spring-insight-programme-2027");
  assert.equal(cdr.years.first, false);
  assert.match(cdr.years.quote, /between 2027 and 2028/);
  assert.equal(cdr.deadline, null);
  // The form stops taking applications after 22 January, so it isn't said to be open after that.
  assert.equal(programmePages(new Date("2027-01-22T06:00:00Z")).some((p) => p.company === "CD&R"), true);
  assert.equal(programmePages(new Date("2027-01-23T06:00:00Z")).some((p) => p.company === "CD&R"), false);
});

test("needsUsWorkPermit: only an advert that asks everyone for one", async () => {
  const { needsUsWorkPermit } = await import("../src/filters.js");
  for (const text of [
    "Candidates must have permanent, unrestricted U.S. work authorization",
    "<p>You must be authorized to work in the U.S. without sponsorship.</p>",
    "Applicants must be legally authorised to work in the United States.",
    "U.S. work authorization is required.",
    "Must be able to work legally in the US.",
  ]) {
    assert.ok(needsUsWorkPermit(text), text);
  }
  for (const text of [
    "",
    null,
    "You will work with colleagues in the U.S. and must be able to travel.",
    "You must be able to work closely with teams in the US.",
    "For our US offices, candidates must have U.S. work authorization.",
    "If you apply to New York you must be authorised to work in the US.",
    "Applicants to US roles must have US work authorization.",
    "You must have the right to work in the UK or the US.",
    "You must have the right to work in the UK.",
    "U.S. work authorization is not required.",
  ]) {
    assert.ok(!needsUsWorkPermit(text), String(text));
  }
});
