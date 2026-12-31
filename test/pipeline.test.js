import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeEntities, dropClosed, dropCrossSourceDuplicates, dropForPupils, dropListings, dropRemovedOnRequest, fullyLoaded, noteOtherDates, partlyLoaded, quietTakeovers, runHealth, tidyEntry } from "../src/pipeline.js";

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

test("a not-open placeholder gives way to a live listing for the same firm and programme", () => {
  const sw = { kind: "Spring week" };
  // BofA-style: the same name, the live one on a job page.
  const placeholder = { key: "trackr:1", company: "Bank of America", title: "Spring Insight Program 2027", url: "https://careers.bankofamerica.com/en-us/students", opening: {}, ...sw };
  const liveOne = { key: "trackr:2", company: "Bank of America", title: "Spring Insight Programme 2027", url: "https://bofa.wd1.myworkdayjobs.com/en-US/Campus/job/London/Spring-Insight-Programme-2027_123456", ...sw };
  // Macquarie-style: the live one is a different programme (no "Technology"), so the placeholder stays.
  const tech = { key: "trackr:3", company: "Macquarie Group", title: "2027 Technology Spring Insight Programme", url: "https://www.macquarie.com/careers", opening: {}, ...sw };
  const general = { key: "trackr:4", company: "Macquarie Group", title: "2027 Spring Insight Programme", deadline: "2026-11-01", url: "https://recruitment.macquarie.com/en_US/careers/JobDetail?jobId=24250", ...sw };
  // A live one with words the placeholder lacks is a different programme too.
  const markets = { key: "trackr:5", company: "Citi", title: "2027 Spring Insight", url: "https://citi.com/careers", opening: {}, ...sw };
  const otherOne = { key: "trackr:6", company: "Citi", title: "2027 Markets Spring Insight", deadline: "2026-11-01", url: "https://citi.wd5.myworkdayjobs.com/2/job/London/Markets-Spring-Insight_1", ...sw };
  const results = [{ source: { id: "trackr" }, entries: [placeholder, liveOne, tech, general, markets, otherOne] }];
  dropCrossSourceDuplicates(results);
  assert.equal(placeholder.duplicateOf, liveOne);
  for (const e of [tech, general, markets, otherOne, liveOne]) assert.ok(!e.duplicate, `${e.title} is kept`);
});

test("tidyEntry: women's programmes tagged, register-interest not open, an event's one date out of its details", async () => {
  const { tidyEntry } = await import("../src/pipeline.js");
  assert.equal(tidyEntry({ title: "Women in Trading Spring Week 2027", details: "London" }).details, "Women · London");
  // Already tagged by its source ("Black/Women", "Female"): left alone.
  assert.equal(tidyEntry({ title: "Females into Finance 2027", details: "Female" }).details, "Female");
  assert.equal(tidyEntry({ title: "Spring Insight Programme", details: "London" }).details, "London");

  const ey = tidyEntry({ title: "Register Your Interest - Discover EY Insight Programme 2027", details: "" });
  assert.equal(ey.title, "Discover EY Insight Programme 2027");
  assert.deepEqual(ey.opening, { register: true });

  const ev = tidyEntry({ kind: "Event", title: "Insight evening", details: "In person · 20 Oct 26" });
  assert.equal(ev.eventDate, "2026-10-20");
  assert.equal(ev.details, "In person");
  // A month alone, or a range, isn't one date.
  for (const details of ["October 2026 · In person", "Sep - Nov · Online", "23-24 Oct"]) {
    assert.equal(tidyEntry({ kind: "Event", title: "x", details }).eventDate, undefined, details);
  }
});

test("dropRemovedOnRequest: a firm's takedown goes on every site, other programmes stay", () => {
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:1", "Canaccord Genuity", "CG Asset Management: Investment Insight programme"), L("trackr:2", "Canaccord Genuity", "Spring Insight Week")] },
    { source: { id: "higherin" }, entries: [L("higherin:1", "CG Asset Management", "Investment Insights Programme"), L("higherin:2", "Schroders", "Investment Insight Day")] },
    { source: { id: "targetjobs" }, error: new Error("down") },
  ];
  dropRemovedOnRequest(results);
  assert.deepEqual(results.flatMap((r) => (r.entries ?? []).map((e) => e.key)), ["trackr:2", "higherin:2"]);
});

