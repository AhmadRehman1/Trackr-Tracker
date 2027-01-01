import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { academicStartYear } from "../src/filters.js";

// The job sites' APIs, faked with undici's MockAgent. http.js picks its proxy
// when it's first imported, so the proxy variables are cleared before then
// (each test file runs in its own process).
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
process.env.TRACKR_SEASON = "2027";

const { MockAgent, setGlobalDispatcher, getGlobalDispatcher } = await import("undici");
const { default: trackr } = await import("../src/sources/trackr.js");
const { default: higherin } = await import("../src/sources/higherin.js");
const { default: targetjobs } = await import("../src/sources/targetjobs.js");
const { default: efc } = await import("../src/sources/efinancialcareers.js");

const original = getGlobalDispatcher();
let agent;
beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});
after(() => setGlobalDispatcher(original));

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
// The Trackr writes event dates as "20 Oct 26".
const trackrDay = (offset) => {
  const d = new Date(`${day(offset)}T12:00:00Z`);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${String(d.getUTCFullYear()).slice(2)}`;
};

// ---- The Trackr ----

function fakeTrackr(byType) {
  const requests = [];
  agent
    .get("https://api.the-trackr.com")
    .intercept({ path: (p) => p.startsWith("/programmes?"), method: "GET" })
    .reply(200, ({ path }) => {
      const q = new URLSearchParams(path.split("?")[1]);
      requests.push(Object.fromEntries(q));
      const key = q.get("industry") === "Finance" ? q.get("type") : `${q.get("industry").toLowerCase()}:${q.get("type")}`;
      return { programmes: byType[key] ?? [] };
    })
    .persist();
  return requests;
}

const programme = (over) => ({
  id: over.id,
  name: "Spring Week",
  company: { name: "Goldman Sachs", careersSite: "https://gs.example/careers" },
  url: "https://gs.example/apply",
  closingDate: `${day(30)}T00:00:00Z`,
  ...over,
});

test("trackr: asks for this season's UK listings and keeps open spring weeks", async () => {
  const requests = fakeTrackr({ "spring-weeks": [programme({ id: "a", cv: true })] });
  const { entries, companies } = await trackr.fetch();

  assert.ok(requests.every((r) => r.region === "UK" && r.season === "2027"));
  assert.deepEqual(entries.map((e) => [e.id, e.company, e.kind, e.url, e.deadline, e.opening]), [
    ["a", "Goldman Sachs", "Spring week", "https://gs.example/apply", day(30), null],
  ]);
  assert.deepEqual(entries[0].application.materials, [{ name: "CV", optional: false }]);
  assert.ok(companies.has("Goldman Sachs"));
});

test("trackr: zero spring weeks is an error, not an empty day", async () => {
  fakeTrackr({});
  await assert.rejects(trackr.fetch(), /zero spring weeks for season 2027/);
});

test("trackr: closed, past, duplicate and penultimate-only listings are dropped", async () => {
  fakeTrackr({
    "spring-weeks": [
      programme({ id: "open" }),
      programme({ id: "closed", name: "Closed Spring Week", closingDate: `${day(-1)}T00:00:00Z` }),
      // Same firm and name under another id: listed twice by The Trackr.
      programme({ id: "dupe", name: " spring week " }),
      programme({ id: "penult", name: "Markets Spring Week", notes: "Open to penultimate-year students" }),
    ],
    events: [programme({ id: "past-event", name: "Insight Evening", closingDate: null, eventDate: trackrDay(-3) })],
  });
  const { entries } = await trackr.fetch();
  assert.deepEqual(entries.map((e) => e.id), ["open"]);
});

test("trackr: a listing not open yet links to the careers page with its expected opening", async () => {
  // The October of the round before this one: from January that's two calendar years back.
  const lastYear = academicStartYear(new Date(`${day(0)}T12:00:00Z`)) - 1;
  fakeTrackr({
    "spring-weeks": [
      programme({ id: "a", url: null, closingDate: null, openingDate: `${day(10)}T00:00:00Z`, lastYearOpening: `${lastYear}-10-01T00:00:00Z` }),
      // A year mistyped at the source isn't a date to plan by.
      programme({ id: "c", name: "Risk Spring Week", url: null, closingDate: null, lastYearOpening: "1025-09-22T00:00:00Z" }),
      programme({ id: "b", name: "Asset Management Spring Week", url: null, company: { name: "Tiny Fund" }, closingDate: null }),
    ],
  });
  const { entries } = await trackr.fetch();
  assert.equal(entries[0].url, "https://gs.example/careers");
  assert.deepEqual(entries[0].opening, { opens: day(10), lastYear: `${lastYear}-10-01` });
  assert.deepEqual(entries.find((e) => e.id === "c").opening, { opens: null, lastYear: null });
  // No link and no careers site: left out, never a link to The Trackr's own page.
  assert.deepEqual(entries.map((e) => e.id), ["a", "c"]);
});

test("trackr: events are labelled with format and eligibility; internships need a first-year signal", async () => {
  fakeTrackr({
    "spring-weeks": [
      programme({ id: "sw" }),
      programme({ id: "intern", name: "Investment Banking Summer Intern" }),
      programme({ id: "intern-fy", name: "Summer Internship", eligibility: "Open to first years" }),
    ],
    events: [
      programme({ id: "ev", name: "Women in Markets Evening", closingDate: null, eventDate: trackrDay(5), format: "Remote" }),
      programme({ id: "ev-old", name: "Grad Evening", closingDate: null, eventDate: trackrDay(5), eligibility: "Penultimate year" }),
    ],
  });
  const { entries } = await trackr.fetch();
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  assert.deepEqual(Object.keys(byId).sort(), ["ev", "intern-fy", "sw"]);
  assert.equal(byId.ev.kind, "Event");
  assert.equal(byId.ev.eventDate, day(5));
  assert.equal(byId.ev.details, "Women · Online");
  assert.equal(byId["intern-fy"].kind, "Internship");
});

test("trackr: summer and off-cycle internships and placements are listed, apart from the spring weeks filed with them", async () => {
  fakeTrackr({
    "spring-weeks": [programme({ id: "sw" })],
    "summer-internships": [
      programme({ id: "si", name: "2027 Investment Banking Summer Internship (Penultimate Year)", cv: true }),
      programme({ id: "si-any", name: "Markets Summer Internship 2027", company: { name: "Jefferies" }, notes: "Open to first-year students - confirmed by HR" }),
      programme({ id: "si-spring", name: "Trading Spring Week", company: { name: "Maven Securities" } }),
      // Not taken as a first-year programme (its note), but still a spring week, not a summer internship.
      programme({ id: "si-spring-2", name: "Trading Spring Week 2027", company: { name: "Maven Securities" }, notes: "Open to penultimate-year students" }),
      programme({ id: "si-closed", name: "Markets Summer Internship", closingDate: `${day(-2)}T00:00:00Z` }),
      programme({ id: "si-law", name: "Legal Summer Internship" }),
      programme({ id: "si-grad", name: "Software Engineering Graduate", company: { name: "BT" } }),
      programme({ id: "si-mba", name: "Summer Associate 2027", company: { name: "BCG" } }),
      programme({ id: "si-dublin", name: "Software Engineering Intern, Dublin", company: { name: "MongoDB" } }),
    ],
    "off-cycle-internships": [programme({ id: "oc", name: "Off-Cycle Internship", company: { name: "Lazard" } })],
    "industrial-placements": [programme({ id: "pl", name: "Industrial Placement 2027/28", company: { name: "Barclays" } })],
    "tech:summer-internships": [
      programme({ id: "tsi", name: "Software Engineering Summer Internship", company: { name: "Jane Street" } }),
      // The same programme on both lists is shown once.
      programme({ id: "si-again", name: "2027 Investment Banking Summer Internship (Penultimate Year)" }),
    ],
  });
  const { entries, warnings, partial } = await trackr.fetch();
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  assert.deepEqual(Object.keys(byId).sort(), ["oc", "pl", "si", "si-any", "si-spring", "si-spring-2", "sw", "tsi"]);
  // Who can apply, from The Trackr's note; nothing said is left for the listing's own page.
  assert.deepEqual(byId["si-any"].years, { first: true, quote: "Open to first-year students - confirmed by HR", from: "trackr" });
  assert.equal(byId.oc.years, null);
  assert.deepEqual([byId.si.kind, byId.oc.kind, byId.pl.kind, byId.tsi.kind], ["Summer internship", "Off-cycle internship", "Placement", "Summer internship"]);
  assert.deepEqual([byId.si.wide, byId.pl.wide, byId.tsi.wide], [true, true, true]);
  // A spring week filed under internships is still a spring week, announced as before.
  assert.equal(byId["si-spring"].kind, "Spring week");
  assert.equal(byId["si-spring"].wide, undefined);
  assert.deepEqual([byId["si-spring-2"].kind, byId["si-spring-2"].wide], ["Spring week", undefined]);
  assert.equal(byId.sw.wide, undefined);
  assert.deepEqual(byId.si.application.materials, [{ name: "CV", optional: false }]);
  assert.deepEqual(warnings, []);
  assert.equal(partial, false);
});

test("trackr: firms only on its graduate lists still count as covered", async () => {
  fakeTrackr({
    "spring-weeks": [programme({ id: "a" })],
    "graduate-programmes": [programme({ id: "g", name: "Graduate Analyst", company: { name: "Lazard" } })],
  });
  const { entries, companies } = await trackr.fetch();
  assert.deepEqual(entries.map((e) => e.id), ["a"]);
  assert.ok(companies.has("Lazard"));
});

// ---- eFinancialCareers ----

function fakeEfc(jobs) {
  agent
    .get("https://job-search-api.efinancialcareers.com")
    .intercept({ path: (p) => p.startsWith("/v1/efc/jobs/search?"), method: "GET" })
    .reply(200, { data: jobs })
    .persist();
}

const efcJob = (over) => ({
  title: "Spring Week 2027",
  companyName: "Barclays",
  detailsPageUrl: `/jobs/${over.id}`,
  jobLocation: { displayName: "London, UK", city: "London" },
  ...over,
});

test("efc: keeps UK first-year roles once, crediting the firm behind a recruiter's post", async () => {
  fakeEfc([
    efcJob({ id: "1", postedDate: "2026-10-01T09:00:00Z" }),
    efcJob({ id: "2", title: "Spring Insight (2027) | Evercore", companyName: "Bright Network" }),
    efcJob({ id: "3", title: "Java Developer" }),
    efcJob({ id: "4", jobLocation: { displayName: "New York, US" } }),
    efcJob({ id: "5", companyName: "Law LLP", sectors: ["COMPLIANCE_LEGAL/OTHER"] }),
  ]);
  const { entries } = await efc.fetch();
  // Every query returns the same jobs: each is kept once.
  assert.deepEqual(entries.map((e) => [e.id, e.company, e.title]), [
    ["1", "Barclays", "Spring Week 2027"],
    ["2", "Evercore", "Spring Insight (2027) (via Bright Network)"],
  ]);
  assert.equal(entries[0].url, "https://www.efinancialcareers.co.uk/jobs/1");
  assert.match(entries[0].details, /^London · Posted /);
});

test("efc: everything filed as an internship is read to the end, whatever its title or search words, UK ones kept", async () => {
  const asked = [];
  agent
    .get("https://job-search-api.efinancialcareers.com")
    .intercept({ path: (p) => p.startsWith("/v1/efc/jobs/search?"), method: "GET" })
    .reply(200, ({ path }) => {
      const params = new URL(path, "https://x").searchParams;
      if (params.get("filters.positionType") !== "INTERNSHIPS_AND_GRADUATE_TRAINEE") return { data: [] };
      asked.push(params.get("page"));
      // A page of nothing in the UK isn't the end: it isn't sorted.
      if (params.get("page") === "1") return { data: Array.from({ length: 100 }, (_, i) => efcJob({ id: `ny${i}`, title: "Intern", jobLocation: { displayName: "New York, United States", country: "United States" } })) };
      return {
        data: [
          efcJob({ id: "1", title: "Intern - SPG Sales", companyName: "Groupe BPCE", jobLocation: { displayName: "London, United Kingdom", city: "London", country: "United Kingdom" } }),
          efcJob({ id: "2", title: "Vendor Sales Intern", jobLocation: { displayName: "Portsmouth, United States", country: "United States" } }),
          efcJob({ id: "3", title: "Intern, Financial Accounting", jobLocation: { displayName: "Colombo, Sri Lanka", country: "Sri Lanka" } }),
        ],
      };
    })
    .persist();
  const { entries, partial } = await efc.fetch();
  assert.deepEqual(asked, ["1", "2"]);
  assert.deepEqual(entries.map((e) => [e.id, e.company, e.wide]), [["1", "Groupe BPCE", true]]);
  assert.equal(partial, false);
});

test("efc: a bank's compliance posting isn't mistaken for a law firm", async () => {
  fakeEfc([efcJob({ id: "1", sectors: ["COMPLIANCE_LEGAL/COMPLIANCE"] })]);
  const { entries } = await efc.fetch();
  assert.equal(entries.length, 1);
});

// ---- Higherin ----

function fakeHigherin(pages, jobPages = {}) {
  const pool = agent.get("https://higherin.com");
  pool
    .intercept({ path: (p) => p.startsWith("/search-jobs/insights/"), method: "GET" })
    .reply(200, ({ path }) => {
      const [, role, page] = /insights\/([^?]+)\?page=(\d+)/.exec(path);
      return pages[`${role}:${page}`] ?? { data: [] };
    })
    .persist();
  pool
    .intercept({ path: (p) => p.startsWith("/job/"), method: "GET" })
    .reply(({ path }) => (jobPages[path] ? { statusCode: 200, data: jobPages[path] } : { statusCode: 404, data: "" }))
    .persist();
}

const hiJob = (over) => ({
  companyName: "Deloitte",
  jobTitle: "Spring Insight Programme",
  url: `https://higherin.com/job/${over.id}`,
  deadline: "31st January 2099",
  ...over,
});

