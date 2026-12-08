import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACKR_PAGE, cleanUrl, deadSiteWarning, dropGonePostings, justOpened, openingNote, postingCheck, repairLinks, settleLinks } from "../src/links.js";

const NOW = new Date("2026-10-13T06:00:00Z");

test("cleanUrl drops tracking parameters and rejects non-links", () => {
  assert.equal(
    cleanUrl(" https://www.nomura.com/careers/?utm_source=Trackr&utm_medium=tracker&x=1 "),
    "https://www.nomura.com/careers/?x=1",
  );
  assert.equal(cleanUrl("https://careers.sky.com/earlycareers"), "https://careers.sky.com/earlycareers");
  assert.equal(
    cleanUrl("https://jpmc.example/jobs?keyword=spring&iis=Trackr&sType=Trackr&gh_src=trackr&trid=Trackr"),
    "https://jpmc.example/jobs?keyword=spring",
  );
  assert.equal(
    cleanUrl("https://www.gresearch.com/early-careers/?_hsenc=abc&_hsmi=144698052&gclid=x&role=quant"),
    "https://www.gresearch.com/early-careers/?role=quant",
  );
  // A Workday job's own page, not its application form.
  assert.equal(
    cleanUrl("https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Technology--Summer-Analyst-2027_261007037/apply"),
    "https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Technology--Summer-Analyst-2027_261007037",
  );
  assert.equal(cleanUrl(""), null);
  assert.equal(cleanUrl(null), null);
  assert.equal(cleanUrl("javascript:alert(1)"), null);
});

test("openingNote: a known opening date, else last year's as a guide", () => {
  assert.equal(openingNote(null, NOW), null);
  assert.equal(openingNote({ opens: "2026-11-03", lastYear: null }, NOW), "Opens 3 Nov");
  // Last year's date is still ahead this year.
  assert.equal(openingNote({ opens: null, lastYear: "2025-12-01" }, NOW), "Not open yet (last year it opened 1 Dec)");
  // A year on from it has passed: it may well be open, so check the firm.
  assert.equal(openingNote({ opens: null, lastYear: "2025-08-31" }, NOW), "Not open yet here (last year it opened 31 Aug), so check the firm's site");
  // Its own opening date has come, with nothing to say otherwise: it's open.
  assert.equal(openingNote({ opens: "2026-10-01", lastYear: null }, NOW), null);
});

test("settleLinks: a not-yet-open listing takes another site's page, preferring the firm's own", () => {
  const citi = { key: "trackr:1", company: "Citi", url: "https://careers.citigroup.com/", opening: { opens: null, lastYear: "2025-09-01" }, details: "" };
  const higherin = { key: "higherin:9", url: "https://higherin.com/jobs/9", duplicate: true, duplicateOf: citi };
  const firm = { key: "firm-boards:3", url: "https://citi.example/apply/3", direct: true, duplicate: true, duplicateOf: citi };
  const bp = { key: "trackr:2", company: "bp", url: "https://careers.bp.com/early-careers", opening: { opens: null, lastYear: "2025-10-20" }, details: "In person" };
  const open = { key: "trackr:3", company: "UBS", url: "https://jobs.ubs.com/1", opening: null, details: "" };
  const notOpen = settleLinks([citi, bp, open, higherin, firm], NOW);

  assert.equal(citi.url, "https://citi.example/apply/3");
  assert.equal(citi.opening, null);
  assert.equal(citi.details, "");
  assert.equal(bp.details, "Not open yet (last year it opened 20 Oct) · In person");
  assert.deepEqual([...notOpen], ["trackr:2"]);
});

test("settleLinks ignores another site's copy with no real link", () => {
  const a = { key: "trackr:1", url: "https://x.com/careers", opening: { opens: null, lastYear: null }, details: "" };
  const b = { key: "targetjobs:1", url: TRACKR_PAGE, duplicate: true, duplicateOf: a };
  settleLinks([a, b], NOW);
  assert.equal(a.url, "https://x.com/careers");
  assert.equal(a.details, "Not open yet");
});

