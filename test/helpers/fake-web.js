// Loaded with `node --import` before src/index.js in test/daily-run.test.js:
// fakes every website a daily run reads, with undici's MockAgent. FAKE_WEB
// (JSON) says what The Trackr lists, by type, which sources fail, and what
// listings' own pages say (by address):
//   { "trackr": { "spring-weeks": [programme, ...] }, "failing": ["higherin"],
//     "pages": { "https://firm.example/jobs/123": "<p>...</p>" } }
// Everything else answers with an empty list, and the listings' own pages
// load. Local addresses (the test's fake Resend) are left alone.
import { MockAgent, setGlobalDispatcher } from "undici";

// http.js would send everything through the proxy otherwise.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
// No pause between Workday's or SmartRecruiters' requests: the fakes don't need it.
process.env.WORKDAY_GAP_MS = "0";
process.env.SMARTRECRUITERS_GAP_MS = "0";

const { trackr = {}, failing = [], pages = {} } = JSON.parse(process.env.FAKE_WEB ?? "{}");

const SOURCES = [
  ["trackr", /api\.the-trackr\.com/],
  ["higherin", /higherin\.com/],
  ["targetjobs", /targetjobs\.co\.uk/],
  ["efinancialcareers", /efinancialcareers\.com/],
  ["firm-boards", /greenhouse|lever\.co|ashbyhq|smartrecruiters|myworkdayjobs|gs\.com|oraclecloud/],
];

function answer(origin, path) {
  // Jane Street's programmes feed is one of the firms' boards, on the same site as its pages.
  const janeStreetFeed = /janestreet\.com/.test(origin) && path.startsWith("/jobs/programs-endpoint.json");
  const source = janeStreetFeed ? "firm-boards" : SOURCES.find(([, host]) => host.test(origin))?.[0];
  if (failing.includes(source)) return { statusCode: 404, data: "Not found", responseOptions: {} };
  const json = (data) => ({ statusCode: 200, data, responseOptions: { headers: { "content-type": "application/json" } } });
  switch (source) {
    case "trackr": {
      const type = new URLSearchParams(path.split("?")[1]).get("type");
      const industry = new URLSearchParams(path.split("?")[1]).get("industry");
      return json({ programmes: industry === "Finance" ? trackr[type] ?? [] : [] });
    }
    case "higherin":
      return json({ data: [] });
    case "targetjobs":
      return json({ search: { documents: [], result_count: 0 } });
    case "efinancialcareers":
      return json({ data: [] });
    case "firm-boards":
      if (origin.includes("greenhouse")) return json({ jobs: [] });
      if (origin.includes("lever")) return json([]);
      if (origin.includes("ashby")) return json({ jobs: [] });
      if (origin.includes("smartrecruiters")) return { statusCode: 200, data: '<p id="st-noOpeningsFound">No jobs found</p>', responseOptions: { headers: { "content-type": "text/html" } } };
      if (origin.includes("myworkdayjobs")) return json({ jobPostings: [] });
      if (origin.includes("gs.com")) return json({ data: { roleSearch: { items: [] } } });
      if (janeStreetFeed) return json([]);
      return json({ items: [{ requisitionList: [] }] });
    default:
      // A listing's own page, checked by the link repair and read for who can apply.
      return { statusCode: 200, data: pages[`${origin}${path}`] ?? "<html><body>Apply now</body></html>", responseOptions: { headers: { "content-type": "text/html" } } };
  }
}

const agent = new MockAgent();
agent.disableNetConnect();
agent.enableNetConnect(/^(127\.0\.0\.1|localhost)(:\d+)?$/);
agent
  .get((origin) => !/\/\/(127\.0\.0\.1|localhost)[:/]/.test(origin))
  .intercept({ path: () => true, method: () => true })
  .reply((req) => answer(req.origin, req.path))
  .persist();
setGlobalDispatcher(agent);
