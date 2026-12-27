import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACKR_PAGE, checkLinks, cleanUrl, closedReason, deadLinkWarnings, dropGonePostings, genericLanding, isCareersPage, isSearchPage, justOpened, namesProgramme, openingNote, postingCheck, settleLinks } from "../src/links.js";

const NOW = new Date("2026-10-13T06:00:00Z");

test("cleanUrl takes a link pasted onto the end of the same site's link, and leaves addresses carried on purpose", () => {
  assert.equal(cleanUrl("https://www.bgf.co.uk/careers/https:/www.bgf.co.uk/careers/"), "https://www.bgf.co.uk/careers/");
  assert.equal(cleanUrl("https://www.example.com/job?next=https://www.example.com/x"), "https://www.example.com/job?next=https://www.example.com/x");
  assert.equal(cleanUrl("https://web.archive.org/web/2020/https://x.com/a"), "https://web.archive.org/web/2020/https://x.com/a");
});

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

test("settleLinks: a copy that isn't open itself doesn't open the listing it repeats", () => {
  // Forvis Mazars, 27 Dec 2026: Higherin's "Register your interest" page made The Trackr's listing look open, and it was emailed as "just opened".
  const spring = { key: "trackr:1", company: "Forvis Mazars", title: "Spring Insight Programme", url: "https://careers-uk.forvismazars.com/undergrads/", opening: { opens: null, lastYear: "2026-02-16" }, details: null };
  const register = { key: "higherin:1", company: "Forvis Mazars", title: "Insight Programmes 2027", url: "https://higherin.com/jobs/43790/forvis-mazars/register-your-interest-insight-programmes-2027", opening: { register: true }, duplicate: true, duplicateOf: spring };
  // IMC's second listing for the same programme isn't open on The Trackr either.
  const imc = { key: "trackr:2", company: "IMC Trading", title: "Women in Trading", url: "https://www.imc.com/eu", opening: { opens: null, lastYear: "2026-01-16" }, details: null };
  const twin = { key: "trackr:3", company: "IMC Trading", title: "Women in Technology", url: "https://www.imc.com/eu/careers", opening: { opens: null, lastYear: "2026-01-16" }, duplicate: true, duplicateOf: imc };
  const notOpen = settleLinks([spring, register, imc, twin], NOW);
  assert.deepEqual([...notOpen].sort(), ["trackr:1", "trackr:2"]);
  assert.equal(spring.url, "https://careers-uk.forvismazars.com/undergrads/", "keeps the firm's own page");
  assert.match(spring.details, /^Not open yet/);
  assert.deepEqual(justOpened([spring, register, imc, twin], { wasNotOpen: new Set(["trackr:1", "trackr:2"]), notOpen, previous: new Set(["trackr:1", "trackr:2"]) }), [], "nothing to email");
});

test("settleLinks ignores another site's copy with no real link", () => {
  const a = { key: "trackr:1", url: "https://x.com/careers", opening: { opens: null, lastYear: null }, details: "" };
  const b = { key: "targetjobs:1", url: TRACKR_PAGE, duplicate: true, duplicateOf: a };
  settleLinks([a, b], NOW);
  assert.equal(a.url, "https://x.com/careers");
  assert.equal(a.details, "Not open yet");
});

// A stand-in for fetchPage: `pages` maps a URL to { status, finalUrl?, text? }, or to null for a site that doesn't answer.
function pagesFrom(pages, asked = []) {
  return async (url) => {
    asked.push(url);
    const page = pages[url];
    if (page === null || page === undefined) return { status: null, finalUrl: null, text: "", failure: "network" };
    return { status: page.status, finalUrl: page.finalUrl ?? url, text: page.text ?? "", failure: null };
  };
}
const quick = { retryDelayMs: 0, hostExists: async () => true };

