import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

// SmartRecruiters' job boards, read from its ordinary pages (src/smartrecruiters.js).
// The pages below are cut down from real ones saved on 23 December 2026.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
const { MockAgent, setGlobalDispatcher, getGlobalDispatcher } = await import("undici");
const { LISTED_ELSEWHERE, SMARTRECRUITERS, advertText, isSmartRecruitersJob, jobGone, listedJobs, newRun, onlyByHand, searchJobs, smartRecruitersPage } = await import("../src/smartrecruiters.js");
const { listingText } = await import("../src/years.js");
SMARTRECRUITERS.gapMs = 0;

const original = getGlobalDispatcher();
after(() => setGlobalDispatcher(original));

let asked;
/** `answers`: { address: html, or [status, html, headers] }. */
function web(answers) {
  asked = [];
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  agent
    .get(() => true)
    .intercept({ path: () => true, method: () => true })
    .reply((req) => {
      const url = req.origin + req.path;
      asked.push(url);
      const [statusCode, data, headers = {}] = [answers[url] ?? [404, ""]].flat();
      return typeof statusCode === "number"
        ? { statusCode, data, responseOptions: { headers: { "content-type": "text/html", ...headers } } }
        : { statusCode: 200, data: statusCode, responseOptions: { headers: { "content-type": "text/html" } } };
    })
    .persist();
}
beforeEach(() => newRun());

const link = (firm, id, slug, title, own = '<p class="details-desc job-desc"><span class="spl-me-1">Full-time</span></p>') =>
  `<li class="opening-job job"><a href="https://jobs.smartrecruiters.com/${firm}/${id}-${slug}" aria-label="${title} - REF1" class="link--block details js-job-ad-link"><h4 class="details-title job-title">${title}</h4>${own}</a></li>`;
const group = (heading, qty, jobs) => `<section data-qty="${qty}" class="openings-section opening opening--grouped js-group"><header><h3 class="opening-title title">${heading}</h3></header><ul>${jobs}</ul></section>`;
const NONE = '<p id="st-noOpeningsFound" class="apologiser-message">No jobs found matching your search criteria</p>';

test("listedJobs: each job with the place it's under, as S&W's list shows them", () => {
  const html = group("Birmingham, United Kingdom", 1, link("SWGroup", "744000159421197", "audit", "12-Month Placement Programme, Audit, Birmingham (July 2027")) + group("Bristol, United Kingdom", 1, link("SWGroup", "744000159421289", "audit", "12-Month Placement Programme, Audit - Bristol (July 2027)"));
  assert.deepEqual(listedJobs(html), {
    more: [],
    jobs: [
      { id: "744000159421197", title: "12-Month Placement Programme, Audit, Birmingham (July 2027", location: "Birmingham, United Kingdom" },
      { id: "744000159421289", title: "12-Month Placement Programme, Audit - Bristol (July 2027)", location: "Bristol, United Kingdom" },
    ],
  });
});

test("listedJobs: a list with no headings, and one under departments, give each job's own place", () => {
  const flat = `<section class="openings-section opening opening--columned"><ul>${link("PAConsulting", "744000167143160", "placement", "2027 Industrial Placement - Consulting (People &amp; Change) - Belfast", '<ul class="job-list"><li class="job-desc">Belfast, United Kingdom</li><li class="job-desc">Early careers</li></ul>')}</ul></section>`;
  assert.deepEqual(listedJobs(flat).jobs, [{ id: "744000167143160", title: "2027 Industrial Placement - Consulting (People & Change) - Belfast", location: "Belfast, United Kingdom" }]);
  const byDepartment = `<span class="browse button button--clean is-active"><spl-icon src="M 1"></spl-icon>Department</span>${group("Finance", 1, link("RocketInternet", "744000008455545", "intern", "M&amp;A and Investments Intern (US)", '<p class="details-desc job-desc"><span class="spl-me-1">New York, NY</span></p>'))}`;
  assert.deepEqual(listedJobs(byDepartment).jobs, [{ id: "744000008455545", title: "M&A and Investments Intern (US)", location: "New York, NY" }]);
});

const MORE = '<a data-page="0" data-value="Cambridge%2C%20GB" data-type="location" data-more="/TTP1/api/more" class="link js-more">Show more jobs</a>';
const flat = (from, n) => Array.from({ length: n }, (_, i) => link("PAConsulting", String(from + i), "x", "Consultant", '<ul><li class="job-desc">London, United Kingdom</li></ul>')).join("");
const flatPage = (n) => `<section class="opening--columned"><ul>${flat(100, n)}</ul></section>`;

