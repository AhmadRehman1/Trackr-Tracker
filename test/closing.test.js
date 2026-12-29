import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { closingBody, closingCard, closingMeta, closingSoon, until } from "../site/src/closing.js";
import { CHARS } from "../site/src/card.js";
import { firmsOf } from "../site/src/firms.js";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";

// /closing: what closes in the next few weeks, whichever firm it is, by day.

const NOW = "2026-12-23"; // a Wednesday
// Whether something is open is asked of the clock, so it stops here: these dates stay ahead.
mock.timers.enable({ apis: ["Date"], now: Date.parse(`${NOW}T12:00:00Z`) });
let n = 0;
const L = (company, title, deadline, rest = {}) => ({ key: `trackr:${++n}`, company, title, kind: "Spring week", url: `https://example.com/${n}`, active: true, deadline, ...rest });
const LISTINGS = [
  L("Barclays", "Discovery Week", "2026-12-23"),
  L("JLL", "Building Surveying Intern", "2026-12-31", { kind: "Summer internship", firstYears: "no" }),
  L("Barclays", "Spring Programme", "2026-12-31"),
  L("JLL", "Quantity Surveying Placement", "2026-12-31", { kind: "Placement", firstYears: "yes" }),
  L("UBS", "Insight <Day>", "2027-01-31", { kind: "Insight day" }),
  L("UBS", "Spring Week", "2027-02-01"),
  L("Nomura", "Closed Yesterday", "2026-12-22"),
  L("Citi", "No Date Week", null),
];
const firms = (listings = LISTINGS) => firmsOf(listings).firms;
const body = (listings) => closingBody(firms(listings), { now: NOW });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("it covers today to the Sunday five weeks after this one, whatever day it is", () => {
  assert.equal(until("2026-12-23"), "2027-01-31");
  assert.equal(until("2026-12-21"), "2027-01-31", "a Monday");
  assert.equal(until("2026-12-27"), "2027-01-31", "a Sunday");
  assert.equal(until("2026-12-28"), "2027-02-07");
  const { rows, later } = closingSoon(firms(), NOW);
  assert.deepEqual(rows.map(({ l }) => l.title), ["Discovery Week", "Spring Programme", "Building Surveying Intern", "Quantity Surveying Placement", "Insight <Day>"]);
  assert.equal(later, 1);
});

