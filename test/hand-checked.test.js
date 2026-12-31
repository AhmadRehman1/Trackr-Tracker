import { test } from "node:test";
import assert from "node:assert/strict";
import { applyHandChecks, CDR_SPRING_INSIGHT, CHECKED_18_DEC, CHECKED_20_DEC, CHECKED_22_DEC, CHECKED_24_DEC, CHECKED_28_DEC, CHECKED_31_DEC, FIXED_7_DEC, FOR_SCHOOLS_22_DEC, HAND_CHECKED, HAND_CHECKED_UNTIL, HAND_CHECKS, NOT_UK_22_DEC, YEARS_22_DEC } from "../src/hand-checked.js";
import { CHECKED_5_DEC } from "../src/hand-checked-dec.js";
import { firstYearsOf } from "../src/years.js";

const NOW = new Date("2026-11-25T06:00:00Z");

test("applyHandChecks drops what was found closed, swaps moved links and corrects names, by title and page", () => {
  const checks = [
    { firm: "Barclays", title: "UK Corporate Banking Summer Internship Programme 2027", url: "https://barclays.example/job/JR-1", closed: true },
    { firm: "McKinsey", title: "McKinsey Discover", url: "https://www.mckinsey.example/careers/students", closed: true },
    { firm: "Expedia", title: "SDE Intern 2027", url: "https://expedia.example/details/Other_R-1?x=1", newUrl: "https://expedia.example/job/SDE_R-2" },
    { firm: "Cambridge Associates", title: "Software Engineering Internship (2027 start)", url: "https://cc.example/jobs/swe", company: "Cambridge Consultants" },
  ];
  const e = (company, title, url) => ({ company, title, url });
  const closed = e("Talentbrew", "UK Corporate  Banking Summer Internship Programme 2027", "https://barclays.example/job/JR-1?source=targetjobs");
  const sameTitleOtherPage = e("Barclays", "UK Corporate Banking Summer Internship Programme 2027", "https://barclays.example/job/JR-2");
  const discover = e("McKinsey & Company", "McKinsey Discover", "https://www.mckinsey.example/careers/students/");
  const stillOpen = e("McKinsey & Company", "Business Analyst Intern", "https://www.mckinsey.example/careers/students");
  const moved = e("Expedia", "SDE Intern 2027", "https://expedia.example/details/Other_R-1");
  const renamed = e("Cambridge Associates", "Software Engineering Internship (2027 start)", "https://cc.example/jobs/swe");
  const results = [{ entries: [closed, sameTitleOtherPage, discover, moved] }, { entries: [stillOpen, renamed] }, { error: new Error("down"), entries: [] }];

  const dropped = applyHandChecks(results, { checks, now: NOW });
  assert.deepEqual(dropped, [closed, discover]);
  assert.deepEqual(results[0].entries, [sameTitleOtherPage, moved]);
  assert.equal(moved.url, "https://expedia.example/job/SDE_R-2");
  assert.equal(renamed.company, "Cambridge Consultants");
  assert.equal(stillOpen.url, "https://www.mckinsey.example/careers/students");
  // Run again (after the links are tidied): nothing more to do.
  assert.deepEqual(applyHandChecks(results, { checks, now: NOW }), []);
});

test("applyHandChecks: checks go stale, so nothing applies after HAND_CHECKED_UNTIL", () => {
  const results = [{ entries: [{ company: "Meta", title: "Software Engineer Intern", url: "https://meta.example/students" }] }];
  const checks = [{ title: "Software Engineer Intern", url: "https://meta.example/students", closed: true }];
  assert.deepEqual(applyHandChecks(results, { checks, until: "2027-03-31", now: new Date("2027-04-01T06:00:00Z") }), []);
  assert.equal(results[0].entries.length, 1);
});

