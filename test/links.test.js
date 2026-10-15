import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACKR_PAGE, cleanUrl, openingNote, repairLinks, settleLinks } from "../src/links.js";

const NOW = new Date("2026-10-13T06:00:00Z");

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
  assert.equal(openingNote({ opens: "2026-10-01", lastYear: null }, NOW), "Not open yet");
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

test("settleLinks ignores another site's copy with no real link", () => {
  const a = { key: "trackr:1", url: "https://x.com/careers", opening: { opens: null, lastYear: null }, details: "" };
  const b = { key: "targetjobs:1", url: TRACKR_PAGE, duplicate: true, duplicateOf: a };
  settleLinks([a, b], NOW);
  assert.equal(a.url, "https://x.com/careers");
  assert.equal(a.details, "Not open yet");
});

test("repairLinks swaps dead links for a working backup or the nearest page above, and leaves bot walls alone", async () => {
  const codes = {
    "https://dead.example/careers/students/2027": 404,
    "https://dead.example/careers/students/": 404,
    "https://dead.example/careers/": 200,
    "https://walled.example/careers": 403,
    "https://firm.example/job/1": 404,
    "https://boards.greenhouse.io/embed/job_app?for=firm&token=1": 200,
    "https://ok.example/apply": 200,
    "https://board.example/firm/events/meet-us": 404,
    "https://board.example/firm/events/": 404,
    "https://board.example/firm/": 200,
  };
  const seen = [];
  const statusOf = async (url) => {
    seen.push(url);
    return codes[url] ?? 500;
  };
  const entries = [
    { url: "https://dead.example/careers/students/2027", opening: {} },
    { url: "https://walled.example/careers", opening: {} },
    { url: "https://firm.example/job/1", fallbacks: ["https://boards.greenhouse.io/embed/job_app?for=firm&token=1"] },
    { url: "https://ok.example/apply" },
    // An event page taken down: the firm's page on the same site instead.
    { url: "https://board.example/firm/events/meet-us" },
    { url: "https://dead.example/careers/", opening: {}, duplicate: true },
  ];
  const swapped = await repairLinks(entries, { statusOf });
  assert.equal(swapped, 3);
  assert.equal(entries[0].url, "https://dead.example/careers/");
  assert.equal(entries[1].url, "https://walled.example/careers");
  assert.equal(entries[2].url, "https://boards.greenhouse.io/embed/job_app?for=firm&token=1");
  assert.ok(!("fallbacks" in entries[2]));
  assert.equal(entries[3].url, "https://ok.example/apply");
  assert.equal(entries[4].url, "https://board.example/firm/");
});

test("repairLinks: a slow site counts as working; an unreachable one with no working backup keeps its link", async () => {
  const entries = [{ url: "https://gone.example/careers", opening: {} }];
  assert.equal(await repairLinks(entries, { statusOf: async () => null }), 0);
  assert.equal(entries[0].url, "https://gone.example/careers");
  const slow = [{ url: "https://slow.example/careers", opening: {} }];
  assert.equal(await repairLinks(slow, { statusOf: async (u) => (u.includes("slow") ? "timeout" : 200) }), 0);
  assert.equal(slow[0].url, "https://slow.example/careers");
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
