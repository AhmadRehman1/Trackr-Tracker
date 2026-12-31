import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

// The firms' job boards (Greenhouse, Lever, Ashby, SmartRecruiters, Workday,
// Oracle and Goldman's own site), faked with undici's MockAgent: one handler
// answers every request, from the routes a test gives it, and every other
// board gets an empty list. As in sources.test.js, the proxy variables are
// cleared before http.js is imported.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;

const { MockAgent, setGlobalDispatcher, getGlobalDispatcher } = await import("undici");
const { default: firmBoards, programmePages, summarise, tryBoard, WORKDAY, WORKDAY_SNAPSHOT, WORKABLE, inTurn, readWorkdayBoards, readWorkdaySnapshot } = await import("../src/sources/firm-boards.js");
const { mkdtemp, writeFile } = await import("node:fs/promises");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
const { pathToFileURL } = await import("node:url");
// The tests' Workday answers are the fake web's: never data/workday.json from a real run.
WORKDAY_SNAPSHOT.path = pathToFileURL(join(tmpdir(), "no-such-workday-snapshot.json"));
// Nor the careers boards real listings have linked to.
const { FOUND_BOARDS } = await import("../src/boards.js");
FOUND_BOARDS.path = pathToFileURL(join(tmpdir(), "no-such-boards.json"));
const { RETRY } = await import("../src/http.js");
const { SMARTRECRUITERS } = await import("../src/smartrecruiters.js");
SMARTRECRUITERS.gapMs = 0;
WORKDAY.gapMs = 0;
RETRY.delayMs = 1;
RETRY.slowDownMs = 1;

const original = getGlobalDispatcher();
after(() => setGlobalDispatcher(original));

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// What each kind of board answers when it has no jobs.
function empty(origin, path) {
  if (origin.includes("greenhouse")) return { jobs: [] };
  if (origin.includes("lever")) return [];
  if (origin.includes("ashby")) return { jobs: [] };
  if (origin.includes("smartrecruiters")) return '<p id="st-noOpeningsFound">No jobs found</p>';
  if (origin.includes("myworkdayjobs")) return { jobPostings: [] };
  if (origin.includes("gs.com")) return { data: { roleSearch: { items: [] } } };
  if (origin.includes("oraclecloud")) return { items: [{ requisitionList: [] }] };
  if (origin.includes("janestreet.com")) return [];
  throw new Error(`unexpected request ${origin}${path}`);
}

let requests;
/**
 * `routes`: [[matcher, answer]], where matcher is a string the URL starts
 * with (or a function of the request) and answer is the JSON to send, a
 * function of the request, or a number (an HTTP error).
 */
function fakeBoards(routes = [], { otherwise } = {}) {
  requests = [];
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  agent
    .get(() => true)
    .intercept({ path: () => true, method: () => true })
    .reply((req) => {
      const url = req.origin + req.path;
      const body = req.body ? JSON.parse(req.body) : null;
      requests.push({ url, method: req.method, body });
      const route = routes.find(([match]) => (typeof match === "string" ? url.startsWith(match) : match({ url, body })));
      const answer = route ? route[1] : otherwise ?? empty(req.origin, req.path);
      if (typeof answer === "number") return { statusCode: answer, data: "" };
      const data = typeof answer === "function" ? answer({ url, body }) : answer;
      return { statusCode: 200, data, ...(typeof data === "string" ? { responseOptions: { headers: { "content-type": "text/html" } } } : {}) };
    })
    .persist();
}

beforeEach(() => fakeBoards());

const byId = (entries) => Object.fromEntries(entries.map((e) => [e.id, e]));

test("greenhouse: keeps UK first-year roles, with the deadline from the description and a fallback link", async () => {
  const gh = "https://boards-api.greenhouse.io/v1/boards/janestreet/jobs";
  fakeBoards([
    [`${gh}/1`, { content: "<p>Applications close on 5 March 2027. Send your CV.</p>" }],
    [
      gh,
      {
        jobs: [
          { id: 1, title: " Spring Insight Programme ", location: { name: "London" }, absolute_url: "https://janestreet.example/1" },
          { id: 2, title: "Software Engineer", location: { name: "London" }, absolute_url: "https://janestreet.example/2" },
          { id: 3, title: "Spring Insight Programme", location: { name: "New York" }, absolute_url: "https://janestreet.example/3" },
        ],
      },
    ],
  ]);
  const { entries, warnings } = await firmBoards.fetch();
  assert.deepEqual(warnings, []);
  const job = byId(entries)["greenhouse-janestreet-1"];
  assert.deepEqual(
    { company: job.company, title: job.title, url: job.url, direct: job.direct, deadline: job.deadline, details: job.details },
    { company: "Jane Street", title: "Spring Insight Programme", url: "https://janestreet.example/1", direct: true, deadline: "2027-03-05", details: "London" },
  );
  assert.deepEqual(job.fallbacks, ["https://boards.greenhouse.io/embed/job_app?for=janestreet&token=1"]);
  assert.ok(job.application, "application details read from the description");
  assert.equal(byId(entries)["greenhouse-janestreet-2"], undefined, "not a first-year role");
  assert.equal(byId(entries)["greenhouse-janestreet-3"], undefined, "not in the UK");
  // Descriptions are only fetched for the jobs that match.
  assert.deepEqual(requests.filter((r) => r.url.startsWith(`${gh}/`)).map((r) => r.url), [`${gh}/1`]);
});

