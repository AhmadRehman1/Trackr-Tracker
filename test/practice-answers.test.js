// The practice drills' answer keys. A drill that marks a right answer wrong
// teaches the wrong thing, so every kind of question is worked out again
// here, from what's on the screen (helpers/practice-check.js), over many
// random papers, and the marked answer has to agree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { all, byClass, useTinyDom } from "./helpers/tiny-dom.js";
import { check, stemOf } from "./helpers/practice-check.js";
import { bestOf, grade, loadAll, numberOptions, parseIn, parseNum, rng } from "../site/public/practice/engine.js";

useTinyDom();
const DIR = new URL("../site/public/practice/drills/", import.meta.url);
const drill = async (name) => (await import(new URL(`${name}.js`, DIR))).default;
const files = readdirSync(DIR).filter((f) => !f.startsWith("_")).map((f) => f.slice(0, -3));

const PAPERS = 12;
const MORE = { "case-exhibits": 80, "data-statements": 25 }; // rare slips in short papers
/** Every question a format asks, over a few papers. */
function* questions(spec, papers = PAPERS) {
  for (const f of spec.formats) {
    if (f.play) continue;
    for (let s = 1; s <= papers; s++) {
      const r = rng(s * 7919);
      const right = (i) => Array.from({ length: i }, (_, k) => ({ ok: k % 5 !== 4 })); // the level some drills go by
      if (f.sections) yield* f.sections.flatMap((x) => x.build(r));
      else if (f.endless) for (let i = 0; i < 30; i++) yield f.next(r, i, right(i));
      else yield* f.build(r);
    }
  }
}

// Written questions, whose keys come from reading, not sums. Each was read
// against its passage or source when it was added; here they only have to
// keep one answer, whatever order the options are in.
const READ_BY_HAND = new Set(["capp-style", "ey-style", "fermi", "maven-style", "shl-verbal", "sig-style-macro", "sig-style-research", "situational-judgement", "verbal-statements", "watson-glaser", "wonderlic"]);