test("listedJobs: says when UK jobs were left off the page, but not when only jobs abroad were", () => {
  const one = link("TTP1", "1", "intern", "Internship");
  assert.deepEqual(listedJobs(group("Cambridge, United Kingdom", 11, one + MORE)).more, [{ query: "&type=location&value=Cambridge%2C%20GB", place: "Cambridge, United Kingdom", left: 10 }]);
  assert.deepEqual(listedJobs(group("Munich, Germany", 10, one)).more, []);
  assert.equal(listedJobs(flatPage(49)).more.length, 1, "a full page: there may be more below it");
  assert.deepEqual(listedJobs(flatPage(6)).more, []);
});

test("searchJobs: reads what 'Show more jobs' would add, and says if some are still missing", async () => {
  const at = "https://careers.smartrecruiters.com/TTP1";
  const first = group("Cambridge, United Kingdom", 3, link("TTP1", "1", "a", "Internship A") + MORE);
  const next = (n) => `${at}/api/more?search=insight&page=${n}&type=location&value=Cambridge%2C%20GB`;
  web({ [`${at}?search=insight`]: first, [next(1)]: link("TTP1", "2", "b", "Internship B"), [next(2)]: link("TTP1", "3", "c", "Internship C") });
  const all = await searchJobs("TTP1", ["insight"]);
  assert.deepEqual([all.cut, all.jobs.map((j) => `${j.id} ${j.location}`)], [false, ["1 Cambridge, United Kingdom", "2 Cambridge, United Kingdom", "3 Cambridge, United Kingdom"]]);
  newRun();
  web({ [`${at}?search=insight`]: first, [next(1)]: link("TTP1", "2", "b", "Internship B"), [next(2)]: [200, ""] });
  assert.equal((await searchJobs("TTP1", ["insight"])).cut, true, "3 in Cambridge, 2 seen");
  newRun();
  // A list with no headings ends when there's nothing more.
  const pa = "https://careers.smartrecruiters.com/PAConsulting";
  web({ [`${pa}?search=insight`]: flatPage(49), [`${pa}/api/more?search=insight&page=1`]: flat(500, 1), [`${pa}/api/more?search=insight&page=2`]: [200, ""] });
  const list = await searchJobs("PAConsulting", ["insight"]);
  assert.deepEqual([list.cut, list.jobs.length, list.jobs.at(-1).location], [false, 50, "London, United Kingdom"]);
});

test("listedJobs: no jobs is an empty list; a page that isn't a list is null, never 'no jobs'", () => {
  assert.deepEqual(listedJobs(NONE), { jobs: [], more: [] });
  assert.equal(listedJobs("<h1>Something went wrong</h1>"), null);
});

test("searchJobs: asks the ordinary list page for each word, and never the API", async () => {
  const list = "https://careers.smartrecruiters.com/TTP1?search=";
  web({ [`${list}internship`]: group("Cambridge, United Kingdom", 1, link("TTP1", "7", "summer", "Summer Internship")), [`${list}open+day`]: NONE, [`${list}placement`]: group("Cambridge, United Kingdom", 1, link("TTP1", "7", "summer", "Summer Internship")) });
  const { jobs, cut } = await searchJobs("TTP1", ["internship", "open day", "placement"]);
  assert.deepEqual([jobs.map((j) => j.id), cut], [["7"], false]);
  assert.deepEqual(asked, [`${list}internship`, `${list}open+day`, `${list}placement`]);
});

test("searchJobs: a list that can't be read is an error, so nothing on it is taken as closed", async () => {
  const at = "https://careers.smartrecruiters.com/Acme?search=insight";
  web({ [at]: [302, "", { location: "https://acme.example/careers" }], "https://acme.example/careers": "<h1>Careers</h1>" });
  await assert.rejects(searchJobs("Acme", ["insight"]), /now sends you to https:\/\/acme\.example/);
  newRun();
  web({ [at]: "<h1>New look</h1>" });
  await assert.rejects(searchJobs("Acme", ["insight"]), /no list of jobs/);
  newRun();
  web({});
  await assert.rejects(searchJobs("Acme", ["insight"]), (err) => err.status === 404);
});

test("searchJobs: Bosch and the others with their own site aren't asked for at all", async () => {
  web({});
  for (const slug of ["BoschGroup", "PartnersGroupAG", "Wise", "IQEQ", "Shawbrook"]) {
    assert.ok(LISTED_ELSEWHERE.has(slug.toLowerCase()));
    await assert.rejects(searchJobs(slug, ["insight"]), (err) => err.skipped === true);
  }
  assert.deepEqual(asked, []);
});

