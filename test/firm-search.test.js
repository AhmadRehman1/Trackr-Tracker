// The twice-weekly firm search's helpers (scripts/firm-search.mjs) and what
// it finds (src/found-programmes.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addRun, findFirm, firmsOnSite, linesWorthReading, linksWorthOpening, logText, namesDay, pageText, planRun, problemsWith, quotesOf, robotsAllow, saysIt, whoseTurn } from "../scripts/firm-search.mjs";
import { FOUND_PROGRAMMES } from "../src/found-programmes.js";
import { programmePages, PROGRAMMES } from "../src/sources/firm-boards.js";
import { SCIENCE_SCHEMES } from "../src/science-schemes.js";

const DAY = "2026-12-31";
const queue = (more = {}) => ({ finance: [], tech: [], law: [], engineering: [], ...more });
const l = (company, kind, title, more = {}) => ({ company, kind, title, ...more });
const LISTINGS = [
  l("Kirkland & Ellis", "Insight programme", "ACCELERATE", { sectors: ["law"] }),
  l("Clifford Chance", "Vacation scheme", "Summer Vacation Scheme", { sectors: ["law"], firstYears: "no" }),
  l("Clifford Chance", "Vacation scheme", "Spring Vacation Scheme", { sectors: ["law"], firstYears: "no" }),
  l("Forsters", "Vacation scheme", "Vacation Scheme 2027", { sectors: ["law"], firstYears: "unclear" }),
  l("Ashurst", "Vacation scheme", "First-Year Vacation Scheme", { sectors: ["law"], firstYears: "yes" }),
  l("BAE Systems Digital Intelligence", "Placement", "Industrial Placement", { sectors: ["engineering"], firstYears: "no" }),
  l("Barclays", "Spring week", "Spring Week 2027"),
];

test("the lists take turns: never searched first, starting with the one that has least for first years", () => {
  assert.equal(whoseTurn([]), "law");
  assert.equal(whoseTurn([{ on: "2026-12-28", list: "law" }]), "engineering");
  assert.equal(whoseTurn(["law", "engineering", "tech", "finance"].map((list, i) => ({ on: `2027-01-0${i + 1}`, list }))), "law");
  assert.equal(whoseTurn([{ on: "2027-01-01", list: "tech" }, { on: "2027-01-04", list: "law" }, { on: "2027-01-07", list: "finance" }, { on: "2027-01-02", list: "engineering" }, { on: "2027-01-08", list: "tech" }]), "engineering");
});

test("a run looks at firms due again, then the names waiting, then the site's firms with nothing for first years", () => {
  const log = {
    runs: [],
    firms: {
      weatherbys: { name: "Weatherbys", lists: ["finance"], on: "2026-11-26", result: "later", why: "Opens in January", again: "2026-12-31" },
      weil: { name: "Weil", lists: ["law"], on: "2026-12-20", result: "none", why: "Nothing for students yet" },
      skadden: { name: "Skadden", lists: ["law"], on: "2026-01-20", result: "none", why: "Nothing for students yet" },
      dechert: { name: "Dechert", lists: ["law"], on: "2026-12-20", result: "closed", why: "Closed on 1 December", again: "2027-09-01" },
    },
    queue: queue({ law: ["Kirkland and Ellis LLP", "Weil", "Macfarlanes", "Skadden", "Dechert", "Ashurst", "Clifford Chance LLP"] }),
  };
  const plan = planRun({ log, listings: LISTINGS, day: DAY });
  assert.equal(plan.list, "law");
  assert.deepEqual(plan.again.map((f) => f.name), ["Weatherbys"], "whichever list it's in");
  // Kirkland and Ashurst have something for first years; Weil was looked at last week; Dechert opens in September; Skadden was a season ago.
  assert.deepEqual(plan.firms.map((f) => [f.name, f.on?.titles.length ?? 0]), [["Macfarlanes", 0], ["Skadden", 0], ["Clifford Chance LLP", 2], ["Forsters", 1]]);
  assert.equal(plan.left, 0);
  const short = planRun({ log, listings: LISTINGS, day: DAY, count: 1 });
  assert.deepEqual([short.firms.length, short.left], [1, 3]);
  // One name that only starts the other is pointed out, not taken as had.
  const eng = planRun({ log: { ...log, queue: queue({ engineering: ["BAE Systems"] }) }, listings: LISTINGS, day: DAY, list: "engineering" });
  assert.deepEqual(eng.firms.map((f) => [f.name, f.maybe]), [["BAE Systems", "BAE Systems Digital Intelligence"], ["BAE Systems Digital Intelligence", null]]);
});

