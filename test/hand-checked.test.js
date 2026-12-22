import { test } from "node:test";
import assert from "node:assert/strict";
import { applyHandChecks, CHECKED_18_DEC, CHECKED_20_DEC, FIXED_7_DEC, HAND_CHECKED, HAND_CHECKED_UNTIL, HAND_CHECKS } from "../src/hand-checked.js";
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
  for (const list of [HAND_CHECKED, CHECKED_5_DEC, FIXED_7_DEC, CHECKED_18_DEC, CHECKED_20_DEC]) {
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
  assert.equal(HAND_CHECKS[0], CHECKED_20_DEC[0], "the newest check first");
  // A listing is in one list only, so the order never hides a check.
  const keys = (list) => new Set(list.map((c) => `${c.title} ${c.url}`));
  const [m, n, a, b, c] = [CHECKED_20_DEC, CHECKED_18_DEC, FIXED_7_DEC, CHECKED_5_DEC, HAND_CHECKED].map(keys);
  for (const k of m) assert.ok(!n.has(k) && !a.has(k) && !b.has(k) && !c.has(k), `in two lists: ${k}`);
  for (const k of a) assert.ok(!b.has(k) && !c.has(k), `in two lists: ${k}`);
  for (const k of n) assert.ok(!a.has(k) && !b.has(k) && !c.has(k), `in two lists: ${k}`);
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
  assert.deepEqual(firstYearsOf(one), { firstYears: "no", firstYearsWhy: "The firm’s advert says (checked by hand, 5 Dec 2026): “open to students graduating in 2028”" });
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
