import { h } from "../engine.js";
import { SHAPES, glyph } from "./_shapes.js";

// A row of four symbols goes in, and an operator, a four-digit code,
// rearranges it: the code 3142 puts the 3rd symbol first, then the 1st,
// the 4th and the 2nd. Levels 1–3: one operator. 4–6: two in a row, the
// first given. 7–9: two in a row, the second given, so the first is
// worked backwards.

const apply = (code, row) => code.map((k) => row[k]);
const show = (code) => code.map((k) => k + 1).join("");

function perms() {
  const out = [];
  const go = (rest, acc) => (rest.length ? rest.forEach((x, i) => go([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x])) : out.push(acc));
  go([0, 1, 2, 3], []);
  return out.filter((p) => p.some((x, i) => x !== i));
}
const PERMS = perms();

function row(symbols, label) {
  return h("div", { class: "sym-row", role: "img", "aria-label": label }, symbols.map((s) => glyph(s, { solid: true, tone: SHAPES.indexOf(s) % 2 ? "accent" : "ink" }, 44)));
}

function question(r, level) {
  const syms = r.shuffle(SHAPES).slice(0, 4);
  const answer = r.pick(PERMS);
  const near = (p) => {
    // Distractors that agree with the answer in some places at higher levels.
    const q = [...p];
    const [a, b] = r.shuffle([0, 1, 2, 3]).slice(0, 2);
    [q[a], q[b]] = [q[b], q[a]];
    return q;
  };
  let stem, explain;
  const inRow = syms;
  if (level <= 3) {
    const out = apply(answer, inRow);
    stem = h("div", { class: "switch" }, row(inRow, "Input"), h("p", { class: "switch-op" }, "?"), row(out, "Output"));
    explain = `The output’s first symbol is the input’s ${ord(answer[0])}, the second the ${ord(answer[1])}, and so on: ${show(answer)}.`;
  } else {
    const other = r.pick(PERMS);
    if (level <= 6) {
      const mid = apply(other, inRow);
      const out = apply(answer, mid);
      stem = h("div", { class: "switch" }, row(inRow, "Input"), h("p", { class: "switch-op" }, show(other)), h("p", { class: "switch-op" }, "?"), row(out, "Output"));
      explain = `After ${show(other)} the row is in a new order; ${show(answer)} turns that into the output.`;
    } else {
      const mid = apply(answer, inRow);
      const out = apply(other, mid);
      stem = h("div", { class: "switch" }, row(inRow, "Input"), h("p", { class: "switch-op" }, "?"), h("p", { class: "switch-op" }, show(other)), row(out, "Output"));
      explain = `Undo ${show(other)} from the output to find the middle row, then match it to the input: ${show(answer)}.`;
    }
  }
  const opts = new Set([show(answer)]);
  let guard = 0;
  while (opts.size < 4 && guard++ < 100) opts.add(show(level % 3 === 0 || level > 3 ? near(answer) : r.pick(PERMS)));
  while (opts.size < 4) opts.add(show(r.pick(PERMS)));
  const options = r.shuffle([...opts]);
  return { stem: () => stem, stemText: "Which operator?", options, answer: options.indexOf(show(answer)), optionsClass: "is-row is-code", topic: level <= 3 ? "One operator" : level <= 6 ? "Two operators, forwards" : "Two operators, backwards", explain, autoAdvance: true };
}

const ord = (k) => ["first", "second", "third", "fourth"][k];

export default {
  id: "switch",
  name: "Switch",
  kind: "paper",
  before: "Read a code as positions: 3142 means the output starts with the input’s 3rd symbol, then its 1st, 4th and 2nd.",
  formats: [
    {
      id: "standard",
      label: "Six minutes",
      facts: ["6:00", "four codes", "+1 right, −1 wrong", "9 levels"],
      blurb: "Right answers move you up a level and wrong ones down. Every level scores the same point.",
      endless: true,
      time: 360,
      skip: false,
      autoAdvance: true,
      liveScore: true,
      marking: { right: 1, wrong: -1 },
      unit: "points",
      next(r, n, answers) {
        let level = 1;
        for (const a of answers) if (a) level = Math.max(1, Math.min(9, level + (a.ok ? 1 : -1)));
        return question(r, level);
      },
    },
  ],
};