test("dropCrossSourceDuplicates: the same Workday job is one listing, however each site spells the firm or links to it", () => {
  const job = (key, company, url) => ({ key, company, title: "Actuarial Summer Internship - 2027", url });
  const results = [
    { source: { id: "trackr" }, entries: [job("trackr:1", "Arch Insurance International", "https://archgroup.wd1.myworkdayjobs.com/en-US/Careers/job/Actuarial-Summer-Internship---2027_R26_1214")] },
    {
      source: { id: "targetjobs" },
      entries: [
        job("targetjobs:1", "Arch Capital Group", "https://archgroup.wd1.myworkdayjobs.com/en-US/Careers/job/London-United-Kingdom/Actuarial-Summer-Internship---2027_R26_1214"),
        job("targetjobs:2", "Acgl", "https://archgroup.wd1.myworkdayjobs.com/Careers/job/London-United-Kingdom/Actuarial-Summer-Internship---2027_R26_1214?source=x"),
        // A different job at the same firm, with the same title: not a copy.
        job("targetjobs:3", "Acgl", "https://archgroup.wd1.myworkdayjobs.com/Careers/job/Bermuda/Actuarial-Summer-Internship---2027_R26_9999"),
      ],
    },
  ];
  dropCrossSourceDuplicates(results);
  const dup = Object.fromEntries(results.flatMap((r) => r.entries).map((e) => [e.key, e.duplicateOf?.key ?? null]));
  assert.equal(dup["targetjobs:1"], "trackr:1");
  assert.equal(dup["targetjobs:2"], "trackr:1");
  assert.equal(dup["targetjobs:3"], null);
});

test("titles sent still HTML-escaped are decoded on arrival", () => {
  assert.equal(decodeEntities("Data, Digital &amp; Technology"), "Data, Digital & Technology");
  assert.equal(decodeEntities("M&amp;amp;A"), "M&A", "escaped twice");
  assert.equal(decodeEntities("Women&#39;s &#x2019; &unknown;"), "Women's ’ &unknown;");
  assert.equal(decodeEntities("Mergers & Acquisitions"), "Mergers & Acquisitions");
  assert.equal(decodeEntities(null), null);
  const e = tidyEntry(L("higherin:1", "Financial Conduct Authority (FCA)", "Data, Digital &amp; Technology, Data Science Summer Internship"));
  assert.equal(e.title, "Data, Digital & Technology, Data Science Summer Internship");
});

test("the FCA's three spellings are one firm, and its programme listed on two sites is one listing", () => {
  const results = [
    { source: { id: "firm-boards" }, entries: [L("firm-boards:1", "Financial Conduct Authority", "2027 Summer Internship", { deadline: "2027-01-31" })] },
    { source: { id: "higherin" }, entries: [L("higherin:1", "Financial Conduct Authority (FCA)", "Economics Summer Internship - London - 2027", { deadline: "2027-02-01" })] },
    { source: { id: "efc" }, entries: [L("efc:1", "FCA", "2027 Economics Summer Internship - London")] },
  ];
  dropCrossSourceDuplicates(results);
  const all = results.flatMap((r) => r.entries);
  assert.deepEqual([...new Set(all.map((e) => e.company))], ["Financial Conduct Authority"]);
  assert.equal(all.find((e) => e.key === "efc:1").duplicateOf?.key, "higherin:1");
});

