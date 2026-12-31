import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCorrections, correctionFor, CORRECTIONS } from "../src/corrections.js";
import { checkListings, dropCrossSourceDuplicates, dropPastRounds, namesPastRound } from "../src/pipeline.js";
import { companyKey } from "../src/filters.js";

const NOW = new Date("2026-12-07T05:00:00Z");
const L = (key, company, title, extra = {}) => ({ key, company, title, url: `https://x.example/${key}`, deadline: null, eventDate: null, ...extra });
const keys = (results) => results.flatMap((r) => r.entries.filter((e) => !e.duplicate).map((e) => e.key));

test("corrections: the firm's own date replaces a wrong one on every copy, and closed ones go", () => {
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        // The same Workday job, with /en-US and a different path: still M&G's R20891.
        L("trackr:mg", "M&G", "Technology Internship", { url: "https://mgpru.wd3.myworkdayjobs.com/en-US/mandgprudential/job/London/Technology-Internship--London-_R20891", deadline: "2027-01-04" }),
        L("trackr:ow", "Oliver Wyman", "Summer Internship 2027", { url: "https://careers.marsh.com/global/en/job/R_363389/Oliver-Wyman-Summer-Internship-2027-London" }),
        // By its job number, whatever a site calls it.
        L("trackr:bar", "Barclays", "Quantitative Finance Off-Cycle Internship 2027", {
          url: "https://barclays.wd3.myworkdayjobs.com/en-US/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/Quantitative-Finance-Associate-Off-Cycle-Internship-Programme-2027-London_JR-0000124685",
          deadline: "2026-12-19",
        }),
        L("trackr:other", "M&G", "Technology Internship (Stirling)", { url: "https://mgpru.wd3.myworkdayjobs.com/mandgprudential/job/Stirling/Technology-Internship--Stirling-_R20892", deadline: "2026-12-31" }),
      ],
    },
    // Oliver Wyman's copy on Marsh McLennan's Workday board is the same job (R_363389).
    { source: { id: "firm-boards" }, entries: [L("firm-boards:ow", "Marsh McLennan", "Oliver Wyman - Summer Internship 2027 - London", { url: "https://mmc.wd1.myworkdayjobs.com/careers/job/London---Baker/Oliver-Wyman---Summer-Internship-2027---London_R_363389" })] },
  ];
  const { dropped, redated } = applyCorrections(results, { now: NOW });
  assert.deepEqual(dropped.map((e) => e.key), ["trackr:bar"]);
  assert.deepEqual(redated.map((e) => [e.key, e.deadline]), [["trackr:mg", "2026-12-31"], ["trackr:ow", "2027-01-15"], ["firm-boards:ow", "2027-01-15"]]);
  assert.equal(results[0].entries.find((e) => e.key === "trackr:other").deadline, "2026-12-31", "another job at the same firm is left alone");
});

test("corrections: Currie & Brown's apprenticeship goes, under both of the names TargetJobs gives the firm", () => {
  const title = "Finance Assistant - Year in Industry placement";
  const results = [
    {
      source: { id: "targetjobs" },
      entries: [
        L("targetjobs:job-265253", "Currie & Brown Holdings", title, { url: "https://careers.curriebrown.com/vacancies/22654/finance-assistant--year-in-industry-placement.html" }),
        L("targetjobs:job-265265", "Currie & Brown", title, { url: "https://careers.curriebrown.com/vacancies/22654/x.html" }),
        L("targetjobs:other", "Currie & Brown", "Quantity Surveying Summer Internship"),
      ],
    },
  ];
  const { dropped } = applyCorrections(results, { now: new Date("2026-12-18T05:00:00Z") });
  assert.deepEqual(dropped.map((e) => e.key), ["targetjobs:job-265253", "targetjobs:job-265265"]);
  assert.deepEqual(keys(results), ["targetjobs:other"]);
});

