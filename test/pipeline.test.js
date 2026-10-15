import { test } from "node:test";
import assert from "node:assert/strict";
import { dropClosed, dropCrossSourceDuplicates } from "../src/pipeline.js";

const NOW = new Date("2026-10-14T05:00:00Z");
const L = (key, company, title, extra = {}) => ({ key, company, title, url: `https://x.example/${key}`, deadline: null, eventDate: null, ...extra });

test("dropClosed: past closing dates and past events go, everywhere they're listed", () => {
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:1", "Jefferies", "Discover Equity Research", { eventDate: "2026-10-13" }), L("trackr:2", "UBS", "Spring Insight", { deadline: "2026-10-31" })] },
    { source: { id: "targetjobs" }, entries: [L("targetjobs:9", "Jefferies", "Discover Equity Research"), L("targetjobs:8", "PwC", "Meet PwC", { eventDate: "2026-10-14" })] },
  ];
  dropClosed(results, NOW);
  assert.deepEqual(results.flatMap((r) => r.entries.map((e) => e.key)), ["trackr:2", "targetjobs:8"]);
});

test("duplicates: another site's copy, or the same site twice on one page; one spelling per firm", () => {
  const page = "https://blackrock.example/opp/12223?lang=en";
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:a", "BlackRock", "2027 Spring Insight Event - EMEA", { url: page, deadline: "2026-12-04" }),
        L("trackr:b", "BlackRock", "2027 Spring Insight Event", { url: `${page}&x=1`, deadline: "2026-12-04" }),
        // Same careers page, different programmes: both kept.
        L("trackr:c", "Morgan Stanley", "2027 Technology Spring Insight (London)", { url: "https://ms.example/students" }),
        L("trackr:d", "Morgan Stanley", "2027 Technology Spring Insight (Glasgow)", { url: "https://ms.example/students" }),
        L("trackr:e", "Rothschild & Co.", "2027 Spring Insight Programme"),
        L("trackr:f", "BDO Global", "Black Heritage Insight Programme"),
      ],
    },
    {
      source: { id: "higherin" },
      entries: [
        L("higherin:1", "Rothschild & Co", "Global Advisory Spring Insight Programme"),
        L("higherin:2", "Blackrock", "Spring Insight Event 2027 - EMEA"),
      ],
    },
    { source: { id: "targetjobs" }, entries: [L("targetjobs:1", "BDO", "Find your career match")] },
  ];
  dropCrossSourceDuplicates(results);
  const all = results.flatMap((r) => r.entries);
  const dup = Object.fromEntries(all.map((e) => [e.key, e.duplicateOf?.key ?? null]));
  assert.equal(dup["trackr:b"], "trackr:a");
  assert.equal(dup["trackr:d"], null);
  assert.equal(dup["higherin:2"], "trackr:a");
  assert.equal(dup["higherin:1"], null);
  assert.equal(all.find((e) => e.key === "higherin:1").company, "Rothschild & Co.");
  assert.equal(all.find((e) => e.key === "higherin:2").company, "BlackRock");
  assert.equal(all.find((e) => e.key === "targetjobs:1").company, "BDO Global");
});

test("dropClosed keeps a listing with its own date ahead, and doesn't let last year's round close this year's", () => {
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:old", "Barclays", "2026 Spring Insight Programme", { deadline: "2025-11-30" }),
        L("trackr:jef", "Jefferies", "Discover Equity Research", { eventDate: "2026-10-13" }),
      ],
    },
    {
      source: { id: "higherin" },
      entries: [
        L("higherin:new", "Barclays", "Spring Insight Programme"),
        L("higherin:jef", "Jefferies", "Discover Equity Research", { deadline: "2026-11-30" }),
      ],
    },
  ];
  dropClosed(results, NOW);
  assert.deepEqual(results.flatMap((r) => r.entries.map((e) => e.key)), ["higherin:new", "higherin:jef"]);
});

test("the same programme under another title, given away by the other listing's link, is one listing", () => {
  const trackr = { key: "trackr:1", company: "Rothschild & Co.", title: "2027 Spring Insight Programme", deadline: "2026-11-01", url: "https://rothschildandco.tal.net/vx/candidate/so/pm/1/pl/1/opp/994-2027-UK-Global-Advisory-Spring-Insight-Programme/en-GB" };
  const higherin = { key: "higherin:2", company: "Rothschild & Co.", title: "Global Advisory Spring Insight Programme", deadline: "2027-01-31", url: "https://higherin.com/jobs/45140/rothschild-co/global-advisory-spring-insight-programme" };
  // A generic title is never folded into a more specific one on titles alone.
  const ms = { key: "trackr:3", company: "Morgan Stanley", title: "Spring Insight Programme", deadline: "2026-11-10", url: "https://morganstanley.tal.net/vx/candidate/so/pm/1/pl/1/opp/1234-Spring-Insight-Programme/en-GB" };
  const msTech = { key: "higherin:4", company: "Morgan Stanley", title: "Technology and Operations Spring Insight Programme", deadline: "2026-11-10", url: "https://higherin.com/jobs/4/morgan-stanley/technology-operations-spring-insight-programme" };
  // Not open yet here, but open under another name on the firm's own job page.
  const notOpen = { key: "trackr:5", company: "Blackstone", title: "2027 Future Leaders Program", url: "https://www.blackstone.com/careers/students/" };
  const open = { key: "trackr:6", company: "Blackstone", title: "2027 Spring Insight Programme", deadline: "2026-10-16", url: "https://blackstone.wd1.myworkdayjobs.com/en-US/Blackstone_Campus_Careers/job/London/XMLNAME-2027-EMEA-Future-Leaders-Spring-Insight-Programme_45529" };
  // One job page listed twice.
  const sig1 = { key: "trackr:7", company: "Susquehanna", title: "Discovery Programme: Quantitative Trading", url: "https://careers.sig.com/jobs/11203" };
  const sig2 = { key: "trackr:8", company: "Susquehanna", title: "Discovery Programme: Quantitative Strategy Development", url: "https://careers.sig.com/jobs/11203?lang=en-us" };
  const results = [
    { source: { id: "trackr" }, entries: [trackr, ms, notOpen, open, sig1, sig2] },
    { source: { id: "higherin" }, entries: [higherin, msTech] },
  ];
  dropCrossSourceDuplicates(results);
  assert.equal(higherin.duplicateOf, trackr);
  assert.equal(notOpen.duplicateOf, open);
  assert.equal(sig2.duplicateOf, sig1);
  for (const e of [trackr, ms, msTech, open, sig1]) assert.ok(!e.duplicate, `${e.title} is kept`);
});
