import { fmt, h } from "../engine.js";
import { intervalQuestion, intervalResult } from "./_interval.js";

// Chances, expected values, sums too long to finish exactly, dots to count
// by eye and a grid of numbers to average. 30 seconds each, no calculator.

const KINDS = {
  chance(r) {
    const n = r.int(3, 8);
    const [stem, v] = r.pick([
      [`The chance of at least one six in ${n} rolls of a fair die, in %`, 100 * (1 - (5 / 6) ** n)],
      [`The chance of at least one head in ${n} tosses of a fair coin, in %`, 100 * (1 - 0.5 ** n)],
      [`The chance that ${Math.min(n, 6)} fair dice all show different faces, in %`, (100 * [6, 5, 4, 3, 2, 1].slice(0, Math.min(n, 6)).reduce((a, b) => a * b, 1)) / 6 ** Math.min(n, 6)],
      [`The chance that two cards drawn from a deck are the same suit, in %`, (100 * 12) / 51],
    ]);
    return { stem, answer: v, unit: "%", explain: `${fmt(v, 2)}%.`, topic: "Chances" };
  },
  expect(r) {
    const k = r.int(2, 5);
    const maxDice = (k) => {
      let e = 0;
      for (let m = 1; m <= 6; m++) e += m * ((m / 6) ** k - ((m - 1) / 6) ** k);
      return e;
    };
    const [stem, v, why] = r.pick([
      ["Expected rolls of a die until every face has appeared", 14.7, "6(1 + 1/2 + … + 1/6) = 14.7."],
      [`Expected value of the highest of ${k} dice`, maxDice(k), "Σ m × (P(max ≤ m) − P(max ≤ m − 1))."],
      ["Expected coin tosses until three heads in a row", 14, "2³⁺¹ − 2 = 14."],
      ["Expected coin tosses until two heads in a row", 6, "2³ − 2 = 6."],
      [`Expected number of distinct faces in ${k + 3} rolls of a die`, 6 * (1 - (5 / 6) ** (k + 3)), "Each face appears with chance 1 − (5/6)ⁿ; add over six faces."],
    ]);
    return { stem, answer: v, explain: `${fmt(v, 3)}. ${why}`, topic: "Expected values" };
  },
  arithmetic(r) {
    const a = r.int(110, 990) / 10, b = r.int(110, 990) / 10, c = r.int(11, 49) / 10;
    const v = a * b * c;
    return { stem: `${fmt(a)} × ${fmt(b)} × ${fmt(c)}`, answer: v, explain: `${fmt(v, 2)}.`, topic: "Long arithmetic" };
  },
  dots(r) {
    const n = r.int(40, 160);
    const svg = h("svg", { viewBox: "0 0 300 180", class: "dots", role: "img", "aria-label": "A scatter of dots" });
    for (let k = 0; k < n; k++) svg.append(h("circle", { cx: (8 + r() * 284).toFixed(1), cy: (8 + r() * 164).toFixed(1), r: 3.2, class: "dot" }));
    return { stem: () => h("div", {}, h("p", {}, "How many dots?"), svg), stemText: "How many dots?", answer: n, explain: `There were ${n}.`, topic: "Counting by eye" };
  },
  grid(r) {
    const nums = Array.from({ length: 48 }, () => r.int(10, 99));
    const v = nums.reduce((a, b) => a + b, 0) / 48;
    const g = h("div", { class: "num-grid", role: "img", "aria-label": "48 numbers" }, nums.map((x) => h("span", {}, String(x))));
    return { stem: () => h("div", {}, h("p", {}, "The average of these 48 numbers?"), g), stemText: "The average of 48 numbers", answer: v, explain: `${fmt(v, 2)}.`, topic: "Averages by eye" };
  },
};

function paper(r) {
  const plan = r.shuffle(["chance", "chance", "chance", "chance", "expect", "expect", "expect", "expect", "arithmetic", "arithmetic", "arithmetic", "arithmetic", "dots", "dots", "dots", "grid", "grid", "grid"]);
  return plan.map((k) => intervalQuestion(KINDS[k](r), 100));
}

export default {
  id: "intervals",
  name: "Intervals",
  kind: "paper",
  before: "Type a low and a high. A range that holds the answer scores low ÷ high out of 100; a miss scores nothing.",
  formats: [{ id: "standard", label: "The standard form", facts: ["18 questions", "0:30 each", "no calculator", "no going back"], perQuestion: 30, build: paper, result: intervalResult }],
};
