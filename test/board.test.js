import { test } from "node:test";
import assert from "node:assert/strict";
import { byFirm, dateAfterMove, floorOf, isWholeDate, stepsDue, stepWords } from "../site/app/src/lib/board.js";
import { createSaver, mergeOutbox } from "../site/app/src/lib/saver.js";

/** YYYY-MM-DD, `n` days from today on this machine's calendar. */
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};

test("a test's date doesn't become the interview's when the application moves on", () => {
  assert.equal(dateAfterMove("online_test", "interview", day(-2)), null);
  assert.equal(dateAfterMove("online_test", "interview", day(3)), null);
  assert.equal(dateAfterMove("interview", "online_test", day(3)), null);
});

test("an applied programme's date ahead is kept (usually when the test is due); one that has passed isn't", () => {
  assert.equal(dateAfterMove("applied", "online_test", day(3)), day(3));
  assert.equal(dateAfterMove("applied", "online_test", day(0)), day(0));
  assert.equal(dateAfterMove("applied", "online_test", day(-1)), null);
});

test("a date is left alone where nothing shows it, so moving back finds it", () => {
  assert.equal(dateAfterMove("interview", "rejected", day(3)), day(3));
  assert.equal(dateAfterMove("rejected", "interview", day(3)), day(3));
  assert.equal(dateAfterMove("interview", "interview", day(3)), day(3));
  assert.equal(dateAfterMove("applied", "online_test", null), null);
});

test("the years typing passes through aren't dates", () => {
  for (const iso of ["0002-12-25", "0020-12-25", "0202-12-25", "", "20266-12-25"]) assert.equal(isWholeDate(iso), false, iso);
  assert.equal(isWholeDate("2026-12-25"), true);
});

test("a dated step in words: a missed test is overdue, an interview that's been has been", () => {
  assert.deepEqual(stepWords("online_test", day(0)), { what: "Test due", when: "Today", urgent: true });
  assert.deepEqual(stepWords("interview", day(3)), { what: "Interview", when: "In 3 days", urgent: false });
  assert.equal(stepWords("online_test", day(-1)).when, "Overdue");
  assert.match(stepWords("interview", day(-1)).when, /^Was \d/);
});

test("a stage's floors: red within a week or passed, lit later or an offer, dark with no date", () => {
  assert.equal(floorOf({ status: "online_test", nextStep: day(7) }), 2);
  assert.equal(floorOf({ status: "online_test", nextStep: day(-1) }), 2);
  assert.equal(floorOf({ status: "interview", nextStep: day(8) }), 1);
  assert.equal(floorOf({ status: "offer", nextStep: null }), 1);
  assert.equal(floorOf({ status: "applied", nextStep: null }), 0);
  assert.equal(floorOf(undefined), 0);
});

test("what's due: today's before what's later, and before anything that has passed", () => {
  const progress = {
    past: { status: "online_test", nextStep: day(-2) },
    soon: { status: "interview", nextStep: day(4) },
    today: { status: "online_test", nextStep: day(0) },
    far: { status: "interview", nextStep: day(40) },
    over: { status: "rejected", nextStep: day(1) },
    none: { status: "applied", nextStep: null },
  };
  const listings = [...Object.keys(progress), "untouched"].map((key) => ({ key }));
  assert.deepEqual(stepsDue(listings, progress).map((l) => l.key), ["today", "soon", "past"]);
});

test("a firm's programmes closing the same day are one row, with how many", () => {
  const rows = byFirm([
    { company: "PwC", deadline: "2026-12-26", key: 1 },
    { company: "PwC", deadline: "2026-12-26", key: 2 },
    { company: "UBS", deadline: "2026-12-26", key: 3 },
    { company: "PwC", deadline: "2026-12-28", key: 4 },
  ]);
  assert.deepEqual(rows.map((r) => [r.l.key, r.n]), [[1, 2], [3, 1], [4, 1]]);
});

test("two tabs share the device's list of unsaved changes: saving in one keeps the other's", () => {
  const other = { "trackr:1": { status: "applied" } };
  // This tab adds its own, then its own is saved.
  const both = mergeOutbox(other, [], { "trackr:2": { note: "Hi" } });
  assert.deepEqual(both, { ...other, "trackr:2": { note: "Hi" } });
  assert.deepEqual(mergeOutbox(both, ["trackr:2"], {}), other);
  // The other tab's list, gone meanwhile, isn't brought back.
  assert.deepEqual(mergeOutbox({}, ["trackr:2"], {}), {});
});

test("back online, a save waiting to try again goes straight away", async () => {
  let online = false;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (!online) throw new TypeError("Failed to fetch");
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const statuses = [];
  const saver = createSaver({ getToken: () => "t", onStatus: (text) => statuses.push(text), onUnauthorized: () => {} });
  saver.queue("trackr:1", { status: "applied" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls, 1);
  assert.equal(saver.busy(), true);
  // It would have waited 2 seconds.
  online = true;
  saver.retry();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls, 2);
  assert.equal(saver.busy(), false);
  assert.equal(statuses.at(-1), "Saved");
});

const daysBack = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const isoDay = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test("quietOnes: weeks with no news, counted from the last change or the test or interview, whichever is later", async () => {
  const { quietOnes, spell } = await import("../site/app/src/lib/board.js");
  const listings = ["old", "fresh", "ahead", "test", "offer", "none", "undated"].map((key) => ({ key }));
  const progress = {
    old: { status: "applied", updatedAt: daysBack(40) },
    fresh: { status: "applied", updatedAt: daysBack(20) },
    ahead: { status: "applied", updatedAt: daysBack(60), nextStep: isoDay(2) }, // a date still to come
    test: { status: "interview", updatedAt: daysBack(50), nextStep: isoDay(-12) },
    offer: { status: "offer", updatedAt: daysBack(90) },
    undated: { status: "applied" }, // from before this was kept
  };
  const quiet = quietOnes(listings, progress);
  assert.deepEqual(quiet.map((q) => [q.l.key, q.since]), [["old", "news"], ["test", "interview"]]);
  assert.equal(quiet[0].days, 40);
  assert.deepEqual([10, 20, 40, 70, 95].map(spell), ["10 days", "2 weeks", "5 weeks", "2 months", "3 months"]);
});

test("the season's counts: how many got at least that far, and only lines with something in them", async () => {
  const { seasonCounts, seasonLines, skylineOf, SIZE } = await import("../site/app/src/lib/recap.js");
  const of = (...list) => Object.fromEntries(list.map((status, i) => [i, { status, note: "secret" }]));
  const p = of("applied", "applied", "online_test", "interview", "offer", "rejected", "not_interested", "not_started");
  assert.deepEqual(seasonCounts(p), { applied: 6, tests: 3, interviews: 2, offers: 1 });
  assert.deepEqual(seasonLines(seasonCounts(p)), ["6 applications", "3 online tests", "2 interviews", "1 offer"]);
  assert.deepEqual(seasonLines(seasonCounts(of("applied"))), ["1 application"]);
  // A tower for each application, all of them in the picture, and the same picture each time.
  const towers = skylineOf(p);
  assert.equal(towers.length, 6);
  assert.deepEqual(skylineOf(p), towers);
  for (const n of [5, 25, 60, 140]) for (const t of skylineOf(of(...Array.from({ length: n }, (_, i) => ["applied", "rejected", "online_test", "offer"][i % 4])))) assert.ok(t.x > -40 && t.x + t.w < SIZE[0] + 40, `${n}: ${t.x}`);
});
