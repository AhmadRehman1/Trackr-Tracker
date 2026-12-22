import { test } from "node:test";
import assert from "node:assert/strict";
import { nameOf, searchOf, tidySearch, worthSaving } from "../site/app/src/lib/saved-query.js";
import { found } from "../site/app/src/lib/saved.js";
import { emailFor } from "../src/personal.js";
import { renderEmail } from "../src/email.js";

const MONDAY = new Date("2026-10-19T06:00:00Z");
const TUESDAY = new Date("2026-10-20T06:00:00Z");

test("a search is kept by its filters alone, however it was sorted or whatever you'd done", () => {
  assert.equal(searchOf({ type: "all", q: "quant", sort: "new", status: "applied", tab: "browse" }), "?q=quant&type=all");
  assert.equal(tidySearch("?q=quant&type=all&sort=new&ref=abc&nonsense=1"), "?q=quant&type=all");
  assert.equal(tidySearch("?city=London&type=spring&openNow=1"), "?type=spring&city=London");
  for (const empty of ["", "?", "?type=all", "?sort=new", null, 7, `?q=${"x".repeat(900)}`]) assert.ok(!worthSaving(tidySearch(empty)), String(empty));
});

test("what a search is called", () => {
  assert.equal(nameOf("?q=quant&type=spring&city=London&first-years=1"), "“quant”, spring weeks, London, open to first years");
  assert.equal(nameOf("?type=placements&open-now=1"), "Placements, open now");
  assert.equal(nameOf("?type=all"), "Everything");
});

test("a misspelt word finds nothing by email, rather than the nearest thing", () => {
  const l = (company) => ({ key: company, company, title: "Spring Week", kind: "Spring week", active: true, deadline: "2099-01-01" });
  assert.equal(found("?q=goldman&type=all", { listings: [l("Goldman Sachs"), l("Citi")] }).length, 1);
  assert.equal(found("?q=goldmna&type=all", { listings: [l("Goldman Sachs"), l("Citi")] }).length, 0);
});

const L = (key, company, kind, extra = {}) => ({ key, company, title: `${company} ${kind}`, url: `https://x.test/${key}`, kind, ...extra });
const quant = L("trackr:q", "Jane Street", "Summer internship", { tags: ["Quant"], details: "London", deadline: "2026-12-01" });
const bank = L("trackr:b", "Barclays", "Spring week", { deadline: "2026-12-02" });
const old = L("trackr:o", "Jane Street", "Placement", { deadline: "2026-12-03" });
const current = [quant, bank, old];
const base = {
  sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [quant, bank] }],
  current,
  freshKeys: new Set(["trackr:q", "trackr:b"]),
  listings: new Map(current.map((e) => [e.key, e])),
  sourceNames: { trackr: "The Trackr" },
  remindDays: 3,
  firstSeen: { firstUpload: "2026-10-01T06:00:00Z", firstSeen: { "trackr:q": "2026-10-17T06:00:00Z", "trackr:b": "2026-10-17T06:00:00Z", "trackr:o": "2026-10-01T06:00:00Z" } },
};
const person = (extra = {}) => ({ welcomedAt: "2026-10-01", frequency: "daily", types: ["spring"], progress: {}, searches: ["?q=jane+street&type=all"], ...extra });
const said = (plan) => plan.sections.map((s) => [s.sourceId, s.entries.map((e) => e.key)]);

test("a new match leads the morning email once, even outside the types picked, and never what was there before", () => {
  assert.deepEqual(said(emailFor(person(), { ...base, now: TUESDAY })), [["saved", ["trackr:q"]], ["trackr", ["trackr:b"]]]);
  assert.deepEqual(said(emailFor(person({ searches: [] }), { ...base, now: TUESDAY })), [["trackr", ["trackr:b"]]]);
  // Matched and already applied for: nothing to say.
  assert.deepEqual(said(emailFor(person({ progress: { "trackr:q": { status: "applied" } } }), { ...base, now: TUESDAY })), [["trackr", ["trackr:b"]]]);
  // Nothing new in what they picked, but a match: still sent.
  const only = emailFor(person({ types: ["events"] }), { ...base, now: TUESDAY });
  assert.deepEqual([only.send, said(only)], [true, [["saved", ["trackr:q"]]]]);
});

test("weekly waits for Monday; only-what-I-follow gets matches as they come", () => {
  assert.equal(emailFor(person({ frequency: "weekly" }), { ...base, now: TUESDAY }).send, false);
  assert.deepEqual(said(emailFor(person({ frequency: "weekly" }), { ...base, now: MONDAY }))[0], ["saved", ["trackr:q"]]);
  const follows = emailFor(person({ frequency: "follows" }), { ...base, now: TUESDAY });
  assert.deepEqual([follows.send, follows.alertsOnly, said(follows)], [true, true, [["saved", ["trackr:q"]]]]);
  assert.equal(emailFor(person({ frequency: "follows", searches: [] }), { ...base, now: TUESDAY }).send, false);
});

test("the email names the search, safely whatever was typed", () => {
  const plan = emailFor(person({ searches: ["?q=jane+%3Cb%3Estreet%3C%2Fb%3E&type=all", "?q=jane+street&type=all"] }), { ...base, now: TUESDAY });
  const { html, text } = renderEmail({ sections: plan.sections, outstanding: [], trackerUrl: "https://x.test/#t=abc", stopUrl: "https://x.test/#t=abc&stop=1", trackerKind: "site", applications: plan.applications, now: TUESDAY, notes: [] });
  assert.match(text, /New for your saved searches/i);
  assert.match(text, /Jane Street/);
  assert.match(html, /New for your saved searches/);
  assert.doesNotMatch(html, /<b>street/);
});