test("checkLinks: a page that's gone, or sent to the home or sign-in page, is dead; a job's advert is never swapped for the pages above it", async () => {
  const pageOf = pagesFrom({
    "https://firm.example/jobs/123-spring-week": { status: 200, finalUrl: "https://firm.example/" },
    "https://firm.example/jobs/9": { status: 200, finalUrl: "https://login.microsoftonline.com/common/oauth2/authorize?x=1" },
    "https://firm.example/jobs/10": { status: 410 },
    "https://firm.example/jobs/": { status: 200 },
    "https://walled.example/careers": { status: 403 },
    "https://ok.example/apply": { status: 200, finalUrl: "https://ok.example/apply/start" },
  });
  const entries = [
    { url: "https://firm.example/jobs/123-spring-week" },
    { url: "https://firm.example/jobs/9" },
    { url: "https://firm.example/jobs/10" },
    { url: "https://walled.example/careers" },
    { url: "https://ok.example/apply" },
  ];
  const { dead, moved, swapped } = await checkLinks(entries, { pageOf, ...quick });
  assert.equal(swapped, 0);
  assert.deepEqual(moved, []);
  assert.deepEqual(dead.map((d) => d.entry.url), ["https://firm.example/jobs/123-spring-week", "https://firm.example/jobs/9", "https://firm.example/jobs/10"]);
  assert.match(dead[0].reason, /home page/);
  assert.match(dead[1].reason, /sign-in page/);
  assert.equal(entries[2].url, "https://firm.example/jobs/10", "no parent page for a job's advert");
});