for (const name of files) {
  const spec = await drill(name);
  if (spec.formats.every((f) => f.play)) continue;
  test(`${name}: every marked answer is right`, () => {
    const wrong = [], unknown = new Set(), keys = new Map();
    let n = 0;
    for (const q of questions(spec, MORE[name])) {
      n++;
      const stem = stemOf(q);
      const c = check(q);
      if (c && !c.ok) wrong.push(`${stem.slice(0, 140)} | marked ${q.options ? `${q.options[q.answer]} of ${q.options.join(" / ")}` : q.answer} | should be ${c.want}`);
      if (!c) {
        unknown.add(stem.slice(0, 80));
        const key = JSON.stringify([q.context?.().textContent, stem, q.options?.map(String).sort()]);
        const mark = q.options ? q.options[q.answer] : JSON.stringify(q.answer ?? q.best ?? null);
        assert.equal(keys.get(key) ?? mark, mark, `two different answers to "${stem.slice(0, 80)}"`);
        keys.set(key, mark);
      }
      if (q.options?.every((o) => typeof o === "string")) assert.equal(new Set(q.options).size, q.options.length, `the same option twice: ${stem.slice(0, 80)} ${q.options.join(" / ")}`);
      const words = [stem, q.explain, q.rightText, ...(q.options || []).filter((o) => typeof o === "string")].join(" ~ ");
      assert.doesNotMatch(words, /NaN|undefined|Infinity|\[object|\d\.\d{7}/, stem.slice(0, 80));
      if (/ chance (their|of|both|at|you|they|two)/.test(stem) && !/%/.test(words)) for (const o of q.options || []) assert.ok(!(+o >= 1), `a chance of ${o} is no option: ${stem.slice(0, 80)}`);
    }
    assert.ok(n > 0);
    assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${n} answers are wrong`);
    if (!READ_BY_HAND.has(name)) assert.deepEqual([...unknown], [], "questions this test can't work out: add them to helpers/practice-check.js");
  });
}

test("the answer a review shows would itself be marked right", async () => {
  for (const name of files) {
    const spec = await drill(name);
    for (const q of questions(spec, 3)) {
      if (q.options || q.kind || !q.rightText) continue;
      const shown = q.rightText.split(" (")[0]; // "3/8 (0.375)"
      assert.ok(grade(q, shown).ok, `${name}: ${stemOf(q).slice(0, 90)} shows ${q.rightText} but marks "${shown}" wrong`);
    }
  }
});

test("a statement of cause is only offered when the thing itself happened", async () => {
  // It was marked "Cannot say" even when the income had fallen, which makes it false.
  const seen = [...questions(await drill("data-statements"), 40)].filter((q) => /because of new customers/.test(q.stem));
  assert.ok(seen.length > 10);
  for (const q of seen) assert.equal(check(q).ok, true, q.stem);
});

test("dice and card markets: no hair's-breadth quotes, and the clock earns nothing", async () => {
  const { quote, quoteGame } = await import(new URL("dice-markets.js", DIR));
  const r = rng(5);
  for (let i = 0; i < 4000; i++) {
    const fair = r.chance(0.5) ? r.int(6, 60) / 2 : r() * 40 + 10;
    const q = quote(r, fair, [0.5, 1, 2, 3]);
    const edge = { buy: fair - q.ask, sell: q.bid - fair, pass: 1 }[q.right];
    assert.ok(edge >= 0.2, `${q.right} at ${q.bid}/${q.ask} against ${fair} makes ${edge}`);
    if (q.right === "pass") assert.ok(q.bid <= fair + 1e-9 && q.ask >= fair - 1e-9);
  }
  // Every round's right answer is to pass, and nobody answers.
  let out = null, tick = null;
  const now = performance.now;
  let ms = 0;
  performance.now = () => ms;
  try {
    const stage = document.createElement("div");
    const ctx = { r: Object.assign(() => 0.5, { pick: (a) => a[a.length >> 1], int: (a) => a, chance: () => false, shuffle: (a) => a }), stage, keys() {}, cancel() {}, every: (_, f) => (tick = f), after: (_, f) => f(), done: (x) => (out = x) };
    quoteGame(ctx, { rounds: 3, secs: 5, width: [2], deal: () => ({ show: document.createElement("p"), aria: "", fair: 10, why: "" }) });
    for (let i = 0; i < 5 && !out; i++) (ms += 6000), tick();
  } finally {
    performance.now = now;
  }
  assert.equal(out.score, 0);
  assert.ok(out.review.every((x) => x.right === "pass" && x.skipped));
});

test("number order: a second click in the pause after a round doesn't count", async () => {
  const later = [];
  let out = null;
  const stage = document.createElement("div");
  (await drill("chimp-test")).formats[0].play({ r: rng(3), stage, after: (_, f) => later.push(f), done: (x) => (out = x) });
  const numbers = () => all(stage, (n) => n.classList.contains("chimp-num")).sort((a, b) => a.textContent - b.textContent);
  numbers()[2].click();
  numbers()[3].click();
  numbers()[1].click();
  assert.equal(out, null, "three clicks on one board are one strike, not the end");
  assert.equal(later.length, 1, "one new board");
  later[0]();
  assert.match(byClass(stage, "game-hud")[0].textContent, /Strikes 1 of 3/);
});

test("the two colours have names people can see", async () => {
  const { inkName, toneName } = await import(new URL("_shapes.js", DIR));
  assert.equal(inkName(), "black");
  const was = globalThis.matchMedia;
  globalThis.matchMedia = (q) => ({ matches: /dark/.test(q) });
  try {
    assert.equal(toneName("ink"), "white");
    assert.equal(toneName("accent"), "blue");
  } finally {
    globalThis.matchMedia = was;
  }
});

test("what people type is read as they meant it", () => {
  const cases = { "1,234": 1234, "−7": -7, "3/8": 0.375, "£40": 40, "12.5%": 12.5, "68m": 68e6, "2.5bn": 2.5e9, "68 million": 68e6, "18 years": 18, "5570km": 5570, "299,792 km/s": 299792 };
  for (const [text, want] of Object.entries(cases)) assert.equal(parseNum(text), want, text);
  for (const text of ["", "abc", "1.2.3", "3/", null]) assert.ok(isNaN(parseNum(text)), String(text));
  assert.equal(parseIn("68m", "million"), 68);
  assert.equal(parseIn("68.3", "million"), 68.3);
  assert.equal(parseIn("0.0683bn", "million"), 68.3);
  assert.equal(parseIn("9.46 trillion", "trillion km"), 9.46);
  assert.equal(parseIn("£120m", "£m"), 120);
  assert.equal(parseIn("330m", "m"), 330);
  assert.equal(parseIn("40k", ""), 40000);
});

test("options stay inside the limits they're given", () => {
  for (let s = 1; s < 300; s++) {
    const { options } = numberOptions(rng(s), 0.9, { traps: [1.4, -0.2], dp: 2, min: 0, max: 0.999 });
    assert.equal(options.length, 5);
    for (const o of options) assert.ok(+o >= 0 && +o < 1, o);
  }
});

test("a game stopped early is never a score, let alone the best", () => {
  let kept = null;
  globalThis.localStorage = { setItem: (_, v) => (kept = JSON.parse(v)), getItem: () => JSON.stringify({ "reaction-time": [{ s: -310, l: "310ms", t: 1 }, { s: 0, l: "Stopped", t: 2 }], odd: null }) };
  try {
    const all = loadAll();
    assert.deepEqual(all["reaction-time"].map((x) => x.l), ["310ms"]);
    assert.deepEqual(all.odd, []);
    assert.equal(kept["reaction-time"].length, 1, "and it's gone from the store the tracker reads");
  } finally {
    delete globalThis.localStorage;
  }
  // Two formats with different totals compare by percentage, as in the tracker.
  assert.equal(bestOf([{ s: 28, p: 56 }, { s: 9, p: 90 }]).s, 9);
  assert.equal(bestOf([{ s: -400 }, { s: -310 }]).s, -310);
});