test("corrections: none apply after their date, and each one names a listing", () => {
  const results = [{ source: { id: "trackr" }, entries: [L("trackr:x", "MUFG", "2027 UK MUFG Work Experience Programme")] }];
  applyCorrections(results, { now: new Date("2027-04-01T05:00:00Z") });
  assert.equal(results[0].entries.length, 1);
  for (const c of CORRECTIONS) {
    assert.ok(c.firm && c.title && c.url && c.checked, c.title);
    assert.ok(!!c.closed !== !!c.deadline, `${c.title}: either closed or a deadline`);
    assert.equal(correctionFor({ company: c.firm, title: c.title, url: c.url }), c);
  }
});

test("past rounds: titles naming only a year before the current round go, unless a date is still ahead", () => {
  assert.equal(namesPastRound("London Open House 2026", NOW), true);
  assert.equal(namesPastRound("2026 STEM into Spring", NOW), true);
  assert.equal(namesPastRound("Summer Academy 2026/6", NOW), true);
  assert.equal(namesPastRound("Private Credit Intern - December 2026", NOW), true);
  assert.equal(namesPastRound("2026 | EMEA | London | FICC Off-cycle", NOW), true);
  assert.equal(namesPastRound("Industrial Placement 2026/27", NOW), false, "an academic year counts by its later year");
  assert.equal(namesPastRound("2027 Spring Insight", NOW), false);
  assert.equal(namesPastRound("Spring Insight Programme", NOW), false);
  // Before September, 2026 is still this round.
  assert.equal(namesPastRound("Summer Internship 2026", new Date("2026-03-01T00:00:00Z")), false);

  const results = [
    {
      source: { id: "trackr" },
      entries: [L("trackr:a", "Wells Fargo", "London Open House 2026"), L("trackr:b", "RBC", "2026 STEM into Spring", { eventDate: "2027-02-10" }), L("trackr:c", "UBS", "2027 Spring Insight")],
    },
  ];
  const dropped = dropPastRounds(results, NOW);
  assert.deepEqual(dropped.map((e) => e.key), ["trackr:a"]);
  assert.deepEqual(keys(results), ["trackr:b", "trackr:c"]);
});

test("duplicate firms: one firm, one name, whichever spelling a site used", () => {
  for (const [a, b] of [
    ["MUFG Bank, Ltd.", "MUFG"],
    ["BNY Mellon", "BNY"],
    ["The Bank Of New York Mellon Corporation", "BNY"],
    ["TD Bank Group", "TD Securities"],
    ["TD", "TD Securities"],
    ["Capgemini UK", "Capgemini"],
    ["Sw Group", "S&W"],
    ["Qube RT", "Qube Research & Technologies"],
  ]) {
    assert.equal(companyKey(a), companyKey(b), `${a} is ${b}`);
  }
  assert.notEqual(companyKey("TD Synnex"), companyKey("TD Securities"));

  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:1", "Qube RT", "2027 - Internship, Quantitative Research", { url: "https://www.qube-rt.com/careers/job?gh_jid=8785833002" })] },
    { source: { id: "efinancialcareers" }, entries: [L("efc:1", "MUFG Bank, Ltd.", "2027 MUFG UK Summer Analyst Programme: Structured Trading Group")] },
    { source: { id: "targetjobs" }, entries: [L("tj:1", "The Bank Of New York Mellon Corporation", "2027 BNY Summer Internship Program - Delivery")] },
  ];
  dropCrossSourceDuplicates(results);
  assert.deepEqual(
    results.flatMap((r) => r.entries.map((e) => e.company)),
    ["Qube Research & Technologies", "MUFG", "BNY"],
  );
});