test("workday: searches each word once per job, ignores placeholder closing dates, and only opens matching jobs", async () => {
  const api = "https://barclays.wd3.myworkdayjobs.com/wday/cxs/barclays/External_Career_Site_Barclays";
  const listed = [
    { title: "Spring Insight Week", externalPath: "/job/London/Spring-Insight_R1" },
    { title: "Graduate Analyst", externalPath: "/job/London/Analyst_R2" },
    { title: "No link", externalPath: null },
  ];
  fakeBoards([
    [`${api}/jobs`, ({ body }) => ({ jobPostings: ["spring", "insight"].includes(body.searchText) ? listed : [] })],
    [
      `${api}/job/London/Spring-Insight_R1`,
      {
        jobPostingInfo: {
          jobReqId: "R1",
          location: "London",
          country: { descriptor: "United Kingdom" },
          externalUrl: "https://barclays.example/R1",
          endDate: "2099-12-31",
          jobDescription: "Apply by 10 January 2027.",
        },
      },
    ],
  ]);
  const { entries } = await firmBoards.fetch();
  const job = byId(entries)["workday-barclays-R1"];
  assert.equal(job.company, "Barclays");
  assert.equal(job.url, "https://barclays.example/R1");
  assert.equal(job.details, "London, United Kingdom");
  // 2099 is a placeholder, so the date in the description is used.
  assert.equal(job.deadline, "2027-01-10");
  assert.deepEqual(
    requests.filter((r) => r.url.startsWith(api) && r.method === "POST").map((r) => r.body.searchText),
    ["insight", "spring", "discovery", "open day", "internship", "summer analyst", "off-cycle", "placement"],
  );
  assert.deepEqual(requests.filter((r) => r.url.startsWith(`${api}/job/`)).map((r) => r.url), [`${api}/job/London/Spring-Insight_R1`]);
});

test("workday: a real closing date on the posting wins", async () => {
  const api = "https://citi.wd5.myworkdayjobs.com/wday/cxs/citi/2";
  fakeBoards([
    [`${api}/jobs`, { jobPostings: [{ title: "Spring Insight", externalPath: "/job/1", locationsText: "London" }] }],
    [`${api}/job/1`, { jobPostingInfo: { jobReqId: "C1", endDate: `${day(30)}T00:00:00.000Z`, jobDescription: "Apply by 10 January 2027." } }],
  ]);
  const { entries } = await firmBoards.fetch();
  const job = byId(entries)["workday-citi-C1"];
  assert.equal(job.deadline, day(30));
  assert.equal(job.url, "https://citi.wd5.myworkdayjobs.com/2/job/1");
  assert.equal(job.details, "London");
});

test("oracle: UK roles only, tidy place names, and the closing date from the job's record", async () => {
  const api = "https://icbpjb.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest";
  fakeBoards([
    [
      `${api}/recruitingCEJobRequisitions`,
      {
        items: [
          {
            requisitionList: [
              { Id: "9", Title: "Spring Insight Programme", PrimaryLocation: "LONDON, LONDON, United Kingdom", PrimaryLocationCountry: "GB" },
              // Its name passes the UK check, so only the country rules it out.
              { Id: "10", Title: "Spring Insight Programme", PrimaryLocation: "LONDON, ONTARIO, Canada", PrimaryLocationCountry: "CA" },
            ],
          },
        ],
      },
    ],
    [`${api}/recruitingCEJobRequisitionDetails`, { items: [{ ExternalDescriptionStr: "A week in London.", ExternalPostedEndDate: `${day(40)}T23:59:00Z` }] }],
  ]);
  const { entries } = await firmBoards.fetch();
  const lazard = entries.filter((e) => e.company === "Lazard");
  assert.deepEqual(lazard.map((e) => [e.id, e.details, e.deadline, e.url]), [
    ["oracle-lazard-9", "London, United Kingdom", day(40), "https://icbpjb.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/LazardProfessionalCareers/job/9"],
  ]);
});