test("repairLinks swaps dead links for a working backup or the nearest page above, and leaves bot walls alone", async () => {
  const codes = {
    "https://dead.example/careers/students/2027": 404,
    "https://dead.example/careers/students/": 404,
    "https://dead.example/careers/": 200,
    "https://walled.example/careers": 403,
    "https://firm.example/job/1": 404,
    "https://boards.greenhouse.io/embed/job_app?for=firm&token=1": 200,
    "https://ok.example/apply": 200,
    "https://board.example/firm/events/meet-us": 404,
    "https://board.example/firm/events/": 404,
    "https://board.example/firm/": 200,
  };
  const seen = [];
  const statusOf = async (url) => {
    seen.push(url);
    return codes[url] ?? 500;
  };
  const entries = [
    { url: "https://dead.example/careers/students/2027", opening: {} },
    { url: "https://walled.example/careers", opening: {} },
    { url: "https://firm.example/job/1", fallbacks: ["https://boards.greenhouse.io/embed/job_app?for=firm&token=1"] },
    { url: "https://ok.example/apply" },
    // An event page taken down: the firm's page on the same site instead.
    { url: "https://board.example/firm/events/meet-us" },
    { url: "https://dead.example/careers/", opening: {}, duplicate: true },
  ];
  const swapped = await repairLinks(entries, { statusOf });
  assert.equal(swapped, 3);
  assert.equal(entries[0].url, "https://dead.example/careers/");
  assert.equal(entries[1].url, "https://walled.example/careers");
  assert.equal(entries[2].url, "https://boards.greenhouse.io/embed/job_app?for=firm&token=1");
  assert.ok(!("fallbacks" in entries[2]));
  assert.equal(entries[3].url, "https://ok.example/apply");
  assert.equal(entries[4].url, "https://board.example/firm/");
});

test("repairLinks: a dead ad-tracker link takes its backup, never the tracker's own pages", async () => {
  const ad = "https://ad.doubleclick.net/ddm/clk/652781339;458852187;b";
  const statusOf = async (u) => (u === ad ? 404 : u.includes("doubleclick") ? 400 : 200);
  const withBackup = [{ url: ad, fallbacks: ["https://targetjobs.co.uk/jobs/deloitte-leeds"] }];
  assert.equal(await repairLinks(withBackup, { statusOf }), 1);
  assert.equal(withBackup[0].url, "https://targetjobs.co.uk/jobs/deloitte-leeds");
  const without = [{ url: ad }];
  assert.equal(await repairLinks(without, { statusOf }), 0);
  assert.equal(without[0].url, ad);
});

test("repairLinks: a slow site counts as working; an unreachable one with no working backup keeps its link", async () => {
  const entries = [{ url: "https://gone.example/careers", opening: {} }];
  assert.equal(await repairLinks(entries, { statusOf: async () => null }), 0);
  assert.equal(entries[0].url, "https://gone.example/careers");
  const slow = [{ url: "https://slow.example/careers", opening: {} }];
  assert.equal(await repairLinks(slow, { statusOf: async (u) => (u.includes("slow") ? "timeout" : 200) }), 0);
  assert.equal(slow[0].url, "https://slow.example/careers");
});

test("settleLinks: a link to search results gives way to the firm's own page, but not to another aggregator", () => {
  const search = "https://jpmc.example/jobs?keyword=%22spring+insights%22";
  const a = { key: "trackr:1", url: search, opening: null, details: "" };
  const listing = { key: "higherin:1", url: "https://higherin.com/jobs/1", duplicate: true, duplicateOf: a };
  settleLinks([a, listing], NOW);
  assert.equal(a.url, search);
  const own = { key: "firm-boards:1", url: "https://jpmc.example/job/210795482", direct: true, duplicate: true, duplicateOf: a };
  settleLinks([a, own], NOW);
  assert.equal(a.url, "https://jpmc.example/job/210795482");
  assert.equal(a.details, "");
});

test("an event dated by month and year (\"Oct 26\") is over once that month has passed", async () => {
  const { monthYearIsOver } = await import("../src/dates.js");
  assert.equal(monthYearIsOver("Oct 26", new Date("2026-10-31T12:00:00Z")), false);
  assert.equal(monthYearIsOver("Oct 26", new Date("2026-11-01T00:00:00Z")), true);
  assert.equal(monthYearIsOver("Sep - Oct", new Date("2026-11-01T00:00:00Z")), false, "a range is monthRangeIsOver's job");
});