test("the same job on a firm's careers site and its job board is one listing, however each names the firm", () => {
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:nera", "NERA", "Summer Internship 2027", { url: "https://careers.marsh.com/global/en/job/R_363208/NERA-Summer-Intern-2027-London" }),
        L("trackr:gs", "Goldman Sachs", "2027 | EMEA | London | Global Investment Research, Equity Research | Seasonal/Off-cycle Internship", { url: "https://higher.gs.com/roles/170901" }),
      ],
    },
    {
      source: { id: "firm-boards" },
      entries: [
        L("firm-boards:1", "Marsh McLennan", "NERA Summer Internship 2027", { url: "https://mmc.wd1.myworkdayjobs.com/careers/job/London---St-Botolph/NERA-Summer-Intern-2027---London_R_363208-2" }),
        L("firm-boards:2", "Marsh McLennan", "NERA Summer Internship 2027", { url: "https://mmc.wd1.myworkdayjobs.com/MMC/job/London---St-Botolph/NERA-Summer-Intern-2027---London_R_363208" }),
        L("firm-boards:3", "Goldman Sachs", "2027 | EMEA | London | Global Investment Research, Equity Research | Seasonal/Off-cycle Internship", { url: "https://hdpc.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/LateralHiring/job/170901" }),
      ],
    },
  ];
  dropCrossSourceDuplicates(results);
  const dup = Object.fromEntries(results.flatMap((r) => r.entries).map((e) => [e.key, e.duplicateOf?.key ?? null]));
  assert.deepEqual(dup, { "trackr:nera": null, "trackr:gs": null, "firm-boards:1": "trackr:nera", "firm-boards:2": "trackr:nera", "firm-boards:3": "trackr:gs" });
});

test("the morning's checks fix past dates and HTML codes, and flag split firm names, duplicates and job titles as firms", async () => {
  const { checkListings } = await import("../src/pipeline.js");
  const now = new Date("2026-11-30T06:00:00Z");
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:a", "Lazard", "Spring Insight", { deadline: "2026-11-15", handKept: true }),
        L("trackr:b", "FCA", "Data, Digital &amp; Technology Internship", { deadline: "2027-02-01" }),
        L("trackr:c", "Rothschild & Co", "2027 Spring Insight Programme", { deadline: "2027-01-10" }),
        L("trackr:d", "Rothschild & Co", "Spring Insight Programme 2027", { deadline: "2027-01-10" }),
      ],
    },
    {
      source: { id: "efinancialcareers" },
      entries: [
        L("efinancialcareers:1", "Rothschild and Co.", "Wealth Management Spring Week", { deadline: "2027-02-10" }),
        L("efinancialcareers:2", "Seasonal/Off Cycle Internship", "2027 | EMEA | London | Research (via Goldman Sachs, Inc.)"),
      ],
    },
  ];
  const { fixed, warnings } = checkListings(results, now);
  const keys = results.flatMap((r) => r.entries.map((e) => e.key));
  assert.ok(!keys.includes("trackr:a"), "past its date: left out");
  assert.deepEqual(fixed.past.map((e) => e.key), ["trackr:a"]);
  assert.equal(results[0].entries.find((e) => e.key === "trackr:b").title, "Data, Digital & Technology Internship");
  const text = warnings.join("\n");
  assert.match(text, /1 listing still up past its date/);
  assert.match(text, /HTML codes/);
  assert.match(text, /"Rothschild & Co" \(2\) \/ "Rothschild and Co\." \(1\)/);
  assert.match(text, /1 likely duplicate .*trackr:c.*trackr:d/);
  assert.match(text, /job title as the firm's name \(Seasonal\/Off Cycle Internship/);
  // Nothing to say on a clean day.
  assert.deepEqual(checkListings([{ source: { id: "x" }, entries: [L("x:1", "EY", "Spring Week", { deadline: "2027-01-01" })] }], now).warnings, []);
});

test("the listing kept says which other sites list it, and its opening dates go up with it", async () => {
  const { toListing } = await import("../src/site.js");
  const results = [
    { source: { id: "trackr" }, entries: [L("trackr:a", "BlackRock", "2027 Spring Insight Event - EMEA", { deadline: "2026-12-04", opening: { opens: null, lastYear: "2025-10-20" } })] },
    { source: { id: "targetjobs" }, entries: [L("targetjobs:1", "Blackrock", "Spring Insight Event 2027 - EMEA", { deadline: "2026-12-04" })] },
    { source: { id: "higherin" }, entries: [L("higherin:1", "BlackRock", "2027 Spring Insight Event EMEA", { deadline: "2026-12-04" })] },
  ];
  dropCrossSourceDuplicates(results);
  const kept = results[0].entries[0];
  const listing = toListing(kept, { trackr: "The Trackr", targetjobs: "TargetJobs", higherin: "Higherin" });
  assert.deepEqual(listing.alsoOn, [
    { via: "TargetJobs", url: "https://x.example/targetjobs:1" },
    { via: "Higherin", url: "https://x.example/higherin:1" },
  ]);
  assert.deepEqual(listing.opening, { opens: null, lastYear: "2025-10-20" });
});