test("higherin: follows pages, trusts the employer's year groups, and reads job pages", async () => {
  const description = "Apply with your CV and complete an online assessment.";
  fakeHigherin(
    {
      "banking-parent:1": { data: [hiJob({ id: 1 })], meta: { pagination: { hasMorePages: true } } },
      "banking-parent:2": {
        data: [
          hiJob({ id: 2, jobTitle: "Audit Open Day", relevantFor: "1st-year and 2nd-year", jobLocationNamesTrimmed: "Leeds" }),
          // Says first years in its title, but the employer says 2nd years only.
          hiJob({ id: 3, jobTitle: "First Year Insight", relevantFor: "2nd-year" }),
        ],
      },
      // Seen again under another role: kept once.
      "financial:1": { data: [hiJob({ id: 1 }), hiJob({ id: 4, jobTitle: "Spring Week", deadline: "Ongoing" })] },
    },
    { "/job/1": `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", description })}</script>` },
  );
  const { entries } = await higherin.fetch();
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  assert.deepEqual(Object.keys(byId).sort(), ["1", "2", "4"]);
  assert.equal(byId["1"].deadline, "2099-01-31");
  assert.equal(byId["2"].details, "For 1st and 2nd years · Leeds");
  assert.equal(byId["4"].details, "Rolling deadline");
  assert.ok(byId["1"].application, "description read from the job page");
  // A job page that won't load just means no application details.
  assert.equal(byId["2"].application, null);
});