test("register-interest listings say so, and count as not open", () => {
  assert.equal(openingNote({ register: true }), "Register interest");
  const entries = [{ key: "higherin:1", title: "Discover EY Insight Programme 2027", url: "https://higherin.com/jobs/1", opening: { register: true }, details: "Leeds" }];
  const notOpen = settleLinks(entries);
  assert.ok(notOpen.has("higherin:1"));
  assert.equal(entries[0].details, "Register interest · Leeds");
});

test("past last year's opening date: looked for on the firm's page every run", async () => {
  const { isOverdue, recheckOverdue, programmeLink } = await import("../src/links.js");
  const now = new Date("2026-10-15T06:00:00Z");
  assert.ok(isOverdue({ opens: null, lastYear: "2025-10-12" }, now));
  assert.ok(!isOverdue({ opens: null, lastYear: "2025-11-03" }, now));
  assert.ok(!isOverdue({ opens: null, lastYear: null }, now));

  const page = `<a href="/careers">Careers</a>
    <a href="/en_US/careers/JobDetail?jobId=24250">2027 Spring Insight Programme</a>
    <a href="/en_US/careers/JobDetail?jobId=99">2027 Technology Graduate Programme</a>`;
  const general = { company: "Macquarie Group", title: "2027 Spring Insight Programme", url: "https://recruitment.macquarie.com/careers", opening: { opens: null, lastYear: "2025-10-11" } };
  const tech = { company: "Macquarie Group", title: "2027 Technology Spring Insight Programme", url: "https://recruitment.macquarie.com/careers", opening: { opens: null, lastYear: "2025-10-13" } };
  assert.equal(programmeLink(page, general), "https://recruitment.macquarie.com/en_US/careers/JobDetail?jobId=24250");
  assert.equal(programmeLink(page, tech), null);

  const found = await recheckOverdue([general, tech], { pageOf: async () => page, now });
  assert.equal(found, 1);
  assert.equal(general.opening, null);
  assert.ok(tech.opening, "not on the page yet, so still not open");
  // A page that's down is just tried again next run.
  const again = { ...tech };
  assert.equal(await recheckOverdue([again], { pageOf: async () => { throw new Error("down"); }, now }), 0);
});

test("postingCheck asks each job board's own API, and nothing for other sites", () => {
  assert.equal(postingCheck("https://job-boards.greenhouse.io/graphcore/jobs/8894868002?gh_jid=1").api, "https://boards-api.greenhouse.io/v1/boards/graphcore/jobs/8894868002");
  assert.equal(postingCheck("https://jobs.eu.lever.co/cirrus/8a27643f-35d8-44f2-b8f3-2318a3d26d4d").api, "https://api.eu.lever.co/v0/postings/cirrus/8a27643f-35d8-44f2-b8f3-2318a3d26d4d");
  assert.equal(postingCheck("https://jobs.lever.co/harrisonst/98f7e3e7-9145-43a2-bc26-ee7f9fa9de0c").api, "https://api.lever.co/v0/postings/harrisonst/98f7e3e7-9145-43a2-bc26-ee7f9fa9de0c");
  assert.equal(postingCheck("https://jobs.smartrecruiters.com/PAConsulting/744000156257511-2027-placement").api, "https://api.smartrecruiters.com/v1/companies/PAConsulting/postings/744000156257511");
  assert.equal(postingCheck("https://apply.workable.com/focusrite/j/BFA6731604").api, "https://apply.workable.com/api/v2/accounts/focusrite/jobs/BFA6731604");
  assert.match(postingCheck("https://ekbq.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2/requisitions/preview/1953").api, /finder=ById;Id=%221953%22,siteNumber=CX_2$/);
  assert.equal(postingCheck("https://job-boards.eu.greenhouse.io/baringa/jobs/5028472101").page, "https://job-boards.eu.greenhouse.io/baringa/jobs/5028472101");
  assert.equal(
    postingCheck("https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Birmingham-One-Snow-Hill/UK-Corporate-Banking_JR-0000124204").api,
    "https://barclays.wd3.myworkdayjobs.com/wday/cxs/barclays/External_Career_Site_Barclays/job/Birmingham-One-Snow-Hill/UK-Corporate-Banking_JR-0000124204",
  );
  assert.equal(postingCheck("https://mufgub.wd3.myworkdayjobs.com/en-US/MUFG-EarlyCareers/job/X_1-WD").api, "https://mufgub.wd3.myworkdayjobs.com/wday/cxs/mufgub/MUFG-EarlyCareers/job/X_1-WD");
  // A careers page, or a Workday board's front page, says nothing for certain.
  assert.equal(postingCheck("https://www.goldmansachs.com/careers/students/programs/"), null);
  assert.equal(postingCheck("https://mmc.wd1.myworkdayjobs.com/Careers"), null);
  assert.equal(postingCheck("not a link"), null);
});

