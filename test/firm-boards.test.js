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
const { default: firmBoards, programmePages, summarise, WORKDAY, inTurn } = await import("../src/sources/firm-boards.js");
const { RETRY } = await import("../src/http.js");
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
  if (origin.includes("smartrecruiters")) return { content: [] };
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
      return { statusCode: 200, data: typeof answer === "function" ? answer({ url, body }) : answer };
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

test("lever, ashby, smartrecruiters and Goldman's site are read too", async () => {
  fakeBoards([
    ["https://api.lever.co/v0/postings/zopa", [{ id: "l1", text: "Spring Insight Week", categories: { location: "London" }, hostedUrl: "https://zopa.example/l1", descriptionPlain: "Two days." }]],
    ["https://api.ashbyhq.com/posting-api/job-board/clearbank", { jobs: [{ id: "a1", title: "First Year Insight Day", location: "London", jobUrl: "https://clearbank.example/a1" }] }],
    ["https://api.smartrecruiters.com/v1/companies/Wise/postings?", ({ url }) => ({ content: url.includes("q=insight") ? [{ id: "s1", name: "Spring Insight Programme", location: { city: "London" } }] : [] })],
    ["https://api.smartrecruiters.com/v1/companies/Wise/postings/s1", { jobAd: { sections: { jobDescription: { text: "Apply by 1 December 2026." } } } }],
    ["https://api-higher.gs.com", { data: { roleSearch: { items: [{ roleId: "123_456", jobTitle: "Spring Insight Programme", locations: [{ city: "London", country: "United Kingdom" }] }] } } }],
  ]);
  const { entries } = await firmBoards.fetch();
  const found = byId(entries);
  assert.equal(found["lever-zopa-l1"]?.url, "https://zopa.example/l1");
  assert.equal(found["ashby-clearbank-a1"]?.company, "ClearBank");
  assert.equal(found["smartrecruiters-Wise-s1"]?.url, "https://jobs.smartrecruiters.com/Wise/s1");
  assert.equal(found["smartrecruiters-Wise-s1"]?.deadline, "2026-12-01");
  assert.equal(found["goldman-gs-123_456"]?.url, "https://higher.gs.com/roles/123");
  assert.equal(found["goldman-gs-123_456"]?.details, "London, United Kingdom");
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