// ---- TargetJobs ----

function fakeTargetjobs({ opportunities = [], events = [], roles = [] }) {
  const bodies = [];
  agent
    .get("https://targetjobs.co.uk")
    .intercept({ path: "/ext/svc/inferno-search-service-1-0/search", method: "POST" })
    .reply(200, ({ body, headers }) => {
      const query = JSON.parse(body);
      bodies.push({ query, headers });
      const groups = JSON.stringify(query.conditionGroup);
      const all = groups.includes('"event"') ? events : groups.includes('"Internship"') ? roles : opportunities;
      const documents = all.slice(query.offset, query.offset + query.limit);
      return { search: { documents, result_count: all.length } };
    })
    .persist();
  return bodies;
}

test("targetjobs: sends its site headers, prefers the firm's own link, and drops past events", async () => {
  const bodies = fakeTargetjobs({
    opportunities: [
      { nid: 1, title: " Spring Insight ", path: "/o/1", applicationUrl: "https://firm.example/apply", organisation: { title: "PwC " }, applicationDeadline: `${day(20)}T00:00:00Z`, location: "London" },
      { nid: 2, title: "Work Experience Week", path: "/o/2", sourceOrganisationName: "EY", opportunityType: ["Work experience"] },
    ],
    events: [
      { nid: 3, title: "Insight Evening", path: "/e/3", startDate: `${day(4)}T18:00:00Z`, location: "KPMG, 15 Canada Square, London" },
      { nid: 4, title: "Old Evening", path: "/e/4", startDate: `${day(-4)}T18:00:00Z` },
    ],
  });
  const { entries } = await targetjobs.fetch();
  assert.equal(bodies[0].headers.origin ?? bodies[0].headers.Origin, "https://targetjobs.co.uk");
  assert.deepEqual(
    entries.map((e) => [e.id, e.company, e.title, e.url, e.direct ?? false, e.kind]),
    [
      ["job-1", "PwC", "Spring Insight", "https://firm.example/apply", true, "Insight programme"],
      ["job-2", "EY", "Work Experience Week", "https://targetjobs.co.uk/o/2", false, "Work experience"],
      ["event-3", "Unknown company", "Insight Evening", "https://targetjobs.co.uk/e/3", false, "Event"],
    ],
  );
  assert.equal(entries[0].deadline, day(20));
  assert.equal(entries[2].details, "KPMG");
});

