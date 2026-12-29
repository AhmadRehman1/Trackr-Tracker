import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { firmsOf } from "../site/src/firms.js";
import { listAt, listBody, listMeta, LISTS, narrowed } from "../site/src/lists.js";
import { viewFromSearch } from "../site/app/src/lib/viewUrl.js";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";

// The pages for what students search for (site/src/lists.js): /spring-weeks and the rest.

const NOW = "2026-12-28";
mock.timers.enable({ apis: ["Date"], now: Date.parse(`${NOW}T12:00:00Z`) });
let n = 0;
const L = (company, title, kind, deadline, rest = {}) => ({ key: `trackr:${++n}`, company, title, kind, url: `https://example.com/${n}`, active: true, deadline, ...rest });
const LISTINGS = [
  L("Barclays", "Discovery Week", "Spring week", "2026-12-31"),
  L("UBS", "Insight <Day>", "Insight day", "2027-01-15"),
  L("UBS", "Spring Insight", "Insight programme", "2027-01-15"),
  L("Citi", "Spring Programme", "Spring week", "2027-01-15"),
  L("Nomura", "Rolling Week", "Spring week", null, { details: "Rolling deadline" }),
  L("PIMCO", "Prep", "Spring week", null),
  L("JLL", "Surveying Placement", "Placement", "2027-01-20", { firstYears: "no" }),
  L("Arup", "Civil Engineering Placement", "Placement", "2027-01-20", { sectors: ["engineering"], firstYears: "yes" }),
  L("Slaughter and May", "Summer Vacation Scheme", "Vacation scheme", "2027-01-08", { sectors: ["law"] }),
  L("Google", "Software Engineering Intern", "Summer internship", "2027-01-09", { sectors: ["tech"] }),
];
const firms = (listings = LISTINGS) => firmsOf(listings).firms;
const at = (slug) => listAt(`/${slug}`);
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const titles = (slug, listings) => [...narrowed(at(slug), firms(listings)).values()].flatMap((f) => f.listings.map((l) => l.title)).sort();

test("each page takes its own kind, and one of the four lists where it says so", () => {
  assert.deepEqual(titles("spring-weeks"), ["Discovery Week", "Insight <Day>", "Prep", "Rolling Week", "Spring Insight", "Spring Programme"]);
  assert.deepEqual(titles("industrial-placements"), ["Civil Engineering Placement", "Surveying Placement"]);
  assert.deepEqual(titles("engineering-placements"), ["Civil Engineering Placement"]);
  assert.deepEqual(titles("finance-placements"), ["Surveying Placement"], "one that doesn't say is in UK Finance");
  assert.deepEqual(titles("law-vacation-schemes"), ["Summer Vacation Scheme"]);
  assert.deepEqual(titles("tech-internships"), ["Software Engineering Intern"]);
  assert.deepEqual(titles("first-year-internships"), ["Civil Engineering Placement"]);
});

test("the pages by area of work and kind of firm take what's tagged so, of their own kind", () => {
  const T = (title, kind, tags, rest = {}) => L("A Firm", title, kind, "2027-02-12", { tags, ...rest });
  const listings = [
    T("IB Summer", "Summer internship", ["Investment banking", "Bank"]),
    T("Bank Technology Summer", "Summer internship", ["Technology", "Bank"]),
    T("Strategy Summer", "Summer internship", ["Consulting", "Consultancy"]),
    T("Data Summer at a Consultancy", "Summer internship", ["Data and AI", "Consultancy"]),
    T("Radio Engineer at a Consultancy", "Summer internship", ["Engineering", "Consultancy"]),
    T("Audit Summer", "Summer internship", ["Audit and accounting", "Big Four"]),
    T("Tax Year", "Placement", ["Tax", "Accountancy firm"]),
    T("Big Four Insight", "Insight programme", ["Law", "Big Four"]),
    T("Big Four Evening", "Event", ["Big Four"]),
    T("Trader", "Summer internship", ["Markets and trading", "Trading firm"]),
    T("Quant at a Fund", "Off-cycle internship", ["Quant", "Hedge funds", "Hedge fund"]),
    T("Fund Analyst", "Internship", ["Asset management"]),
    T("Risk at a Manager", "Summer internship", ["Risk and compliance", "Asset manager"]),
    T("No Tags", "Summer internship", undefined),
  ];
  const want = {
    "investment-banking-internships": ["IB Summer"],
    "consulting-internships": ["Data Summer at a Consultancy", "Strategy Summer"],
    "big-four-internships": ["Audit Summer", "Big Four Insight"],
    "accounting-internships": ["Audit Summer"],
    "accounting-placements": ["Tax Year"],
    "quant-internships": ["Quant at a Fund", "Trader"],
    "hedge-fund-internships": ["Quant at a Fund"],
    "asset-management-internships": ["Fund Analyst", "Risk at a Manager"],
    "off-cycle-internships": ["Quant at a Fund"],
    "insight-days": ["Big Four Insight"],
  };
  for (const [slug, takes] of Object.entries(want)) assert.deepEqual(titles(slug, listings), takes, slug);
});