test("Bosch's adverts are never opened, whichever site links to one, and a listing of one is kept", async () => {
  web({});
  const url = "https://jobs.smartrecruiters.com/BoschGroup/744000166426639-fleet?utm_source=x";
  assert.ok(onlyByHand(url) && !onlyByHand("https://jobs.smartrecruiters.com/TTP1/7") && !onlyByHand("https://www.bosch.co.uk/careers/"));
  const { checkLinks, dropGonePostings } = await import("../src/links.js");
  const listing = (more) => ({ key: "k", company: "Bosch", title: "Placement 2027", url, kind: "Placement", ...more });
  for (const e of [listing(), listing({ handKept: true })]) {
    assert.deepEqual((await checkLinks([e])).dead, []);
    assert.deepEqual(await dropGonePostings([{ source: { id: "firm-boards" }, entries: [e] }]), []);
  }
  await assert.rejects(listingText(url));
  assert.deepEqual(asked, []);
});

test("Bosch's Fleet & Field placement has its closing date under the listing's own id, and goes after it", async () => {
  const { programmePages } = await import("../src/sources/firm-boards.js");
  const on = (day) => programmePages(new Date(`${day}T06:00:00Z`)).find((p) => p.id === "smartrecruiters-BoschGroup-744000166426639");
  assert.deepEqual([on("2026-12-30").deadline, on("2027-01-04").company, on("2027-01-05")], ["2027-01-04", "Bosch", undefined]);
  assert.ok(onlyByHand(on("2026-12-30").url));
});

test("smartRecruitersPage: one request for a job however it's linked, and none after it asks us to slow down", async () => {
  web({ "https://jobs.smartrecruiters.com/TTP1/7-summer": "<p>A job</p>", "https://jobs.smartrecruiters.com/TTP1/8": [429, ""] });
  assert.match((await smartRecruitersPage("https://jobs.smartrecruiters.com/TTP1/7-summer")).text, /A job/);
  assert.match((await smartRecruitersPage("https://jobs.smartrecruiters.com/TTP1/7?utm_source=x")).text, /A job/);
  assert.equal((await smartRecruitersPage("https://jobs.smartrecruiters.com/TTP1/8")).status, 429);
  assert.equal((await smartRecruitersPage("https://jobs.smartrecruiters.com/TTP1/9")).status, 429);
  assert.equal(asked.length, 2);
});

const advert = (words) => `<main><section class="job-section" id="st-companyDescription"><h2>Company Description</h2><p>We build things.</p></section><section class="job-section" id="st-jobDescription"><h2>Job Description</h2><p>${words}</p></section><section class="job-section"><h2>Job Location</h2></section></main>`;
const APPLY = '<a class="button button--primary js-oneclick" id="st-apply">I\'m interested</a>';
const EXPIRED = '<button class="button is-disabled" disabled id="st-apply">Sorry, this job has expired</button>';

test("jobGone: an expired job's page still loads, with its advert, and says so (PA Consulting, 23 Dec 2026)", () => {
  assert.equal(jobGone({ status: 200, text: advert("This role is currently due to close on Monday 16th November at 9:00am.") + EXPIRED }), true);
  assert.equal(jobGone({ status: 404, text: "" }), true);
  assert.equal(jobGone({ status: 200, text: advert("Apply now.") + APPLY }), false);
  // Down, slow or turning us away: it says nothing about the job.
  for (const status of [null, 403, 429, 500]) assert.equal(jobGone({ status, text: "" }), false);
});

test("the advert is what the firm wrote, and years.js reads it from the page too", async () => {
  const words = advertText(advert("Penultimate-year students."));
  assert.match(words, /We build things[\s\S]*Penultimate-year students/);
  assert.doesNotMatch(words, /Job Location/);
  assert.equal(advertText(EXPIRED), null);
  web({ "https://jobs.smartrecruiters.com/PAConsulting/7-intern": advert("Penultimate-year students.") + APPLY });
  assert.match(await listingText("https://jobs.smartrecruiters.com/PAConsulting/7-intern"), /Penultimate-year students/);
  assert.deepEqual(asked, ["https://jobs.smartrecruiters.com/PAConsulting/7-intern"]);
});

test("isSmartRecruitersJob: a job's page only", () => {
  assert.equal(isSmartRecruitersJob("https://jobs.smartrecruiters.com/PAConsulting/744000156257511-2027-placement"), true);
  for (const url of ["https://jobs.smartrecruiters.com/PAConsulting", "https://careers.smartrecruiters.com/PAConsulting", "https://example.com/PAConsulting/7", "nope", null]) assert.equal(isSmartRecruitersJob(url), false);
});