test("the site's firms are found by any spelling", () => {
  const site = firmsOnSite(LISTINGS);
  assert.equal(findFirm("Kirkland & Ellis International LLP", site).firm.name, "Kirkland & Ellis");
  assert.deepEqual([findFirm("CLIFFORD CHANCE LLP", site).sure, findFirm("Clifford Chance LLP", site).firm.first], [true, []]);
  assert.deepEqual(findFirm("Ashurst", site).firm.first, ["First-Year Vacation Scheme"]);
  assert.equal(findFirm("Linklaters", site), null);
});

test("saving a run: what each firm came to, who's next, and nothing half right", () => {
  const log = { runs: [{ on: "2026-11-26", list: "finance", looked: 1, added: 0 }], firms: {}, queue: queue({ law: ["Linklaters", "Macfarlanes", "Weil"] }) };
  const run = {
    list: "law",
    pr: 240,
    firms: [
      { name: "Linklaters LLP", result: "added", why: "Pathfinder, for first years", url: "https://www.linklaters.com/careers/early-careers/pathfinder" },
      { name: "Macfarlanes", result: "later", why: "\"Applications open in January 2027\"", again: "2027-01-11", platform: "allhires" },
    ],
    queue: { law: ["Travers Smith", "Linklaters"], tech: ["Arm"] },
  };
  const next = addRun(log, run, DAY);
  assert.deepEqual(next.runs.at(-1), { on: DAY, list: "law", looked: 2, added: 1, pr: 240 });
  assert.deepEqual(next.firms.macfarlanes, { name: "Macfarlanes", lists: ["law"], on: DAY, result: "later", why: "\"Applications open in January 2027\"", again: "2027-01-11", platform: "allhires" });
  assert.deepEqual(next.queue, queue({ law: ["Travers Smith", "Weil"], tech: ["Arm"] }), "leads first; no firm that's been looked at");
  assert.equal(log.runs.length, 1, "the old record is left alone");
  assert.deepEqual(JSON.parse(logText(next)), next);
  assert.deepEqual(JSON.parse(logText({ runs: [], firms: {}, queue: queue() })), { runs: [], firms: {}, queue: queue() });
  const bad = { list: "lawyers", firms: [{ name: "Weil", result: "maybe", why: "?" }, { name: "Dechert", result: "closed", why: "It closed on 1 December" }, { name: "Milbank", result: "none", why: "Nothing for students", again: "2026-12-01" }], queue: { legal: ["X"] } };
  assert.throws(() => addRun(log, bad, DAY), (err) => ['"list"', 'Weil: "result"', 'Weil: "why"', 'Dechert: "again" is needed', 'Milbank: "again"', '"queue"'].every((part) => err.message.includes(part)));
});

test("robots.txt: Claude's own rules where a site has them, else everyone's; the longest that fits wins", () => {
  const rules = "User-agent: *\nDisallow: /search\nAllow: /search/jobs\nDisallow: /*.pdf$\n\nUser-agent: GPTBot\nUser-agent: Claude-User\nDisallow: /private # not here\n";
  const everyone = rules.split("\n\n")[0];
  assert.ok(robotsAllow(everyone, "/careers"));
  assert.ok(!robotsAllow(everyone, "/search?q=intern"));
  assert.ok(robotsAllow(everyone, "/search/jobs/1"));
  assert.ok(!robotsAllow(everyone, "/a/b.pdf") && robotsAllow(everyone, "/a/b.pdf?x=1"));
  assert.ok(robotsAllow(rules, "/search?q=intern") && !robotsAllow(rules, "/private/x"), "its own group replaces everyone's");
  assert.ok(robotsAllow("", "/x") && robotsAllow("User-agent: *\nDisallow:", "/x") && !robotsAllow("User-agent: *\nDisallow: /", "/x"));
});

const PAGE = `<html><head><title>Early careers</title><script>var a = "first year";</script></head><body>
<nav><a href="/insights/market-update">Insights</a> <a href="/careers/experienced-lawyers">Experienced lawyers</a></nav>
<h2>First Steps</h2><p>Open to first&#8209;year students at a UK university.</p><p>Applications close at <strong>noon</strong> on 31&nbsp;January 2027.</p>
<p>Lunch is good.</p>
<a href="/careers/early-careers">Early careers</a> <a href="/careers/first-year-scheme?x=1&amp;y=2#top">Find out more</a> <a href="mailto:a@b.c">Apply</a>
<a href="https://boards.greenhouse.io/acme">All roles</a> <a href="https://www.linkedin.com/company/acme/jobs">Jobs</a></body></html>`;

