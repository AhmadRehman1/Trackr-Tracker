import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { CHARS } from "../site/src/card.js";
import { firmsOf } from "../site/src/firms.js";
import { lastDay, openingBody, openingCard, openingMeta, openingNext } from "../site/src/opening.js";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";

// /opening: what usually opens next, whichever firm it is, by week.

const NOW = "2026-12-29"; // a Tuesday
mock.timers.enable({ apis: ["Date"], now: Date.parse(`${NOW}T12:00:00Z`) });
let n = 0;
/** One that isn't open yet: `lastYear` is the day it opened last time, `opens` the day the firm gives. */
const L = (company, title, { lastYear, opens, ...rest } = {}) => ({
  key: `trackr:${++n}`,
  company,
  title,
  kind: "Spring week",
  url: `https://example.com/${n}`,
  active: true,
  details: opens ? `Not open yet · Opens ${opens}` : lastYear ? "Not open yet (last year it opened)" : "Not open yet",
  ...(lastYear || opens ? { opening: { ...(lastYear ? { lastYear } : {}), ...(opens ? { opens } : {}) } } : {}),
  ...rest,
});
const LISTINGS = [
  L("BCG", "London Insight Programme", { lastYear: "2026-01-07", kind: "Insight programme" }),
  L("BCG", "Summer Internship", { opens: "2027-01-01", kind: "Summer internship", firstYears: "no" }),
  L("Glencore", "Commodities <Week>", { lastYear: "2026-01-06" }),
  L("Marsh", "Spring Insight", { lastYear: "2026-03-26" }),
  L("JLL", "Surveying Placement", { lastYear: "2026-04-20", kind: "Placement" }),
  L("Barclays", "Spring Programme", { lastYear: "2025-12-01" }),
  L("Barclays", "Discovery Day", { lastYear: "2025-11-02" }),
  L("Citi", "Spring Programme", { lastYear: "2025-10-27" }),
  L("Schroders", "Old Scheme", { lastYear: "2025-08-01" }),
  L("PIMCO", "Prep", {}),
  L("UBS", "Open Already", { details: null, deadline: "2027-01-20" }),
];
const firms = (listings = LISTINGS) => firmsOf(listings).firms;
const body = (listings) => openingBody(firms(listings), { now: NOW });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("it covers this week and the twelve after it, whatever day it is", () => {
  assert.equal(lastDay("2026-12-29"), "2027-03-28");
  assert.equal(lastDay("2026-12-28"), "2027-03-28", "a Monday");
  assert.equal(lastDay("2027-01-03"), "2027-03-28", "a Sunday");
  assert.equal(lastDay("2027-01-04"), "2027-04-04");
});

test("what's likely comes soonest first, the firm's own day before last time's; what's late, the most recent first", () => {
  const { next, late, veryLate, after, unknown } = openingNext(firms(), NOW);
  assert.deepEqual(next.map(({ l, at, sure }) => [l.title, at, sure]), [
    ["Summer Internship", "2027-01-01", true],
    ["Commodities <Week>", "2027-01-06", false],
    ["London Insight Programme", "2027-01-07", false],
    ["Spring Insight", "2027-03-26", false],
  ]);
  assert.deepEqual(late.map(({ firm, at }) => [firm.name, at]), [["Barclays", "2026-12-01"], ["Barclays", "2026-11-02"], ["Citi", "2026-10-27"]]);
  assert.deepEqual([veryLate, after, unknown], [1, 1, 1], "Schroders, JLL and PIMCO; what's open isn't here at all");
});

