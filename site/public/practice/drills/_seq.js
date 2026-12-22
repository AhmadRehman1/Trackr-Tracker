// Number sequence makers for the sequence drills. Each family returns
// { terms, next, rule } with whole numbers (or fractions as [n, d] pairs
// for the fraction families), checked so the shown terms fix the rule.
import { fmt, frac, gcd, numberOptions, parseNum } from "../engine.js";

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113];

const step = (d) => (d < 0 ? `subtract ${-d}` : `add ${d}`);
const run = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export const EASY = {
  arithmetic(r) {
    const a = r.int(-20, 40), d = r.pick([-9, -7, -6, -4, -3, 3, 4, 6, 7, 8, 9, 11, 12, 15]);
    const t = run(6, (i) => a + d * i);
    return { terms: t.slice(0, 5), next: t[5], rule: `${d < 0 ? "Subtract" : "Add"} ${Math.abs(d)} each time.` };
  },
  geometric(r) {
    const a = r.int(1, 7), k = r.pick([2, 3, -2, 4]);
    const t = run(6, (i) => a * k ** i);
    return { terms: t.slice(0, 5), next: t[5], rule: `Multiply by ${fmt(k)} each time.` };
  },
  secondDiff(r) {
    const a = r.int(1, 20), d = r.int(1, 6), s = r.pick([1, 2, 3]);
    const t = [a];
    for (let i = 1; i < 6; i++) t.push(t[i - 1] + d + s * (i - 1));
    return { terms: t.slice(0, 5), next: t[5], rule: `The gaps grow by ${s}: ${t.slice(1).map((x, i) => x - t[i]).join(", ")}.` };
  },
  squares(r) {
    const k = r.int(-5, 5), s = r.int(1, 6);
    const t = run(6, (i) => (s + i) ** 2 + k);
    return { terms: t.slice(0, 5), next: t[5], rule: `Squares from ${s}² ${k ? `${k > 0 ? "plus" : "minus"} ${Math.abs(k)}` : ""}`.trim() + "." };
  },
  alternatingOps(r) {
    const a = r.int(1, 9), x = r.int(2, 9), k = r.pick([2, 3]);
    const t = [a];
    for (let i = 1; i < 7; i++) t.push(i % 2 ? t[i - 1] + x : t[i - 1] * k);
    return { terms: t.slice(0, 6), next: t[6], rule: `Add ${x}, then multiply by ${k}, in turn.` };
  },
  interleaved(r) {
    const a = r.int(1, 20), d = r.pick([2, 3, 4, 5]), b = r.int(30, 60), e = r.pick([-2, -3, -4, -5]);
    const t = run(8, (i) => (i % 2 ? b + e * ((i - 1) / 2) : a + d * (i / 2)));
    return { terms: t.slice(0, 7), next: t[7], rule: `Two sequences taking turns: ${a}, ${a + d}, … (${step(d)}) and ${b}, ${b + e}, … (${step(e)}).` };
  },
  fibonacci(r) {
    const a = r.int(1, 6), b = r.int(1, 9);
    const t = [a, b];
    for (let i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
    return { terms: t.slice(0, 6), next: t[6], rule: "Each term is the sum of the two before it." };
  },
  primes(r) {
    const s = r.int(0, 8);
    const t = PRIMES.slice(s, s + 6);
    return { terms: t.slice(0, 5), next: t[5], rule: "The prime numbers in order." };
  },
  triangular(r) {
    const k = r.pick([1, 2, 3]);
    const t = run(6, (i) => (k * (i + 2) * (i + 3)) / 2);
    return { terms: t.slice(0, 5), next: t[5], rule: k === 1 ? "Triangular numbers: add 3, 4, 5, …" : `${k} times the triangular numbers.` };
  },
};

export const HARD = {
  threeCycle(r) {
    const a = r.int(2, 9), x = r.int(2, 6), k = r.pick([2, 3]), y = r.int(1, 5);
    const ops = [(v) => v + x, (v) => v * k, (v) => v - y];
    const t = [a];
    for (let i = 1; i < 8; i++) t.push(ops[(i - 1) % 3](t[i - 1]));
    return { terms: t.slice(0, 7), next: t[7], rule: `A cycle of three steps: add ${x}, multiply by ${k}, subtract ${y}.` };
  },
  recurrence(r) {
    const a = r.int(1, 4), b = r.int(1, 5), p = r.pick([1, 2]), q = r.pick([1, 2, 3]);
    const t = [a, b];
    for (let i = 2; i < 7; i++) t.push(p * t[i - 1] + q * t[i - 2]);
    if (p === 1 && q === 1) return HARD.recurrence(r);
    return { terms: t.slice(0, 6), next: t[6], rule: `Each term is ${p === 1 ? "" : `${p} × `}the last plus ${q === 1 ? "" : `${q} × `}the one before.` };
  },
  linearMap(r) {
    const a = r.int(1, 6), k = r.pick([2, 3]), c = r.pick([-3, -2, -1, 1, 2, 3, 5]);
    const t = [a];
    for (let i = 1; i < 6; i++) t.push(t[i - 1] * k + c);
    return { terms: t.slice(0, 5), next: t[5], rule: `Multiply by ${k}, then ${c > 0 ? "add" : "subtract"} ${Math.abs(c)}.` };
  },
  primeSkip(r) {
    const s = r.int(0, 4), step = r.pick([2, 3]);
    const t = run(6, (i) => PRIMES[s + step * i]);
    return { terms: t.slice(0, 5), next: t[5], rule: `Every ${step === 2 ? "second" : "third"} prime.` };
  },
  primeGaps(r) {
    const a = r.int(1, 30), s = r.int(0, 3);
    const t = [a];
    for (let i = 1; i < 6; i++) t.push(t[i - 1] + PRIMES[s + i - 1]);
    return { terms: t.slice(0, 5), next: t[5], rule: `The gaps are the primes from ${PRIMES[s]}.` };
  },
  powerPlus(r) {
    const b = r.pick([2, 3]), k = r.pick([1, -1, 2]);
    const t = run(6, (i) => b ** (i + 1) + k * (i + 1));
    return { terms: t.slice(0, 5), next: t[5], rule: `${b}ⁿ ${k > 0 ? "+" : "−"} ${Math.abs(k) === 1 ? "" : Math.abs(k)}n.` };
  },
  squaresCubes(r) {
    const s = r.int(1, 3);
    const t = run(8, (i) => (i % 2 ? (s + (i - 1) / 2) ** 3 : (s + i / 2) ** 2));
    return { terms: t.slice(0, 7), next: t[7], rule: `Squares and cubes taking turns: ${s}², ${s}³, ${s + 1}², ${s + 1}³, …` };
  },
  growingRatio(r) {
    const a = r.int(1, 3);
    const t = [a];
    for (let i = 1; i < 6; i++) t.push(t[i - 1] * (i + 1));
    return { terms: t.slice(0, 5), next: t[5], rule: "Multiply by 2, then 3, then 4, …" };
  },
  fractionChain(r) {
    // 1/2, 3/4, 7/8, … or n/(n+1), or a geometric denominator with odd numerators.
    const kind = r.int(0, 2);
    let t;
    if (kind === 0) t = run(6, (i) => [2 ** (i + 1) - 1, 2 ** (i + 1)]);
    else if (kind === 1) {
      const s = r.int(1, 4);
      t = run(6, (i) => [s + i, s + i + 1]);
    } else {
      const b = r.pick([3, 2]);
      t = run(6, (i) => [2 * i + 1, b ** (i + 1)]);
    }
    return {
      terms: t.slice(0, 5).map(([n, d]) => frac(n, d)),
      next: t[5][0] / t[5][1],
      nextText: frac(t[5][0], t[5][1]),
      fraction: true,
      rule: kind === 0 ? "One minus a half, a quarter, an eighth, …" : kind === 1 ? "Each numerator and denominator goes up by one." : "Odd numerators over a power of the denominator.",
    };
  },
  hiddenDenominator(r) {
    // Written in lowest terms, so the pattern only shows over one denominator.
    const d = r.pick([12, 24, 30]), a = r.int(1, 3), step = r.pick([1, 2, 3]);
    const t = run(6, (i) => [a + step * i, d]);
    if (t.some(([n, dd]) => n >= dd)) return HARD.hiddenDenominator(r);
    return { terms: t.slice(0, 5).map(([n, dd]) => frac(n, dd)), next: t[5][0] / d, nextText: frac(t[5][0], d), fraction: true, rule: `Over ${d}: ${t.map(([n]) => `${n}/${d}`).join(", ")}.` };
  },
};

/** A typed question from a family. */
export function typedQuestion(r, families, topicName) {
  const name = r.pick(Object.keys(families));
  const s = families[name](r);
  return {
    stem: `${s.terms.map((x) => (typeof x === "number" ? fmt(x) : x)).join(",  ")},  ?`,
    answer: s.next,
    rightText: s.nextText || fmt(s.next),
    check: (v) => {
      const n = parseNum(v);
      return !isNaN(n) && Math.abs(n - s.next) <= (s.fraction ? 1e-3 : 1e-9);
    },
    hint: s.fraction ? "Type a fraction like 5/8." : null,
    explain: s.rule,
    topic: topicName || TOPIC[name],
  };
}

/** A five-option question from a family, with the answers the usual slips give. */
export function choiceQuestion(r, families) {
  const name = r.pick(Object.keys(families));
  const s = families[name](r);
  if (s.fraction) {
    const v = s.next;
    const [n, d] = toFrac(v);
    const traps = [
      [n + 1, d],
      [n, d + 1],
      [n - 1, d],
      [n + 2, d + 1],
      [n + 1, d + 1],
      [n * 2 - 1, d * 2],
    ]
      .filter(([a, b]) => a > 0 && b > 0 && Math.abs(a / b - v) > 1e-9)
      .map(([a, b]) => a / b);
    const { options, answer } = numberOptions(r, v, { traps, dp: 6, show: (x) => frac(...toFrac(x)) });
    return { stem: s.terms.join(",  ") + ",  ?", options, answer, explain: s.rule, topic: TOPIC[name], optionsClass: "is-row" };
  }
  const t = s.terms;
  const last = t[t.length - 1], prev = t[t.length - 2];
  const traps = [last + (last - prev), prev !== 0 && Number.isInteger(last * (last / prev)) ? last * (last / prev) : NaN, s.next + 1, s.next - 1, s.next + (last - prev), s.next * 2];
  const { options, answer } = numberOptions(r, s.next, { traps, dp: 0 });
  return { stem: t.map((x) => fmt(x)).join(",  ") + ",  ?", options, answer, explain: s.rule, topic: TOPIC[name], optionsClass: "is-row" };
}

function toFrac(v) {
  for (let d = 1; d <= 2000; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-9) {
      const g = gcd(n, d);
      return [n / g, d / g];
    }
  }
  return [v, 1];
}

const TOPIC = {
  arithmetic: "Steady steps",
  geometric: "Ratios",
  secondDiff: "Growing gaps",
  squares: "Squares and powers",
  alternatingOps: "Alternating operations",
  interleaved: "Two sequences interleaved",
  fibonacci: "Built from earlier terms",
  primes: "Primes",
  triangular: "Growing gaps",
  threeCycle: "Alternating operations",
  recurrence: "Built from earlier terms",
  linearMap: "Ratios",
  primeSkip: "Primes",
  primeGaps: "Primes",
  powerPlus: "Squares and powers",
  squaresCubes: "Two sequences interleaved",
  growingRatio: "Ratios",
  fractionChain: "Fractions",
  hiddenDenominator: "Fractions",
};