test("dropGonePostings drops what the job board says has gone, and only on a definite answer", async () => {
  const entry = (company, url, extra = {}) => ({ company, title: "Internship", url, ...extra });
  const gh404 = entry("Graphcore", "https://job-boards.greenhouse.io/graphcore/jobs/1");
  const ghUp = entry("Graphcore", "https://job-boards.greenhouse.io/graphcore/jobs/2");
  const ghDown = entry("Graphcore", "https://job-boards.greenhouse.io/graphcore/jobs/3"); // the API is down today
  const ghWall = entry("Graphcore", "https://job-boards.greenhouse.io/graphcore/jobs/4"); // turned away
  const srOff = entry("PA Consulting", "https://jobs.smartrecruiters.com/PA/111-x");
  const ashbyGone = entry("BlockTech", "https://jobs.ashbyhq.com/blocktech/b170f716-113b-4e6e-a883-473f3cabf062");
  const oracleGone = entry("Schroders", "https://ekbq.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2/job/1940");
  const oracleUp = entry("J.P. Morgan", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/210802421");
  const euGone = entry("Baringa", "https://job-boards.eu.greenhouse.io/baringa/jobs/5");
  const handGone = entry("Goldman Sachs", "https://gs.example/get-set.html", { handKept: true });
  const handWall = entry("Firm", "https://walled.example/programme.html", { handKept: true });
  const careers = entry("Point72", "https://point72.example/academy/");
  const copy = entry("Graphcore", gh404.url, { duplicate: true });
  const answers = {
    "https://boards-api.greenhouse.io/v1/boards/graphcore/jobs/1": { status: 404 },
    "https://boards-api.greenhouse.io/v1/boards/graphcore/jobs/2": { status: 200, body: { title: "Intern" } },
    "https://boards-api.greenhouse.io/v1/boards/graphcore/jobs/3": { status: null },
    "https://boards-api.greenhouse.io/v1/boards/graphcore/jobs/4": { status: 429 },
    "https://api.smartrecruiters.com/v1/companies/PA/postings/111": { status: 200, body: { active: false } },
    "https://api.ashbyhq.com/posting-api/job-board/blocktech": { status: 200, body: { jobs: [{ id: "other" }] } },
  };
  const asked = [];
  const ask = async (url) => {
    asked.push(url);
    if (url.includes("oraclecloud")) return { status: 200, body: { items: url.includes("210802421") ? [{ Title: "Sales Off-cycle" }] : [] } };
    return answers[url] ?? { status: 500 };
  };
  const results = [
    { entries: [gh404, ghUp, ghDown, ghWall, srOff, handGone, handWall, careers] },
    { entries: [ashbyGone, oracleGone, oracleUp, euGone, copy] },
    { error: new Error("down"), entries: [] },
  ];
  const gone = await dropGonePostings(results, {
    ask,
    finalUrlOf: async (url) => (url.includes("baringa") ? "https://job-boards.eu.greenhouse.io/baringa?error=true" : url),
    statusOf: async (url) => (url.includes("gs.example") ? 404 : 403),
  });
  assert.deepEqual(new Set(gone.map((e) => e.company)), new Set(["Graphcore", "PA Consulting", "BlockTech", "Schroders", "Baringa", "Goldman Sachs"]));
  assert.deepEqual(results[0].entries, [ghUp, ghDown, ghWall, handWall, careers]);
  assert.deepEqual(results[1].entries, [oracleUp]);
  // The same API is asked once, however many listings share it.
  assert.equal(asked.filter((u) => u.endsWith("/jobs/1")).length, 1);
});

test("dropGonePostings: Workday, asked one at a time, says a job has gone with error S22; three refusals in a row stop it for the day", async () => {
  const wd = (n) => ({ company: "Barclays", title: `Internship ${n}`, url: `https://barclays.wd3.myworkdayjobs.com/External/job/London/Job_JR-${n}` });
  const entries = [wd(1), wd(2), wd(3), wd(4), wd(5), wd(6), wd(7), wd(8)];
  const answers = {
    1: { status: 403, body: { errorCode: "S22", httpStatus: 403, message: "permission denied" } }, // taken down
    2: { status: 200, body: { jobPostingInfo: { title: "Internship 2", canApply: true } } }, // live
    3: { status: 404, body: { errorCode: "S21" } }, // never there
    4: { status: 403, body: null }, // a bot wall, not Workday's answer
    5: { status: 429, body: null },
    6: { status: 429, body: null },
    7: { status: 429, body: null },
    8: { status: 403, body: { errorCode: "S22" } }, // not asked: Workday said no three times running
  };
  let inFlight = 0;
  let most = 0;
  const asked = [];
  const ask = async (url) => {
    const n = Number(url.match(/JR-(\d+)$/)[1]);
    asked.push(n);
    most = Math.max(most, ++inFlight);
    await new Promise((r) => setTimeout(r, 5));
    inFlight--;
    return answers[n];
  };
  const results = [{ entries }];
  const gone = await dropGonePostings(results, { ask, workdayGapMs: 0 });
  assert.deepEqual(gone.map((e) => e.title), ["Internship 1", "Internship 3"]);
  assert.deepEqual(results[0].entries.map((e) => e.title), ["Internship 2", "Internship 4", "Internship 5", "Internship 6", "Internship 7", "Internship 8"]);
  assert.equal(most, 1);
  assert.ok(!asked.includes(8));
});

test("repairLinks: a listing still on a site that no longer exists is reported, once its backups fail too", async () => {
  const statusOf = async (u) => (u.includes("gone.example") ? null : u.includes("slow.example") ? null : 200);
  const hostExists = async (host) => host !== "careers.gone.example";
  const gone = { company: "Firm", title: "Finance Intern", url: "https://careers.gone.example/home" };
  const down = { company: "Other", title: "Analyst", url: "https://slow.example/jobs/1" };
  const fine = { company: "Fine", title: "Intern", url: "https://fine.example/jobs/1" };
  const dead = [];
  await repairLinks([gone, down, fine], { statusOf, hostExists, onDead: (e) => dead.push(e) });
  assert.deepEqual(dead, [gone], "a site that's only down today isn't reported");
});

test("the email's dead-site line names each listing and its site, and leaves out copies", () => {
  assert.deepEqual(deadSiteWarning([]), []);
  const e = (company, title, url, duplicate = false) => ({ company, title, url, duplicate });
  assert.deepEqual(deadSiteWarning([e("Liberty Global", "Finance Intern", "https://careers.libertyglobal.com/gb/en/home"), e("Liberty Global", "Finance Intern", "https://x.example/", true)]), [
    "Check: 1 listing links to a site that no longer exists (Liberty Global: Finance Intern (careers.libertyglobal.com)). Find the firm's careers page now and add it in src/hand-checked.js.",
  ]);
});

test("just opened: only what the sites show opening since last run, not what a hand check found open", () => {
  const e = (key, extra = {}) => ({ key, company: key, title: "Spring Week", ...extra });
  const opened = e("trackr:opened");
  // Macquarie's Technology Spring Insight on 8 Dec 2026: marked open by a hand check, and emailed as "just opened" though it had closed.
  const checked = e("trackr:macquarie", { checkedOpen: true });
  const still = e("trackr:still");
  const brandNew = e("trackr:new");
  const copy = e("higherin:copy", { duplicate: true });
  const wasNotOpen = new Set(["trackr:opened", "trackr:macquarie", "trackr:still", "higherin:copy"]);
  const notOpen = new Set(["trackr:still"]);
  const previous = new Set(["trackr:opened", "trackr:macquarie", "trackr:still", "higherin:copy"]);
  assert.deepEqual(justOpened([opened, checked, still, brandNew, copy], { wasNotOpen, notOpen, previous }), [opened]);
});
