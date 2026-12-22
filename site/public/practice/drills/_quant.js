// Quant questions with one exact answer, typed in: the kind trading and
// research firms set in their first tests. Each maker returns
// { stem, value, explain, topic, show? }. `typed` turns one into a typed
// question that accepts a fraction or a decimal to three significant
// places; `choice` into five options from the slips people make.
import { fmt, numberOptions, parseNum } from "../engine.js";
import { asFrac, C } from "./probability.js";

const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));

export const Q = {
  maxTwoDice: () => ({ stem: "Two fair dice are rolled. What is the expected value of the larger one?", value: 161 / 36, traps: [3.5, 4, 4.5, 91 / 36], explain: "P(max = k) = (2k − 1)/36, so E = Σ k(2k − 1)/36 = 161/36 ≈ 4.47.", topic: "Expected value" }),
  minTwoDice: () => ({ stem: "Two fair dice are rolled. What is the expected value of the smaller one?", value: 91 / 36, traps: [3.5, 2.5, 3, 161 / 36], explain: "The larger averages 161/36 and the two add to 7 on average, so the smaller is 7 − 161/36 = 91/36 ≈ 2.53.", topic: "Expected value" }),
  reroll(r) {
    const k = r.pick([1, 2]);
    const v = k === 1 ? 4.25 : 14 / 3;
    return { stem: `You roll a fair die and are paid its face in pounds. After seeing it you may roll again ${k === 1 ? "once" : "up to twice more"}, but you must take the last roll. What is the game worth, played well?`, value: v, traps: [3.5, k === 1 ? 4.5 : 4.25, 5, k === 1 ? 4 : 4.5], explain: k === 1 ? "Keep 4, 5 or 6 (average 5, half the time), otherwise re-roll for 3.5: ½ × 5 + ½ × 3.5 = 4.25." : "With one re-roll left the game is worth 4.25, so keep 5 or 6 on the first roll: ⅓ × 5.5 + ⅔ × 4.25 = 14/3 ≈ 4.67.", topic: "Expected value" };
  },
  sumDice(r) {
    const n = r.int(3, 12);
    return { stem: `What is the expected total of ${n} fair dice?`, value: 3.5 * n, traps: [3 * n, 4 * n, 6 * n], explain: `${n} × 3.5 = ${fmt(3.5 * n, 1)}.`, topic: "Expected value" };
  },
  waitFace(r) {
    const k = r.int(2, 5);
    return { stem: `How many rolls of a fair die do you expect to make until you roll ${k} or more?`, value: 6 / (7 - k), traps: [(7 - k) / 6, 6 / (6 - k), k, 3.5], explain: `Each roll succeeds with chance ${7 - k}/6, so the wait averages 6/${7 - k}.`, topic: "Expected value" };
  },
  coinRun: () => ({ stem: "How many tosses of a fair coin do you expect until you see two heads in a row?", value: 6, traps: [4, 3, 8], explain: "From states (none, one head): E₀ = 1 + ½E₁ + ½E₀ and E₁ = 1 + ½·0 + ½E₀ give E₀ = 6.", topic: "Expected value" }),
  choose(r) {
    const n = r.int(6, 12), k = r.int(2, Math.min(5, n - 2));
    return { stem: `In how many ways can a team of ${k} be chosen from ${n} people?`, value: C(n, k), traps: [fact(n) / fact(n - k), n * k, C(n, k - 1)], explain: `C(${n}, ${k}) = ${n}! ÷ (${k}! × ${n - k}!) = ${C(n, k)}.`, topic: "Counting" };
  },
  anagram(r) {
    const [w, reps] = r.pick([["LETTER", [2, 2]], ["BANANA", [3, 2]], ["APPLE", [2]], ["COFFEE", [2, 2]], ["MARKET", []], ["BALLOON", [2, 2]], ["SUCCESS", [3, 2]], ["RIVER", [2]]]);
    const v = fact(w.length) / reps.reduce((p, x) => p * fact(x), 1);
    return { stem: `How many different arrangements are there of the letters of ${w}?`, value: v, traps: [fact(w.length), v / 2, v * 2], explain: `${w.length}! ${reps.length ? `÷ ${reps.map((x) => `${x}!`).join(" × ")} for the repeated letters ` : ""}= ${fmt(v)}.`, topic: "Counting" };
  },
  boys: () => ({ stem: "A family has two children, and at least one is a girl. What is the chance both are girls?", value: 1 / 3, traps: [1 / 2, 1 / 4, 2 / 3], explain: "Of GG, GB, BG (BB is ruled out), one has two girls: 1/3.", topic: "Conditional probability" }),
  exactHeads(r) {
    const n = r.int(4, 8), k = r.int(1, n - 1);
    return { stem: `A fair coin is tossed ${n} times. What is the chance of exactly ${k} heads?`, value: C(n, k) / 2 ** n, traps: [k / n, 1 / 2 ** n, C(n, k) / 2 ** (n - 1)], explain: `C(${n}, ${k}) ÷ 2^${n} = ${C(n, k)}/${2 ** n}.`, topic: "Probability" };
  },
  sameSuit: () => ({ stem: "Two cards are drawn from a shuffled deck. What is the chance they are the same suit?", value: 12 / 51, traps: [1 / 4, 13 / 52, 1 / 16], explain: "Whatever the first card, 12 of the 51 left share its suit: 12/51 = 4/17.", topic: "Probability" }),
  bayes(r) {
    const prev = r.pick([1, 2, 4, 5, 10]), sens = r.pick([80, 90, 100]), fp = r.pick([5, 10, 20]);
    const v = (prev * sens) / (prev * sens + (100 - prev) * fp);
    return { stem: `${prev}% of parts are faulty. A check flags ${sens}% of faulty parts and ${fp}% of good ones. A part is flagged. What is the chance it is faulty?`, value: v, traps: [sens / 100, prev / 100, 1 - fp / 100], explain: `${prev} × ${sens}% ÷ (${prev} × ${sens}% + ${100 - prev} × ${fp}%) = ${asFrac(v)}.`, topic: "Conditional probability" };
  },
  tStat(r) {
    const n = r.pick([16, 25, 36, 49, 64, 100]), s = r.pick([2, 4, 5, 6, 8, 10, 12]);
    const se = s / Math.sqrt(n), t = r.pick([1.5, 2, 2.5, 3, -2, -1.5]);
    const mu = r.int(10, 60), mean = +(mu + t * se).toFixed(3);
    return { stem: `A sample of ${n} has mean ${fmt(mean, 3)} and standard deviation ${s}. What is the t-statistic for testing that the true mean is ${mu}?`, value: t, dec: true, traps: [(mean - mu) / s, ((mean - mu) * n) / s, (mean - mu) / (s / n)], explain: `Standard error ${s} ÷ √${n} = ${fmt(se, 3)}. t = (${fmt(mean, 3)} − ${mu}) ÷ ${fmt(se, 3)} = ${fmt((mean - mu) / se, 2)}.`, topic: "Statistics" };
  },
  varSum(r) {
    const a = r.int(1, 4), b = r.int(1, 4), vx = r.int(1, 9), vy = r.int(1, 9), sign = r.pick(["+", "−"]);
    const v = a * a * vx + b * b * vy;
    return { stem: `X and Y are independent with variances ${vx} and ${vy}. What is the variance of ${a === 1 ? "" : a}X ${sign} ${b === 1 ? "" : b}Y?`, value: v, traps: [a * vx + b * vy, sign === "+" ? a * a * vx - b * b * vy : a * vx - b * vy, (a + b) ** 2 * (vx + vy)], explain: `Variances add for independent variables, whatever the sign, and scale by the square: ${a}² × ${vx} + ${b}² × ${vy} = ${v}.`, topic: "Statistics" };
  },
  slope(r) {
    const vx = r.pick([4, 5, 8, 10, 16, 25]), cov = r.pick([2, 3, 4, 6, 10, 12, -4, -6]);
    return { stem: `X has variance ${vx}, and the covariance of X and Y is ${fmt(cov)}. What is the slope when Y is regressed on X?`, value: cov / vx, dec: true, traps: [vx / cov, cov / Math.sqrt(vx), cov * vx], explain: `Slope = cov(X, Y) ÷ var(X) = ${fmt(cov)}/${vx} = ${fmt(cov / vx)}.`, topic: "Statistics" };
  },
  upDown(r) {
    const p = r.pick([10, 20, 25, 30, 40, 50]);
    const v = (1 + p / 100) * (1 - p / 100) * 100 - 100;
    return { stem: `A price rises ${p}% and then falls ${p}%. What is the overall change, in per cent?`, value: +v.toFixed(6), dec: true, traps: [0, -p / 10, p / 10], explain: `${1 + p / 100} × ${1 - p / 100} = ${fmt(1 - (p / 100) ** 2, 4)}: a fall of ${fmt(-v, 2)}%.`, topic: "Percentages" };
  },
  sumTo(r) {
    const n = r.pick([50, 80, 99, 100, 120, 150, 200]);
    return { stem: `What is 1 + 2 + 3 + … + ${n}?`, value: (n * (n + 1)) / 2, traps: [(n * n) / 2, n * (n - 1) / 2, n * (n + 1)], explain: `n(n + 1)/2 = ${n} × ${n + 1} ÷ 2.`, topic: "Arithmetic" };
  },
  product(r) {
    const a = r.int(23, 99), b = r.int(23, 99);
    return { stem: `${a} × ${b}`, value: a * b, traps: [a * b + 10, a * b - 10, a * (b + 1)], explain: `${a} × ${b} = ${fmt(a * b)}.`, topic: "Arithmetic" };
  },
  percentOf(r) {
    const p = r.pick([1.5, 2.5, 3.5, 7.5, 12.5, 17.5, 0.75]), x = r.pick([240, 360, 480, 640, 1200, 2400, 4800]);
    return { stem: `What is ${p}% of ${fmt(x)}?`, value: (p * x) / 100, dec: true, traps: [(p * x) / 10, (p * x) / 1000, x / p], explain: `${x} × ${p} ÷ 100 = ${fmt((p * x) / 100, 2)}.`, topic: "Arithmetic" };
  },
  squareRoot(r) {
    const k = r.int(13, 45);
    return { stem: `What is √${fmt(k * k)}?`, value: k, traps: [k + 1, k - 1, k + 2], explain: `${k}² = ${k * k}.`, topic: "Arithmetic" };
  },
  stickBreak: () => ({ stem: "A stick is broken at a point chosen uniformly at random. What is the expected length of the shorter piece, as a fraction of the stick?", value: 1 / 4, traps: [1 / 2, 1 / 3, 1 / 6], explain: "The break is uniform on [0, ½] for the shorter piece’s length, so it averages ¼.", topic: "Expected value" }),
  meet(r) {
    const n = r.pick([4, 5, 6]);
    return { stem: `${n} people sit at random around a round table. What is the chance two named people sit next to each other?`, value: 2 / (n - 1), traps: [2 / n, 1 / (n - 1), 1 / n], explain: `Seat the first anywhere; the second takes one of ${n - 1} seats, 2 of them next to the first: 2/${n - 1}.`, topic: "Probability" };
  },
  linear(r) {
    const x = r.int(-9, 12), a = r.int(2, 9), b = r.int(-20, 20), c = r.int(2, 9);
    const rhs = a * x + b - c * x;
    if (a === c || !b || !rhs) return Q.linear(r);
    const left = a - c, over = rhs - b;
    return { stem: `Solve for x: ${a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${c}x ${rhs < 0 ? "−" : "+"} ${Math.abs(rhs)}`, value: x, traps: [x + 1, -x, x - 1], explain: `Collect the x terms: ${Math.abs(left) === 1 ? (left < 0 ? "−" : "") : fmt(left)}x = ${fmt(over)}${left === 1 ? "" : `, so x = ${fmt(x)}`}.`, topic: "Algebra" };
  },
  geomSum(r) {
    const a = r.pick([1, 2, 3, 6]), q = r.pick([1 / 2, 1 / 3, 1 / 4, 2 / 3]);
    return { stem: `What is ${a} + ${a}·(${asFrac(q)}) + ${a}·(${asFrac(q)})² + … , summed for ever?`, value: a / (1 - q), traps: [a / q, a * (1 + q), a / (1 + q)], explain: `a ÷ (1 − r) = ${a} ÷ ${asFrac(1 - q)} = ${asFrac(a / (1 - q))}.`, topic: "Algebra" };
  },
};