test("checkLinks: a firm's careers page that's gone has moved: the nearest page above it that's up stands in, and it's reported", async () => {
  const pageOf = pagesFrom({
    "https://bank.example/careers/students-and-graduates/": { status: 404 },
    "https://bank.example/careers/": { status: 200 },
    "https://gone.example/en/careers/early-careers": { status: 404 },
    "https://gone.example/en/careers": { status: 404 },
    "https://gone.example/en": { status: 404 },
    "https://says.example/careers/students": { status: 200, text: "<p>Applications are now closed for this programme.</p>" },
    "https://says.example/careers": { status: 200 },
    "https://about.example/about/careers": { status: 404 },
    "https://about.example/about/": { status: 200 },
  });
  const moving = { company: "Bank", title: "Spring Insight", url: "https://bank.example/careers/students-and-graduates/" };
  const lost = { company: "Gone", title: "Internship", url: "https://gone.example/en/careers/early-careers" };
  const closedHere = { company: "Says", title: "Placement", url: "https://says.example/careers/students" };
  const notCareers = { company: "About", title: "Graduate Scheme", url: "https://about.example/about/careers" };
  const { dead, moved } = await checkLinks([moving, lost, closedHere, notCareers], { pageOf, ...quick });
  assert.equal(moving.url, "https://bank.example/careers/");
  assert.deepEqual(moved.map((m) => [m.entry, m.from]), [[moving, "https://bank.example/careers/students-and-graduates/"]]);
  // Every page above gone too, or the page itself saying it's closed: dead, as before.
  // Every page above gone, the page itself saying it's closed, or only a page that isn't about careers above it: dead, as before.
  assert.deepEqual(dead.map((d) => d.entry.company).sort(), ["About", "Gone", "Says"]);
  assert.match(deadLinkWarnings(dead, [], moved).join(" "), /1 firm's careers page has moved, so its listing is kept, linked to the nearest page still up \(Bank: Spring Insight, now https:\/\/bank\.example\/careers\/\)/);
  assert.equal(isCareersPage("https://firm.example/jobs/12345"), false);
  assert.equal(isCareersPage("https://apply.firm.example/UKEarlyCareers/JobDetail/IT-Audit/23703"), false);
  assert.equal(isCareersPage("https://firm.example/careers/early-careers"), true);
});

test("checkLinks: a dead link takes the listing's own backup only when the backup passes the same check", async () => {
  const pageOf = pagesFrom({
    "https://firm.example/job/1": { status: 404 },
    "https://targetjobs.co.uk/o/1": { status: 200, text: "<h1>Spring Insight</h1><p>Apply now</p>" },
    "https://firm.example/job/2": { status: 404 },
    "https://targetjobs.co.uk/o/2": { status: 200, text: "<p>Sorry, this vacancy has expired.</p>" },
  });
  const ok = { url: "https://firm.example/job/1", fallbacks: ["https://targetjobs.co.uk/o/1"] };
  const closed = { url: "https://firm.example/job/2", fallbacks: ["https://targetjobs.co.uk/o/2"] };
  const { dead, swapped } = await checkLinks([ok, closed], { pageOf, ...quick });
  assert.equal(swapped, 1);
  assert.equal(ok.url, "https://targetjobs.co.uk/o/1");
  assert.ok(!("fallbacks" in ok));
  assert.deepEqual(dead.map((d) => d.entry), [closed]);
});

test("checkLinks: an open listing's page that says applications have closed is dead; a not-open or hand-checked one isn't read for it", async () => {
  const closedPage = { status: 200, text: "<main><h1>Analyst</h1><div class=banner>We are no longer accepting applications for this role.</div></main>" };
  const pageOf = pagesFrom({
    "https://jobs.example/1": closedPage,
    "https://careers.example/students": { status: 200, text: "<p>Applications have now closed for our 2026 programme.</p>" },
    "https://jobs.example/2": closedPage,
    "https://jobs.example/3": { status: 200, text: "<p>Applications have closed for London. Apply now for Edinburgh.</p>" },
    "https://jobs.example/4": { status: 200, text: '<script>var msg = "This job has expired";</script><p>Your session has expired.</p><p>Apply now</p>' },
  });
  const open = { company: "A", title: "Analyst", url: "https://jobs.example/1" };
  const notOpen = { company: "B", title: "Spring Week", url: "https://careers.example/students", opening: { lastYear: "2025-10-01" } };
  const handChecked = { company: "C", title: "Intern", url: "https://jobs.example/2", checkedOpen: true };
  const mixed = { company: "D", title: "Intern", url: "https://jobs.example/3" };
  const scriptOnly = { company: "E", title: "Intern", url: "https://jobs.example/4" };
  const { dead, unsure } = await checkLinks([open, notOpen, handChecked, mixed, scriptOnly], { pageOf, ...quick });
  assert.deepEqual(dead.map((d) => d.entry), [open]);
  assert.match(dead[0].reason, /no longer accepting applications/);
  assert.deepEqual(unsure.map((u) => u.entry), [mixed]);
});

test("checkLinks: slow sites, bot walls and server errors are kept; a site with no DNS record is dead", async () => {
  const asked = [];
  const pageOf = pagesFrom({ "https://busy.example/jobs/1": { status: 503 }, "https://walled.example/jobs/1": { status: 429 } }, asked);
  const hostExists = async (host) => host !== "careers.gone.example";
  const entries = [
    { url: "https://busy.example/jobs/1" },
    { url: "https://walled.example/jobs/1" },
    { url: "https://down.example/jobs/1" },
    { url: "https://careers.gone.example/home" },
  ];
  const { dead } = await checkLinks(entries, { pageOf, hostExists, retryDelayMs: 0 });
  assert.deepEqual(dead.map((d) => d.entry.url), ["https://careers.gone.example/home"]);
  assert.match(dead[0].reason, /no longer exists/);
  assert.equal(asked.filter((u) => u === "https://busy.example/jobs/1").length, 2, "a server error is tried twice");
  assert.equal(asked.filter((u) => u === "https://walled.example/jobs/1").length, 1);
});

// From the run on 11 December, when these were dropped as dead.
test("checkLinks: a short link to a firm's home page, and a bot check, aren't dead links", async () => {
  const pageOf = pagesFrom({
    // The Trackr's bit.ly links have always led to the firm's careers home page.
    "https://bit.ly/3ZopVXE": { status: 200, finalUrl: "https://www.lifeatspotify.com/?utm_source=trackr" },
    // CGI's job board sent the checker to Radware's bot check.
    "https://cgi.njoyn.com/corp/xweb/xweb.asp?Jobid=J0926-2321": { status: 200, finalUrl: "https://validate.perfdrive.com/?ssa=7ff6" },
    // A real job's page sent to the home page still is.
    "https://jobs.firm.example/job/123": { status: 200, finalUrl: "https://jobs.firm.example/" },
  });
  const entries = [{ url: "https://bit.ly/3ZopVXE" }, { url: "https://cgi.njoyn.com/corp/xweb/xweb.asp?Jobid=J0926-2321" }, { url: "https://jobs.firm.example/job/123" }];
  const { dead } = await checkLinks(entries, { pageOf, ...quick });
  assert.deepEqual(dead.map((d) => d.entry.url), ["https://jobs.firm.example/job/123"]);
});

test("isSearchPage: a careers site's filtered list of jobs, not one job's page", () => {
  // EY's student site: a list of roles, any of which may say it's closed.
  assert.equal(isSearchPage("https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D73%26sub-business-area%5B%5D%3D224&paged=0"), true);
  assert.equal(isSearchPage("https://careers.example/jobs?keywords=spring"), true);
  assert.equal(isSearchPage("https://jobs.citi.com/job/london/placement-analyst-2027/287/103687435696"), false);
  assert.equal(isSearchPage("https://boards.greenhouse.io/firm/jobs/123?gh_jid=4"), false);
});

test("checkLinks asks once for a page several listings share", async () => {
  const asked = [];
  const pageOf = pagesFrom({ "https://jobs.example/1": { status: 200 } }, asked);
  await checkLinks([{ url: "https://jobs.example/1" }, { url: "https://jobs.example/1", duplicate: true }], { pageOf, ...quick });
  assert.equal(asked.length, 1);
});

test("genericLanding: an ad link landing on the firm's job search isn't its home page (EY, 20 Dec)", () => {
  const ey = "https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D41%26location%5B%5D%3D440&paged=1&AA_tsrc=display&dclid=x&gad_source=7";
  assert.equal(genericLanding("https://ad.doubleclick.net/ddm/trackclk/N284201.140092TARGETJOBS/B36918713;dc_trk_aid=1", ey), null);
  // Only ad tags on the home page: still the home page.
  assert.equal(genericLanding("https://firm.example/careers/job/1", "https://firm.example/?utm_source=x&gclid=1"), "home page");
});

test("genericLanding: a page of its own sent to the home or sign-in page, not one that was already there", () => {
  assert.equal(genericLanding("https://firm.example/careers/job/1", "https://firm.example/en-gb/"), "home page");
  assert.equal(genericLanding("https://firm.example/careers/job/1", "https://www.firm.example/index.html"), "home page");
  assert.equal(genericLanding("https://firm.example/careers/job/1", "https://firm.example/account/login?next=/careers/job/1"), "sign-in page");
  assert.equal(genericLanding("https://firm.example/en-gb", "https://firm.example/en-gb/"), null);
  assert.equal(genericLanding("https://firm.example/careers/job/1", "https://firm.example/careers/job/1/"), null);
  assert.equal(genericLanding("https://firm.example/careers", "https://careers.firm.example/students"), null);
  assert.equal(genericLanding("https://sso.firm.example/x", "https://sso.firm.example/login"), null);
});

test("closedReason reads what a closed job's page says, not code, and never 'expired' alone", () => {
  assert.deepEqual(closedReason("<p>Applications for this role have now closed.</p>"), { quote: "applications for this role have now closed", alsoOpen: false });
  assert.equal(closedReason("<p>The position has been filled</p>").quote, "the position has been filled");
  assert.equal(closedReason("<p>This job is no longer available</p>").quote, "this job is no longer available");
  assert.equal(closedReason("<p>Your session has expired. Cookies expire after a year.</p>"), null);
  assert.equal(closedReason('<script>{"status":"applications have closed"}</script><p>Spring Week</p>'), null);
  assert.equal(closedReason("<p>Applications are open now</p>"), null);
});

test("closedReason: what a page will do once a job is filled doesn't mean it's filled", () => {
  // Cambridge Consultants' adverts, 23 Dec 2026.
  assert.equal(closedReason("<p>There is no deadline for this role, as we recruit on a rolling basis. Once the position is filled, we will close the advert.</p>"), null);
  assert.equal(closedReason("<p>We take the advert down when applications have closed.</p>"), null);
  assert.equal(closedReason("<p>If this job is no longer available, search our other roles.</p>"), null);
  assert.equal(closedReason("<p>Once applications for our 2027 Summer Internship have closed, we will be in touch.</p>"), null);
  // Said for later, then said for now: closed.
  assert.equal(closedReason("<p>Once the position is filled, we will close the advert.</p><p>This position has been filled.</p>").quote, "this position has been filled");
  assert.equal(closedReason("<p>Sorry, the position is filled.</p>").quote, "position is filled");
  // "If ..., the position has been filled" is about now.
  assert.equal(closedReason("<p>If you can read this, the position has been filled.</p>").quote, "the position has been filled");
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
  // SmartRecruiters' API asks to be left alone, so its page is read instead.
  assert.equal(postingCheck("https://jobs.smartrecruiters.com/PAConsulting/744000156257511-2027-placement").text, "https://jobs.smartrecruiters.com/PAConsulting/744000156257511-2027-placement");
  assert.equal(postingCheck("https://careers.smartrecruiters.com/PAConsulting"), null);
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
  const srUp = entry("PA Consulting", "https://jobs.smartrecruiters.com/PA/222-y");
  const srWall = entry("PA Consulting", "https://jobs.smartrecruiters.com/PA/333-z");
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
    "https://api.ashbyhq.com/posting-api/job-board/blocktech": { status: 200, body: { jobs: [{ id: "other" }] } },
  };
  const asked = [];
  const ask = async (url) => {
    asked.push(url);
    if (url.includes("oraclecloud")) return { status: 200, body: { items: url.includes("210802421") ? [{ Title: "Sales Off-cycle" }] : [] } };
    return answers[url] ?? { status: 500 };
  };
  const results = [
    { entries: [gh404, ghUp, ghDown, ghWall, srOff, srUp, srWall, handGone, handWall, careers] },
    { entries: [ashbyGone, oracleGone, oracleUp, euGone, copy] },
    { error: new Error("down"), entries: [] },
  ];
  const gone = await dropGonePostings(results, {
    ask,
    finalUrlOf: async (url) => (url.includes("baringa") ? "https://job-boards.eu.greenhouse.io/baringa?error=true" : url),
    statusOf: async (url) => (url.includes("gs.example") ? 404 : 403),
    pageOf: async (url) => (url.includes("/333") ? { status: 429, text: "" } : { status: 200, text: url.includes("/111") ? "<button disabled>Sorry, this job has expired</button>" : "<a class='js-oneclick'>I'm interested</a>" }),
  });
  assert.deepEqual(new Set(gone.map((e) => e.company)), new Set(["Graphcore", "PA Consulting", "BlockTech", "Schroders", "Baringa", "Goldman Sachs"]));
  assert.deepEqual(results[0].entries, [ghUp, ghDown, ghWall, srUp, srWall, handWall, careers]);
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
  const said = [];
  const gone = await dropGonePostings(results, { ask, workdayGapMs: 0, onWarning: (w) => said.push(w) });
  assert.deepEqual(gone.map((e) => e.title), ["Internship 1", "Internship 3"]);
  assert.equal(said.length, 1);
  assert.match(said[0], /Workday turned us away 3 times running, so \d+ Workday postings? (?:wasn't|weren't) checked/);
  assert.deepEqual(results[0].entries.map((e) => e.title), ["Internship 2", "Internship 4", "Internship 5", "Internship 6", "Internship 7", "Internship 8"]);
  assert.equal(most, 1);
  assert.ok(!asked.includes(8));
});

