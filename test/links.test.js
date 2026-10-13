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
  assert.equal(cleanUrl(""), null);
  assert.equal(cleanUrl(null), null);
  assert.equal(cleanUrl("javascript:alert(1)"), null);
});

test("openingNote: a known opening date, else last year's as a guide", () => {
  assert.equal(openingNote(null, NOW), null);
  assert.equal(openingNote({ opens: "2026-11-03", lastYear: null }, NOW), "Opens 3 Nov");
  assert.equal(openingNote({ opens: null, lastYear: "2025-08-31" }, NOW), "Not open yet (last year it opened 31 Aug)");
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

test("repairLinks swaps dead links for a working backup or the home page, and leaves bot walls alone", async () => {
  const codes = {
    "https://dead.example/careers/": 404,
    "https://dead.example/": 200,
    "https://walled.example/careers": 403,
    "https://firm.example/job/1": 404,
    "https://boards.greenhouse.io/embed/job_app?for=firm&token=1": 200,
    "https://ok.example/apply": 200,
  };
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return { status: codes[url] ?? 500, body: null };
  };
  const entries = [
    { url: "https://dead.example/careers/", opening: {} },
    { url: "https://walled.example/careers", opening: {} },
    { url: "https://firm.example/job/1", fallbacks: ["https://boards.greenhouse.io/embed/job_app?for=firm&token=1"] },
    // Direct application links aren't checked.
    { url: "https://ok.example/apply" },
    { url: "https://dead.example/careers/", opening: {}, duplicate: true },
  ];
  const swapped = await repairLinks(entries, { fetchImpl });
  assert.equal(swapped, 2);
  assert.equal(entries[0].url, "https://dead.example/");
  assert.equal(entries[1].url, "https://walled.example/careers");
  assert.equal(entries[2].url, "https://boards.greenhouse.io/embed/job_app?for=firm&token=1");
  assert.ok(!("fallbacks" in entries[2]));
  assert.ok(!seen.includes("https://ok.example/apply"));
});

test("repairLinks: an unreachable site with no working backup keeps its link", async () => {
  const entries = [{ url: "https://gone.example/careers", opening: {} }];
  const fetchImpl = async () => {
    throw new TypeError("fetch failed");
  };
  assert.equal(await repairLinks(entries, { fetchImpl }), 0);
  assert.equal(entries[0].url, "https://gone.example/careers");
});