const typedShow = (q) => (Number.isInteger(q.value) ? fmt(q.value) : q.dec ? fmt(+q.value.toFixed(3)) : `${asFrac(q.value)} (${fmt(q.value, 3)})`);

/** Typed: a fraction, or a decimal within 0.5% (or 0.002, or its rounding to the two places asked for), is right. */
export function typed(q) {
  return {
    stem: q.stem,
    answer: q.value,
    rightText: typedShow(q),
    check: (s) => {
      const v = parseNum(s);
      return !isNaN(v) && Math.abs(v - q.value) <= Math.max(q.dec ? 0.005 : 0.002, Math.abs(q.value) * 0.005) + 1e-9;
    },
    hint: Number.isInteger(q.value) ? null : q.dec ? "A decimal to two places." : "A fraction like 3/8 or a decimal to three places.",
    explain: q.explain,
    topic: q.topic,
  };
}

/** Five options: the answer and the slips. */
export function choice(r, q) {
  const dp = Number.isInteger(q.value) && q.traps.every(Number.isInteger) ? 0 : 3;
  const nice = (v) => { const f = String(asFrac(Math.abs(v), 60)); return f.includes("/") && !f.includes(".") ? `${v < 0 ? "−" : ""}${f}` : fmt(v, Math.abs(v) < 0.1 ? 3 : 2); };
  const show = !dp ? (v) => fmt(v) : q.dec ? (v) => fmt(v, 2) : nice;
  const { options, answer } = numberOptions(r, q.value, { traps: q.traps, dp, show, spread: 0.2, ...(/ chance /.test(q.stem) ? { min: 0, max: 0.999 } : {}) });
  return { stem: q.stem, options, answer, explain: q.explain, topic: q.topic, optionsClass: "is-row" };
}

/** n distinct makers from a list of names, in a fixed order. */
export function draw(r, names, n) {
  const pool = r.shuffle(names);
  const out = [];
  for (let i = 0; i < n; i++) out.push(Q[pool[i % pool.length]](r));
  return out;
}