test("the email names dead links the owner can fix, and pages that say both closed and open", () => {
  assert.deepEqual(deadLinkWarnings([], []), []);
  const e = (title, extra = {}) => ({ company: "Firm", title, ...extra });
  const lines = deadLinkWarnings(
    [
      { entry: e("Spring Week", { opening: {} }), reason: "page not found (404)" },
      { entry: e("Analyst"), reason: "page not found (404)" },
      { entry: e("Copy", { opening: {}, duplicate: true }), reason: "page not found (404)" },
    ],
    [{ entry: e("Intern"), reason: "applications have closed" }],
  );
  assert.deepEqual(lines, [
    "Check: 1 listing was left out because its link is dead (Firm: Spring Week (page not found (404))). Find the firm's page now and add it in src/hand-checked.js.",
    'Check: 1 listing\'s page says applications have closed but also invites them, so it was kept (Firm: Intern (applications have closed)). If closed, add it to src/hand-checked.js. Its link is in today\'s run log under "Pages that say both closed and open".',
  ]);
  // More than the email shows: the run's log has every one, with its link.
  const many = deadLinkWarnings(Array.from({ length: 7 }, (_, i) => ({ entry: e(`Week ${i}`, { opening: {} }), reason: "page not found (404)" })));
  assert.match(many[0], /; and 2 more\)\. Find the firm's page now and add it in src\/hand-checked\.js\. Every one, with its link, is in today's run log under "Dropped 7 listings with a dead link"\.$/);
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

test("programmeLink reads links however their address is quoted", async () => {
  const { programmeLink } = await import("../src/links.js");
  const e = { company: "Acme", title: "Spring Insight Programme 2027", url: "https://acme.example/careers/" };
  assert.equal(programmeLink("<a href='/jobs/12345-spring-insight-2027'>Spring Insight 2027</a>", e), "https://acme.example/jobs/12345-spring-insight-2027");
  assert.equal(programmeLink("<a class=x href=/jobs/67890>Spring Insight Programme</a>", e), "https://acme.example/jobs/67890");
  assert.equal(programmeLink('<a href="javascript:void(0)">Spring Insight</a><a href="mailto:x@acme.example">Spring Insight</a>', e), null);
});

test("checkLinks: an ad link becomes the firm's page it lands on, without the ad tags", async () => {
  const ad = "https://ad.doubleclick.net/ddm/trackclk/N284201.140092TARGETJOBS/B36918713.457494061;dc_trk_aid=1";
  const landed = "https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D41&AA_tsrc=display&dclid=x&gad_source=7&gad_campaignid=9";
  const pageOf = pagesFrom({ [ad]: { status: 200, finalUrl: landed }, "https://firm.example/jobs/1": { status: 200, finalUrl: "https://firm.example/jobs/1?gclid=x" } });
  const ey = { url: ad };
  const plain = { url: "https://firm.example/jobs/1" };
  const { dead, untracked } = await checkLinks([ey, plain], { pageOf, ...quick });
  assert.deepEqual(dead, []);
  assert.equal(untracked, 1);
  assert.equal(ey.url, "https://ukstudents.ey.com/?jobs=%26program%5B%5D%3D41");
  assert.equal(plain.url, "https://firm.example/jobs/1", "a firm's own link is left as it is");
});

test("closedReason: more ways a page says it has closed (all seen 22 Dec 2026)", () => {
  for (const text of [
    "This program is no longer active.",
    "This competition has now closed",
    "Thank you for your interest. We are currently not accepting any further applicants for this role.",
    "Sorry, we couldn&rsquo;t find the vacancy you are looking for. If you bookmarked this page, this vacancy may have expired.",
  ]) assert.equal(closedReason(`<p>${text}</p>`)?.alsoOpen, false, text);
  for (const text of ["The programme closes with a final presentation.", "We're not accepting new applications from agencies.", "The internship has closed-door sessions with partners."]) assert.equal(closedReason(`<p>${text}</p>`), null, text);
});

test("namesProgramme: a named programme that has closed is this listing only when the words and year fit", () => {
  const gic = { company: "GIC", title: "GIC Internship Programme 2027" };
  assert.ok(namesProgramme("2027 gic internship programme", gic));
  assert.ok(namesProgramme("our internship", gic));
  assert.ok(!namesProgramme("2026 gic internship programme", gic), "last year's round");
  assert.ok(!namesProgramme("gic professionals programme", gic), "another programme");
  assert.ok(!namesProgramme("all programmes", gic), "too vague to say");
  assert.ok(!namesProgramme("2026 summer internships", { company: "Firm", title: "Summer Internship" }), "a year the listing doesn't have");
});

test("checkLinks: a page closing a programme by name drops that one only, and never one the page also invites applications for", async () => {
  const L = (title, url) => ({ company: "GIC", title, url });
  const closed = L("GIC Internship Programme 2027", "https://gic.example/programme");
  const other = L("GIC Professionals Programme 2027", "https://gic.example/programme");
  const next = L("Summer Internship 2027", "https://firm.example/summer");
  const both = L("Spring Internship 2027", "https://firm.example/spring");
  const pages = {
    "https://gic.example/programme": "<p>Applications for 2027 GIC Internship Programme are now closed.</p>",
    "https://firm.example/summer": "<p>Applications for our 2026 summer internship are now closed.</p>",
    "https://firm.example/spring": "<p>Applications for our spring internship are now closed. Applications for our summer internship are now open.</p>",
  };
  const pageOf = async (url) => ({ status: 200, finalUrl: url, text: pages[url], failure: null });
  const { dead, unsure } = await checkLinks([closed, other, next, both], { pageOf, hostExists: async () => true, retryDelayMs: 0 });
  assert.deepEqual(dead.map((d) => [d.entry, d.reason]), [[closed, 'the page says "applications for 2027 gic internship programme are now closed"']]);
  assert.deepEqual(unsure.map((u) => u.entry), [both]);
});

test("closed to UK applicants is closed, even on a page inviting everyone else", async () => {
  const optiver = "<p>Application deadline: Feb 1, 2027</p><a>Apply now</a><p>Applications for UK and Republic of Ireland university applicants are now closed. Only EU university applicants are eligible for this programme.</p>";
  assert.deepEqual(closedReason(optiver), { quote: "applications for uk and republic of ireland university applicants are now closed", alsoOpen: false, here: true });
  for (const said of ["This programme is closed to UK students.", "UK applications are now closed.", "Applications from UK-based candidates have closed."]) assert.equal(closedReason(said)?.here, true, said);
  for (const said of [
    "Once applications for UK students are closed we will be in touch.",
    "Applications are open to UK students. Our US programme has a later start.",
    "Our UK office is closed on bank holidays, so students should call in January.",
    "Applications for non-UK students are handled by our global team.",
  ]) assert.equal(closedReason(said), null, said);
  assert.equal(closedReason("Applications for UK Spring Week are now closed").here, undefined, "a programme's name, compared with the listing's");

  const pages = {
    "https://firm.example/jobs/quants-2027-12345": optiver,
    // A page about all its programmes, and one talking of last year's.
    "https://firm.example/careers/students": "<p>UK applications are now closed.</p>",
    "https://firm.example/jobs/insight-2027-67890": "<p>Applications for UK students for 2026 are now closed.</p>",
  };
  const entries = Object.keys(pages).map((url, i) => ({ key: `trackr:${i}`, company: "Optiver", title: "FutureFocus: Quants 2027", url }));
  const { dead, unsure } = await checkLinks(entries, { pageOf: async (url) => ({ status: 200, text: pages[url], finalUrl: url }), ...quick });
  assert.deepEqual(dead.map((d) => [d.entry.key, d.reason]), [["trackr:0", 'the page says "applications for uk and republic of ireland university applicants are now closed"']]);
  assert.deepEqual(unsure.map((u) => u.entry.key).sort(), ["trackr:1", "trackr:2"]);
});