test("first-year law schemes: a law firm's insight days and schemes, and a vacation scheme only if first years can apply", () => {
  const law = (title, kind, rest = {}) => L("Freshfields", title, kind, "2027-02-12", { sectors: ["law"], ...rest });
  const listings = [
    law("First Years Insight Scheme", "Insight programme"),
    law("Open Day", "Insight day"),
    law("Final Years' Insight Day", "Insight day", { firstYears: "no" }),
    law("Summer Vacation Scheme", "Vacation scheme"),
    law("Easter Vacation Scheme", "Vacation scheme", { firstYears: "yes" }),
    L("Barclays", "Spring Programme", "Spring week", "2027-02-12"),
  ];
  assert.deepEqual(titles("first-year-law-schemes", listings), ["Easter Vacation Scheme", "First Years Insight Scheme", "Open Day"]);
});

test("what's not open but likely to be is shown by week, with the rest of the firms named after", () => {
  const later = (company, title, lastYear) => L(company, title, "Spring week", null, { details: "Not open yet (last year it opened)", ...(lastYear ? { opening: { lastYear } } : { details: "Not open yet" }) });
  const listings = [...LISTINGS, later("BCG", "Insight Programme", "2026-01-07"), later("Schroders", "Spring Insight", "2026-03-03"), later("Citi", "Late One", "2025-11-20"), later("Sky", "No Idea", null)];
  const html = listBody(at("spring-weeks"), firms(listings), { now: NOW });
  const next = html.slice(html.indexOf('id="next"'), html.indexOf('id="later-title"'));
  assert.match(text(next), /Likely to open next 2 /);
  assert.deepEqual([...next.matchAll(/class="date-group" id="([^"]*)"/g)].map((m) => m[1]), ["w-2027-01-04", "w-2027-03-01"]);
  assert.match(next, /Opened 7 January last time/);
  assert.match(next, /href="\/signup\?from=%2Fspring-weeks&amp;follow=/);
  const rest = html.slice(html.indexOf('id="later-title"'), html.indexOf("list-answers"));
  assert.match(text(rest), /Also not open yet 3 /);
  assert.match(rest, /\/firms\/citi"[\s\S]*\/firms\/pimco"[\s\S]*\/firms\/sky"/);
  assert.doesNotMatch(rest, /\/firms\/(bcg|schroders)"/, "said once");
  assert.match(text(html), /Going by last time, or the day the firm gives, 2 more open by 3 March, and the next is BCG on 7 January\./);
  // A long list shows whole weeks until there are 60 or so, and names the rest.
  const many = Array.from({ length: 90 }, (_, i) => later(`Firm ${i}`, "Week", i < 40 ? "2026-01-06" : i < 70 ? "2026-01-13" : "2026-01-20"));
  const long = listBody(at("spring-weeks"), firms(many), { now: NOW });
  assert.match(text(long), /Likely to open next 70 /);
  assert.match(text(long), /Also not open yet 20 /);
});

test("its buttons narrow both what's open and what's next: the script needs a name for each part", () => {
  const listings = [...LISTINGS, ...Array.from({ length: 6 }, (_, i) => L("BCG", `Insight ${i}`, "Insight programme", null, { details: "Not open yet (last year it opened)", opening: { lastYear: "2026-01-07" } }))];
  const html = listBody(at("spring-weeks"), firms(listings), { now: NOW });
  assert.deepEqual([...html.matchAll(/<section class="firm-section" id="([^"]*)"/g)].map((m) => m[1]), ["open", "next"]);
  assert.match(html, /data-kind="" aria-pressed="true">All <span class="count">11<\/span>/, "5 open and 6 on their way");
});

test("what's open by the day it closes, then what gives no date, then the firms that aren't open", () => {
  const html = listBody(at("spring-weeks"), firms(), { now: NOW });
  assert.match(html, /<h1 id="page-title">Spring weeks 2027\.<\/h1>/);
  assert.deepEqual([...html.matchAll(/class="date-group" id="([^"]*)"/g)].map((m) => m[1]), ["d-2026-12-31", "d-2027-01-15", "no-date"]);
  assert.match(text(html), /5 spring weeks and insight days for UK students are taking applications, and 1 closes within a week\./);
  assert.match(html, /Insight &lt;Day&gt;/);
  assert.match(html, /id="later-title">[\s\S]*href="\/firms\/pimco"/);
  assert.doesNotMatch(html, /Surveying|<Day>|undefined|NaN| style=/);
  // Reminders come back to this page, and every tower leads somewhere.
  assert.match(html, /href="\/signup\?from=%2Fspring-weeks&amp;follow=/);
  for (const [, id] of html.matchAll(/href="#([^"]*)"/g)) assert.ok(html.includes(` id="${id}"`), id);
});

test("its answers are worked out from the list", () => {
  const said = text(listBody(at("spring-weeks"), firms(), { now: NOW }));
  assert.match(said, /4 of the 5 open now give a closing date\. The next is 31 December, and the busiest day is 15 January, when 3 close\. The other 1 reads applications as they arrive/);
  assert.match(said, /1 on this page is not open yet, or we can’t confirm it is\./);
  const law = text(listBody(at("law-vacation-schemes"), firms(), { now: NOW }));
  assert.match(law, /The one open now gives a closing date\. The next is 8 January\./);
  assert.match(law, /1 vacation scheme for UK students is taking applications/);
});

test("with nothing open it says so, and with nothing at all search engines aren't sent there", () => {
  const later = [L("PIMCO", "Prep", "Spring week", null)];
  const html = listBody(at("spring-weeks"), firms(later), { now: NOW });
  assert.match(text(html), /None of the spring weeks and insight days we list is taking applications right now/);
  assert.doesNotMatch(html, /day-towers|undefined|NaN|Infinity/);
  assert.equal(listMeta(at("spring-weeks"), firms(later), { now: NOW }).noindex, false);
  assert.equal(listMeta(at("spring-weeks"), firms([]), { now: NOW }).noindex, true);
  assert.match(text(listBody(at("spring-weeks"), firms([]), { now: NOW })), /up right now/);
});

test("every title and description fits in a search result, and every page's list opens in the app", () => {
  const many = LISTINGS.flatMap((l) => Array.from({ length: 200 }, (_, i) => ({ ...l, key: `${l.key}-${i}`, title: `${l.title} ${i}` })));
  for (const list of LISTS) {
    const { title, description } = listMeta(list, firms(many), { now: NOW });
    assert.ok(title.length <= 60, `${title.length}: ${title}`);
    assert.ok(description.length <= 160, `${description.length}: ${description}`);
    const view = viewFromSearch(`?${list.app}`);
    assert.equal(Object.keys(view).length, list.app.split("&").length, `${list.app} is understood by the list`);
  }
  assert.equal(new Set(LISTS.map((x) => x.slug)).size, LISTS.length);
  assert.equal(listAt("/firms"), null);
});

test("the site serves each one in the static pages' frame, with its own link picture, and tells search engines", async () => {
  const faq = '<head><title>Q</title><meta name="description" content="x"><link rel="canonical" href="x"><meta property="og:url" content="x"><meta property="og:title" content="x"><meta property="og:description" content="x"><meta property="og:image" content="x"></head><body class="guest content-page"><main class="wrap" id="content">old<section class="cta night"></section></main></body>';
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin", ASSETS: { fetch: async () => new Response(faq, { headers: { "Content-Type": "text/html", ETag: "x" } }) } };
  const call = (path, init) => worker.fetch(new Request(`https://ahmadstrackr.me${path}`, init), env, { waitUntil() {} });
  const up = await call("/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin", "Content-Type": "application/json" }, body: JSON.stringify({ listings: LISTINGS, seenAt: `${NOW}T06:00:00Z` }) });
  assert.equal(up.status, 200, await up.clone().text());
  for (const path of ["/spring-weeks", "/spring-weeks/"]) {
    const res = await call(path);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<title>Spring weeks 2027: 5 open now: Ahmad's Trackr<\/title>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr\.me\/spring-weeks">/);
    assert.match(html, /<meta property="og:image" content="https:\/\/ahmadstrackr\.me\/card\/spring-weeks\.png\?v=\d{8}">/);
    assert.match(html, /"@type":"BreadcrumbList"/);
    assert.doesNotMatch(html, /noindex/);
  }
  assert.equal(await (await call("/spring-weeks", { method: "HEAD" })).text(), "");
  assert.match(await (await call("/finance-internships")).text(), /noindex/, "nothing on it");
  const xml = await (await call("/sitemap.xml")).text();
  assert.match(xml, /<loc>https:\/\/ahmadstrackr\.me\/spring-weeks<\/loc><lastmod>/);
  assert.doesNotMatch(xml, /\/finance-internships</);
  assert.equal((await call("/spring-weeks-2020")).status, 404);
});
