import { h } from "../engine.js";
import { inkName, shapeEl, toneName } from "./_shapes.js";

// Shapes go through operators, and each operator always does the same
// thing: swap the fill, swap the colour, turn into the next shape, or turn
// into one particular shape. Work out what each does from the examples,
// then fill the gap. Every puzzle is checked so the examples leave only one
// answer.

const SHAPES = ["circle", "square", "triangle", "star"];
const SYMS = ["α", "β", "γ"];
const POOL = [
  { id: "fill", f: (t) => ({ ...t, solid: !t.solid }), text: "swaps filled and hollow" },
  { id: "tone", f: (t) => ({ ...t, tone: t.tone === "ink" ? "accent" : "ink" }), text: `swaps ${inkName()} and blue` },
  { id: "next", f: (t) => ({ ...t, shape: SHAPES[(SHAPES.indexOf(t.shape) + 1) % 4] }), text: "turns each shape into the next (circle, square, triangle, star, circle)" },
  ...SHAPES.map((s) => ({ id: `set-${s}`, f: (t) => ({ ...t, shape: s }), text: `turns anything into a ${s}` })),
];
const key = (t) => `${t.shape}${t.solid ? 1 : 0}${t.tone}`;
const ALL = SHAPES.flatMap((shape) => [true, false].flatMap((solid) => ["ink", "accent"].map((tone) => ({ shape, solid, tone }))));
const run = (t, chain, ops) => chain.reduce((x, k) => ops[k].f(x), t);

function token(t, label) {
  return h("svg", { viewBox: "0 0 40 40", class: "op-token", role: "img", "aria-label": label || `${t.solid ? "filled" : "hollow"} ${toneName(t.tone)} ${t.shape}` }, shapeEl(t.shape, 20, 20, 14, { solid: t.solid, tone: t.tone }));
}
const opBox = (k) => h("span", { class: "op-box", "aria-label": `operator ${SYMS[k]}` }, SYMS[k]);
const gap = () => h("span", { class: "op-gap", "aria-label": "missing" }, "?");
const arrow = () => h("span", { class: "op-arrow", "aria-hidden": "true" }, "→");

function row(input, chain, output, hide) {
  const parts = [hide === "in" ? gap() : token(input)];
  chain.forEach((k, i) => parts.push(arrow(), hide === `op${i}` ? gap() : opBox(k)));
  parts.push(arrow(), hide === "out" ? gap() : token(output));
  return h("div", { class: "op-row" }, parts);
}

function puzzle(r, level) {
  for (let tries = 0; ; tries++) {
    const ops = r.shuffle(POOL).slice(0, 3);
    const clues = r.shuffle([[0, 1], [1, 2], [0, 2], [0], [1], [2]]).slice(0, level ? 3 : 4).map((chain) => {
      const input = r.pick(ALL);
      return { input, chain, output: run(input, chain, ops) };
    });
    const ask = tries > 300 ? "out" : r.pick(level ? ["out", "in", "op"] : ["out", "out", "op"]);
    const chain = r.shuffle([0, 1, 2]).slice(0, level ? 3 : 2);
    const input = r.pick(ALL), output = run(input, chain, ops);
    // Every set of three operators the clues allow.
    const fits = [];
    for (const a of POOL) for (const b of POOL) for (const c of POOL) {
      if (a === b || b === c || a === c) continue;
      const cand = [a, b, c];
      if (clues.every((cl) => key(run(cl.input, cl.chain, cand)) === key(cl.output))) fits.push(cand);
    }
    if (!fits.length) continue;
    let q;
    if (ask === "out") {
      const outs = new Set(fits.map((cand) => key(run(input, chain, cand))));
      if (outs.size !== 1) continue;
      const wrong = r.shuffle(ALL.filter((t) => key(t) !== key(output))).slice(0, 3);
      const options = r.shuffle([output, ...wrong]);
      q = { hide: "out", options: options.map((t) => () => token(t)), answer: options.indexOf(output), ex: `It comes out as a ${token(output).getAttribute("aria-label")}.` };
    } else if (ask === "in") {
      const ins = ALL.filter((t) => fits.every((cand) => key(run(t, chain, cand)) === key(output)));
      if (ins.length !== 1 || !fits.every((cand) => ALL.filter((t) => key(run(t, chain, cand)) === key(output)).length === 1)) continue;
      const wrong = r.shuffle(ALL.filter((t) => key(t) !== key(input))).slice(0, 3);
      const options = r.shuffle([input, ...wrong]);
      q = { hide: "in", options: options.map((t) => () => token(t)), answer: options.indexOf(input), ex: `Only a ${token(input).getAttribute("aria-label")} comes out that way.` };
    } else {
      const at = r.int(0, chain.length - 1);
      // The right one works however the examples are read, and no other works under any reading.
      const gives = (k) => (cand) => key(run(input, chain.map((x, i) => (i === at ? k : x)), cand)) === key(output);
      if (![0, 1, 2].every((k) => (k === chain[at] ? fits.every(gives(k)) : !fits.some(gives(k))))) continue;
      q = { hide: `op${at}`, options: [0, 1, 2].map((k) => SYMS[k]), answer: chain[at], ex: `Only ${SYMS[chain[at]]} gives that result.` };
    }
    const unique = fits.length === 1;
    return {
      context: () => h("div", { class: "op-board" }, h("p", { class: "exhibit-title" }, "Examples"), clues.map((c) => row(c.input, c.chain, c.output)), h("p", { class: "exhibit-title" }, "Puzzle"), row(input, chain, output, q.hide)),
      stem: q.hide === "out" ? "What comes out?" : q.hide === "in" ? "What went in?" : "Which operator is missing?",
      options: q.options,
      answer: q.answer,
      optionsClass: q.hide.startsWith("op") ? "is-row" : "is-tiles",
      topic: level ? "Three operators" : "Two operators",
      explain: `${q.ex} ${unique ? ops.map((o, k) => `${SYMS[k]} ${o.text}`).join("; ") + "." : "The examples don’t pin down every operator, but every reading of them gives this answer."}`,
    };
  }
}

export default {
  id: "operators",
  name: "Operators",
  kind: "paper",
  before: "Each operator does one thing to a shape, the same thing every time. Work it out from the examples.",
  formats: [{ id: "standard", label: "The standard form", facts: ["12 puzzles", "9:00", "four options"], blurb: "Six with two operators in a chain, then six with three.", time: 540, build: (r) => Array.from({ length: 12 }, (_, i) => puzzle(r, i < 6 ? 0 : 1)) }],
};