test("a week at a time, each firm once in it, with the day it opened last time or the one it gives", () => {
  const html = body();
  assert.deepEqual([...html.matchAll(/class="date-group" id="([^"]*)"/g)].map((m) => m[1]), ["w-2026-12-28", "w-2027-01-04", "w-2027-03-22"]);
  assert.match(text(html), /Week of 28 December this week/);
  assert.match(text(html), /Week of 4 January next week/);
  assert.match(text(html), /Week of 22 March in 12 weeks/);
  assert.match(html, /Opens 1 January\u00a0· Summer internship\u00a0· Not for first years/);
  assert.match(html, /Opened 7 January last time\u00a0· Insight programme/);
  assert.equal(html.match(/Opens 1 January/g).length, 1, "said once");
  assert.match(html, /Commodities &lt;Week&gt;/);
  assert.doesNotMatch(html, /Open Already|<Week>|undefined|NaN| style=/);
});

test("each one offers to say when it opens, and comes back here after signing up", () => {
  const html = body();
  assert.equal(html.match(/>Tell me when it opens</g).length, 4);
  assert.match(html, /href="\/signup\?from=%2Fopening&amp;follow=trackr%3A\d+"/);
});

test("a dark tower a week and a floor a programme, each leading to its week, out of a screen reader's way", () => {
  const html = body();
  const towers = html.slice(html.indexOf('<div class="day-towers week-towers"'), html.indexOf("</div>", html.indexOf('<div class="day-towers week-towers"')));
  assert.match(towers, /aria-hidden="true"/);
  assert.equal(towers.match(/<a /g).length + towers.match(/<i>/g).length, 13);
  assert.equal(towers.match(/M0 /g).length, 4, "a floor for each");
  assert.doesNotMatch(towers, /is-hot|is-lit/, "none is open");
  for (const [, id] of towers.matchAll(/href="#([^"]*)"/g)) assert.ok(html.includes(` id="${id}"`), id);
  const many = Array.from({ length: 90 }, (_, i) => L("JLL", `Role ${i}`, { lastYear: "2026-01-06" }));
  assert.ok(Number(/<svg width="100%" height="([\d.]+)"/.exec(body(many))[1]) <= 151, "a week with more than fit has smaller floors, not a taller tower");
});

test("late ones are named once a firm with their latest day, and the very late ones only counted", () => {
  const html = body();
  const late = text(html.slice(html.indexOf('id="late-title"')));
  assert.match(late, /Later than last time 3 /);
  assert.match(late, /Barclays 1 Dec Citi 27 Oct /);
  assert.match(late, /Another 1 is more than 10 weeks late, and may not be running this time\./);
  assert.match(late, /Another 1 usually opens after 28 March, and 1 isn’t open yet and we don’t know when it opened last time\./);
  assert.doesNotMatch(html, /Schroders/);
});

test("what a search or a shared link says is worked out from the list, and fits", () => {
  const meta = openingMeta(firms(), { now: NOW });
  assert.equal(meta.title, "When 2027 spring weeks and internships open, week by week");
  assert.ok(meta.title.length <= 60);
  assert.match(meta.description, /^4 UK spring weeks, insight days and internships likely to open by 28 March, going by last time\./);
  const all = ["Spring week", "Insight day", "Summer internship", "Placement"].flatMap((kind) => Array.from({ length: 80 }, (_, i) => L(`Firm ${i}`, kind, { lastYear: "2026-01-06", kind })));
  assert.ok(openingMeta(firms(all), { now: NOW }).description.length <= 160);
  assert.doesNotMatch(JSON.stringify(openingMeta(firms([]), { now: NOW })), /undefined|NaN|null/);
});

test("the picture its link shows is the same weeks, dark, with room for the dates it names", () => {
  const card = openingCard(firms(), NOW);
  assert.equal(card.name, "4 likely to open by 28 March");
  assert.equal(card.days.length, 13);
  assert.equal(card.days.reduce((sum, d) => sum + d.n, 0), 4);
  assert.ok(card.days.every((d) => d.light === 0));
  assert.deepEqual(card.days.map((d) => d.label).filter(Boolean), ["4 Jan", "1 Feb", "1 Mar"]);
  for (const c of `${card.name}${card.line}${openingCard(firms([]), NOW).name}${openingCard(firms([]), NOW).line}`) assert.ok(CHARS.includes(c), c);
});

test("with nothing on its way it says so, and where else to look", () => {
  const html = body([L("UBS", "Open Already", { details: null, deadline: "2027-01-20" })]);
  assert.match(text(html), /Nothing we list opened between now and 28 March last time\./);
  assert.doesNotMatch(html, /week-towers|undefined|NaN|Infinity/);
  assert.match(html, /href="\/closing"/);
});

test("the site serves it, in the static pages' frame, and it's in the sitemap", async () => {
  const faq = '<head><title>Q</title><meta name="description" content="x"><link rel="canonical" href="x"><meta property="og:url" content="x"><meta property="og:title" content="x"><meta property="og:description" content="x"><meta property="og:image" content="x"></head><body class="guest content-page"><main class="wrap" id="content">old<section class="cta night"></section></main></body>';
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin", ASSETS: { fetch: async () => new Response(faq, { headers: { "Content-Type": "text/html", ETag: "x" } }) } };
  const get = (path, method = "GET") => worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { method }), env, { waitUntil() {} });
  const res = await get("/opening");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<h1 id="page-title">What opens next, week by week\.<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr\.me\/opening">/);
  assert.match(html, /<script src="\/firms\.js" defer>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ahmadstrackr\.me\/card\/opening\.png\?v=\d{8}">/);
  assert.equal((await get("/opening/")).status, 200);
  assert.equal(await (await get("/opening", "HEAD")).text(), "");
  assert.match(await (await get("/sitemap.xml")).text(), /<loc>https:\/\/ahmadstrackr\.me\/opening<\/loc>/);
});