test("each check says what was found, once per listing; closed means nothing else", () => {
  assert.ok(NOW.toISOString().slice(0, 10) <= HAND_CHECKED_UNTIL);
  for (const list of [HAND_CHECKED, CHECKED_5_DEC, FIXED_7_DEC, CHECKED_18_DEC, CHECKED_20_DEC, CHECKED_22_DEC, FOR_SCHOOLS_22_DEC, YEARS_22_DEC, NOT_UK_22_DEC, CHECKED_24_DEC, CHECKED_28_DEC, CHECKED_31_DEC]) {
    const seen = new Set();
    for (const c of list) {
      assert.ok(c.title && /^https?:\/\//.test(c.url), JSON.stringify(c));
      if (c.closed) assert.deepEqual(Object.keys(c).filter((k) => !["firm", "title", "url", "closed"].includes(k)), [], JSON.stringify(c));
      else assert.ok(c.newUrl || c.company || c.years || c.kind, JSON.stringify(c));
      // A whole link, nothing after it ("/s/ (REQ8478)" was saved once, and went to a 404).
      if (c.newUrl) assert.ok(/^https?:\/\//.test(c.newUrl) && !/\s/.test(c.newUrl) && URL.canParse(c.newUrl), JSON.stringify(c));
      if (c.years) assert.ok(typeof c.years.first === "boolean" && c.years.quote, JSON.stringify(c));
      const key = `${c.title} ${c.url}`;
      assert.ok(!seen.has(key), `twice: ${key}`);
      seen.add(key);
    }
  }
  assert.deepEqual(HAND_CHECKS[0], { on: "2026-12-31", ...CHECKED_31_DEC[0] }, "the newest check first");
  // A listing is in one list only, so the order never hides a check.
  const keys = (list) => new Set(list.map((c) => `${c.title} ${c.url}`));
  const [l, m, n, a, b, c] = [[...CHECKED_31_DEC, ...CHECKED_28_DEC, ...CHECKED_24_DEC, ...CHECKED_22_DEC, ...FOR_SCHOOLS_22_DEC, ...YEARS_22_DEC, ...NOT_UK_22_DEC], CHECKED_20_DEC, CHECKED_18_DEC, FIXED_7_DEC, CHECKED_5_DEC, HAND_CHECKED].map(keys);
  for (const k of l) assert.ok(!m.has(k) && !n.has(k) && !a.has(k) && !b.has(k) && !c.has(k), `in two lists: ${k}`);
  for (const k of m) assert.ok(!n.has(k) && !a.has(k) && !b.has(k) && !c.has(k), `in two lists: ${k}`);
  for (const k of a) assert.ok(!b.has(k) && !c.has(k), `in two lists: ${k}`);
  for (const k of n) assert.ok(!a.has(k) && !b.has(k) && !c.has(k), `in two lists: ${k}`);
});

test("every hand check says which day it was made, and a card about who can apply shows it", () => {
  for (const c of HAND_CHECKS) assert.match(c.on, /^2026-(?:11|12)-\d\d$/, c.title);
  const day = (title) => HAND_CHECKS.find((c) => c.title === title)?.on;
  assert.equal(day("Get Set for GS Spring Insight Programme"), "2026-12-20");
  assert.equal(day("Quantitative Analyst Intern"), "2026-12-22");
  assert.equal(day("Discover BA Programme 2027"), "2026-12-05");
  // Two that moved lists: who they're for is from the 5 December check.
  assert.equal(day("Women in Finance Insight Week"), "2026-12-05");
  assert.equal(day("2027, Spring Insight, 1st Year Programme"), "2026-12-05");
  assert.equal(day("Explore HRT"), "2026-12-12");
  assert.equal(day("Black Heritage Insight Programme"), "2026-12-23", "its quote was copied out later than the rest of that check");
  const talos = { company: "Talos", kind: "Summer internship", title: "Quantitative Analyst Intern", url: "https://jobs.ashbyhq.com/Talos-Trading/d6d0c99a-f281-4efe-89c4-026f7f5edc2b" };
  applyHandChecks([{ entries: [talos] }], { now: NOW });
  assert.equal(talos.years.on, "2026-12-22");
  assert.match(firstYearsOf(talos).firstYearsWhy, /\(checked by hand, 22 Dec 2026\)/);
});

test("a hand check of who it's for wins over what the watcher read, and over the title", () => {
  const checks = [
    { title: "Summer Internship 2027", url: "https://firm.example/jobs/1", years: { first: false, quote: "open to students graduating in 2028" } },
    { title: "First Year Summer Internship", url: "https://firm.example/jobs/2", newUrl: "https://firm.example/careers/jobs/2", years: { first: false, quote: "penultimate year only" } },
    { title: "Analyst Intern", url: "https://firm.example/jobs/3", years: { first: true, quote: "students in any year" } },
  ];
  const one = { company: "Firm", kind: "Summer internship", title: "Summer Internship 2027", url: "https://firm.example/jobs/1", years: { first: true, quote: "all years welcome", from: "page" } };
  const two = { company: "Firm", kind: "Summer internship", title: "First Year Summer Internship", url: "https://firm.example/jobs/2" };
  const three = { company: "Firm", kind: "Off-cycle internship", title: "Analyst Intern", url: "https://firm.example/jobs/3" };
  applyHandChecks([{ entries: [one, two, three] }], { checks, now: NOW });
  assert.deepEqual(firstYearsOf(one), { firstYears: "no", firstYearsWhy: "The firm’s advert says (checked by hand): “open to students graduating in 2028”" });
  assert.equal(firstYearsOf(two).firstYears, "no", "the hand check beats a title that says first year");
  assert.equal(two.url, "https://firm.example/careers/jobs/2");
  assert.equal(firstYearsOf(three).firstYears, "yes");
  // A spring week is for first years whatever a check says.
  assert.equal(firstYearsOf({ ...three, kind: "Spring week" }).firstYears, "yes");
});

test("the 5 Dec check: the Part 1 listings labelled open to first years get the advert's answer", () => {
  const at = (title) => CHECKED_5_DEC.find((c) => c.title === title);
  assert.equal(at("Software Engineering Intern - Summer 2027").years.first, true, "Addepar: all years welcome");
  assert.equal(at("2027 Summer Internship Program - Trading").years.first, false, "Brevan Howard");
  assert.equal(at("Summer Internships 2027").closed, true, "Barclays on Higherin");
});

test("the 7 Dec fixes: renamed firms, the right firm's link, and an internship filed as a placement", () => {
  const e = (company, title, url, kind) => ({ company, title, url, kind });
  const gunvor = e("Gunvor", "Analytics Intern – Power & Gas Trading", "https://gunvorgroup.com/careers/", "Summer internship");
  const ge = e("General Electric", "GE Aerospace Finance - 12 Month Placement", "https://invent.ge/", "Placement");
  const ms = e("Morgan Stanley", "2027 Investment Management Off-cycle Internship - Sales & Distribution", "https://www.morganstanley.com/people-opportunities/students-graduates", "Placement");
  const tide = e("Tide Insurance", "2027 Summer Placement", "https://tideinsurance.com/", "Summer internship");
  const results = [{ entries: [gunvor, ge, ms, tide] }];
  assert.deepEqual(applyHandChecks(results, { now: NOW }), [tide]);
  assert.deepEqual([gunvor.company, gunvor.url], ["Centalion (formerly Gunvor)", "https://centalion.com/careers/"]);
  assert.deepEqual([ge.company, ge.url], ["GE Aerospace", "https://careers.geaerospace.com/global/en/uk-students-new-grads"]);
  assert.equal(ms.kind, "Off-cycle internship");
  assert.equal(firstYearsOf(ms).firstYears, "unclear", "an internship, so not ruled out as a placement is");
});

test("applyHandChecks: a date checked on the firm's page replaces the site's, and says who checked it", async () => {
  const { CHECKED_DATES } = await import("../src/checked-dates.js");
  const dates = [
    { title: "Consumer Internship - Leeds", url: "https://lbg.example/job/Consumer_164873", deadline: "2026-12-20", opened: "2026-11-27", mayCloseEarly: true, verified: { on: "2026-12-07", by: "firm" } },
    { title: "Spring Insight", url: "https://moelis.example/opp/508", closed: true },
    { title: "London Summer Internship", url: "https://bcg.example/uk", opens: "2027-01-01", deadline: "2027-01-24" },
  ];
  const lloyds = { company: "Lloyds Banking Group", title: "Consumer Internship - Leeds", url: "https://lbg.example/job/Consumer_164873?source=higherin", deadline: "2027-02-01" };
  const moelis = { company: "Moelis & Co", title: "Spring Insight", url: "https://moelis.example/opp/508", deadline: "2026-12-15" };
  const bcg = { company: "BCG", title: "London Summer Internship", url: "https://bcg.example/uk", deadline: null };
  const results = [{ entries: [lloyds, moelis, bcg] }];
  assert.deepEqual(applyHandChecks(results, { checks: [], dates, now: NOW }), [moelis]);
  assert.equal(lloyds.deadline, "2026-12-20");
  assert.equal(lloyds.opened, "2026-11-27");
  assert.equal(lloyds.mayCloseEarly, true);
  assert.deepEqual(lloyds.verified, { on: "2026-12-07", by: "firm" });
  assert.deepEqual(bcg.opening, { opens: "2027-01-01" });
  assert.equal(bcg.deadline, "2027-01-24");

  // Found open by hand: open on the site, but marked so it isn't emailed as "just opened".
  const aspect = { company: "Aspect Capital", title: "Finance Assistant - Placement", url: "https://aspect.example/careers", opening: { lastYear: "2025-10-01" }, details: "Not open yet here (last year it opened 1 Oct), so check the firm's site · London" };
  applyHandChecks([{ entries: [aspect] }], { checks: [], dates: [{ title: "Finance Assistant - Placement", url: "https://aspect.example/careers", open: true }], now: NOW });
  assert.equal(aspect.opening, null);
  assert.equal(aspect.checkedOpen, true);
  assert.equal(aspect.details, "London");

  // Macquarie's Technology Spring Insight had closed (8 Dec), though the 7 Dec check had it open.
  const macquarie = CHECKED_DATES.find((d) => d.firm === "Macquarie Group" && d.title === "2027 Technology Spring Insight Programme");
  assert.equal(macquarie.closed, true);
  assert.equal(macquarie.open, undefined);

  // Every real one names a page, and a date that's a real day; "firm" only where it was read there.
  for (const d of CHECKED_DATES) {
    assert.match(d.url, /^https:\/\//, d.title);
    if (d.closed || d.notOpen || d.notOpenNow) continue;
    // Found open with no closing date (or rolling): nothing to date.
    if ((d.open || d.rolling) && !d.deadline) continue;
    // Its event's date only: the firm's page gives no closing date.
    if (d.eventDate && !d.deadline) {
      assert.match(d.eventDate, /^202[67]-\d\d-\d\d$/, d.title);
      continue;
    }
    assert.match(d.deadline, /^202[67]-\d\d-\d\d$/, d.title);
    assert.ok(!Number.isNaN(Date.parse(d.deadline)), d.title);
    assert.ok(["firm", "aggregator"].includes(d.verified?.by), d.title);
  }
});

test("a listing found open by hand loses its \"not open yet\"; one found still shut stays \"opening soon\"", () => {
  const dates = [
    { title: "Engineering Internship Summer 2027", url: "https://trainline.example/careers/", open: true, deadline: "2026-12-18", verified: { on: "2026-12-07", by: "aggregator" } },
    { title: "Summer Placement 2027", url: "https://tt.example/careers", open: true, mayCloseEarly: true },
    { title: "Discovery Programme 2027", url: "https://barclays.example/early-careers", notOpen: true },
  ];
  const lastYear = { opens: null, lastYear: "2025-11-20" };
  const open = { company: "Trainline", title: "Engineering Internship Summer 2027", url: "https://trainline.example/careers", opening: lastYear, details: "Not open yet here (last year it opened 20 Nov), so check the firm's site · London" };
  const rolling = { company: "Turner & Townsend", title: "Summer Placement 2027", url: "https://tt.example/careers", opening: lastYear, details: "Not open yet (last year it opened 20 Nov)" };
  const shut = { company: "Barclays", title: "Discovery Programme 2027", url: "https://barclays.example/early-careers", opening: { opens: null, lastYear: "2025-12-01" } };
  applyHandChecks([{ entries: [open, rolling, shut] }], { checks: [], dates, now: new Date("2026-12-07T06:00:00Z") });
  assert.deepEqual([open.opening, open.details, open.deadline], [null, "London", "2026-12-18"]);
  assert.deepEqual([rolling.opening, rolling.details, rolling.mayCloseEarly], [null, null, true]);
  assert.deepEqual([shut.opening, shut.checkedNotOpen], [{ opens: null, lastYear: "2025-12-01" }, true]);
});

test("applyHandChecks: a date found rolling clears a site's past date, so it isn't left out as past", async () => {
  const { CHECKED_DATES } = await import("../src/checked-dates.js");
  const rsm = { company: "RSM", title: "Tax Internship - Hull - June 2027", url: "https://www.rsmuk.com/careers/jobs/ec365", deadline: "2026-12-18", application: { rolling: null } };
  applyHandChecks([{ entries: [rsm] }], { checks: [], now: NOW });
  assert.equal(rsm.deadline, null);
  assert.equal(rsm.mayCloseEarly, true);
  assert.equal(rsm.application.rolling, true);
  assert.ok(CHECKED_DATES.some((d) => d.firm === "Deloitte" && d.rolling));
});

test("applyHandChecks: Goldman's Get Set for GS, gone from its site, shows as not open rather than rolling", () => {
  const gs = { company: "Goldman Sachs", title: "Get Set for GS Spring Insight Programme", url: "https://www.goldmansachs.com/careers/students/programs/emea/get-set-for-gs-spring-insight-programme.html", details: "For first years on a 3-year degree · London, Birmingham · Rolling deadline", mayCloseEarly: true, application: { rolling: true } };
  // The run applies the checks twice: before the links are checked, and after.
  applyHandChecks([{ entries: [gs] }], { now: NOW });
  applyHandChecks([{ entries: [gs] }], { now: NOW });
  assert.equal(gs.url, "https://www.goldmansachs.com/careers/students/programs-and-internships");
  assert.equal(gs.details, "Not open yet · For first years on a 3-year degree · London, Birmingham");
  assert.equal(gs.mayCloseEarly, false);
  assert.equal(gs.application.rolling, null);
  assert.equal(gs.checkedNotOpen, true);
});

test("applyHandChecks: EY's Audit Industrial Placement has closed except in Belfast, which is listed on its own", () => {
  const main = { company: "EY", title: "Audit Industrial Placement - July 2027", url: "https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D78%26business-area%5B%5D%3D59&paged=1" };
  const belfast = { company: "EY", title: "Audit Industrial Placement – Northern Ireland – July 2027", url: "https://higherin.com/jobs/45996/ey/audit-industrial-placement-northern-ireland-july-2027" };
  const results = [{ entries: [main, belfast] }];
  assert.deepEqual(applyHandChecks(results, { now: NOW }), [main]);
  assert.deepEqual(results[0].entries, [belfast]);
});

// ---------------------------------------------- CD&R's one spring programme

const CDR_NOW = new Date("2026-12-23T05:45:00Z");
const CDR_FORM = "https://apptrkr.io/cdr/cdr-spring-insight-programme-2027/private-equity-spring-insight-application-2027";
const CDR_TRACKR = "trackr:ae3m3m8c82";

/** The run's own steps on The Trackr's listing of it (`trackr`) and the page kept by hand. */
async function cdrRun(trackr) {
  const { programmePages } = await import("../src/sources/firm-boards.js");
  const { dropCrossSourceDuplicates, tidyEntry } = await import("../src/pipeline.js");
  const { justOpened, settleLinks } = await import("../src/links.js");
  const { firstYearsOf } = await import("../src/years.js");
  const entry = { key: CDR_TRACKR, company: "CD&R", title: "Private Equity Spring Insight 2027", kind: "Spring week", deadline: null, eventDate: null, details: "", application: { basis: "trackr", materials: [{ name: "CV", optional: false }], stages: ["Online test", "Interview"], rolling: true, tests: [] }, ...trackr };
  const hand = programmePages(CDR_NOW).filter((p) => p.company === "CD&R").map((p) => ({ ...p, key: `firm-boards:${p.id}` }));
  assert.equal(hand.length, 1);
  const results = [{ source: { id: "trackr" }, entries: [tidyEntry(entry)] }, { source: { id: "firm-boards" }, entries: hand.map(tidyEntry) }];
  applyHandChecks(results, { now: CDR_NOW });
  dropCrossSourceDuplicates(results);
  const everything = results.flatMap((r) => r.entries);
  const notOpen = settleLinks(everything, CDR_NOW);
  applyHandChecks(results, { now: CDR_NOW });
  for (const e of everything) Object.assign(e, firstYearsOf(e));
  const seen = new Map([[CDR_TRACKR, "CD&R — Private Equity Spring Insight 2027"]]);
  return {
    listed: everything.filter((e) => !e.duplicate),
    merges: everything.filter((e) => e.duplicateOf).map((e) => [e.key, e.duplicateOf.key]),
    fresh: everything.filter((e) => !e.duplicate && !seen.has(e.key)),
    opened: justOpened(everything, { wasNotOpen: new Set([CDR_TRACKR]), notOpen, previous: seen }),
  };
}

for (const [when, trackr, link] of [
  ["not open yet and linked to CD&R's home page", { url: "https://www.cdr.com/", opening: { opens: null, lastYear: "2025-12-16" } }, CDR_SPRING_INSIGHT.url],
  ["open and linked to the form", { url: CDR_FORM, opening: null }, CDR_FORM],
]) {
  test(`CD&R's spring insight is one open listing with CD&R's own facts, when The Trackr has it ${when}`, async () => {
    const { toListing } = await import("../src/site.js");
    const { listed, merges, fresh, opened } = await cdrRun(trackr);
    assert.equal(listed.length, 1);
    // The Trackr's key stays, so everyone following it or with a status on it keeps it; anyone on the other copy is moved to it.
    assert.equal(listed[0].key, CDR_TRACKR);
    assert.deepEqual(merges, [["firm-boards:cdr-spring-insight-2027", CDR_TRACKR]]);
    // Emailed once, as just opened, and not as new as well.
    assert.deepEqual(fresh, []);
    assert.deepEqual(opened.map((e) => e.key), [CDR_TRACKR]);

    const l = toListing(listed[0]);
    assert.equal(l.url, link);
    assert.equal(l.opening, undefined);
    assert.equal(l.opened, "2026-12-18");
    assert.equal(l.eventDate, "2027-04-07");
    assert.equal(l.details, CDR_SPRING_INSIGHT.details, "once, with no 'Not open yet'");
    assert.equal(listed[0].years.first, false);
    // CD&R's page gives no closing date and doesn't say it's rolling, so neither do we.
    assert.equal(l.deadline, null);
    assert.equal(l.mayCloseEarly, undefined);
    assert.deepEqual(l.apply.flags, []);
    // The steps are still The Trackr's, and say so.
    assert.equal(l.apply.then, "Online test → Interview");
    assert.match(l.apply.credit, /The Trackr/);
  });
}

test("only CD&R's two are joined: other firms' titles that differ the same way are still two programmes", async () => {
  const { isSameProgramme } = await import("../src/filters.js");
  const { dropCrossSourceDuplicates } = await import("../src/pipeline.js");
  for (const company of ["KKR", "CD&R"]) {
    assert.equal(isSameProgramme({ company, title: "Private Equity Spring Insight 2027" }, { company, title: `${company} Spring Insight Programme 2027` }), false, company);
  }
  const L = (key, title, url) => ({ key, company: "KKR", title, url, kind: "Spring week", deadline: null, eventDate: null });
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:k", "Private Equity Spring Insight 2027", "https://www.kkr.example/")] },
    { source: { id: "firm-boards" }, entries: [L("firm-boards:k", "KKR Spring Insight Programme 2027", "https://apply.example/kkr/kkr-spring-insight-programme-2027")] },
  ];
  applyHandChecks(results, { now: CDR_NOW });
  dropCrossSourceDuplicates(results);
  assert.deepEqual(results.flatMap((r) => r.entries).map((e) => e.duplicate), [false, false]);
  // Another CD&R programme isn't touched by the check either.
  const other = { company: "CD&R", title: "Private Equity Internship Programme 2026/27", url: "https://www.cdr.com/", application: { rolling: true } };
  applyHandChecks([{ entries: [other] }], { now: CDR_NOW });
  assert.deepEqual([other.url, other.details, other.eventDate, other.application.rolling], ["https://www.cdr.com/", undefined, undefined, true]);
});

test("applyHandChecks: PKF Smith Cooper's work experience is for school pupils, so it's left out; its internship stays", () => {
  const pupils = { company: "PKF Smith Cooper", title: "Work Experience 2027", url: "https://pkfsmithcooper.teamtailor.com/jobs/8571164-work-experience-2027" };
  const internship = { company: "PKF Smith Cooper", title: "Internship - Summer 2027", url: "https://pkfsmithcooper.teamtailor.com/" };
  const results = [{ entries: [pupils, internship] }];
  assert.deepEqual(applyHandChecks(results, { now: NOW }), [pupils]);
  assert.deepEqual(results[0].entries, [internship]);
});

// ---------------------------------------------- closing dates and closed pages, 22 Dec

const DEC_23 = new Date("2026-12-23T05:45:00Z");
/** One listing as a site has it, after the run's two passes; null if it was dropped. */
function checked22(entry) {
  const results = [{ entries: [entry] }];
  applyHandChecks(results, { now: DEC_23 });
  applyHandChecks(results, { now: DEC_23 });
  return results[0].entries[0] ?? null;
}

test("the 22 Dec check: closing dates read on the firms' pages, and the three where the site's date was wrong", async () => {
  const { CHECKED_22_DEC_CLOSING } = await import("../src/checked-dates.js");
  const dates = (firm) => CHECKED_22_DEC_CLOSING.filter((d) => d.firm === firm).map((d) => {
    const e = checked22({ company: firm, title: d.title, url: `${d.url}?src=x`, deadline: firm === "Five Rings" ? "2027-01-18" : firm === "QinetiQ" ? "2027-01-21" : null, application: { rolling: null } });
    return [e.deadline, !!e.mayCloseEarly, e.verified.by];
  });
  assert.deepEqual(dates("Coppett Hill"), [["2026-12-31", false, "firm"]]);
  assert.deepEqual(dates("Burges Salmon"), [["2027-01-05", false, "firm"]]);
  assert.deepEqual(dates("PA Consulting"), [["2027-01-25", true, "firm"], [null, true, "firm"], [null, true, "firm"], [null, true, "firm"]]);
  // Read in the firm's advert on a job site, so it doesn't say "checked on the firm's page".
  assert.deepEqual(dates("Deloitte"), [["2027-01-29", false, "aggregator"]]);
  assert.deepEqual(dates("TC Group"), [["2027-01-31", false, "aggregator"]]);
  assert.deepEqual(dates("WTW"), [["2027-02-01", false, "firm"], ["2027-02-01", false, "firm"]]);
  assert.deepEqual(dates("Five Rings"), [["2027-01-04", false, "firm"]]);
  assert.deepEqual(dates("QinetiQ"), [["2027-01-29", true, "firm"], ["2027-01-29", true, "firm"]]);
});

test("the 22 Dec check: Knight Frank's internship opens on 11 January and closes on 22 February", async () => {
  const { settleLinks } = await import("../src/links.js");
  const at = (now) => {
    const e = { key: "targetjobs:job-258769", company: "Knight Frank", title: "4-Week Internship – London - Register your interest", url: "https://targetjobs.co.uk/jobs/4-week-internship-london-register-your-interest-258769", deadline: null, details: "London" };
    applyHandChecks([{ entries: [e] }], { now });
    const notOpen = settleLinks([e], now);
    applyHandChecks([{ entries: [e] }], { now });
    return [e.details, e.deadline, notOpen.has(e.key)];
  };
  assert.deepEqual(at(DEC_23).slice(0, 2), ["Opens 11 Jan · London", "2027-02-22"]);
  assert.deepEqual(at(new Date("2027-01-11T06:00:00Z")).slice(0, 2), ["London", "2027-02-22"], "open from the day");
});

test("the 22 Dec check: closed listings go, and so does the one in the US", async () => {
  const { CHECKED_22_DEC_CLOSING } = await import("../src/checked-dates.js");
  const closed = [...CHECKED_22_DEC_CLOSING.filter((d) => d.closed), ...NOT_UK_22_DEC];
  assert.deepEqual(closed.map((d) => d.firm), ["Morgan Stanley", "GIC", "GSA Capital", "Arbuthnot Latham", "Arbuthnot Latham", "Tower Research Capital", "Scotiabank", "Scotiabank", "Scotiabank", "Oliver Wyman"]);
  for (const d of closed) assert.equal(checked22({ company: d.firm, title: d.title, url: d.url }), null, d.title);
  // Morgan Stanley's other off-cycle internships are still there.
  assert.ok(checked22({ company: "Morgan Stanley", title: "2027 Off-cycle Internship - Sales & Distribution", url: "https://morganstanley.tal.net/opp/1" }));
});

test("the 22 Dec check: PwC's summer internships and Talos's aren't for first years, whatever the advert's other words", () => {
  // As TargetJobs has it: PwC's short link, which the 20 Dec check swaps for the job's own page.
  const pwc = checked22({ company: "PwC", kind: "Summer internship", title: "Summer Internship Programme 2027 - Audit & Assurance - Bristol", url: "https://pwc.to/4z906sX", years: { first: true, quote: "Most opportunities are open to all undergraduates", from: "listing" } });
  assert.equal(firstYearsOf(pwc).firstYears, "no");
  assert.match(firstYearsOf(pwc).firstYearsWhy, /penultimate year of an undergraduate or postgraduate degree/);
  const search = checked22({ company: "PwC", kind: "Summer internship", title: "Summer Internship Programme 2027 - Advisory and Consulting", url: "https://pwc.to/4z906sX" });
  assert.equal(firstYearsOf(search).firstYears, "no");
  const talos = YEARS_22_DEC.find((c) => c.firm === "Talos");
  assert.equal(firstYearsOf(checked22({ company: "Talos", kind: "Summer internship", title: talos.title, url: talos.url })).firstYears, "no");
  const gic = checked22({ company: "GIC", kind: "Spring week", title: "GIC INSPIRES – Women Mentorship Programme", url: "https://gic.careers/", details: "Singapore" });
  assert.equal(gic.years.first, false);
  assert.equal(gic.details, "Singapore · For women finishing a Bachelor's or Master's between December 2027 and July 2028");
});

test("24 Dec: Energia's trading placement has closed and its treasury one hasn't, and four closing dates were in the firms' own adverts", async () => {
  const { CHECKED_24_DEC_CLOSING } = await import("../src/checked-dates.js");
  const entry = (firm, title, url) => ({ key: title, company: firm, title, url, deadline: null, details: null });
  const energia = "https://energiagroup.current-vacancies.com/Jobs/Advert";
  // As the sites link to them, with what comes after the page's own address.
  const entries = [
    entry("Energia", "Trading Placement", `${energia}/4377746?cid=1964&t=Trading-Placement`),
    entry("Energia", "Treasury Placement Student", `${energia}/4409042?cid=1964&t=Treasury-Placement-Student`),
    ...CHECKED_24_DEC_CLOSING.slice(1).map((d) => entry(d.firm, d.title, `${d.url}?vacancyNo=VN370`)),
  ];
  const results = [{ entries }];
  assert.deepEqual(applyHandChecks(results, { now: new Date("2026-12-24T12:00:00Z") }).map((e) => e.title), ["Trading Placement"]);
  assert.deepEqual(results[0].entries.map((e) => [e.company, e.deadline, !!e.mayCloseEarly, e.verified.by]), [
    ["Energia", "2026-12-29", false, "firm"],
    ["Lidl", "2027-01-15", true, "firm"],
    ["Lidl", "2027-01-15", true, "firm"],
    ["Broadstone Corporate Benefits", "2027-01-07", true, "firm"],
  ]);
});

test("24 Dec: Optiver's FutureFocus is closed to UK students, and PwC's Women in Business says there are two dates", () => {
  const entry = (firm, title, url, deadline) => ({ key: title, company: firm, title, url, deadline, details: "Women" });
  const wib = (role) => entry("PwC", `Women in Business Programme 2027 - ${role}`, "https://pwc.to/4AIUuaw", "2027-01-15");
  const roles = ["Advisory and Consulting", "Audit, Accounting, Tax and Finance", "Risk and Compliance", "Management Consulting", "Technology Consulting", "Audit and Assurance", "Tax Services", "Actuarial Services"];
  const results = [{ entries: [entry("Optiver", "FutureFocus: Quants 2027", "https://grnh.se/z8d26oow2us", "2027-02-01"), entry("Optiver", "Software Engineer Internship (2027 Start)", "https://grnh.se/1r2jbe1d2us", null), ...roles.map(wib)] }];
  assert.deepEqual(applyHandChecks(results, { now: new Date("2026-12-25T06:00:00Z") }).map((e) => e.title), ["FutureFocus: Quants 2027"]);
  const pwc = results[0].entries.filter((e) => e.company === "PwC");
  assert.equal(pwc.length, 8);
  for (const e of pwc) {
    assert.equal(e.deadline, "2027-01-15", "the date itself is left as it was found");
    assert.equal(e.details, "Women · Another job site gives 31 December, so apply by then if you can", e.title);
  }
});

test("28 Dec: Addleshaw Goddard's schemes are open on its new site, Energia gives its date, and three pages moved", async () => {
  const { settleLinks } = await import("../src/links.js");
  const now = new Date("2026-12-29T06:00:00Z");
  const entry = (company, title, url, opening = null) => ({ key: title, company, title, url, opening, deadline: null, details: "" });
  const never = { opens: null, lastYear: null };
  const ag = (title) => entry("Addleshaw Goddard", title, "https://www.addleshawgoddard.com/en/careers/", { opens: null, lastYear: "2025-10-01" });
  const results = [{ entries: [
    ag("Easter Work Placement 2027"),
    ag("Legal Summer Vacation Scheme 2027"),
    entry("Energia Group", "Positive Energy Hub - Placement Student", "https://energiagroup.current-vacancies.com/Jobs/Advert/4379816?cid=1964&t=Positive-Energy-Hub-Placement-Student"),
    entry("Aston Martin", "Manufacturing Operations Intern 2027", "https://www.astonmartin.com/en/corporate/careers/early-careers", never),
    entry("Pell Frischmann", "Placement Engineer 2027", "https://www.pellfrischmann.com/careers/", never),
    entry("Baker Hughes", "Baker Hughes Intern Programme 2027", "https://careers.bakerhughes.com/global/en/early-careers-bh", never),
    entry("McLaren Automotive", "Engineering Intern Scheme 2027", "https://cars.mclaren.com/uk_en/careers/early-careers", never),
    entry("A&O Shearman", "Summer Internship 2027", "https://www.aoshearman.com/en/careers", { opens: null, lastYear: "2025-09-15" }),
  ] }];
  assert.deepEqual(applyHandChecks(results, { now }).map((e) => e.company), ["McLaren Automotive", "A&O Shearman"]);
  // As the run does: the links tidied, then the checks again.
  settleLinks(results[0].entries, now);
  assert.deepEqual(applyHandChecks(results, { now }), []);
  const [easter, summer, energia, ...moved] = results[0].entries;
  for (const e of [easter, summer]) {
    assert.equal(e.url, "https://earlycareers.addleshawgoddard.com/careers/placement-schemes-internships/");
    assert.deepEqual([e.deadline, e.opened, e.opening, e.verified.by, e.years.first], ["2027-01-05", "2026-10-01", null, "firm", false]);
    assert.match(e.details, /^(?:London|Leeds).* · Closes at midday$/, "open, so nothing says it isn't");
  }
  assert.equal(easter.eventDate, "2027-04-05");
  assert.deepEqual([energia.deadline, energia.mayCloseEarly, energia.verified.by], ["2027-01-31", true, "firm"]);
  assert.deepEqual(moved.map((e) => [e.url, e.details, e.deadline]), [
    ["https://astonmartincareers.com/industrial-placements", "Not open yet", null],
    ["https://pellfrischmann.com/our-careers/work-placements/", "Not open yet", null],
    ["https://careers.bakerhughes.com/global/en/Early-Careers-BakerHughes", "Not open yet", null],
  ]);
});

test("31 Dec: what the Workday check and the firms' own sites say, once each, in the firm's words", async () => {
  const { dropCrossSourceDuplicates, dropClosed } = await import("../src/pipeline.js");
  const { applyCorrections } = await import("../src/corrections.js");
  const { snapshotFromRows } = await import("../scripts/workday-from-csv.mjs");
  const now = new Date("2026-12-31T16:20:00Z");
  // The rows of that day's check that these are about.
  const row = (firm, board_url) => (title, job, location, kind, deadline = "", who_its_for = "penultimate", evidence = "") => ({ firm, board_url, title, url: `${board_url.replace(".com/", ".com/en-US/")}/job/${job}`, location, kind, deadline, who_its_for, evidence });
  const lloydsRow = row("Lloyds Banking Group", "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers");
  const barclaysRow = row("Barclays", "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays");
  const citiRow = row("Citi", "https://citi.wd5.myworkdayjobs.com/2");
  const products = [["Leeds", "Leeds-Wellington-Place", "163483-1"], ["Cardiff", "Cardiff-John-Street", "163479-1"], ["Chester", "Chester", "163488-1"], ["Manchester", "Manchester", "163467-1"]];
  const { boards } = snapshotFromRows([
    lloydsRow("Software Engineering Industrial Placement (Bristol)", "Bristol/Software-Engineering-Industrial-Placement--Bristol-_163354-1", "Bristol", "placement", "2027-01-10"),
    lloydsRow("Software Engineering Industrial Placement (Edinburgh)", "Edinburgh/Software-Engineering-Industrial-Placement---Edinburgh-_163359-1", "Edinburgh", "placement", "2027-01-10"),
    lloydsRow("Wealth & Insurance Industrial Placement (Edinburgh)", "Edinburgh/Wealth---Insurance-Industrial-Placement--Edinburgh-_163481", "Edinburgh", "placement", "2027-01-10"),
    ...products.map(([city, place, n]) => lloydsRow(`Product & Partnerships Industrial Placement (${city})`, `${place}/Product---Partnerships-Industrial-Placement---${city}-_${n}`, city, "placement", "2027-01-10")),
    lloydsRow("Imperial Work Placements - Regional", "Leeds-Wellington-Place/Imperial-Work-Placements---Regional_166436", "Leeds; Bristol", "placement", "2027-01-07", "final_or_grad"),
    lloydsRow("Imperial Work Placements", "London/Imperial-Work-Placements_166432", "London", "placement", "2027-01-07", "final_or_grad"),
    barclaysRow("2027 Customer and Digital - Data Science Summer Internship Programme London", "Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-London_JR-0000129301", "London", "summer_internship", "2027-02-26"),
    barclaysRow("2027 Customer and Digital - Data Science Summer Internship Programme Glasgow", "Glasgow-Campus/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-Glasgow_JR-0000129291", "Glasgow", "summer_internship", "2027-01-15"),
    barclaysRow("Quantitative Finance Associate Off Cycle Internship Programme 2027 London", "Canary-Wharf-1-Churchill-Place/Quantitative-Finance-Associate-Off-Cycle-Internship-Programme-2027-London_JR-0000124685", "London", "off_cycle_internship", "", "final_or_grad"),
    citiRow("Technology - Application Development, Placement Analyst, Belfast 2027", "Belfast--United-Kingdom/Technology---Application-Development--Placement-Analyst--Belfast-2027_261002927", "Belfast", "placement", "2027-01-08", "first_year"),
    citiRow("Banking, Financing, Summer Analyst, London - United Kingdom 2027", "London--United-Kingdom/Banking--Financing--Summer-Analyst--London---United-Kingdom-2027_26993182", "London", "summer_internship"),
  ], "2026-12-31");
  const board = (key) => boards[key].entries.map((e) => ({ ...e, key: `firm-boards:${e.id}` }));
  const entry = (key, company, title, url, deadline, details = "", kind = "Placement") => ({ key, company, title, url, deadline, details, kind, wide: true });
  const lbg = (job) => `https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/${job}?source=targetjobs-via-et-site`;
  const barclays = (place, n) => entry(`targetjobs:${n}`, "Barclays", `2027 Technology Analyst Summer Internship Programme - ${place}`, `https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/${place}/x_JR-${n}`, "2026-12-31", place, "Summer internship");
  const retail = entry("targetjobs:retail", "Barclays", "2027 Retail, Business and Customer Banking Summer Internship Programme - Manchester", "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Manchester-4-Piccadilly-Place/XMLNAME-2027-Retail--Business-and-Customer-Banking-Summer-Internship-Programme-Manchester_JR-0000129188", "2026-12-31", "Manchester", "Summer internship");
  const results = [
    { source: { id: "trackr" }, entries: [entry("trackr:nera", "NERA", "Summer Internship 2027", "https://careers.marsh.com/global/en/job/R_363208/NERA-Summer-Intern-2027-London", null, null, "Summer internship")] },
    { source: { id: "firm-boards" }, entries: [...board("lbg/Undergraduate_careers"), ...board("barclays/External_Career_Site_Barclays"), ...board("citi/2")] },
    { source: { id: "higherin" }, entries: [
      entry("higherin:44408", "Lloyds Banking Group", "Software Engineer Industrial Placement - Bristol", "https://higherin.com/jobs/44408/lloyds-banking-group/software-engineer-industrial-placement-bristol", "2027-01-10", "For 1st and 2nd years · Bristol"),
    ] },
    { source: { id: "targetjobs" }, entries: [
      entry("targetjobs:se", "Lloyds Banking Group", "Software Engineer Industrial Placement - Bristol", lbg("Bristol/Software-Engineering-Industrial-Placement--Bristol-_163354-1"), "2027-01-03"),
      entry("targetjobs:wi", "Lloyds Banking Group", "Wealth and Insurance Industrial Placement Scheme - Edinburgh", lbg("Edinburgh/Wealth---Insurance-Industrial-Placement--Edinburgh-_163481"), "2027-01-03"),
      barclays("Knutsford", "0000129510"), barclays("Northampton", "0000129498"), retail,
    ] },
  ];
  applyHandChecks(results, { now });
  const { dropped } = applyCorrections(results, { now });
  assert.deepEqual(dropped.map((e) => e.key), ["firm-boards:workday-lbg-166436", "firm-boards:workday-lbg-166432", "firm-boards:workday-barclays-JR-0000124685"], "only for postgraduates");
  dropClosed(results, now);
  dropCrossSourceDuplicates(results);
  const shown = results.flatMap((r) => r.entries).filter((e) => !e.duplicate);
  const by = (key) => shown.find((e) => e.key === key);

  // Lloyds: the one advert for each, closing on its own page's date and not a job site's earlier one.
  const lloyds = shown.filter((e) => e.company === "Lloyds Banking Group" && e.kind === "Placement");
  assert.deepEqual(lloyds.map((e) => e.title), ["Software Engineering Industrial Placement (Bristol)", "Software Engineering Industrial Placement (Edinburgh)", "Wealth & Insurance Industrial Placement (Edinburgh)", ...["Leeds", "Cardiff", "Chester", "Manchester"].map((c) => `Product & Partnerships Industrial Placement (${c})`)]);
  for (const e of lloyds) assert.deepEqual([e.deadline, e.mayCloseEarly, e.verified], ["2027-01-10", true, { on: "2026-12-31", by: "firm" }], e.title);

  // Barclays: live again after the date in their text, so they stay, and the two with new dates say why their page disagrees.
  assert.deepEqual(shown.filter((e) => e.key.startsWith("targetjobs:")).map((e) => [e.details, e.deadline]), [["Knutsford", "2026-12-31"], ["Northampton", "2026-12-31"], ["Manchester", "2026-12-31"]]);
  const [london, glasgow] = ["JR-0000129301", "JR-0000129291"].map((n) => by(`firm-boards:workday-barclays-${n}`));
  assert.deepEqual([london.deadline, london.details], ["2027-02-26", "London · Advertised again on 15 December · Its page still gives an old closing date, 25 September"]);
  assert.deepEqual([glasgow.deadline, glasgow.details], ["2027-01-15", "Glasgow · Advertised again on 8 December · Its page still gives an old closing date, 25 September"]);

  assert.equal(by("trackr:nera").details, "For final-year undergraduates, or master’s and PhD students in economics");
  const citi = Object.fromEntries(shown.filter((e) => e.company === "Citi").map((e) => [e.title, [e.deadline, !!e.mayCloseEarly]]));
  assert.deepEqual(citi["Technology - Application Development, Placement Analyst, Belfast 2027"], ["2027-01-08", false]);
  assert.deepEqual(citi["Banking, Financing, Summer Analyst, London - United Kingdom 2027"], [null, true], "rolling");
});