test("weeks, then days, then each firm once with what it's closing", () => {
  const html = body();
  assert.deepEqual([...html.matchAll(/<h2 class="section-title" id="w-[^>]*>([^<]*)<span class="count">(\d+)/g)].map((m) => [m[1].trim(), m[2]]), [["This week", "1"], ["Next week", "3"], ["25 to 31 January", "1"]]);
  assert.deepEqual([...html.matchAll(/class="date-group" id="([^"]*)"/g)].map((m) => m[1]), ["d-2026-12-23", "d-2026-12-31", "d-2027-01-31"]);
  assert.equal(html.match(/<h4><a href="\/firms\/jll">JLL<\/a><\/h4>/g).length, 1, "two programmes, one heading");
  assert.match(text(html), /Wednesday 23 December today/);
  assert.match(text(html), /Thursday 31 December in 8 days/);
  assert.match(html, /Insight &lt;Day&gt;/);
  assert.doesNotMatch(html, /Closed Yesterday|No Date Week|<Day>/);
  assert.match(text(html), /Another closes after 31 January/);
});

test("a week across two months names both", () => {
  assert.match(body([L("UBS", "Spring Week", "2027-01-31")]), />25 to 31 January </);
  assert.match(closingBody(firms([L("UBS", "Spring Week", "2027-01-02")]), { now: "2026-12-14" }), />28 December to 3 January </);
});

test("a tower a day and a floor a programme, each leading to its day, out of a screen reader's way", () => {
  const html = body();
  const towers = html.slice(html.indexOf('<div class="day-towers"'), html.indexOf("</div>", html.indexOf('<div class="day-towers"')));
  assert.match(towers, /^<div class="day-towers" aria-hidden="true">/);
  assert.equal(towers.match(/<a /g).length + towers.match(/<i>/g).length, 40, "23 December to 31 January");
  for (const [, id] of towers.matchAll(/href="#([^"]*)"/g)) assert.ok(html.includes(` id="${id}"`), id);
  assert.equal(towers.match(/<a [^>]*tabindex="-1"/g).length, 3);
  assert.match(towers, /href="#d-2026-12-31"[^>]*title="3 programmes close on 31 December"/);
  assert.equal(towers.match(/M0 /g).length, 5, "a floor for each");
  assert.match(towers, /class="is-hot" href="#d-2026-12-23"/);
  assert.doesNotMatch(towers, /class="is-hot" href="#d-2027-01-31"/);
  assert.doesNotMatch(html, / style=/, "the page's security policy allows no style attributes");
});

test("a day with more than fit makes its floors smaller, not its tower taller", () => {
  const many = Array.from({ length: 90 }, (_, i) => L("JLL", `Role ${i}`, "2026-12-31"));
  const tall = Number(/<svg width="100%" height="([\d.]+)"/.exec(body(many))[1]);
  assert.ok(tall <= 171, String(tall));
});

test("reminders are offered with two days or more to go, and come back here after signing up", () => {
  const html = body();
  assert.equal(html.match(/data-closes/g).length, 4, "not for today's");
  assert.match(html, /href="\/signup\?from=%2Fclosing&amp;follow=trackr%3A\d+&amp;closes=1"/);
});

test("first years can narrow it to what they can apply for", () => {
  const listings = [...LISTINGS, ...["A", "B", "C"].map((t) => L("HSBC", `Internship ${t}`, "2027-01-05", { kind: "Summer internship" }))];
  const html = body(listings);
  assert.match(html, /data-kind="first" aria-pressed="false">First years can apply <span class="count">4<\/span>/);
  assert.equal(html.match(/<li class="firm-row"[^>]* data-first>/g).length, 4, "an internship that doesn't say isn't one of them");
});

test("what a search or a shared link says is worked out from the list", () => {
  const meta = closingMeta(firms(), { now: NOW });
  assert.equal(meta.title, "Spring weeks and internships closing in December 2026 and January 2027");
  assert.match(meta.description, /^5 UK spring weeks, insight days, internships and placements for students close by 31 January, 1 of them within a week\./);
  assert.equal(meta.ogTitle, "1 programme closes within a week");
  // Late in a month it reaches the month after next, and the one between isn't skipped.
  assert.equal(closingMeta(firms(), { now: "2026-12-29" }).title, "Spring weeks and internships closing from December 2026 to February 2027");
  assert.equal(closingMeta(firms(), { now: "2027-01-29" }).title, "Spring weeks and internships closing from January 2027 to March 2027");
  assert.equal(closingMeta(firms(), { now: "2026-11-02" }).title, "Spring weeks and internships closing in November 2026 and December 2026");
  const empty = closingMeta(firms([]), { now: NOW });
  assert.doesNotMatch(JSON.stringify(empty), /undefined|NaN|null/);
});

test("the picture its link shows says the same as the page, and counts every day on it", () => {
  const card = closingCard(firms(), NOW);
  assert.equal(card.name, "1 closes within a week");
  assert.match(card.line, /^5 by 31 January\./);
  assert.equal(card.days.length, 40);
  assert.equal(card.days.reduce((n, d) => n + d.n, 0), 5);
  assert.deepEqual(card.days.map((d) => d.hot).lastIndexOf(true), 7, "red for the next seven days");
  assert.deepEqual(card.days.map((d) => d.label).filter(Boolean), ["28 Dec", "4 Jan", "11 Jan", "18 Jan", "25 Jan"]);
  assert.equal(closingCard(firms([L("UBS", "Spring Week", "2027-01-20")]), NOW).name, "1 closes by 31 January", "none this week");
  assert.equal(closingCard(firms([]), NOW).name, "What’s closing, day by day");
  // Every letter it writes is one the picture has.
  for (const c of `${card.name}${card.line}What’s closing, day by day`) assert.ok(CHARS.includes(c), c);
});

test("with nothing closing it says so, and where else to look", () => {
  const html = body([]);
  assert.match(text(html), /Nothing we list has a closing date before 31 January/);
  assert.doesNotMatch(html, /day-towers|undefined|NaN|Infinity/);
  assert.match(html, /href="\/opportunities\?type=all"/);
});

test("the site serves it, in the static pages' frame, and it's in the sitemap", async () => {
  const faq = '<head><title>Q</title><meta name="description" content="x"><link rel="canonical" href="x"><meta property="og:url" content="x"><meta property="og:title" content="x"><meta property="og:description" content="x"><meta property="og:image" content="x"></head><body class="guest content-page"><main class="wrap" id="content">old<section class="cta night"></section></main></body>';
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin", ASSETS: { fetch: async () => new Response(faq, { headers: { "Content-Type": "text/html", ETag: "x" } }) } };
  const get = (path, method = "GET") => worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { method }), env, { waitUntil() {} });
  const res = await get("/closing");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("ETag"), null);
  const html = await res.text();
  assert.match(html, /<h1 id="page-title">What’s closing, day by day\.<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr\.me\/closing">/);
  assert.match(html, /<script src="\/firms\.js" defer>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ahmadstrackr\.me\/card\/closing\.png\?v=\d{8}">/);
  assert.equal((await get("/closing/")).status, 200);
  assert.equal(await (await get("/closing", "HEAD")).text(), "");
  assert.match(await (await get("/sitemap.xml")).text(), /<loc>https:\/\/ahmadstrackr\.me\/closing<\/loc>/);
});