test("umbrella listings: a whole programme beside two or more of its streams is a copy", () => {
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:wib", "PwC", "Women in Business", { kind: "Insight programme", url: "https://jobs.pwc.co.uk/search?keywords=women+in+business" })] },
    {
      source: { id: "targetjobs" },
      entries: [
        L("tj:all", "PwC", "Women in Business Programme 2027", { kind: "Insight programme", url: "https://pwc.to/a", deadline: "2026-12-26" }),
        L("tj:tax", "PwC", "Women in Business Programme 2027 - Tax Services", { kind: "Insight programme", url: "https://jobs.pwc.co.uk/job/EC2026137", deadline: "2026-12-12" }),
        L("tj:act", "PwC", "Women in Business Programme 2027 - Actuarial Services", { kind: "Insight programme", url: "https://jobs.pwc.co.uk/job/EC2026130", deadline: "2026-12-12" }),
        // A different programme that happens to start the same way is kept.
        L("tj:tech", "PwC", "Technology Insight Day", { kind: "Insight day", url: "https://jobs.pwc.co.uk/job/EC1" }),
      ],
    },
  ];
  dropCrossSourceDuplicates(results);
  assert.deepEqual(keys(results), ["tj:tax", "tj:act", "tj:tech"]);
});

test("the firm's own closing date wins over an aggregator's", () => {
  const job = "https://mgpru.wd3.myworkdayjobs.com/mandgprudential/job/Edinburgh/Finance-Internship--Edinburgh-_R20812";
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:mg", "M&G", "Finance Internship", { url: job, deadline: "2026-12-28" })] },
    { source: { id: "firm-boards" }, entries: [L("firm-boards:mg", "M&G", "Finance Internship (Edinburgh)", { url: job, deadline: "2026-12-31", direct: true })] },
  ];
  dropCrossSourceDuplicates(results);
  assert.deepEqual(keys(results), ["trackr:mg"]);
  assert.equal(results[0].entries[0].deadline, "2026-12-31");
});

test("checkListings: never a link to The Trackr's own site", () => {
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:a", "First Wealth", "Summer Internship 2027", { url: "https://app.the-trackr.com/job/1a98" }),
        L("trackr:b", "Clairfield", "Corporate Finance Analyst", { url: "https://app.the-trackr.com/programme/clairfield", alsoOn: [{ source: "targetjobs", url: "https://clairfield.example/jobs/1" }] }),
        L("trackr:c", "UBS", "Spring Insight", { alsoOn: [{ source: "trackr", url: "https://app.the-trackr.com/uk-finance/spring-weeks" }] }),
      ],
    },
  ];
  const { fixed, warnings } = checkListings(results, NOW);
  assert.deepEqual(keys(results), ["trackr:b", "trackr:c"]);
  assert.equal(results[0].entries[0].url, "https://clairfield.example/jobs/1");
  assert.deepEqual(results[0].entries[1].alsoOn, []);
  assert.deepEqual(fixed.trackrLinks.map((e) => e.key), ["trackr:a"]);
  assert.ok(warnings.some((w) => /only linked to The Trackr/.test(w)));
});