test("dropListings: a dropped listing's copy on another site takes its place, and further copies follow it", () => {
  const original = L("trackr:1", "UBS", "Spring Insight");
  const copy = L("higherin:1", "UBS", "Spring Insight", { duplicate: true, duplicateOf: original });
  const copy2 = L("targetjobs:1", "UBS", "Spring Insight", { duplicate: true, duplicateOf: original });
  const kept = L("trackr:2", "PwC", "Insight Day");
  const keptCopy = L("higherin:2", "PwC", "Insight Day", { duplicate: true, duplicateOf: kept });
  const results = [
    { source: { id: "trackr" }, entries: [original, kept] },
    { source: { id: "higherin" }, entries: [copy, keptCopy] },
    { source: { id: "targetjobs" }, entries: [copy2] },
    { source: { id: "efinancialcareers" }, error: new Error("down") },
  ];
  dropListings(results, [original]);
  assert.deepEqual(results[0].entries, [kept]);
  assert.equal(copy.duplicate, false);
  assert.ok(!("duplicateOf" in copy));
  assert.equal(copy2.duplicateOf, copy);
  assert.equal(keptCopy.duplicateOf, kept);
});

test("fullyLoaded: only sources read in full, so a source read in part keeps its listings on the website", () => {
  const results = [
    { source: { id: "trackr" }, entries: [], partial: [] },
    { source: { id: "higherin" }, entries: [], partial: ["higherin:"] },
    { source: { id: "firms" }, entries: [], partial: ["firms:greenhouse-x-"] },
    { source: { id: "targetjobs" }, entries: [] },
    { source: { id: "efinancialcareers" }, error: new Error("down") },
  ];
  assert.deepEqual(fullyLoaded(results), ["trackr", "targetjobs"]);
});

test("tidyEntry: a careers site's title given as the firm becomes the firm (Tradeweb on Oracle)", async () => {
  const { tidyEntry } = await import("../src/pipeline.js");
  const e = tidyEntry({ company: "Candidate Experience Site", title: "Summer Internship 2027 – Corporate Division", url: "https://ecnf.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/301899" });
  assert.equal(e.company, "Tradeweb");
  assert.equal(tidyEntry({ company: "Candidate Experience Site", title: "X", url: "https://other.example/" }).company, "Candidate Experience Site");
  assert.equal(tidyEntry({ company: "Careers Partners", title: "X", url: "https://ecnf.fa.us2.oraclecloud.com/" }).company, "Careers Partners");
});

test("partlyLoaded: a source read except for some boards, with those; not one that was left unread as a whole", () => {
  const results = [
    { source: { id: "trackr" }, partial: ["trackr:"], entries: [] },
    { source: { id: "firm-boards" }, partial: ["firm-boards:greenhouse-imc-"], entries: [] },
    { source: { id: "higherin" }, partial: [], entries: [] },
    { source: { id: "targetjobs" }, error: new Error("down") },
  ];
  assert.deepEqual(partlyLoaded(results), { "firm-boards": ["firm-boards:greenhouse-imc-"] });
});

test("runHealth: a found board that didn't answer doesn't mark the whole source as partly read; its note says how many were", () => {
  const source = { id: "firm-boards", name: "Firms' own careers pages" };
  const [h] = runHealth([{ source, entries: [], partial: ["firm-boards:ashby-x-"], warnings: [], note: "224 of 238 careers boards read" }]);
  assert.deepEqual([h.status, h.note], ["ok", "224 of 238 careers boards read"]);
  assert.equal(runHealth([{ source, entries: [], partial: ["firm-boards:"], warnings: [] }])[0].status, "partial");
  assert.equal(runHealth([{ source, entries: [], partial: ["firm-boards:greenhouse-imc-"], warnings: ["1 careers page has moved"] }])[0].status, "partial");
});