test("a page is cut down to who it's for and when, and the links that lead to a programme", () => {
  const text = pageText(PAGE);
  assert.ok(!text.includes("var a"));
  const { lines } = linesWorthReading(text);
  assert.deepEqual(lines.map((s) => s.slice(0, 17)), ["Open to first-yea", "Applications clos"]);
  assert.deepEqual(linksWorthOpening(PAGE, "https://acme.com/careers").map((a) => a.url), ["https://acme.com/careers/first-year-scheme?x=1&y=2", "https://acme.com/careers/early-careers", "https://boards.greenhouse.io/acme"]);
});

test("a quote counts however its spaces, quote marks and dashes are written, and only if it's there", () => {
  const text = pageText(PAGE);
  assert.ok(saysIt(text, "Open to first-year students at a UK university."));
  assert.ok(saysIt(text, "Applications close at noon on 31 January 2027"));
  assert.ok(saysIt(text, "Open to first-year students ... 31 January 2027"));
  assert.ok(!saysIt(text, "31 January 2027 ... Open to first-year students"), "in the page's order");
  assert.ok(!saysIt(text, "Open to second-year students") && !saysIt(text, "") && !saysIt(text, "..."));
});

test("a date only counts if the words give that day, and not another year's", () => {
  for (const words of ["closes 31st January", "by January 31, 2027", "31/01/2027", "31.1.27", "2027-01-31T23:59", "the 31st of January 2027", "Sunday 31 Jan 2027 at noon"]) assert.ok(namesDay(words, "2027-01-31"), words);
  for (const words of ["31 January 2026", "closes in January", "1 January 2027", "30 January", "31 July", "January 2031", "31/01/2026"]) assert.ok(!namesDay(words, "2027-01-31"), words);
  assert.ok(!namesDay("11 February 2027", "2027-02-01"));
});

const GOOD = {
  id: "acme-first-steps-2027",
  company: "Acme",
  title: "First Steps 2027",
  url: "https://acme.com/careers/first-steps",
  kind: "Insight programme",
  sectors: ["law"],
  details: "London · Two days",
  years: { first: true, quote: "Open to first-year students at a UK university", from: "hand" },
  deadline: "2027-01-31",
  opening: { opens: "2027-01-04", lastYear: null },
  verified: { on: "2026-12-31", by: "firm" },
  until: "2027-01-31",
  says: ["Applications close at noon on 31 January 2027", { at: "https://acme.com/faq", quote: "We open on 4 January" }],
};

test("a found programme can't have a date the firm's words don't give, or link to a job site", () => {
  assert.deepEqual(problemsWith(GOOD), []);
  assert.deepEqual(quotesOf(GOOD).map((q) => q.at), ["https://acme.com/careers/first-steps", "https://acme.com/careers/first-steps", "https://acme.com/faq"]);
  const wrong = (change, says) => assert.match(problemsWith({ ...GOOD, ...change }).join("\n"), says);
  wrong({ deadline: "2027-02-28", until: "2027-02-28" }, /closing date, 2027-02-28, isn't in the firm's words/);
  wrong({ says: [] }, /closing date.*\n.*opening date/);
  wrong({ eventDate: "2027-03-30" }, /event date/);
  wrong({ url: "https://targetjobs.co.uk/jobs/first-steps" }, /not a job site's/);
  wrong({ until: "2027-03-31" }, /listed after it closes/);
  wrong({ deadline: undefined, until: undefined }, /needs a closing date, or until/);
  wrong({ years: { first: true, from: "hand" } }, /years has to be/);
  wrong({ sectors: ["legal"] }, /sectors/);
  wrong({ kind: "Scheme" }, /"kind" has to be one of/);
  wrong({ verified: { on: "yesterday", by: "firm" } }, /needs verified/);
});

test("every programme the search found is right on paper, and listed without its notes", () => {
  const ids = [...PROGRAMMES, ...SCIENCE_SCHEMES, ...FOUND_PROGRAMMES].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, "each has an id of its own");
  for (const p of FOUND_PROGRAMMES) {
    assert.deepEqual(problemsWith(p), [], p.id);
    const listed = programmePages(new Date(`${p.verified.on}T12:00:00Z`)).find((e) => e.id === p.id);
    assert.ok(listed?.direct && listed.handKept, p.id);
    assert.ok(!("says" in listed) && !("page" in listed) && !("until" in listed), p.id);
  }
});