test("oracle: a closing date written with the requirements is read too (WTW, 22 Dec 2026)", async () => {
  const api = "https://icbpjb.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest";
  const wrote = new Date(day(40)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  fakeBoards([
    [`${api}/recruitingCEJobRequisitions`, { items: [{ requisitionList: [{ Id: "9", Title: "Spring Insight Programme", PrimaryLocation: "LONDON, LONDON, United Kingdom", PrimaryLocationCountry: "GB" }] }] }],
    [`${api}/recruitingCEJobRequisitionDetails`, { items: [{ ExternalDescriptionStr: "A week in London.", ExternalResponsibilitiesStr: null, ExternalQualificationsStr: `<p>A 2:1 degree</p><p><strong>Closing Date:&nbsp;</strong>${wrote}</p>`, ExternalPostedEndDate: null }] }],
  ]);
  const { entries } = await firmBoards.fetch();
  assert.equal(entries.find((e) => e.id === "oracle-lazard-9").deadline, day(40));
});

test("lever, ashby, smartrecruiters and Goldman's site are read too", async () => {
  fakeBoards([
    ["https://api.lever.co/v0/postings/zopa", [{ id: "l1", text: "Spring Insight Week", categories: { location: "London" }, hostedUrl: "https://zopa.example/l1", descriptionPlain: "Two days." }]],
    ["https://api.ashbyhq.com/posting-api/job-board/clearbank", { jobs: [{ id: "a1", title: "First Year Insight Day", location: "London", jobUrl: "https://clearbank.example/a1" }] }],
    ["https://careers.smartrecruiters.com/Experian?search=insight", '<section data-qty="1"><h3 class="opening-title">London, United Kingdom</h3><a href="https://jobs.smartrecruiters.com/Experian/744-spring" class="js-job-ad-link"><h4>Spring Insight Programme</h4></a></section>'],
    ["https://jobs.smartrecruiters.com/Experian/744", '<section id="st-jobDescription"><p>Apply by 1 December 2026.</p></section>'],
    ["https://api-higher.gs.com", { data: { roleSearch: { items: [{ roleId: "123_456", jobTitle: "Spring Insight Programme", locations: [{ city: "London", country: "United Kingdom" }] }] } } }],
  ]);
  const { entries } = await firmBoards.fetch();
  const found = byId(entries);
  assert.equal(found["lever-zopa-l1"]?.url, "https://zopa.example/l1");
  assert.equal(found["ashby-clearbank-a1"]?.company, "ClearBank");
  assert.equal(found["smartrecruiters-Experian-744"]?.url, "https://jobs.smartrecruiters.com/Experian/744");
  assert.equal(found["smartrecruiters-Experian-744"]?.deadline, "2026-12-01");
  assert.equal(found["goldman-gs-123_456"]?.url, "https://higher.gs.com/roles/123");
  assert.equal(found["goldman-gs-123_456"]?.details, "London, United Kingdom");
});

test("smartrecruiters: a board listed on the firm's own site, or shown only in part, keeps the listings it had", async () => {
  const place = (n) => `<section data-qty="${n}"><h3 class="opening-title">London, United Kingdom</h3><a href="https://jobs.smartrecruiters.com/TTP1/7-summer" class="js-job-ad-link"><h4>Summer Internship 2027</h4></a></section>`;
  fakeBoards([["https://careers.smartrecruiters.com/TTP1?search=internship", place(12)]]);
  const board = (slug, company) => ({ ats: "smartrecruiters", slug, company, found: "2026-12-22", read: "2026-12-22" });
  const { entries, partial, outcomes } = await firmBoards.fetch({ found: { "smartrecruiters/ttp1": board("TTP1", "TTP"), "smartrecruiters/boschgroup": board("BoschGroup", "Bosch") } });
  assert.ok(byId(entries)["smartrecruiters-TTP1-7"]);
  assert.ok(partial.includes("smartrecruiters-TTP1-"), "12 in London, 1 shown: the other 11 may still be open");
  assert.ok(partial.includes("smartrecruiters-BoschGroup-"));
  // Not counted as a board that's gone, which would stop it being tried.
  assert.deepEqual(outcomes.find((o) => o.id === "smartrecruiters/boschgroup"), { id: "smartrecruiters/boschgroup", ok: false, status: null });
  assert.equal(requests.some((r) => /api\.smartrecruiters|BoschGroup/.test(r.url)), false);
});

test("janestreet: its London university programmes still open, linked to its own apply pages", async () => {
  const session = (id, office, deadline, extra = {}) => ({ id, office, dates: "April 5th - April 10th, 2027", apply_page: `/apply-${id}`, deadline: `${deadline}T23:59:59+00:00`, categories: [], ...extra });
  fakeBoards([
    [
      "https://www.janestreet.com/jobs/programs-endpoint.json",
      [
        {
          name: "INSIGHT",
          category_filter: ["University"],
          sessions: [
            session("insight-ldn", "LDN", day(30), { categories: [{ name: "Software Engineering" }, { name: "Strategy and Product" }] }),
            session("insight-nyc", "NYC", day(30)),
          ],
        },
        { name: "FOCUS", category_filter: ["University"], sessions: [session("focus-ldn", "LDN", day(-3))] },
        { name: "WiSE", category_filter: ["Pre-University"], sessions: [session("wise-ldn", "LDN", day(30))] },
      ],
    ],
  ]);
  const { entries } = await firmBoards.fetch();
  const js = entries.filter((e) => e.company === "Jane Street");
  assert.deepEqual(js.map((e) => e.id), ["janestreet-programmes-insight-ldn"], "London, university, still open only");
  assert.deepEqual(
    { title: js[0].title, kind: js[0].kind, url: js[0].url, deadline: js[0].deadline, details: js[0].details },
    {
      title: "INSIGHT 2027",
      kind: "Insight programme",
      url: "https://www.janestreet.com/apply-insight-ldn/",
      deadline: day(30),
      details: "London · April 5th - April 10th, 2027 · Tracks: Software Engineering, Strategy and Product",
    },
  );
});

test("a board that fails is reported and its listings kept as they were; the rest still load", async () => {
  fakeBoards([
    ["https://boards-api.greenhouse.io/v1/boards/imc/jobs", 404],
    ["https://boards-api.greenhouse.io/v1/boards/janestreet/jobs", { jobs: [{ id: 1, title: "Spring Insight", location: { name: "London" }, absolute_url: "https://js.example/1" }] }],
  ]);
  const { entries, warnings, partial } = await firmBoards.fetch();
  assert.equal(warnings.length, 1);
  // A summary line for the email (the full reason is in the run's log).
  assert.match(warnings[0], /^1 careers page has moved or closed \(IMC Trading\)/);
  assert.deepEqual(partial, ["greenhouse-imc-"]);
  assert.ok(byId(entries)["greenhouse-janestreet-1"]);
});

test("when every board fails, the source fails rather than reporting nothing", async () => {
  fakeBoards([], { otherwise: 404 });
  await assert.rejects(firmBoards.fetch(), /every careers page failed/);
});

test("the hand-checked programme pages are always included", async () => {
  const { entries } = await firmBoards.fetch();
  for (const page of programmePages()) assert.deepEqual(byId(entries)[page.id], page);
});

test("greenhouse: student internships and placements are kept as their own kinds, graduate and senior roles aren't", async () => {
  const jobs = [
    [1, "Summer Internship 2027 - Trading", "London"],
    [2, "Off-Cycle Quant Research Intern", "London, UK"],
    [3, "Industrial Placement (12 months)", "London"],
    [4, "Graduate Trader", "London"],
    [5, "Senior Software Engineer", "London"],
    [6, "Summer Internship 2027", "New York"],
    [7, "Spring Insight Week", "London"],
  ].map(([id, title, location]) => ({ id, title, location: { name: location }, absolute_url: `https://janestreet.example/${id}` }));
  fakeBoards([
    ["https://boards-api.greenhouse.io/v1/boards/janestreet/jobs", { jobs }],
    ...jobs.map((j) => [`https://boards-api.greenhouse.io/v1/boards/janestreet/jobs/${j.id}`, { content: "" }]),
  ]);
  const { entries } = await firmBoards.fetch();
  const mine = Object.fromEntries(entries.filter((e) => e.id.startsWith("greenhouse-janestreet-")).map((e) => [e.id.split("-").pop(), [e.kind, e.wide ?? false]]));
  assert.deepEqual(mine, {
    1: ["Summer internship", true],
    2: ["Off-cycle internship", true],
    3: ["Placement", true],
    7: ["Spring week", false],
  });
});

test("workday: a 429 isn't retried, and after three boards turn us away the rest wait for tomorrow", async () => {
  const tenantOf = (url) => /https:\/\/([^.]+)\.wd\d+\.myworkdayjobs\.com/.exec(url)?.[1];
  const busy = new Set(["mmc", "mufgub", "citi", "ms"]);
  fakeBoards([
    [({ url }) => busy.has(tenantOf(url)), 429],
    [({ url }) => !!tenantOf(url), { jobPostings: [] }],
  ]);
  WORKDAY.startAt = 0;
  const { warnings } = await firmBoards.fetch().finally(() => (WORKDAY.startAt = null));
  const asked = (tenant) => requests.filter((r) => tenantOf(r.url) === tenant).length;
  // The first board's first search is asked once: waiting didn't help, and made the morning emails late.
  assert.equal(asked("mmc"), 1);
  // After three boards in a row turn us away, the rest of the Workday boards aren't asked today.
  assert.equal(asked("ms"), 0);
  assert.equal(asked("barclays"), 0);
  const line = warnings.find((w) => /asked us to slow down/.test(w));
  assert.match(line, /^\d+ careers pages asked us to slow down, so they're tried again tomorrow \(Marsh McLennan, MUFG, Citi and \d+ more\)/);
  // One line for all of them, not one per firm.
  assert.equal(warnings.filter((w) => /Citi/.test(w)).length, 1);
});

test("summarise: failures become one line per kind", () => {
  const f = (company, status, message = `failed: ${status}`) => ({ company, status, message });
  assert.deepEqual(summarise([f("A", 429), f("B", 429), f("Old Mission", 404), f("C", 500, "GET x failed: 500")]), [
    "2 careers pages asked us to slow down, so they're tried again tomorrow (A and B). Their listings are kept meanwhile.",
    "1 careers page has moved or closed (Old Mission): the board address in src/sources/firm-boards.js needs updating.",
    "C: GET x failed: 500",
  ]);
  assert.deepEqual(summarise([]), []);
});

test("workday: the boards take turns to go first, a different one each day", () => {
  const boards = [{ ats: "greenhouse", slug: "g" }, ...["a", "b", "c"].map((slug) => ({ ats: "workday", slug }))];
  const order = (iso) => inTurn(boards, new Date(iso)).map((b) => b.slug).join(" ");
  const days = ["2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24"].map((d) => order(`${d}T05:45:00Z`));
  assert.equal(new Set(days.slice(0, 3)).size, 3, "three days, three different firsts");
  assert.equal(days[3], days[0], "and round again");
  for (const d of days) assert.match(d, /^g /, "other boards are untouched");
  assert.equal(order("2026-11-21T05:45:00Z"), order("2026-11-21T23:59:00Z"), "the same all day");
});

// data/workday.json: what `npm run workday` read on a person's own computer (Workday turns GitHub's servers away).
const barclaysApi = "https://barclays.wd3.myworkdayjobs.com/wday/cxs/barclays/External_Career_Site_Barclays";
const savedEntry = { id: "workday-barclays-R9", company: "Barclays", title: "Spring Insight Week", url: "https://barclays.example/R9", direct: true, kind: "Spring week", deadline: null, details: "London", application: null, years: null, described: true };
const snapshotOf = (at, entries = [savedEntry]) => ({ at, boards: { "barclays/External_Career_Site_Barclays": { company: "Barclays", entries } } });

test("a Workday board in data/workday.json is taken from it, not asked; the others are asked as before", async () => {
  fakeBoards();
  const now = new Date("2026-12-10T06:00:00Z");
  const { entries, warnings, partial } = await firmBoards.fetch({ now, snapshot: snapshotOf("2026-12-08T20:00:00Z") });
  assert.deepEqual(byId(entries)["workday-barclays-R9"], savedEntry);
  assert.equal(requests.filter((r) => r.url.startsWith(barclaysApi)).length, 0, "Barclays wasn't asked");
  assert.ok(requests.some((r) => r.url.includes("myworkdayjobs.com") && !r.url.startsWith(barclaysApi)), "boards not in the file still are");
  assert.ok(!partial.some((p) => p.startsWith("workday-barclays-")), "read from the file counts as checked");
  assert.deepEqual(warnings, []);
});

test("an old data/workday.json still counts, with a nudge to run it again; a very old one, or none, isn't used", async () => {
  fakeBoards();
  const old = await firmBoards.fetch({ now: new Date("2026-12-20T06:00:00Z"), snapshot: snapshotOf("2026-12-08T20:00:00Z") });
  assert.ok(byId(old.entries)["workday-barclays-R9"]);
  assert.match(old.warnings.join("\n"), /last read on your computer 11 days ago: run `npm run workday`/);

  const dir = await mkdtemp(join(tmpdir(), "workday-"));
  const path = join(dir, "workday.json");
  await writeFile(path, JSON.stringify(snapshotOf("2026-10-01T20:00:00Z")));
  assert.equal(readWorkdaySnapshot(new Date("2026-12-20T06:00:00Z"), { path }), null, "over 45 days old");
  assert.equal(readWorkdaySnapshot(new Date("2026-10-20T06:00:00Z"), { path }).at, "2026-10-01T20:00:00Z");
  assert.equal(readWorkdaySnapshot(new Date(), { path: join(dir, "missing.json") }), null);
});

test("a board kept from an earlier reading counts from the day it was read, not from the latest check", async () => {
  fakeBoards();
  const snapshot = snapshotOf("2026-12-19T20:00:00Z");
  snapshot.boards["citi/2"] = { company: "Citi", entries: [{ ...savedEntry, id: "workday-citi-1", company: "Citi", url: "https://citi.example/1" }], keptFrom: "2026-12-08T20:00:00Z" };
  const { entries, warnings } = await firmBoards.fetch({ now: new Date("2026-12-20T06:00:00Z"), snapshot });
  assert.ok(byId(entries)["workday-barclays-R9"] && byId(entries)["workday-citi-1"]);
  assert.match(warnings.join("\n"), /1 of the 2 Workday careers pages were last read on your computer 11 days ago: run `npm run workday`/);

  const dir = await mkdtemp(join(tmpdir(), "workday-"));
  const path = join(dir, "workday.json");
  await writeFile(path, JSON.stringify(snapshot));
  const boardsOn = (day) => Object.keys(readWorkdaySnapshot(new Date(`${day}T06:00:00Z`), { path })?.boards ?? {});
  assert.deepEqual(boardsOn("2027-01-20"), ["barclays/External_Career_Site_Barclays", "citi/2"]);
  assert.deepEqual(boardsOn("2027-01-25"), ["barclays/External_Career_Site_Barclays"], "Citi was read over 45 days ago");
  assert.deepEqual(boardsOn("2027-02-05"), [], "and now both were");
});

test("with no file and Workday turning GitHub away, the email says to run it on your own computer", async () => {
  fakeBoards([[(r) => r.url.includes("myworkdayjobs.com"), 429]]);
  const { warnings } = await firmBoards.fetch({ now: new Date("2026-12-10T06:00:00Z"), snapshot: null });
  assert.match(warnings.join("\n"), /Workday turns away GitHub's servers, so its \d+ careers pages weren't read: run `npm run workday`/);
});

test("readWorkdayBoards reads every Workday board in turn, and goes on past one that can't be read", async () => {
  fakeBoards([
    [`${barclaysApi}/jobs`, ({ body }) => ({ jobPostings: body.searchText === "spring" ? [{ title: "Spring Insight Week", externalPath: "/job/London/Spring_R9" }] : [] })],
    [`${barclaysApi}/job/London/Spring_R9`, { jobPostingInfo: { jobReqId: "R9", location: "London", country: { descriptor: "United Kingdom" }, externalUrl: "https://barclays.example/R9" } }],
    [(r) => r.url.includes("citi.wd5"), 429],
  ]);
  const seen = [];
  const snap = await readWorkdayBoards({ now: new Date("2026-12-08T20:00:00Z"), onBoard: (b) => seen.push(b.slug) });
  assert.equal(snap.at, "2026-12-08T20:00:00.000Z");
  assert.ok(seen.length > 40 && seen.includes("barclays") && seen.includes("citi"));
  assert.deepEqual(snap.boards["barclays/External_Career_Site_Barclays"].entries.map((e) => [e.id, e.kind, e.url]), [["workday-barclays-R9", "Spring week", "https://barclays.example/R9"]]);
  assert.equal(snap.boards["citi/2"].status, 429);
  assert.ok(Object.values(snap.boards).filter((b) => b.entries).length > 40, "the boards after Citi were still read");
});

// Boards found from listings' links (src/boards.js).
const foundBoards = (...boards) => Object.fromEntries(boards.map((b) => [`${b.ats}/${b.host ?? b.slug}`.toLowerCase(), { company: `${b.ats} firm`, found: "2026-12-01", ...b }]));
const readFound = (found, routes) => {
  fakeBoards(routes);
  WORKABLE.gapMs = 0;
  return firmBoards.fetch({ found, snapshot: null });
};

test("trying a board shows what the tracker would list, and says whether it's read already", async () => {
  const gh = "https://boards-api.greenhouse.io/v1/boards/acmelaw/jobs";
  const job = (id, title, name = "London") => ({ id, title, location: { name }, absolute_url: `https://acme.example/${id}` });
  fakeBoards([
    [`${gh}/`, { content: "<p>Open to first-year students. Applications close on 5 March 2027.</p>" }],
    [gh, { jobs: [job(1, "Law Insight Day 2027"), job(2, "Summer Vacation Scheme 2027"), job(3, "Solicitor, Real Estate"), job(4, "Law Insight Day 2027", "New York")] }],
  ]);
  const link = "https://job-boards.greenhouse.io/acmelaw/jobs/1?utm_source=x";
  const law = await tryBoard(link, { company: "Acme Law", sectors: ["law"] });
  assert.deepEqual([law.id, law.known, law.jobs], ["greenhouse/acmelaw", false, 4]);
  assert.deepEqual(law.row, { ats: "greenhouse", slug: "acmelaw", company: "Acme Law", sectors: ["law"] });
  assert.deepEqual(law.entries.map((e) => [e.title, e.kind, !!e.wide, e.deadline, e.years?.first]), [
    ["Law Insight Day 2027", "Insight day", false, "2027-03-05", true],
    ["Summer Vacation Scheme 2027", "Vacation scheme", true, "2027-03-05", true],
  ]);
  // Its listings go in UK Law, though no other site has the firm.
  const { sectorsFromFirms } = await import("../src/sectors.js");
  sectorsFromFirms(law.entries);
  assert.deepEqual(law.entries.map((e) => e.sectors), [["law"], ["law"]]);
  // A board nobody has said is for law is read as before: "law" in a title rules it out.
  assert.deepEqual((await tryBoard(link)).entries.map((e) => e.title), ["Summer Vacation Scheme 2027"]);
  assert.equal((await tryBoard("https://boards.greenhouse.io/imc")).known, true);
  assert.equal(await tryBoard("https://www.acme.example/careers"), null);
  // Workday is never asked.
  requests = [];
  const wd = await tryBoard("https://acme.wd3.myworkdayjobs.com/en-US/Careers", { sectors: ["law"] });
  assert.deepEqual([wd.id, wd.known, wd.entries, requests.length], ["workday/acme/careers", false, null, 0]);
});

test("found boards: each kind of applicant system is read for its UK student roles, with their closing dates", async () => {
  const uk = { title: "Summer Internship 2027", city: "London", country: "United Kingdom" };
  const closes = day(30);
  const { entries } = await readFound(
    foundBoards(
      { ats: "workable", slug: "w" }, { ats: "pinpoint", slug: "p" }, { ats: "teamtailor", slug: "t" }, { ats: "recruitee", slug: "r" },
      { ats: "personio", slug: "per", host: "per.jobs.personio.com" }, { ats: "bamboohr", slug: "b" }, { ats: "lever", slug: "eu", eu: true },
      { ats: "oracle", slug: "ora", host: "ora.fa.em2.oraclecloud.com", site: "CX_7" },
    ),
    [
      ["https://apply.workable.com/api/v1/widget/accounts/w", { jobs: [{ shortcode: "A1", title: uk.title, city: uk.city, country: uk.country, description: "x" }, { shortcode: "A2", title: uk.title, city: "Paris", country: "France" }] }],
      ["https://p.pinpointhq.com/postings.json", { data: [{ id: "1", title: uk.title, url: "https://p.pinpointhq.com/en/postings/1", deadline_at: closes, location: { city: "London", name: "UK - London" } }] }],
      ["https://t.teamtailor.com/jobs.json", { items: [{ id: "u", title: uk.title, url: "https://t.teamtailor.com/jobs/5-x", content_html: "x", _jobposting: { identifier: { value: "5" }, validThrough: closes, jobLocation: [{ address: { addressLocality: "Leeds", addressCountry: "GB" } }] } }] }],
      ["https://r.recruitee.com/api/offers/", { offers: [{ id: 7, title: uk.title, careers_url: "https://r.recruitee.com/o/x", close_at: closes, locations: [{ city: "Bristol", country: "United Kingdom" }] }] }],
      ["https://per.jobs.personio.com/xml", "<workzag-jobs><position><id>9</id><office>London</office><jobDescriptions><jobDescription><name>About us</name><value><![CDATA[<p>x</p>]]></value></jobDescription></jobDescriptions><name>M&amp;A Internship 2027</name></position></workzag-jobs>"],
      ["https://b.bamboohr.com/careers/list", { result: [{ id: "3", jobOpeningName: uk.title, location: { city: "Reading", state: "Berkshire" }, atsLocation: { country: "United Kingdom" } }] }],
      ["https://b.bamboohr.com/careers/3/detail", { result: { jobOpening: { description: "x" } } }],
      ["https://api.eu.lever.co/v0/postings/eu", [{ id: "l1", text: uk.title, categories: { location: "Edinburgh" }, hostedUrl: "https://jobs.eu.lever.co/eu/l1" }]],
      [({ url }) => url.includes("ora.fa.em2") && url.includes("facetsList"), { items: [{ locationsFacet: [{ Id: 1, Name: "United States" }, { Id: 22, Name: "United Kingdom" }, { Id: 23, Name: "London, United Kingdom" }] }] }],
      [({ url }) => url.includes("ora.fa.em2") && url.includes("recruitingCEJobRequisitions?"), { items: [{ requisitionList: [{ Id: "44", Title: uk.title, PrimaryLocation: "London, United Kingdom", PrimaryLocationCountry: "GB" }] }] }],
      [({ url }) => url.includes("ora.fa.em2"), { items: [{ Id: "44", ExternalDescriptionStr: "x" }] }],
    ],
  );
  const got = byId(entries.filter((e) => e.firstRead));
  assert.deepEqual(Object.keys(got).sort(), ["bamboohr-b-3", "lever-eu-l1", "oracle-ora-44", "personio-per-9", "pinpoint-p-1", "recruitee-r-7", "teamtailor-t-5", "workable-w-A1"]);
  assert.equal(got["personio-per-9"].title, "M&A Internship 2027");
  assert.equal(got["workable-w-A1"].url, "https://apply.workable.com/w/j/A1/");
  assert.equal(got["teamtailor-t-5"].details, "Leeds, United Kingdom");
  for (const id of ["pinpoint-p-1", "teamtailor-t-5", "recruitee-r-7"]) assert.equal(got[id].deadline, closes, id);
  for (const e of Object.values(got)) assert.equal(e.kind, "Summer internship");
  assert.ok(requests.filter((r) => r.url.includes("ora.fa.em2") && /keyword/.test(r.url)).every((r) => r.url.includes("22")), "searched in the UK");
});

test("found boards: a job has to say it's in the UK, and one with too many is a recruiter's", async () => {
  const job = (id, title, location) => ({ id, title, location: { name: location }, absolute_url: `https://x.example/${id}` });
  const { entries, outcomes, warnings } = await readFound(foundBoards({ ats: "greenhouse", slug: "mixed" }, { ats: "greenhouse", slug: "mill" }), [
    ["https://boards-api.greenhouse.io/v1/boards/mixed/jobs", { jobs: [job(1, "Summer Internship", "London"), job(2, "Summer Internship", "Hybrid"), job(3, "Internship - Brussels", "London or Brussels"), job(4, "Internship, London", "In-Office")] }],
    ["https://boards-api.greenhouse.io/v1/boards/mill/jobs", { jobs: Array.from({ length: 31 }, (_, i) => job(100 + i, `Internship ${i}`, "London")) }],
  ]);
  assert.deepEqual(entries.filter((e) => e.firstRead).map((e) => e.id), ["greenhouse-mixed-1", "greenhouse-mixed-4"]);
  assert.deepEqual(outcomes, [{ id: "greenhouse/mixed", ok: true, tooMany: false }, { id: "greenhouse/mill", ok: true, tooMany: true }]);
  assert.deepEqual(warnings, []);
});

test("found boards: one that fails keeps its listings and isn't in the owner's email; Workable's stop asking once it says to slow down", async () => {
  const { warnings, partial, outcomes } = await readFound(
    foundBoards({ ats: "ashby", slug: "gone" }, { ats: "workable", slug: "one" }, { ats: "workable", slug: "two" }, { ats: "workday", slug: "tp", wd: 107, site: "TP-ICAP" }),
    [["https://api.ashbyhq.com/posting-api/job-board/gone", 404], ["https://apply.workable.com/", 429]],
  );
  assert.deepEqual(warnings, []);
  assert.deepEqual(partial.sort(), ["ashby-gone-", "workable-one-", "workable-two-", "workday-tp-"]);
  assert.equal(requests.filter((r) => r.url.startsWith("https://apply.workable.com/")).length, 1);
  assert.equal(requests.filter((r) => r.url.includes("tp.wd107")).length, 0, "Workday is only read from your own computer");
  assert.deepEqual(outcomes.map((o) => [o.id, o.ok, o.status]), [["ashby/gone", false, 404], ["workable/one", false, 429], ["workable/two", false, 429]]);
});