test("dropForPupils: a programme for school pupils goes on every site, and nothing else at the firm does", () => {
  const pupils = { first: false, pupils: true, quote: "aimed at students in year 13", from: "listing" };
  const title = "UK Pioneer Work Experience Programme - Summer 2027";
  const results = [
    {
      source: { id: "trackr" },
      entries: [
        L("trackr:copy", "Rothschild & Co.", title),
        L("trackr:page", "Rothschild & Co.", "Pioneer", { url: "https://rothschild.example/jobs/12345?src=trackr" }),
        // The firm's other programmes, and another firm's of the same name.
        L("trackr:spring", "Rothschild & Co.", "2027 Spring Insight Programme"),
        L("trackr:other", "Lazard", title),
      ],
    },
    { source: { id: "down" }, error: new Error("down") },
    {
      source: { id: "efinancialcareers" },
      entries: [
        L("efc:pupils", "Rothschild & Co", title, { years: pupils, url: "https://rothschild.example/jobs/12345" }),
        // Checked by hand, or an advert that says it takes students: kept.
        L("efc:hand", "Rothschild & Co", title, { years: { first: true, quote: "First years.", from: "hand" } }),
        L("efc:no", "Firm", "Summer Internship 2027", { years: { first: false, quote: "Penultimate years.", from: "listing" } }),
      ],
    },
  ];
  const logged = [];
  const log = console.log;
  console.log = (line) => logged.push(line);
  try {
    dropCrossSourceDuplicates(results);
  } finally {
    console.log = log;
  }
  assert.deepEqual(results.flatMap((r) => (r.entries ?? []).map((e) => e.key)), ["trackr:spring", "trackr:other", "efc:hand", "efc:no"]);
  assert.match(logged.join("\n"), /Dropped 3 listings for school pupils: .*Rothschild/);
  // A careers home page shared by a firm's programmes isn't "the same page".
  const home = "https://firm.example/careers";
  const shared = [{ source: { id: "trackr" }, entries: [L("a", "Firm", "Work Experience", { url: home, years: pupils }), L("b", "Firm", "Spring Week 2027", { url: home })] }];
  assert.deepEqual(dropForPupils(shared).map((e) => e.key), ["a"]);
  assert.deepEqual(shared[0].entries.map((e) => e.key), ["b"]);
});

test("dropCrossSourceDuplicates: a copy goes with its own title, not the first one like it, and a firm's two jobs stay two", () => {
  // Cambridge Consultants, 23 Dec 2026: The Trackr has the first three, the firm's board all four.
  const titles = ["Cloud Software Engineering Internship (2027 start)", "Software Engineering Internship (2027 start)", "Software Test Engineering Internship (2027 start)"];
  const healthcare = "Software Engineering Internship - Healthcare (2027 start)";
  const row = (source, title, i, extra) => ({ key: `${source}:${i}`, company: "Cambridge Consultants", title, kind: "Summer internship", deadline: null, eventDate: null, url: `https://${source}.example/jobs/${1000 + i}`, details: null, ...extra });
  const make = () => [
    { source: { id: "trackr" }, entries: titles.map((t, i) => row("trackr", t, i)) },
    { source: { id: "firm-boards" }, entries: [...titles, healthcare].map((t, i) => row("firm-boards", t, i, { direct: true })) },
  ];
  const results = make();
  dropCrossSourceDuplicates(results);
  assert.deepEqual(results[1].entries.map((e) => e.duplicateOf?.key ?? null), ["trackr:0", "trackr:1", "trackr:2", null]);
  // The Trackr's rows go: each one's own copy takes its place.
  dropListings(results, results[0].entries.slice());
  assert.deepEqual(results[1].entries.map((e) => !!e.duplicate), [false, false, false, false]);
  // Without the firm's own row for the shorter title, a title that's only alike is still a copy.
  const [trackr, board] = make();
  board.entries = board.entries.filter((e) => e.title === healthcare);
  dropCrossSourceDuplicates([trackr, board]);
  assert.equal(board.entries[0].duplicateOf.key, "trackr:1");
  // And another site's rows (not the firm's own board) are matched as before.
  const [first, other] = make();
  for (const e of other.entries) delete e.direct;
  dropCrossSourceDuplicates([first, other]);
  assert.equal(other.entries[3].duplicateOf.key, "trackr:1");
});

