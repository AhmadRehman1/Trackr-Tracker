import { test } from "node:test";
import assert from "node:assert/strict";
import { testPlan, minutesOf, WEAK } from "../site/app/src/lib/test-plan.js";
import { weakTopics } from "../site/public/practice/weak-topics.js";
import { questionsOf, weakPaper } from "../site/public/practice/weak-spots.js";
import { grade, rng } from "../site/public/practice/engine.js";
import { DRILLS } from "../site/app/src/lib/drills.js";
import { useTinyDom } from "./helpers/tiny-dom.js";
import { check } from "./helpers/practice-check.js";

useTinyDom();
const NOW = new Date(2026, 11, 22, 15);
const at = (daysAgo, hour = 10) => new Date(2026, 11, 22 - daysAgo, hour).getTime();
const WHOLE = { slug: "capp-style", name: "Capp-style", mins: 30, full: true };
const NUM = { slug: "numerical-reasoning", name: "Numerical", mins: 18 };
const SJT = { slug: "situational-judgement", name: "Judgement", mins: 15 };
const VERB = { slug: "shl-verbal", name: "Verbal", mins: 5 };
const DRILLSET = [WHOLE, NUM, SJT, VERB];
const plan = (days, runs = {}, drills = DRILLSET) => testPlan({ days, drills, runs, now: NOW });
const names = (p) => p.map((d) => d.drills.map((x) => x.slug));

test("a plan covers every drill before the test, and keeps the whole test for the day before", () => {
  const p = plan(4);
  assert.deepEqual(p.map((d) => d.in), [0, 1, 2, 3]);
  assert.equal(p.at(-1).drills[0].slug, "capp-style");
  assert.ok(p.slice(0, -1).every((d) => !d.drills.some((x) => x.full)));
  assert.deepEqual(new Set(names(p).flat()), new Set(DRILLSET.map((d) => d.slug)));
  for (const d of p) assert.ok(d.drills.length >= 1 && d.drills.length <= 2);
  for (const d of p.slice(0, -1)) assert.ok(d.drills.length === 1 || minutesOf(d) <= 25);
});

test("the day before is the whole test; the day itself is one short warm-up; a passed test has no plan", () => {
  assert.deepEqual(names(plan(1)), [["capp-style"]]);
  assert.deepEqual(names(plan(0)), [["shl-verbal"]]);
  assert.deepEqual(plan(-1), []);
  assert.deepEqual(plan(3, {}, []), []);
});

test("a long way off, only the next week is laid out, without the whole test in it", () => {
  const p = plan(20);
  assert.equal(p.length, 7);
  assert.ok(!names(p).flat().includes("capp-style"));
});

test("what hasn't been tried comes first, then what went worst", () => {
  const tried = { "numerical-reasoning": [{ p: 90, t: at(2), l: "9 / 10" }], "shl-verbal": [{ p: 30, t: at(1), l: "3 / 10" }] };
  assert.equal(plan(5, tried)[0].drills[0].slug, "situational-judgement");
  assert.equal(plan(5, { ...tried, "situational-judgement": [{ p: 80, t: at(1), l: "8 / 10" }] })[0].drills[0].slug, "shl-verbal");
});

test("doing today's drill ticks it off and doesn't change today's list", () => {
  const before = plan(5);
  const slug = before[0].drills[0].slug;
  const after = plan(5, { [slug]: [{ p: 50, t: at(0, 11), l: "6 / 12" }, { p: 75, t: at(0, 12), l: "9 / 12" }] });
  assert.deepEqual(names(after), names(before));
  assert.equal(after[0].drills[0].done, "9 / 12");
  assert.equal(after[1].drills.find((d) => d.done), undefined);
});

test("weak spots join the plan once there are some", () => {
  const runs = { "numerical-reasoning": [{ p: 40, t: at(1), l: "4 / 10", topics: { "Percentage change": [1, 5] } }] };
  assert.deepEqual(names(plan(5, runs))[1][0], WEAK.slug);
  assert.ok(!names(plan(5)).flat().includes(WEAK.slug));
});