test("umbrella listings: one stream on another site is enough when the umbrella is only a careers search", () => {
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        // EY's search page, no date: Higherin's Assurance stream is the same programme.
        L("trackr:ey", "EY", "Discover EY – Black Heritage in Business – 2027", { kind: "Insight programme", url: "https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D73&paged=0" }),
        // The same site listing both: two programmes, both kept.
        L("trackr:visa", "Visa", "Spring Insight Day", { kind: "Spring week", url: "https://visa.example/careers" }),
        L("trackr:visa-tech", "Visa", "Spring Insight Day - Technology", { kind: "Spring week", url: "https://visa.example/careers" }),
        // An umbrella with its own closing date is a listing in its own right.
        L("trackr:aon", "Aon", "Aon Summer Internship Programme 2027", { kind: "Summer internship", url: "https://jobs.aon.example/jobs?keywords=summer", deadline: "2026-12-10" }),
        // A job's own page isn't a pointer to a search.
        L("trackr:gt", "Grant Thornton", "Audit Placement 2027", { kind: "Placement", url: "https://gt.example/job/audit-placement-2027" }),
        L("trackr:lazard", "Lazard", "Women in Finance Insight 2027", { kind: "Insight programme", url: "https://lazard.example/careers" }),
      ],
    },
    {
      source: { id: "higherin" },
      entries: [
        L("higherin:ey", "EY", "Discover EY – Black Heritage in Business (Assurance) – April 2027 intake", { kind: "Insight programme", url: "https://higherin.com/jobs/46486/ey", deadline: "2027-08-31" }),
        L("higherin:aon", "Aon", "Aon Summer Internship Programme 2027 - Insurance Actuarial Consulting & Reinsurance Analytics", { kind: "Summer internship", url: "https://higherin.com/jobs/1/aon", deadline: "2027-01-04" }),
        L("higherin:gt", "Grant Thornton", "Audit Placement 2027 - Reading", { kind: "Placement", url: "https://higherin.com/jobs/2/gt" }),
        // Another year's stream isn't this year's programme.
        L("higherin:old", "Lazard", "Women in Finance Insight 2026 (Advisory)", { kind: "Insight programme", url: "https://higherin.com/jobs/3/lazard" }),
      ],
    },
  ];
  dropCrossSourceDuplicates(results);
  const dup = Object.fromEntries(results.flatMap((r) => r.entries).map((e) => [e.key, e.duplicateOf?.key ?? null]));
  assert.equal(dup["trackr:ey"], "higherin:ey");
  assert.deepEqual(keys(results), ["trackr:visa", "trackr:visa-tech", "trackr:aon", "trackr:gt", "trackr:lazard", "higherin:ey", "higherin:aon", "higherin:gt", "higherin:old"]);
});

test("the same site listing one programme twice, on two pages, with the same title and closing date (or no dates and the same office), is one listing", () => {
  const title = "Placement Student-ESG (Environmental, Social, and Governance) Regulatory Compliance";
  const results = [
    {
      source: { id: "targetjobs" },
      entries: [
        L("tj:1", "KPIT", title, { kind: "Placement", deadline: "2026-12-23" }),
        L("tj:2", "KPIT", title.replace("-", "–"), { kind: "Placement", deadline: "2026-12-23" }),
        // No date to go by, or a different date: kept, they may be separate rounds or offices.
        L("tj:3", "Cooper Parry", "Audit Placement Year", { kind: "Placement" }),
        L("tj:4", "Cooper Parry", "Audit Placement Year", { kind: "Placement" }),
        L("tj:5", "Arup", "Engineering Placement", { kind: "Placement", deadline: "2026-12-20" }),
        L("tj:6", "Arup", "Engineering Placement", { kind: "Placement", deadline: "2027-01-31" }),
        // No dates, but plainly reposted: the same place, or a title that says it's in several.
        L("tj:7", "TJX Companies", "Risk & Compliance Placement Programme", { kind: "Placement", details: "Watford" }),
        L("tj:8", "TJX Companies", "Risk & Compliance Placement Programme", { kind: "Placement", details: "Watford" }),
        L("efc:1", "PA Consulting", "2027 Industrial Placement - Belfast", { kind: "Placement", details: "Belfast City · Posted 16 Dec" }),
        L("efc:2", "PA Consulting", "2027 Industrial Placement - Belfast", { kind: "Placement", details: "Belfast City · Posted 24 Oct" }),
        L("efc:3", "Burns & McDonnell", "Project Controls Intern (Multiple Locations, UK)", { kind: "Summer internship", details: "Birmingham · Posted 16 Dec" }),
        L("efc:4", "Burns & McDonnell", "Project Controls Intern (Multiple Locations, UK)", { kind: "Summer internship", details: "Glasgow · Posted 13 Oct" }),
        // Different places, and the title doesn't say several: kept, they may be separate offices.
        L("tj:9", "Grant Thornton", "Audit Placement", { kind: "Placement", details: "Leeds" }),
        L("tj:10", "Grant Thornton", "Audit Placement", { kind: "Placement", details: "Bristol" }),
      ],
    },
  ];
  dropCrossSourceDuplicates(results);
  assert.deepEqual(keys(results), ["tj:1", "tj:3", "tj:4", "tj:5", "tj:6", "tj:7", "efc:1", "efc:3", "tj:9", "tj:10"]);
});