test("dropCrossSourceDuplicates: the same Greenhouse or Oracle job number is one listing, whatever each site calls it", async () => {
  const { jobPosting } = await import("../src/filters.js");
  // Every way a Greenhouse job is linked to.
  for (const url of [
    "https://job-boards.greenhouse.io/figma/jobs/6152695004?gh_jid=6152695004",
    "https://boards.greenhouse.io/figma/jobs/6152695004",
    "https://boards.greenhouse.io/embed/job_app?for=figma&token=6152695004",
    "https://www.figma.example/careers/job/?gh_jid=6152695004",
  ]) assert.equal(jobPosting(url), "greenhouse 6152695004", url);
  const cummins = "https://fa-espx-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites";
  assert.equal(jobPosting(`${cummins}/CX/job/2442459`), jobPosting(`${cummins}/CX_1/job/2442459`));
  assert.notEqual(jobPosting(`${cummins}/CX/job/2442459`), jobPosting("https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/jobsearch/job/2442459"), "another firm's board");
  // A board's front page or a search isn't one job.
  assert.equal(jobPosting("https://job-boards.greenhouse.io/figma"), null);
  assert.equal(jobPosting("https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/jobsearch/jobs?keyword=intern"), null);

  // Seen twice on the site, 23 Dec 2026.
  const row = (key, company, title, url, extra) => ({ key, company, title, url, kind: "Summer internship", deadline: null, eventDate: null, details: null, ...extra });
  const results = [
    { source: { id: "trackr" }, entries: [row("trackr:1", "Figma", "Software Engineer Intern, (Summer 2027)", "https://job-boards.greenhouse.io/figma/jobs/6152695004?gh_jid=6152695004")] },
    { source: { id: "firm-boards" }, entries: [
      row("firm-boards:1", "Figma", "Software Engineer Intern (London, United Kingdom) (Summer 2027)", "https://boards.greenhouse.io/figma/jobs/6152695004?gh_jid=6152695004", { direct: true }),
      row("firm-boards:2", "Cummins", "Placement Student -Finance: Warehousing & Transportation", `${cummins}/CX_1/job/2442459`, { direct: true }),
      row("firm-boards:3", "Cummins", "Placement Student- Finance, Costing and Inventory", `${cummins}/CX_1/job/2442454`, { direct: true }),
    ] },
    { source: { id: "targetjobs" }, entries: [row("targetjobs:1", "KPIT", "Placement Student -Finance: Warehousing & Transportation", `${cummins}/CX/job/2442459`)] },
  ];
  dropCrossSourceDuplicates(results);
  assert.deepEqual(results.flatMap((r) => r.entries).map((e) => e.duplicateOf?.key ?? null), [null, "trackr:1", null, null, "firm-boards:2"]);
});

