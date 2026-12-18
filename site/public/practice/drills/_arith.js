// Arithmetic question makers shared by the speed drills (mental maths, the
// exam formats and the full assessments built from them).
import { fmt, frac, gcd, numberOptions } from "../engine.js";

/** One four-operation sum for the sprint: whole-number answers, no negatives. */
export function sprintSum(r) {
  const op = r.pick(["+", "−", "×", "÷"]);
  if (op === "+") {
    const a = r.int(2, 100), b = r.int(2, 100);
    return { stem: `${a} + ${b}`, answer: a + b, topic: "Addition" };
  }
  if (op === "−") {
    const a = r.int(2, 100), b = r.int(2, 100);
    const [x, y] = a >= b ? [a, b] : [b, a];
    return { stem: `${x} − ${y}`, answer: x - y, topic: "Subtraction" };
  }
  if (op === "×") {
    const a = r.int(2, 12), b = r.int(2, 100);
    return r.chance(0.5) ? { stem: `${a} × ${b}`, answer: a * b, topic: "Multiplication" } : { stem: `${b} × ${a}`, answer: a * b, topic: "Multiplication" };
  }
  const b = r.int(2, 12), q = r.int(2, 100);
  return { stem: `${b * q} ÷ ${b}`, answer: q, topic: "Division" };
}

const FRACTIONS = [];
for (const d of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 25]) for (let n = 1; n < d; n++) if (gcd(n, d) === 1) FRACTIONS.push([n, d]);
export { FRACTIONS };

/** A decimal written to as many places as it needs (up to 4), with a bar-free "…" for recurring ones. */
export function decimal(n, d) {
  const v = n / d;
  const s = +v.toFixed(4);
  return Math.abs(v - s) > 1e-9 ? `${v.toFixed(3)}…` : String(s);
}

/**
 * One exam-style arithmetic question, in the kinds trading papers use.
 * Returns { stem, answer, traps, dp, show, topic }; the caller makes it
 * multiple choice (numberOptions) or typed.
 */
export function examSum(r, kinds) {
  const kind = r.pick(kinds);
  switch (kind) {
    case "product": {
      const a = r.int(13, 99), b = r.int(13, 99);
      const p = a * b;
      return { stem: `${a} × ${b}`, answer: p, traps: [p + 10, p - 10, p + a, p - b, p + 100], topic: "Two-digit products" };
    }
    case "bigproduct": {
      const a = r.int(102, 989), b = r.int(3, 19);
      const p = a * b;
      return { stem: `${a} × ${b}`, answer: p, traps: [p + 10, p - 10, p + b, p - a, p + 100], topic: "Three-digit products" };
    }
    case "decimal": {
      const a = r.int(2, 95) / (r.chance(0.5) ? 10 : 100), b = r.int(2, 95) / 10;
      const p = +(a * b).toFixed(4);
      const dp = Math.min(4, decimals(a) + decimals(b));
      return { stem: `${fmt(a)} × ${fmt(b)}`, answer: p, traps: [p * 10, p / 10, p + 0.1, p - 0.01], dp, topic: "Decimals" };
    }
    case "divide": {
      const b = r.int(3, 19), q = r.int(12, 140) / (r.chance(0.4) ? 10 : 1);
      const a = +(b * q).toFixed(2);
      return { stem: `${fmt(a)} ÷ ${b}`, answer: q, traps: [q * 10, q / 10, q + 1, q - 1], dp: decimals(q), topic: "Division" };
    }
    case "fraction": {
      const [n, d] = r.pick(FRACTIONS.filter(([, d]) => d <= 16));
      const v = +(n / d).toFixed(4);
      const near = FRACTIONS.filter(([a, b]) => b <= 16 && Math.abs(a / b - n / d) < 0.12 && a / b !== n / d).map(([a, b]) => +(a / b).toFixed(4));
      return { stem: `${n}/${d} as a decimal`, answer: v, traps: r.shuffle(near), dp: 4, show: (x) => String(+x.toFixed(4)), topic: "Fractions" };
    }
    case "percent": {
      const p = r.pick([2.5, 7.5, 12.5, 15, 17.5, 22.5, 35, 45, 65, 85, 3, 7, 13]);
      const base = r.int(4, 96) * r.pick([10, 20, 40]);
      const v = +((p * base) / 100).toFixed(2);
      return { stem: `${fmt(p)}% of ${fmt(base)}`, answer: v, traps: [v * 10, v / 10, v + base / 100, v - base / 100], dp: decimals(v), topic: "Percentages" };
    }
    case "pctchange": {
      const a = r.int(4, 60) * 5;
      const pct = r.pick([-40, -35, -25, -20, -15, -12, -8, -5, 4, 5, 8, 12, 15, 20, 25, 30, 35, 45, 60, 75]);
      const b = (a * (100 + pct)) / 100;
      if (b !== Math.round(b)) return examSum(r, kinds);
      const back = +((100 * (a - b)) / b).toFixed(1);
      return { stem: `From ${fmt(a)} to ${fmt(b)}: the change in %`, answer: pct, traps: [-pct, back, pct + 5, pct - 5], show: (x) => `${x > 0 ? "+" : ""}${fmt(x, 1).replace(/\.0$/, "")}%`, dp: 1, topic: "Percentage change" };
    }
    case "missing": {
      const a = r.int(12, 49), b = r.int(12, 49);
      return { stem: `${a} × ? = ${fmt(a * b)}`, answer: b, traps: [b + 1, b - 1, b + 10, b - 2], topic: "Missing numbers" };
    }
    case "negative": {
      const a = r.int(10, 60), b = r.int(4, 12), c = r.int(6, 12);
      const v = a - b * c;
      return { stem: `${a} − ${b} × ${c}`, answer: v, traps: [(a - b) * c, -v, v + b, v - c], topic: "Order and negatives" };
    }
    case "square": {
      const a = r.int(13, 35);
      return { stem: `${a}²`, answer: a * a, traps: [a * a + a, a * a - a, a * a + 10, a * 2 * 10], topic: "Squares" };
    }
    default:
      throw new Error(kind);
  }
}

function decimals(x) {
  const s = String(+x.toFixed(6));
  return s.includes(".") ? s.split(".")[1].length : 0;
}

/** examSum as a five-option question. */
export function examChoice(r, kinds) {
  const q = examSum(r, kinds);
  const { options, answer } = numberOptions(r, q.answer, { traps: q.traps, dp: q.dp || 0, show: q.show });
  return { stem: q.stem, options, answer, topic: q.topic, optionsClass: "is-row" };
}

/** examSum as a typed question (exact). */
export function examTyped(r, kinds) {
  const q = examSum(r, kinds);
  return { stem: q.stem, answer: q.answer, tol: 1e-6, topic: q.topic };
}

export { frac };