test("weakTopics: the weakest lately first; got right for a while, a kind drops out", () => {
  const runs = {
    a: [
      { t: at(9), topics: { Ratios: [0, 12], Shares: [2, 4] } },
      { t: at(2), topics: { Ratios: [12, 12] } }, // the last dozen are all right
    ],
    b: [{ t: at(1), topics: { Margins: [0, 3], Rare: [0, 1] } }],
  };
  assert.deepEqual(weakTopics(runs), [
    { drill: "b", topic: "Margins", right: 0, of: 3 },
    { drill: "a", topic: "Shares", right: 2, of: 4 },
  ]);
  // Put right on the weak spots page: counted for the drill it came from.
  const better = { ...runs, "weak-spots": [{ t: at(0), topics: { "b/Margins": [12, 12], "a/Shares": [1, 1] } }] };
  assert.deepEqual(weakTopics(better).map((t) => t.topic), ["Shares"]);
  assert.deepEqual(weakTopics({}), []);
  assert.deepEqual(weakTopics({ a: "junk", b: [null, {}] }), []);
});

const load = async (slug) => (await import(`../site/public/practice/drills/${slug}.js`)).default;

test("the weak spots paper asks only the kinds you're weak at, and marks them right", async () => {
  const topics = [
    { drill: "numerical-reasoning", topic: "Percentage change", right: 0, of: 5 },
    { drill: "gone-drill", topic: "X", right: 0, of: 5 },
    { drill: "probability-hard", topic: "Conditional probability", right: 1, of: 5 },
    { drill: "watson-glaser", topic: "Inferences: Inferences", right: 1, of: 5 },
  ];
  for (let seed = 1; seed < 9; seed++) {
    const { kinds, questions } = await weakPaper(topics, load, rng(seed));
    assert.ok(kinds.length >= 2, JSON.stringify(kinds.map((k) => k.topic)));
    assert.ok(questions.length >= 10 && questions.length <= 12, String(questions.length));
    const wanted = new Set(topics.map((t) => `${t.drill}/${t.topic}`));
    for (const q of questions) {
      assert.ok(wanted.has(q.topic), q.topic);
      if (q.options) assert.ok(grade(q, q.answer).ok);
      const c = check(q);
      if (c) assert.ok(c.ok, `${q.stem}: marked ${q.answer}, worked out ${c.want}`);
    }
  }
});

test("every kind of plain question a drill reports can be asked again on its own", async () => {
  const missing = [];
  for (const { slug } of DRILLS) {
    const spec = await load(slug);
    const names = new Set();
    for (const f of spec.formats) {
      if (f.play) continue;
      const r = rng(5);
      const from = f.sections ? f.sections.flatMap((s) => s.build(r).map((q) => [`${s.short || s.name}: ${q.topic}`, q])) : (f.endless ? Array.from({ length: 20 }, (_, i) => f.next(r, i, [])) : f.build(r)).map((q) => [q.topic, q]);
      for (const [name, q] of from) if (q.topic && !q.render && !q.score && !q.items && (q.options ? typeof q.answer === "number" : q.answer != null)) names.add(name);
    }
    for (const n of names) if (!questionsOf(spec, n, 1, rng(3)).length) missing.push(`${slug}: ${n}`);
  }
  assert.deepEqual(missing, []);
});

test("drillsForTest: the test the notes name beats the firm's usual one; a coding test has no plan", async () => {
  const { drillsForTest } = await import("../site/app/src/lib/plan-drills.js");
  const built = { drills: [["shl-verify", "SHL", 36, 1], ["capp-style", "Capp", 30, 1], ["numerical-reasoning", "Num", 18, 0]], firms: { barclays: [2] }, providers: { SHL: [0, 2], Cappfinity: [1, 2], "Watson Glaser": [2] } };
  const firm = { slug: "barclays", name: "Barclays" };
  const get = (note, f = firm) => drillsForTest("X", note, { built, firm: f });
  assert.deepEqual([get("").by, get("").drills.map((d) => d.slug)], ["firm", ["numerical-reasoning"]]);
  assert.deepEqual([get("Cappfinity test, by 11:59pm").test, get("cappfinity").drills[0]], ["Cappfinity", { slug: "capp-style", name: "Capp", mins: 30, full: true }]);
  assert.equal(get("watson-glaser next week").test, "Watson Glaser");
  assert.equal(get("HackerRank test, by 5pm"), null);
  assert.deepEqual([get("", null).by, get("", null).drills.length], ["usual", 3]);
});