test("where another site gives an earlier closing date, or the only one, the listing says so and keeps its own", () => {
  const now = new Date("2026-12-25T06:00:00Z");
  const kept = (key, title, extra) => L(key, "PwC", title, extra);
  const copy = (of, title, deadline, extra = {}) => L(`higherin:${of.key}-${deadline}`, "PwC", title, { deadline, duplicate: true, duplicateOf: of, ...extra });
  const women = kept("trackr:1", "Women in Business Programme 2027", { deadline: "2027-01-15", details: "Women" });
  const none = kept("trackr:2", "Data Science Internship");
  const later = kept("trackr:3", "Tax Internship", { deadline: "2027-01-10" });
  const settled = kept("trackr:4", "Audit Internship", { verified: { on: "2026-12-20", by: "firm" }, details: "Rolling" });
  const board = kept("firm-boards:5", "Legal Internship", { direct: true, deadline: "2027-01-31" });
  const undated = kept("firm-boards:6", "Deals Placement", { direct: true });
  const notOpen = kept("trackr:7", "Spring Week", { opening: { from: "2027-01-20" } });
  const stream = kept("trackr:8", "Technology Summer Internship", { deadline: "2027-01-31" });
  const written = kept("trackr:9", "Strategy Internship", { deadline: "2027-01-31", details: "Another job site gives 31 December, so apply by then if you can" });
  const gone = kept("trackr:10", "Risk Internship", { deadline: "2027-01-31" });
  const far = kept("trackr:11", "Architecture Internship");
  const mid = copy(none, "Data Science Internship 2027", "2027-01-31");
  const results = [
    { source: { id: "trackr" }, entries: [women, none, later, settled, board, undated, notOpen, stream, written, far] },
    {
      source: { id: "higherin" },
      entries: [
        copy(women, "Women in Business 2027", "2026-12-31"),
        copy(women, "Women in Business Programme", "2027-01-08"),
        mid,
        copy(mid, "Data Science Internship", "2027-02-10"),
        copy(later, "Tax Internship", "2027-01-20"),
        copy(settled, "Audit Internship", "2026-12-31"),
        copy(board, "Legal Internship", "2027-01-05"),
        copy(undated, "Deals Placement", "2027-01-22"),
        copy(notOpen, "Spring Week", "2027-01-05"),
        // Another stream's date, and one that has passed.
        copy(stream, "Technology Summer Internship - Cyber Security", "2027-01-10"),
        copy(stream, "Technology Summer Internship", "2026-12-20"),
        // Months away.
        copy(far, "Architecture Internship", "2027-09-17"),
        copy(written, "Strategy Internship", "2026-12-31"),
        copy(gone, "Risk Internship", "2026-12-31"),
      ],
    },
    { source: { id: "targetjobs" }, error: new Error("down") },
  ];
  assert.deepEqual(noteOtherDates(results, now).map(({ entry, date }) => [entry.key, date]), [["trackr:1", "2026-12-31"], ["trackr:2", "2027-01-31"], ["firm-boards:6", "2027-01-22"]]);
  assert.equal(women.details, "Women · Another job site gives 31 December, so apply by then if you can");
  assert.equal(women.deadline, "2027-01-15");
  assert.equal(none.details, "Another job site gives 31 January, so apply by then if you can");
  assert.deepEqual([later.details, settled.details, stream.details, gone.details, far.details], [undefined, "Rolling", undefined, undefined, undefined]);
  // Said once, however often it's looked at.
  assert.deepEqual(noteOtherDates(results, now), []);
});

test("a programme that was on the site through another site's copy isn't news when a new listing takes its place", () => {
  const root = (key) => ({ key });
  const copy = (key, duplicateOf) => ({ key, duplicateOf, duplicate: true });
  const [board, known, brandNew, opens, main] = ["firm-boards:citi", "trackr:known", "firm-boards:lloyds", "firm-boards:opens", "trackr:main"].map(root);
  const middle = copy("higherin:middle", main);
  const results = [
    { source: { id: "trackr" }, entries: [board, known, brandNew, opens, main] },
    { source: { id: "higherin" }, entries: [copy("efinancialcareers:citi", board), copy("higherin:known", known), copy("higherin:never-seen", brandNew), copy("higherin:not-open", opens), middle, copy("targetjobs:chain", middle)] },
    { source: { id: "targetjobs" }, error: new Error("down") },
  ];
  const previous = new Map(["efinancialcareers:citi", "trackr:known", "higherin:known", "higherin:not-open", "targetjobs:chain"].map((k) => [k, "x"]));
  assert.equal(quietTakeovers(results, { previous, wasNotOpen: new Set(["higherin:not-open"]) }), 2);
  assert.deepEqual([board, known, brandNew, opens, main].map((e) => !!e.quietly), [true, false, false, false, true], "one nobody has seen, or that has only now opened, is still news");
  assert.equal(quietTakeovers(results, { previous: null }), 0, "the first run ever");
});