test("targetjobs: a recruitment platform's name gives way to the firm whose board the link is on", async () => {
  fakeTargetjobs({
    roles: [
      { nid: 20, title: "UK Corporate Banking Summer Internship Programme 2027", path: "/o/20", sourceOrganisationName: "Talentbrew", opportunityType: ["Internship"], applicationUrl: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Birmingham/UK-Corporate-Banking_JR-1" },
      { nid: 21, title: "Summer Internship 2027", path: "/o/21", sourceOrganisationName: "Mmc Careers", opportunityType: ["Internship"], applicationUrl: "https://mmc.wd1.myworkdayjobs.com/Careers/job/London/Summer_R1" },
      { nid: 22, title: "Placement 2027", path: "/o/22", sourceOrganisationName: "Alphasights Campus Recruiting", opportunityType: ["Placement"], applicationUrl: "https://job-boards.greenhouse.io/alphasightsresumedrop/jobs/1" },
      { nid: 23, title: "Summer Internship 2027", path: "/o/23", sourceOrganisationName: "Deloitte", opportunityType: ["Internship"], applicationUrl: "https://mmc.wd1.myworkdayjobs.com/Careers/job/London/Other_R2" },
      // Names made from the board's address.
      { nid: 24, title: "Equities Internship 2027", path: "/o/24", sourceOrganisationName: "Mgpru Mandgprudential", opportunityType: ["Internship"], applicationUrl: "https://mgpru.wd3.myworkdayjobs.com/mandgprudential/job/London/Equities_R20841" },
      { nid: 25, title: "Consumer Internship 2027", path: "/o/25", sourceOrganisationName: "Lloydsbankinggroup", opportunityType: ["Internship"], applicationUrl: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Leeds/Consumer_164873" },
      // A business of the firm, named in the job's own title, keeps its name.
      { nid: 26, title: "Data Summer Internship 2027", path: "/o/26", sourceOrganisationName: "Oliver Wyman", opportunityType: ["Internship"], applicationUrl: "https://mmc.wd1.myworkdayjobs.com/careers/job/Newcastle/Oliver-Wyman---Data_R_364984" },
    ],
  });
  const { entries } = await targetjobs.fetch();
  assert.deepEqual(entries.map((e) => e.company), ["Barclays", "Marsh McLennan", "Alphasights", "Deloitte", "M&G", "Lloyds Banking Group", "Oliver Wyman"]);
});

test("targetjobs: a careers board's number is no firm's name: its other name, the firm whose board it is, else unknown", async () => {
  fakeTargetjobs({
    roles: [
      // Fed in from a Pinpoint board named by number, with no other name.
      { nid: 30, title: "Payroll & Treasury Placement", path: "/o/30", sourceOrganisationName: "3173", opportunityType: ["Placement"], location: "Belfast", applicationUrl: "https://3173.pinpointhq.com/postings/10de0eb1-b9a4-4ca0-bac8-0d7dac53118f" },
      // The number as its employer, and the real name as the one it was fed in under.
      { nid: 31, title: "Summer Internship 2027", path: "/o/31", organisation: { title: "3173" }, sourceOrganisationName: "Danske Bank", opportunityType: ["Internship"] },
      // A number for a board the watcher knows.
      { nid: 32, title: "Summer Internship 2027", path: "/o/32", sourceOrganisationName: "4410", opportunityType: ["Internship"], applicationUrl: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/London/Summer_JR-2" },
      // A UUID is an ID too.
      { nid: 33, title: "Industrial Placement 2027", path: "/o/33", sourceOrganisationName: "10de0eb1-b9a4-4ca0-bac8-0d7dac53118f", opportunityType: ["Placement"] },
    ],
  });
  const { entries } = await targetjobs.fetch();
  assert.deepEqual(
    entries.map((e) => [e.id, e.company]),
    [
      ["job-30", "Unknown company"],
      ["job-31", "Danske Bank"],
      ["job-32", "Barclays"],
      ["job-33", "Unknown company"],
    ],
  );
  // Still listed, with its own link.
  assert.equal(entries[0].url, "https://3173.pinpointhq.com/postings/10de0eb1-b9a4-4ca0-bac8-0d7dac53118f");
  assert.equal(entries[0].kind, "Placement");
});

test("targetjobs: pages through results 100 at a time", async () => {
  const opportunities = Array.from({ length: 150 }, (_, i) => ({ nid: i, title: `Insight ${i}`, path: `/o/${i}`, sourceOrganisationName: "Firm" }));
  const bodies = fakeTargetjobs({ opportunities });
  const { entries } = await targetjobs.fetch();
  assert.equal(entries.length, 150);
  const insightSearches = bodies.filter((b) => JSON.stringify(b.query.conditionGroup).includes('"Insight programme"'));
  assert.deepEqual(insightSearches.map((b) => b.query.offset), [0, 100]);
});

test("targetjobs: internships and placements, by title or by its own type, without graduate roles", async () => {
  fakeTargetjobs({
    roles: [
      { nid: 10, title: "Summer Internship 2027", path: "/o/10", sourceOrganisationName: "Deloitte", opportunityType: ["Internship"] },
      { nid: 11, title: "Audit & Assurance", path: "/o/11", sourceOrganisationName: "KPMG", opportunityType: ["Placement"] },
      { nid: 12, title: "Tax Technology", path: "/o/12", sourceOrganisationName: "EY", opportunityType: ["Internship"] },
      { nid: 13, title: "Graduate Scheme 2027", path: "/o/13", sourceOrganisationName: "PwC", opportunityType: ["Internship"] },
    ],
  });
  const { entries, warnings, partial } = await targetjobs.fetch();
  assert.deepEqual(entries.map((e) => [e.id, e.kind, e.wide]), [
    ["job-10", "Summer internship", true],
    ["job-11", "Placement", true],
    ["job-12", "Summer internship", true],
  ]);
  assert.deepEqual(warnings, []);
  assert.equal(partial, false);
});

test("efc: internships and placements are searched for too, and kept as their own kinds", async () => {
  const requests = [];
  agent
    .get("https://job-search-api.efinancialcareers.com")
    .intercept({ path: (p) => p.startsWith("/v1/efc/jobs/search"), method: "GET" })
    .reply(200, ({ path }) => {
      const q = new URLSearchParams(path.split("?")[1]).get("q");
      requests.push(q);
      const data =
        q === "summer internship"
          ? [
              { id: "a", title: "2027 Summer Internship - Investment Banking", companyName: "Houlihan Lokey", jobLocation: { displayName: "London, UK", city: "London" }, detailsPageUrl: "/a" },
              { id: "b", title: "Vice President, Internship Programme Manager", companyName: "Recruiter", jobLocation: { displayName: "London, UK" }, detailsPageUrl: "/b" },
            ]
          : q === "industrial placement"
            ? [{ id: "c", title: "Industrial Placement 2027/28 - Risk", companyName: "Lloyds", jobLocation: { displayName: "Leeds, UK", city: "Leeds" }, detailsPageUrl: "/c" }]
            : [];
      return { data };
    })
    .persist();
  const { entries } = await efc.fetch();
  assert.ok(requests.includes("summer internship") && requests.includes("placement year"));
  assert.deepEqual(entries.map((e) => [e.id, e.company, e.kind, e.wide]), [
    ["a", "Houlihan Lokey", "Summer internship", true],
    ["c", "Lloyds", "Placement", true],
  ]);
});

test("higherin: internships and placements sections are read too, and one that fails is a warning", async () => {
  agent
    .get("https://higherin.com")
    .intercept({ path: (p) => p.startsWith("/search-jobs/"), method: "GET" })
    .reply(({ path }) => {
      if (path.startsWith("/search-jobs/placements/")) return { statusCode: 404, data: "not found" };
      const data =
        path.startsWith("/search-jobs/internships/banking-parent")
          ? [{ id: 7, companyName: "Citi", jobTitle: "Markets Summer Analyst", url: "https://higherin.com/job/7", deadline: "Ongoing", relevantFor: "2nd-year" }]
          : path.startsWith("/search-jobs/insights/banking-parent")
            ? [{ id: 8, companyName: "UBS", jobTitle: "Spring Insight", url: "https://higherin.com/job/8", deadline: null, relevantFor: "1st-year" }]
            : [];
      return { statusCode: 200, data: { data, meta: { pagination: { hasMorePages: false } } }, responseOptions: { headers: { "content-type": "application/json" } } };
    })
    .persist();
  agent.get("https://higherin.com").intercept({ path: (p) => p.startsWith("/job/"), method: "GET" }).reply(200, "<html></html>").persist();
  const { entries, warnings, partial } = await higherin.fetch();
  assert.deepEqual(entries.map((e) => [e.id, e.kind, e.wide ?? false]).sort(), [["7", "Summer internship", true], ["8", "Spring week", false]]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /placements/);
  // Read only in part, so its listings missing today aren't retired.
  assert.equal(partial, true);
});

test("higherin: an internship open to first years is still an internship, and the business category isn't read for them", async () => {
  const paths = [];
  agent
    .get("https://higherin.com")
    .intercept({ path: (p) => p.startsWith("/search-jobs/"), method: "GET" })
    .reply(({ path }) => {
      paths.push(path.split("?")[0]);
      const data = path.startsWith("/search-jobs/placements/financial")
        ? [
            // Marked for 1st years by the employer, but a year-long placement: an internship-type listing, added quietly.
            { id: 20, companyName: "Mobilize", jobTitle: "One Year Finance Placement - Leeds", url: "https://higherin.com/job/20", deadline: null, relevantFor: "1st-year and 2nd-year" },
            // A spring week filed with placements is still a first-year programme.
            { id: 21, companyName: "UBS", jobTitle: "Spring Insight Week", url: "https://higherin.com/job/21", deadline: null, relevantFor: "1st-year" },
          ]
        : [];
      return { statusCode: 200, data: { data, meta: { pagination: { hasMorePages: false } } }, responseOptions: { headers: { "content-type": "application/json" } } };
    })
    .persist();
  agent.get("https://higherin.com").intercept({ path: (p) => p.startsWith("/job/"), method: "GET" }).reply(200, "<html></html>").persist();
  const { entries } = await higherin.fetch();
  assert.deepEqual(entries.map((e) => [e.id, e.kind, e.wide ?? false]).sort(), [["20", "Placement", true], ["21", "Spring week", false]]);
  // The employer's year groups say first years can apply.
  assert.deepEqual(entries.find((e) => e.id === "20").years, { first: true, says: "For 1st and 2nd years", from: "higherin" });
  assert.ok(paths.includes("/search-jobs/insights/business"), "insights still covers business");
  assert.ok(!paths.some((p) => /^\/search-jobs\/(internships|placements)\/business/.test(p)), "internships and placements don't");
});

test("targetjobs: internships abroad and agencies selling them are left out", async () => {
  fakeTargetjobs({
    roles: [
      { nid: 30, title: "Summer Internship 2027", path: "/o/30", sourceOrganisationName: "KPMG", location: "Tokyo, Japan", opportunityType: ["Internship"] },
      { nid: 31, title: "Finance and Accounting Internships", path: "/o/31", sourceOrganisationName: "API Intern Group", opportunityType: ["Internship"] },
      { nid: 32, title: "Intern - Dubai Real Estate", path: "/o/32", sourceOrganisationName: "Leo-Crown Estates", opportunityType: ["Internship"] },
      { nid: 33, title: "Summer Internship 2027", path: "/o/33", sourceOrganisationName: "Deloitte", location: "London", opportunityType: ["Internship"] },
    ],
  });
  const { entries } = await targetjobs.fetch();
  assert.deepEqual(entries.map((e) => e.id), ["job-33"]);
});

test("targetjobs: a US job filed under a place we don't know is left out; one in the UK stays", async () => {
  const needs = "<p>Candidates must have permanent, unrestricted U.S. work authorization.</p>";
  const role = (nid, over) => ({ nid, title: "Actuarial - Internship - Summer 2027", path: `/o/${nid}`, sourceOrganisationName: "Oliver Wyman", opportunityType: ["Internship"], ...over });
  fakeTargetjobs({
    roles: [
      role(40, { location: "Lenox", body: needs }),
      role(41, { location: "London", body: needs, title: "Consulting Internship 2027" }),
      role(42, { location: "Sandwich", body: "<p>You'll work with our U.S. team.</p>", title: "Data Internship 2027" }),
    ],
    opportunities: [{ nid: 43, title: "Spring Insight", path: "/o/43", sourceOrganisationName: "Firm", opportunityType: ["Insight programme"], location: "Lenox", body: needs }],
  });
  const { entries } = await targetjobs.fetch();
  assert.deepEqual(entries.map((e) => e.id).sort(), ["job-41", "job-42"]);
});

test("targetjobs: insight programmes and work experience say who they're for too", async () => {
  fakeTargetjobs({
    opportunities: [
      { nid: 44, title: "Women in Business Programme 2027", path: "/o/44", sourceOrganisationName: "PwC", opportunityType: ["Insight programme"], body: "<p>You'll need to be a first year undergraduate university student on a three-year degree course.</p>" },
      { nid: 45, title: "Work Experience Programme", path: "/o/45", sourceOrganisationName: "Rothschild & Co", opportunityType: ["Work experience"], body: "<p>This programme is aimed at female students in year 13</p>" },
      { nid: 46, title: "Insight Day", path: "/o/46", sourceOrganisationName: "Firm", opportunityType: ["Insight programme"], body: "<p>Meet our people.</p>" },
    ],
  });
  const { entries } = await targetjobs.fetch();
  const years = Object.fromEntries(entries.map((e) => [e.id, e.years]));
  assert.equal(years["job-44"].first, true);
  assert.equal(years["job-45"].pupils, true);
  assert.equal(years["job-46"], null);
});

test("targetjobs: reads its fields by either name, and timestamps as dates", async () => {
  const soon = Math.floor(Date.now() / 1000) + 20 * 86_400;
  fakeTargetjobs({
    opportunities: [
      { nid: 31, title: "Spring Insight", url: "/o/31", application_url: "https://firm.example/apply", parent_organisation_title: "PwC", application_deadline_date: String(soon), opportunity_type: "Insight programme" },
    ],
  });
  const { entries } = await targetjobs.fetch();
  const e = entries.find((x) => x.id === "job-31");
  assert.equal(e.company, "PwC");
  assert.equal(e.url, "https://firm.example/apply");
  assert.equal(e.deadline, new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(soon * 1000)));
  assert.equal(e.kind, "Insight programme");
});

test("targetjobs: an answer in a format it doesn't know fails loudly instead of listing nothing", async () => {
  fakeTargetjobs({ opportunities: [{ id: 1, name: "Spring Insight", link: "/o/1" }] });
  await assert.rejects(targetjobs.fetch(), /format we don't know/);
});

test("efc: reads further pages until one has nothing for students, and says so when it stops short", async () => {
  const asked = [];
  const job = (i, title) => efcJob({ id: String(i), title });
  agent
    .get("https://job-search-api.efinancialcareers.com")
    .intercept({ path: (p) => p.startsWith("/v1/efc/jobs/search?"), method: "GET" })
    .reply(200, ({ path }) => {
      const params = new URL(path, "https://x").searchParams;
      const page = Number(params.get("page"));
      asked.push(`${params.get("q")}:${page}`);
      // "spring week": a full page of spring weeks, then one with nothing for students.
      if (params.get("q") === "spring week" && page === 1) return { data: Array.from({ length: 100 }, (_, i) => efcJob({ id: String(i), description: `Desk ${i}` })) };
      if (params.get("q") === "spring week" && page === 2) return { data: Array.from({ length: 100 }, (_, i) => job(100 + i, "Java Developer")) };
      // "summer analyst": every page full of students' listings.
      if (params.get("q") === "summer analyst") return { data: Array.from({ length: 100 }, (_, i) => efcJob({ id: `${page}-${i}`, title: "Summer Analyst 2027", description: `Desk ${page}-${i}` })) };
      return { data: [] };
    })
    .persist();
  const logged = [];
  const log = console.log;
  console.log = (line) => logged.push(line);
  let result;
  try {
    result = await efc.fetch();
  } finally {
    console.log = log;
  }
  const { entries, warnings, partial } = result;
  assert.deepEqual(asked.filter((a) => a.startsWith("spring week:")), ["spring week:1", "spring week:2"]);
  assert.equal(asked.filter((a) => a.startsWith("summer analyst:")).length, 20);
  assert.equal(entries.filter((e) => e.title === "Spring Week 2027").length, 100);
  assert.equal(partial, true);
  // Nothing the owner can act on: the run's log says so, not their email.
  assert.deepEqual(warnings, []);
  assert.ok(logged.some((l) => /"summer analyst" search still had listings for students after 20 pages/.test(l)));
});

test("efc: the same job posted again under a new id is listed once, the newer posting", async () => {
  fakeEfc([
    efcJob({ id: "old", title: "Project Controls Intern, Summer 2027", companyName: "Burns & McDonnell", description: "Join our T&D team.", postedDate: "2026-10-01T09:00:00Z" }),
    efcJob({ id: "new", title: "Project Controls Intern, Summer 2027", companyName: "Burns & McDonnell", description: "Join our  T&D team.", postedDate: "2026-11-20T09:00:00Z" }),
    // Same title and place, another team's description: a different job.
    efcJob({ id: "other", title: "Project Controls Intern, Summer 2027", companyName: "Burns & McDonnell", description: "Join our rail team.", postedDate: "2026-10-05T09:00:00Z" }),
  ]);
  const { entries } = await efc.fetch();
  assert.deepEqual(entries.map((e) => e.id).sort(), ["new", "other"]);
});

test("trackr: law's vacation schemes and engineering's placements go in their own lists, and one in two feeds is in both", async () => {
  fakeTrackr({
    "spring-weeks": [programme({ id: "a" })],
    "industrial-placements": [programme({ id: "p", name: "Placement 2027", company: { name: "Arup" } })],
    "law:vacation-schemes": [programme({ id: "v", name: "Summer Vacation Scheme 2027", company: { name: "Forsters" } }), programme({ id: "w", name: "Winter Vacation Scheme", company: { name: "Forsters" }, closingDate: `${day(-3)}T00:00:00Z` })],
    "engineering:industrial-placements": [programme({ id: "e", name: "Placement 2027", company: { name: "Arup" } }), programme({ id: "f", name: "Civil Engineering Placement", company: { name: "Mott" } })],
  });
  const { entries } = await trackr.fetch();
  const of = Object.fromEntries(entries.map((e) => [e.id, [e.kind, e.sectors]]));
  assert.deepEqual(of, {
    a: ["Spring week", ["finance"]],
    p: ["Placement", ["finance", "engineering"]],
    v: ["Vacation scheme", ["law"]],
    f: ["Placement", ["engineering"]],
  });
});

test("targetjobs: its sectors decide the list, and a title that doesn't fit is left out", async () => {
  const docs = [
    { nid: 1, title: "Research Chemist Placement", sectors: ["Chemical", "Technology"] },
    { nid: 2, title: "Marketing Placement", sectors: ["Biotechnology"] },
    { nid: 3, title: "Audit Placement", sectors: ["Accounting"] },
    { nid: 4, title: "Legal Placement", sectors: ["Law"] },
  ];
  agent
    .get("https://targetjobs.co.uk")
    .intercept({ path: (p) => p.includes("/search"), method: "POST" })
    .reply(200, ({ body }) => {
      const documents = body.includes("Industrial placement") ? docs.map((d) => ({ ...d, path: `/o/${d.nid}`, opportunityType: ["Placement"], organisation: { title: `Firm ${d.nid}x` } })) : [];
      return { search: { documents, result_count: documents.length } };
    })
    .persist();
  const { entries } = await targetjobs.fetch();
  assert.deepEqual(entries.map((e) => [e.id, e.sectors]), [["job-1", ["engineering"]], ["job-3", ["finance"]], ["job-4", ["law"]]]);
});

test("higherin: a role that's gone (it answers with the whole section) is skipped, not listed under UK Law", async () => {
  const job = { id: 1, companyName: "Acme", jobTitle: "Legal Placement", url: "https://higherin.com/job/1", deadline: null, relevantFor: null };
  agent
    .get("https://higherin.com")
    .intercept({ path: (p) => p.startsWith("/search-jobs/"), method: "GET" })
    .reply(200, ({ path }) => (/commercial-law|no-such-role/.test(path) ? { data: [job], meta: { pagination: { lastPage: 9, hasMorePages: false } } } : { data: [], meta: { pagination: { lastPage: 1 } } }))
    .persist();
  const { entries, warnings } = await higherin.fetch();
  assert.equal(entries.length, 0);
  assert.match(warnings.join("\n"), /commercial-law role isn't there any more/);
});

test("trackr: a last opening date in this round isn't last year's", async () => {
  const later = (id, lastYearOpening) => ({ ...programme({ id, name: `Placement ${id}`, company: { name: "Arup", careersSite: "https://arup.example/careers" } }), url: null, closingDate: null, lastYearOpening });
  fakeTrackr({ "spring-weeks": [programme({ id: "a" })], "engineering:industrial-placements": [later("x", "2026-09-04T00:00:00.000Z"), later("y", "2025-10-28T00:00:00.000Z")] });
  const { entries } = await trackr.fetch();
  const of = (id) => entries.find((e) => e.id === id).opening;
  assert.equal(of("y").lastYear, "2025-10-28");
  assert.equal(of("x").lastYear, null);
});
