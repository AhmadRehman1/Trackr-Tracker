// Works out the right answer to a practice question from what the person
// sees (the words, the table, the shapes' labels), without touching the
// drill's own sums, so test/practice-answers.test.js can hold every marked
// answer to it. check(q) returns null for a question it doesn't know, else
// { ok, want, why }.
import { all, byClass, byTag } from "./tiny-dom.js";

/* ---------- reading what's on the page ---------- */

export const stemOf = (q) => {
  const s = typeof q.stem === "function" ? q.stem() : q.stem;
  return typeof s === "string" ? s : s.textContent;
};
const num = (s) => {
  s = String(s).replace(/[−–]/g, "-").replace(/[£$€,%\s]|miles|bn|[mk]$/g, "");
  const f = s.match(/^([+-]?[\d.]+)\/([\d.]+)$/);
  return f ? +f[1] / +f[2] : +s;
};
const tablesOf = (node) =>
  byTag(node, "table").map((t) => ({
    cols: byTag(byTag(t, "thead")[0], "th").map((x) => x.textContent),
    rows: byTag(byTag(t, "tbody")[0], "tr").map((r) => r.children.map((c) => c.textContent)),
  }));
/** { label: value } for a two-column table, or a column of a wider one. */
const column = (t, k = 1) => Object.fromEntries(t.rows.map((r) => [r[0], num(r[k])]));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const labels = (node) => all(node, (n) => n.tagName === "svg" || n.classList.contains("op-gap") || n.classList.contains("op-box")).map((n) => n.getAttribute("aria-label"));

/* ---------- holding a marked answer to a value ---------- */

/** The marked option shows `v` as closely as its decimals allow, and no other option is as close. */
export function numeric(q, v) {
  if (!q.options) {
    // Typed: the exact value is right, a value 10% away isn't.
    const off = v === 0 ? 5 : Math.max(Math.abs(v) * 0.1, 2.5);
    const right = Math.abs(q.answer - v) <= 1e-4 * Math.max(0.5, Math.abs(v)); // recurring decimals are kept to four places
    const ok = right && (!q.check || (q.check(v.toFixed(8)) && !q.check((v + off).toFixed(8))));
    return { ok, want: v };
  }
  const gaps = q.options.map((o) => Math.abs(num(o) - v));
  const shown = q.options[q.answer];
  const dp = (String(shown).split(".")[1] || "").replace(/\D/g, "").length;
  const best = Math.min(...gaps);
  const ok = gaps[q.answer] === best && (shown.includes("/") ? best < 1e-9 : best <= 0.5 * 10 ** -dp + 1e-9) && gaps.filter((g) => g === best).length === 1;
  return { ok, want: v };
}
const choose = (q, text) => ({ ok: q.options[q.answer] === text && q.options.filter((o) => o === text).length === 1, want: text });
const index = (q, k) => ({ ok: q.answer === k, want: q.options ? q.options[k] : k });

/* ---------- chances, by counting every case ---------- */

const throws = (faces, memo = [[[]]]) => (n) => (memo[n] ??= throws(faces, memo)(n - 1).flatMap((d) => faces.map((f) => [...d, f])));
const dice = throws([1, 2, 3, 4, 5, 6]);
const coins = throws([0, 1]);
const share = (list, test) => list.filter(test).length / list.length;
const mean = (list, f) => sum(list.map(f)) / list.length;
const DECK = Array.from({ length: 52 }, (_, i) => ({ rank: (i % 13) + 1, suit: Math.floor(i / 13) }));
const PAIRS = DECK.flatMap((a, i) => DECK.filter((_, j) => j !== i).map((b) => [a, b]));
/** The chance of reaching `top` from `at`, a pound at a time, found by sweeping until it settles. */
function reach(at, top, p) {
  const v = Array.from({ length: top + 1 }, (_, k) => (k === top ? 1 : 0));
  for (let n = 0; n < 60_000; n++) {
    let moved = 0;
    for (let k = 1; k < top; k++) {
      const x = p * v[k + 1] + (1 - p) * v[k - 1];
      moved = Math.max(moved, Math.abs(x - v[k]));
      v[k] = x;
    }
    if (moved < 1e-14) break;
  }
  return v[at];
}
/** Expected tosses until a pattern of heads (1) and tails (0) shows, from the chain over its prefixes. */
function waitFor(pattern) {
  const E = pattern.map(() => 0).concat(0);
  const step = (k, toss) => {
    const seen = [...pattern.slice(0, k), toss];
    for (let l = Math.min(pattern.length, seen.length); l >= 0; l--) if (pattern.slice(0, l).every((x, i) => x === seen[seen.length - l + i])) return l;
    return 0;
  };
  for (let n = 0; n < 5000; n++) for (let k = 0; k < pattern.length; k++) E[k] = 1 + (E[step(k, 0)] + E[step(k, 1)]) / 2;
  return E[0];
}
const WORD = { one: 1, two: 2, three: 3, five: 5 };
const everyFace = () => {
  let e = 0;
  for (let left = 6; left; left--) e += 6 / left;
  return e;
};

const CHANCES = [
  [/^Two fair dice are rolled\. What is the chance their total is (\d+)/, (m) => share(dice(2), (d) => sum(d) === +m[1])],
  [/^A fair die is rolled (\d) times\. What is the chance of at least one six/, (m) => share(dice(+m[1]), (d) => d.includes(6))],
  [/^Two cards are drawn from a shuffled deck without replacement\. What is the chance both are (\w+)/, (m) => share(PAIRS, (p) => p.every((c) => ({ hearts: c.suit === 0, aces: c.rank === 1, picture: c.rank > 10 })[m[1]]))],
  [/^2 cards are dealt from a shuffled deck\. What is the chance at least one is an ace/, () => share(PAIRS, (p) => p.some((c) => c.rank === 1))],
  [/^3 cards are dealt from a shuffled deck\. What is the chance at least one is an ace/, () => 1 - share(PAIRS, (p) => p.every((c) => c.rank !== 1)) * (46 / 50)],
  [/^A fair coin is tossed (\d) times\. What is the chance of exactly (\d) heads?/, (m) => share(coins(+m[1]), (d) => sum(d) === +m[2])],
  [/^(\d+)% of people have a condition\. A test catches (\d+)% .* wrongly flags (\d+)%/, (m) => bayes(m)],
  [/^(\d+)% of parts are faulty\. A check flags (\d+)% of faulty parts and (\d+)% of good/, (m) => bayes(m)],
  [/tosses of a fair coin do you expect until the first head/, () => waitFor([1])],
  [/rolls of a fair die do you expect until the first six/, () => 6],
  [/tosses of a fair coin do you expect until (you see )?two heads in a row/, () => waitFor([1, 1])],
  [/tosses of a fair coin do you expect until a head followed by a tail/, () => waitFor([1, 0])],
  [/^Expected coin tosses until (\w+) heads in a row/, (m) => waitFor(Array(WORD[m[1]]).fill(1))],
  [/rolls of a fair die do you expect until every face has appeared|^Expected rolls of a die until every face/, everyFace],
  [/expected value of the (higher of the two|larger one)/, () => mean(dice(2), (d) => Math.max(...d))],
  [/expected value of the smaller one/, () => mean(dice(2), (d) => Math.min(...d))],
  [/^Expected value of the highest of (\d) dice/, (m) => mean(dice(+m[1]), (d) => Math.max(...d))],
  [/^Expected number of distinct faces in (\d) rolls/, (m) => mean(dice(+m[1]), (d) => new Set(d).size)],
  [/^You start with £(\d+) and bet £1 on fair coin tosses until you have £(\d+)/, (m) => +m[1] / +m[2]],
  [/^You start with £(\d+) and bet £1 a time, winning each bet with chance 0\.4, until you have £(\d+)/, (m) => reach(+m[1], +m[2], 0.4)],
  [/^(\d) people each pick a whole number from 1 to (\d+) at random/, (m) => {
    let apart = 1;
    for (let k = 0; k < +m[1]; k++) apart *= 1 - k / +m[2];
    return 1 - apart;
  }],
  [/^A bag has (\d) red and (\d) blue balls.*different colours/, (m) => {
    const bag = [...Array(+m[1]).fill("r"), ...Array(+m[2]).fill("b")];
    return share(bag.flatMap((a, i) => bag.filter((_, j) => j !== i).map((b) => [a, b])), ([a, b]) => a !== b);
  }],
  [/^(\d+) fair dice are rolled\. What is the expected total|^What is the expected total of (\d+) fair dice/, (m) => (+(m[1] ?? m[2]) * 21) / 6],
  [/may roll again (once|up to twice more)/, (m) => {
    let v = 3.5;
    for (let k = 0; k < (m[1] === "once" ? 1 : 2); k++) v = mean([1, 2, 3, 4, 5, 6], (f) => Math.max(f, v));
    return v;
  }],
  [/until you roll (\d) or more/, (m) => 6 / [1, 2, 3, 4, 5, 6].filter((f) => f >= +m[1]).length],
  [/^In how many ways can a team of (\d+) be chosen from (\d+)/, (m) => {
    let row = [1];
    for (let k = 0; k < +m[2]; k++) row = [1, ...row.slice(1).map((x, i) => x + row[i]), 1];
    return row[+m[1]];
  }],
  [/different arrangements are there of the letters of ([A-Z]+)/, (m) => {
    // Building the word letter by letter, over what's left of each letter.
    const count = {};
    for (const c of m[1]) count[c] = (count[c] || 0) + 1;
    const memo = new Map();
    const go = (left) => {
      const key = left.join();
      if (!memo.has(key)) memo.set(key, sum(left) === 0 ? 1 : sum(left.map((n, i) => (n ? go(left.with(i, n - 1)) : 0))));
      return memo.get(key);
    };
    return go(Object.values(count));
  }],
  [/two children, and at least one is a girl/, () => share(coins(2).filter((c) => sum(c) > 0), (c) => sum(c) === 2)],
  [/^Two cards are drawn from a shuffled deck\. What is the chance they are the same suit/, () => share(PAIRS, ([a, b]) => a.suit === b.suit)],
  [/^The chance of at least one six in (\d) rolls of a fair die, in %/, (m) => 100 * share(dice(+m[1]), (d) => d.includes(6))],
  [/^The chance of at least one head in (\d) tosses of a fair coin, in %/, (m) => 100 * share(coins(+m[1]), (d) => d.includes(1))],
  [/^The chance that (\d) fair dice all show different faces, in %/, (m) => 100 * share(dice(+m[1]), (d) => new Set(d).size === +m[1])],
  [/^The chance that two cards drawn from a deck are the same suit, in %/, () => 100 * share(PAIRS, ([a, b]) => a.suit === b.suit)],
  [/^A stick is broken at a point/, () => mean(Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000), (x) => Math.min(x, 1 - x))],
  [/^(\d) people sit at random around a round table/, (m) => {
    const n = +m[1];
    return share([...Array(n - 1).keys()], (seat) => seat === 0 || seat === n - 2);
  }],
];
const bayes = (m) => {
  const [have, caught, wrong] = m.slice(1, 4).map(Number);
  const yes = have * caught, no = (100 - have) * wrong;
  return yes / (yes + no);
};

/** Each event in "Which of these is most likely?", counted. */
const EVENTS = [
  [/^At least one six in (\d) rolls/, (m) => share(dice(+m[1]), (d) => d.includes(6))],
  [/^A total of (\d+) with two dice/, (m) => share(dice(2), (d) => sum(d) === +m[1])],
  [/^Exactly (\d) heads? in (\d) coin tosses/, (m) => share(coins(+m[2]), (c) => sum(c) === +m[1])],
  [/same colour/, () => share(PAIRS, ([a, b]) => a.suit % 2 === b.suit % 2)],
  [/same suit/, () => share(PAIRS, ([a, b]) => a.suit === b.suit)],
  [/picture card/, () => share(DECK, (c) => c.rank > 10)],
  [/a heart or an ace/, () => share(DECK, (c) => c.suit === 0 || c.rank === 1)],
  [/^(\d) coin tosses all land the same way/, (m) => share(coins(+m[1]), (c) => new Set(c).size === 1)],
  [/^Three dice all show different/, () => share(dice(3), (d) => new Set(d).size === 3)],
  [/show a double/, () => share(dice(2), ([a, b]) => a === b)],
  [/product of two dice is even/, () => share(dice(2), ([a, b]) => (a * b) % 2 === 0)],
  [/higher of two dice is 6/, () => share(dice(2), (d) => Math.max(...d) === 6)],
  [/differ by exactly 1/, () => share(dice(2), ([a, b]) => Math.abs(a - b) === 1)],
  [/^At least one head in (\d) coin/, (m) => share(coins(+m[1]), (c) => sum(c) > 0)],
  [/multiple of 3 or 5/, () => share(Array.from({ length: 100 }, (_, i) => i + 1), (n) => n % 3 === 0 || n % 5 === 0)],
  [/share a birth month/, () => {
    const months = [...Array(12).keys()];
    return share(months.flatMap((a) => months.flatMap((b) => months.flatMap((c) => months.map((d) => [a, b, c, d])))), (x) => new Set(x).size < 4);
  }],
  [/include at least one ace/, () => share(PAIRS, (p) => p.some((c) => c.rank === 1))],
  [/^Five coin tosses give more heads/, () => share(coins(5), (c) => sum(c) > 2)],
  [/shows a prime number/, () => share([1, 2, 3, 4, 5, 6], (f) => [2, 3, 5].includes(f))],
  [/^Three coin tosses give at least two/, () => share(coins(3), (c) => sum(c) > 1)],
  [/sum of two dice is at least 10/, () => share(dice(2), (d) => sum(d) > 9)],
  [/three children has at least one girl/, () => share(coins(3), (c) => sum(c) > 0)],
];
export const eventChance = (text) => {
  for (const [re, f] of EVENTS) if (re.test(text)) return f(text.match(re));
  throw new Error(`No count for "${text}"`);
};

/* ---------- sums in words ---------- */

/** a × b, a ÷ b, a − b × c, a², worked by the usual order of operations. */
function sums(text) {
  const js = text.replace(/,/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/²/g, "**2").replace(/√(\d+)/, "Math.sqrt($1)");
  return /^[\d\s.*/+()-]+$|^Math\.sqrt\(\d+\)$/.test(js) ? Function(`return ${js}`)() : null;
}
const n = (s) => num(s);
const WORDS = [
  [/^(\d+)\/(\d+)( as a decimal)?$/, (m) => +m[1] / +m[2]],
  [/^(?:What is )?([\d.]+)% of £?([\d,]+)\??$/, (m) => (n(m[1]) * n(m[2])) / 100],
  [/^From (\S+) to (\S+): the change in %/, (m) => (n(m[2]) / n(m[1]) - 1) * 100],
  [/^(\d+) × \? = (\S+)$/, (m) => n(m[2]) / n(m[1])],
  [/^What is √(\S+)\?/, (m) => Math.sqrt(n(m[1]))],
  [/^What is 1 \+ 2 \+ 3 \+ … \+ (\d+)/, (m) => sum(Array.from({ length: +m[1] }, (_, i) => i + 1))],
  // Statistics and algebra.
  [/^A sample of (\d+) has mean (\S+) and standard deviation (\d+)\..* is (\d+)\?/, (m) => {
    const t = (n(m[2]) - +m[4]) / (+m[3] / Math.sqrt(+m[1]));
    return Math.round(t * 2) / 2; // the mean is shown rounded; t is a half
  }],
  [/variances (\d+) and (\d+)\. What is the variance of (\d*)X . (\d*)Y/, (m) => (m[3] || 1) ** 2 * m[1] + (m[4] || 1) ** 2 * m[2]],
  [/^X has variance (\d+), and the covariance of X and Y is ([−-]?\d+)/, (m) => n(m[2]) / +m[1]],
  [/^A price rises (\d+)% and then falls/, (m) => (1 + +m[1] / 100) * (1 - +m[1] / 100) * 100 - 100],
  [/^Solve for x: (\d+)x ([−+]) (\d+) = (\d+)x ([−+]) (\d+)/, (m) => {
    const f = (x) => +m[1] * x + (m[2] === "+" ? 1 : -1) * +m[3] - (+m[4] * x + (m[5] === "+" ? 1 : -1) * +m[6]);
    for (let x = -20; x <= 20; x++) if (f(x) === 0) return x;
  }],
  [/^What is (\d+) \+ \d+·\((\d+)\/(\d+)\)/, (m) => {
    let v = 0;
    for (let k = 0, t = +m[1]; k < 300; k++, t *= +m[2] / +m[3]) v += t;
    return v;
  }],
  // Case maths.
  [/^([\d.]+)% of £([\d.]+)bn, in £m/, (m) => +m[1] * +m[2] * 10],
  [/^Sales went from £(\S+)k to £(\S+)k/, (m) => (n(m[2]) / n(m[1]) - 1) * 100],
  [/^The market is worth £(\S+)bn and the client sells £(\d+)m/, (m) => +m[2] / (+m[1] * 10)],
  [/^£(\d+)m growing (\d+)% a year for (\d) years/, (m) => {
    let v = +m[1];
    for (let k = 0; k < +m[3]; k++) v += (v * +m[2]) / 100;
    return v;
  }],
  [/^Roughly how many years to double at (\d+)%/, (m) => 72 / +m[1]],
  [/^Revenue grew from £(\d+)m to £(\d+)m over (\d) years/, (m) => 100 * (Math.exp(Math.log(+m[2] / +m[1]) / +m[3]) - 1)],
  [/^Fixed costs £(\S+)k a year, price £(\d+), variable cost £(\d+)/, (m) => (n(m[1]) * 1000) / (+m[2] - +m[3])],
  [/^Revenue £(\d+)m, costs £(\d+)m/, (m) => 100 - (100 * +m[2]) / +m[1]],
  [/^(\d+)% of customers pay £(\d+), the rest pay £(\d+)/, (m) => (+m[1] * +m[2] + (100 - +m[1]) * +m[3]) / 100],
  [/^(\d+)m people, (\d+)% buy (\d+) times a year at £(\d+)/, (m) => (+m[1] * +m[2] * +m[3] * +m[4]) / 100],
  [/^A £(\S+)k machine saves £(\S+)k a year/, (m) => n(m[1]) / n(m[2])],
  [/^£(\d+)m a year forever, discounted at (\d+)%/, (m) => (100 * +m[1]) / +m[2]],
  [/^(\S+) × (\S+), in millions/, (m) => (n(m[1]) * n(m[2])) / 1e6],
  [/^£(\d+)k a day for (\d+) days/, (m) => (+m[1] * +m[2]) / 1000],
  // Fifty in twelve.
  [/^A coat costs £(\d+)\. In a sale it is (\d+)% off/, (m) => +m[1] - (+m[1] * +m[2]) / 100],
  [/^A car travels at (\d+) miles an hour for (\d+) minutes/, (m) => (+m[1] / 60) * +m[2]],
  [/^£(\d+) is shared between Ana and Ben in the ratio (\d+) : (\d+)/, (m) => (+m[1] * +m[2]) / (+m[2] + +m[3])],
  // Desk sums.
  [/^A bond has a modified duration of (\d+)\. Its yield (rises|falls) by ([\d.]+)/, (m) => +m[1] * +m[3] * (m[2] === "rises" ? -1 : 1)],
  [/^A deposit pays ([\d.]+)% a year and inflation is ([\d.]+)%/, (m) => +m[1] - +m[2]],
  [/^A share trades at £(\d+) and earns £([\d.]+)/, (m) => +m[1] / +m[2]],
  [/^GBP\/USD is ([\d.]+) and EUR\/USD is ([\d.]*\d)/, (m) => +m[1] / +m[2]],
  [/^A share costs £(\d+) and pays £([\d.]+) a year in dividends/, (m) => (100 * +m[2]) / +m[1]],
  // Poker.
  [/^The pot is (\d+)\. Your opponent bets (\d+)\. What equity/, (m) => (100 * +m[2]) / (+m[1] + 2 * +m[2])],
  [/^The pot is (\d+) and you bet (\d+)\. What share of hands/, (m) => (100 * +m[1]) / (+m[1] + +m[2])],
  [/^You bluff (\d+) into a pot of (\d+)/, (m) => (100 * +m[1]) / (+m[1] + +m[2])],
  [/^You have (\d+) outs with (two cards|one card) to come \((\d+) unseen/, (m) => 100 * (1 - ((+m[3] - +m[1]) / +m[3]) * (m[2] === "two cards" ? (+m[3] - 1 - +m[1]) / (+m[3] - 1) : 1))],
];

/* ---------- sequences: what the shown terms could mean ---------- */

const isPrime = (x) => x > 1 && Array.from({ length: Math.floor(Math.sqrt(x)) - 1 }, (_, i) => i + 2).every((d) => x % d);
const PRIMES = Array.from({ length: 200 }, (_, i) => i).filter(isPrime);
const near = (a, b) => Math.abs(a - b) < 1e-9;
const same = (t, f) => t.every((x, i) => near(x, f(i)));
/** Every rule here that fits the terms, and the next term it gives. */
export function readings(t) {
  const out = new Map();
  const L = t.length;
  const d = t.slice(1).map((x, i) => x - t[i]);
  const fits = (name, ok, next) => ok && Number.isFinite(next) && out.set(name, next);
  fits("steady", d.every((x) => near(x, d[0])), t[L - 1] + d[0]);
  if (t.every((x) => x)) fits("ratio", t.slice(1).every((x, i) => near(x * t[0], t[1] * t[i])), (t[L - 1] * t[1]) / t[0]);
  const dd = d.slice(1).map((x, i) => x - d[i]);
  fits("growing gaps", dd.every((x) => near(x, dd[0])), t[L - 1] + d[L - 2] + dd[0]);
  for (const k of [2, 3]) {
    const x = d[0];
    fits(`add ${x}, times ${k}`, d.every((_, i) => near(t[i + 1], i % 2 ? t[i] * k : t[i] + x)), (L - 1) % 2 ? t[L - 1] * k : t[L - 1] + x);
    const y = t[2] - t[1] * k;
    if (L > 6) fits(`add ${x}, times ${k}, then ${y - 0}`, d.every((_, i) => near(t[i + 1], [t[i] + x, t[i] * k, t[i] + (t[3] - t[2])][i % 3])), [t[L - 1] + x, t[L - 1] * k, t[L - 1] + (t[3] - t[2])][(L - 1) % 3]);
  }
  if (L > 6) {
    const a = t.filter((_, i) => i % 2 === 0), b = t.filter((_, i) => i % 2);
    const lin = (s) => s.slice(1).every((x, i) => near(x - s[i], s[1] - s[0]));
    fits("two in turn", lin(a) && lin(b), b.at(-1) + b[1] - b[0]);
    const r = Math.sqrt(t[0]);
    fits("squares and cubes", same(t, (i) => (i % 2 ? (r + (i - 1) / 2) ** 3 : (r + i / 2) ** 2)), (r + (L - 1) / 2) ** 3);
  }
  // p × last + q × the one before, from the first two steps.
  const det = t[1] * t[1] - t[0] * t[2];
  if (det && L > 5) {
    const p = (t[2] * t[1] - t[0] * t[3]) / det, q = (t[1] * t[3] - t[2] * t[2]) / det;
    fits("last two", Number.isInteger(+p.toFixed(6)) && Number.isInteger(+q.toFixed(6)) && t.slice(2).every((x, i) => near(x, p * t[i + 1] + q * t[i])), p * t[L - 1] + q * t[L - 2]);
  }
  if (d[0]) {
    const k = d[1] / d[0], c = t[1] - t[0] * k;
    fits("times and add", Number.isInteger(k) && k > 1 && t.slice(1).every((x, i) => near(x, t[i] * k + c)), t[L - 1] * k + c);
  }
  for (const step of [1, 2, 3]) {
    const s = PRIMES.indexOf(t[0]);
    fits(`primes by ${step}`, s >= 0 && same(t, (i) => PRIMES[s + step * i]), PRIMES[s + step * L]);
  }
  const g = PRIMES.indexOf(d[0]);
  fits("gaps are primes", g >= 0 && d.every((x, i) => x === PRIMES[g + i]), t[L - 1] + PRIMES[g + L - 1]);
  for (const b of [2, 3]) for (const k of [1, -1, 2]) fits(`${b}^n + ${k}n`, same(t, (i) => b ** (i + 1) + k * (i + 1)), b ** (L + 1) + k * (L + 1));
  fits("times 2, 3, 4", t.slice(1).every((x, i) => near(x, t[i] * (i + 2))), t[L - 1] * (L + 1));
  // Fractions.
  if (t.some((x) => !Number.isInteger(x))) {
    fits("1 − 1/2ⁿ", same(t, (i) => 1 - 2 ** -(i + 1)), 1 - 2 ** -(L + 1));
    for (let s = 1; s < 6; s++) fits("n over n + 1", same(t, (i) => (s + i) / (s + i + 1)), (s + L) / (s + L + 1));
    for (const b of [2, 3]) fits("odds over powers", same(t, (i) => (2 * i + 1) / b ** (i + 1)), (2 * L + 1) / b ** (L + 1));
  }
  return out;
}
const AZ = (x) => String.fromCharCode(65 + ((((x - 1) % 26) + 26) % 26));
const place = (c) => c.charCodeAt(0) - 64;
function letters(t) {
  const mod = (x) => ((x % 26) + 26) % 26;
  if (t.every((x) => /^[A-Z]{2}$/.test(x))) return AZ(place(t.at(-1)[0]) + place(t[1][0]) - place(t[0][0])) + AZ(place(t.at(-1)[1]) + place(t[1][0]) - place(t[0][0]));
  if (t.some((x) => /\d/.test(x))) {
    const v = t.map((x) => (/\d/.test(x) ? +x : place(x)));
    return String(v.at(-1) + v[1] - v[0]);
  }
  const v = t.map(place), d = v.slice(1).map((x, i) => mod(x - v[i]));
  if (d.every((x) => x === d[0])) return AZ(v.at(-1) + d[0]);
  if (d.every((x, i) => x === d[0] + i)) return AZ(v.at(-1) + d.at(-1) + 1);
  return AZ(v.at(-2) + v[2] - v[0]); // two in turn
}
function series(q, stem) {
  const t = stem.replace(/^What comes next\?\s+/, "").replace(/,\s+\?$/, "").split(/,\s\s?/);
  if (t.some((x) => /[A-Z]/.test(x))) {
    const want = letters(t);
    return { ok: q.answer === want, want };
  }
  const read = readings(t.map(num));
  const values = [...read.values()];
  if (!values.some((v) => near(v, q.answer) || (q.options && near(v, num(q.options[q.answer]))))) return { ok: false, want: [...read].join(" or ") || "no rule found" };
  const mine = q.options ? num(q.options[q.answer]) : q.answer;
  // Another rule that fits mustn't lead to another of the options (or to another typed answer).
  const rival = [...read].filter(([, v]) => !near(v, mine) && (!q.options || q.options.some((o) => near(num(o), v))));
  return rival.length ? { ok: false, want: `also ${rival.join(" ")}` } : { ok: true, want: mine };
}

/* ---------- tables ---------- */

const TABLES = [
  [/^What percentage of total (\d+) \S+ came from (.+)\?$/, (m, t) => {
    const c = column(t, t.cols.findIndex((x) => x.includes(m[1])));
    return (100 * c[m[2]]) / sum(Object.values(c));
  }],
  [/^By what percentage did (.+)’s \S+ change/, (m, t) => (column(t, 2)[m[1]] / column(t, 1)[m[1]] - 1) * 100],
  [/^What was (.+)’s \d+ \S+ per member of staff/, (m, t) => (column(t, 1)[m[1]] * 1000) / column(t, 2)[m[1]]],
  [/^If (.+)’s \S+ grows by (\d+)% a year from its (\d+) figure, what will it be in (\d+)/, (m, t) => {
    let v = column(t, t.cols.findIndex((x) => x.includes(m[3])))[m[1]];
    for (let y = +m[3]; y < +m[4]; y++) v *= 1 + +m[2] / 100;
    return v;
  }],
  [/^At £1 = [$€]([\d.]+), what was (.+)’s (\d+)/, (m, t) => column(t, t.cols.findIndex((x) => x.includes(m[3])))[m[2]] * +m[1]],
  [/^What was (.+)’s profit margin/, (m, t) => 100 - (100 * column(t, 2)[m[1]]) / column(t, 1)[m[1]]],
  [/^Across all \d /, (m, t) => (sum(Object.values(column(t, 1))) * 1000) / sum(Object.values(column(t, 2)))],
  [/^How many units does the client sell/, (m, t) => ((num(t.rows[0][1]) * 1000) / num(t.rows[2][1])) * (num(t.rows[1][1]) / 100)],
  [/^What was the churn rate/, (m, t) => (100 * num(t.rows[1][1])) / num(t.rows[0][1])],
  [/^How many units a year does the product need/, (m, t) => num(t.rows[0][1]) / (num(t.rows[1][1]) - num(t.rows[2][1]))],
];
const top = (q, t, f) => {
  const v = t.rows.map((r) => [r[0], f(r.slice(1).map(num))]).sort((a, b) => b[1] - a[1]);
  return v[0][1] === v[1][1] ? { ok: false, want: `${v[0][0]} and ${v[1][0]} tie` } : choose(q, v[0][0]);
};

function exhibit(q, stem) {
  const t = tablesOf(q.context())[0];
  if (/largest increase/.test(stem)) return top(q, t, ([a, b]) => b - a);
  if (/largest fall/.test(stem)) return top(q, t, ([a, b]) => a - b);
  if (/highest .* per member of staff/.test(stem)) return top(q, t, ([a, b]) => a / b);
  if (/^(Which channel grew fastest|By how much did total revenue)/.test(stem)) {
    const bars = byTag(q.context(), "svg")[0].getAttribute("aria-label").split(". ")[1].split("; ").map((x) => x.match(/^(\w+): 2024 (\d+), 2025 (\d+)/).slice(1));
    if (/^By/.test(stem)) return numeric(q, (100 * sum(bars.map((b) => +b[2]))) / sum(bars.map((b) => +b[1])) - 100);
    return top(q, { rows: bars }, ([a, b]) => b / a);
  }
  if (/fall in profit margin|look into first/.test(stem)) {
    const [rev, ...costs] = t.rows.map((r) => [r[0], +r[1], +r[2]]);
    const margin = (k) => 1 - sum(costs.map((c) => c[k])) / rev[k];
    if (!(margin(2) < margin(1))) return { ok: false, want: "the margin didn’t fall" };
    const most = costs.map((c) => [c[0], c[2] / rev[2] - c[1] / rev[1]]).sort((a, b) => b[1] - a[1])[0][0];
    return { ok: q.options[q.answer].toLowerCase().includes(most.toLowerCase()), want: most };
  }
  if (/client wants more customers/.test(stem)) {
    const [, lost, won] = t.rows.map((r) => num(r[1]));
    return { ok: q.options[q.answer].startsWith(won > lost ? "Find out why customers leave" : "Cut churn"), want: `${lost} lost, ${won} won` };
  }
  for (const [re, f] of TABLES) if (re.test(stem)) return numeric(q, f(stem.match(re), t));
  return null;
}

/* ---------- true, false or cannot say, from six tabs ---------- */

const STATEMENTS = [
  [/^(.+) income was higher in (\d+) than in (\d+)/, (m, d) => d.inc(m[1], m[2]) > d.inc(m[1], m[3])],
  [/^Total income in (\d+) was more than £(\S+)m/, (m, d) => d.total("Income", m[1]) > num(m[2])],
  [/^(.+) was the largest division by income in (\d+)/, (m, d) => d.rows("Income").every((r) => r[0] === m[1] || d.inc(m[1], m[2]) > d.inc(r[0], m[2]))],
  [/^(.+) income rose in (\d+) because of/, (m, d) => (d.inc(m[1], m[2]) > d.inc(m[1], m[2] - 1) ? null : false)],
  [/^Staff was the largest operating cost in (\d+)/, (m, d) => d.rows("Costs").slice(1).every((r) => d.at("Costs", "Staff", m[1]) > d.at("Costs", r[0], m[1]))],
  [/^(\w+) costs more than doubled between (\d+) and (\d+)/, (m, d) => d.at("Costs", m[1], m[3]) > 2 * d.at("Costs", m[1], m[2])],
  [/highest technology costs of any division/, () => null],
  [/market share in (\w+) was higher than in (\w+) in (\d+)/, (m, d) => d.at("Market share", m[1], m[3]) > d.at("Market share", m[2], m[3])],
  [/largest company in the (\w+) market in (\d+)/, (m, d) => (d.at("Market share", m[1], m[2]) > 50 ? true : null)],
  [/market share in (\w+) fell between (\d+) and (\d+)/, (m, d) => d.at("Market share", m[1], m[3]) < d.at("Market share", m[1], m[2])],
  [/^The number of employees in (.+) grew by more than (\d+)% in (\d+)/, (m, d) => d.at("Employees", m[1], m[3]) / d.at("Employees", m[1], m[3] - 1) - 1 > m[2] / 100],
  [/were paid more on average/, () => null],
  [/more employees at the end of (\d+) than at the end of (\d+)/, (m, d) => d.total("Employees", m[1]) > d.total("Employees", m[2])],
  // The first year shown has nothing before it, so a rise "in each of the three years" can't be read off.
  [/^Return on equity rose in each of the three years/, (m, d) => (d.roe[2] > d.roe[1] && d.roe[1] > d.roe[0] ? null : false)],
  [/^Return on equity rose in both (\d+) and (\d+)/, (m, d) => d.roe[2] > d.roe[1] && d.roe[1] > d.roe[0]],
  [/^Return on equity fell in \d+/, (m, d) => d.roe[2] < d.roe[1]],
  [/above the industry average/, () => null],
  [/expects total income to grow by at least (−?\d+)%/, (m, d) => {
    const [lo, hi] = d.outlook.match(/between (\d+)% and (\d+)%/).slice(1).map(Number);
    return num(m[1]) <= lo ? true : num(m[1]) > hi ? false : null;
  }],
  [/plans to cut jobs in (.+)\./, (m, d) => (d.outlook.includes(`add staff in ${m[1]}`) ? false : null)],
  [/plans to reduce (\w+) costs/, (m, d) => (d.outlook.includes(`reduce ${m[1]} costs`) ? true : null)],
  [/will close all of its offices/, () => null],
  [/^(.+) is expected to lead income growth/, (m, d) => d.outlook.includes(`led by ${m[1]}.`)],
];
function company(q) {
  const node = q.context();
  const panels = byClass(node, "ex-tab-panel"), names = byClass(node, "ex-tab").map((b) => b.textContent);
  const tab = Object.fromEntries(names.map((x, i) => [x, panels[i]]));
  const t = (x) => tablesOf(tab[x])[0];
  const at = (x, row, year) => num(t(x).rows.find((r) => r[0] === row)[t(x).cols.indexOf(String(year))]);
  return {
    at,
    inc: (row, year) => at("Income", row, year),
    rows: (x) => t(x).rows,
    total: (x, year) => sum(t(x).rows.map((r) => at(x, r[0], year))),
    roe: t("Return on equity").rows.map((r) => num(r[1])),
    outlook: tab.Outlook.textContent,
  };
}

/* ---------- always, sometimes or never: every group of people the statements allow ---------- */

const KINDS = ["analyst|trader|intern|manager", "late|coffee|French|offsite", "train|London|driv|chess"];
/** "Some traders do not drink coffee." → { some, subject, object, not }. */
function read(s) {
  const at = KINDS.map((k) => s.search(new RegExp(`(${k.replace("driv", "drives?")})`))).map((x, i) => [x, i]).filter(([x]) => x >= 0).sort((a, b) => a[0] - b[0]);
  const not = / not /.test(s);
  if (!/^(All|No|Some) /.test(s)) return { who: true, a: at[0][1], not };
  const word = s.match(/^\w+/)[0];
  return { word, a: at[0][1], b: at[1][1], not };
}
function logic(q) {
  const given = byTag(q.context(), "p").map((p) => read(p.textContent));
  const claim = read(stemOf(q).match(/“(.+)”/)[1]);
  const true_ = (s, people, me) => {
    if (s.who) return me[s.a] !== s.not;
    const a = people.filter((p) => p[s.a]);
    if (s.word === "All") return a.every((p) => p[s.b]);
    if (s.word === "No") return !a.some((p) => p[s.b]);
    return a.some((p) => p[s.b] !== s.not);
  };
  const types = Array.from({ length: 8 }, (_, i) => [!!(i & 1), !!(i & 2), !!(i & 4)]);
  const seen = new Set();
  for (let mask = 1; mask < 256; mask++) {
    const people = types.filter((_, i) => mask & (1 << i));
    if (![0, 1, 2].every((k) => people.some((p) => p[k]))) continue;
    for (const me of people) if (given.every((s) => true_(s, people, me))) seen.add(true_(claim, people, me));
  }
  if (!seen.size) return { ok: false, want: "the statements contradict each other" };
  return index(q, seen.size === 2 ? 1 : seen.has(true) ? 0 : 2);
}

/* ---------- five people, five days ---------- */

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
function timetable(q, stem) {
  const clues = byTag(q.context(), "li").map((x) => x.textContent);
  const askWho = /^Who /.test(stem);
  const who = askWho ? q.options : [...new Set(clues.concat(stem).join(" ").match(/[A-Z][a-z]+/g))].filter((x) => !DAYS.includes(x) && x !== "On");
  const perms = (a) => (a.length ? a.flatMap((x, i) => perms(a.toSpliced(i, 1)).map((p) => [x, ...p])) : [[]]);
  const tests = clues.map((c) => {
    let m;
    const D = (s, x) => s[who.indexOf(x)];
    if ((m = c.match(/^(\w+) is not on (\w+)\./))) return (s) => D(s, m[1]) !== DAYS.indexOf(m[2]);
    if ((m = c.match(/^(\w+) is (earlier|later) in the week than (\w+)\./))) return (s) => (m[2] === "earlier" ? D(s, m[1]) < D(s, m[3]) : D(s, m[1]) > D(s, m[3]));
    if ((m = c.match(/^(\w+) is the day before (\w+)\./))) return (s) => D(s, m[1]) + 1 === D(s, m[2]);
    if ((m = c.match(/^(\w+) and (\w+) are two days apart/))) return (s) => Math.abs(D(s, m[1]) - D(s, m[2])) === 2;
    if ((m = c.match(/^(\w+) and (\w+) are not on neighbouring days/))) return (s) => Math.abs(D(s, m[1]) - D(s, m[2])) !== 1;
    if ((m = c.match(/^(\w+) is in the middle three days/))) return (s) => D(s, m[1]) > 0 && D(s, m[1]) < 4;
    if ((m = c.match(/^(\w+) is on (\w+)\./))) return (s) => D(s, m[1]) === DAYS.indexOf(m[2]);
    throw new Error(`Unread clue "${c}"`);
  });
  if (!askWho) while (who.length < 5) who.push(`someone ${who.length}`);
  const fit = perms([0, 1, 2, 3, 4]).filter((s) => tests.every((f) => f(s)));
  const answers = new Set(fit.map((s) => (askWho ? who[s.indexOf(DAYS.indexOf(stem.match(/on (\w+)\?/)[1]))] : DAYS[s[who.findIndex((x) => stem.includes(x))]])));
  return answers.size === 1 ? choose(q, [...answers][0]) : { ok: false, want: `${answers.size} timetables fit` };
}

/* ---------- shapes ---------- */

const SHAPES = ["circle", "square", "triangle", "star"];
const BLUE = /blue/;
/** Nine tiles: read each label, then hold the rule in the explanation to them. */
function oddTile(q) {
  const t = q.options.map((o) => {
    const [, n_, fill, tone, shape] = o().getAttribute("aria-label").match(/: (\d) (filled|hollow) (\w+) (\w+?)s?$/);
    return { n: +n_, filled: fill === "filled", blue: BLUE.test(tone), shape };
  });
  const part = (s) => {
    if (/even number/.test(s)) return (x) => x.n % 2 === 0;
    if (/odd number/.test(s)) return (x) => x.n % 2 === 1;
    if (/three of them/.test(s)) return (x) => x.n === 3;
    if (/at most two/.test(s)) return (x) => x.n <= 2;
    if (/three or more/.test(s)) return (x) => x.n >= 3;
    if (/filled/.test(s)) return (x) => x.filled;
    if (/hollow/.test(s)) return (x) => !x.filled;
    if (/blue/.test(s)) return (x) => x.blue;
    if (/black|white/.test(s)) return (x) => !x.blue;
    const k = SHAPES.find((y) => s.includes(y));
    if (k) return (x) => x.shape === k;
    throw new Error(`Unread rule "${s}"`);
  };
  const text = q.explain.replace(/^The rule: /, "");
  let holds;
  if (/^Whenever/.test(text)) {
    const [a, b] = text.split(", ").map(part);
    holds = (x) => !a(x) || b(x);
  } else if (/^No tile/.test(text)) {
    const p = part(text);
    holds = (x) => !p(x);
  } else holds = part(text);
  const odd = t.map((x, i) => (holds(x) ? -1 : i)).filter((i) => i >= 0);
  return odd.length === 1 ? index(q, odd[0]) : { ok: false, want: `${odd.length} tiles break the rule` };
}

/** Where each thing on the figures goes next, from the four shown. */
function nextFigure(q) {
  const see = (label) => {
    const m = label.match(/: (filled|hollow) (\w+) at place (\d)(?:, blue dot at place (\d))?(?:, (\d) centre dots?)?/);
    return { fill: m[1], shape: SHAPES.indexOf(m[2]), a: +m[3] - 1, b: m[4] ? m[4] - 1 : null, dots: m[5] ? m[5] - 1 : null };
  };
  const f = byClass(q.context(), "fig-svg").map((s) => see(s.getAttribute("aria-label")));
  const on = (k, mod) => {
    const v = f.map((x) => x[k]);
    if (v[0] == null) return null;
    const step = (((v[1] - v[0]) % mod) + mod) % mod;
    if (!v.slice(1).every((x, i) => (v[i] + step) % mod === x)) return NaN;
    return (v[3] + step) % mod;
  };
  const want = { a: on("a", 8), b: on("b", 8), shape: on("shape", 4), dots: on("dots", 4), fill: f[0].fill === f[1].fill ? f[3].fill : f[2].fill };
  const hits = q.options.map((o, i) => [see(o().getAttribute("aria-label")), i]).filter(([x]) => Object.keys(want).every((k) => x[k] === want[k]));
  return hits.length === 1 ? index(q, hits[0][1]) : { ok: false, want: `${hits.length} options fit ${JSON.stringify(want)}` };
}

/** Every way of reading α, β and γ that fits the examples, and what each says about the gap. */
const OPS = [(t) => ({ ...t, filled: !t.filled }), (t) => ({ ...t, blue: !t.blue }), (t) => ({ ...t, shape: (t.shape + 1) % 4 }), ...[0, 1, 2, 3].map((k) => (t) => ({ ...t, shape: k }))];
const token = (s) => ({ filled: /filled/.test(s), blue: BLUE.test(s), shape: SHAPES.findIndex((x) => s.includes(x)) });
const code = (t) => `${t.filled}${t.blue}${t.shape}`;
function operator(q) {
  const rows = byClass(q.context(), "op-row").map(labels);
  const asks = rows.pop();
  const sym = (s) => ["α", "β", "γ"].findIndex((x) => s.includes(x));
  const play = (t, chain, ops) => chain.reduce((x, k) => ops[k](x), t);
  const fits = [];
  for (const a of OPS) for (const b of OPS) for (const c of OPS) if (a !== b && b !== c && a !== c && rows.every((r) => code(play(token(r[0]), r.slice(1, -1).map(sym), [a, b, c])) === code(token(r.at(-1))))) fits.push([a, b, c]);
  if (!fits.length) return { ok: false, want: "no operators fit the examples" };
  const gap = asks.indexOf("missing");
  // An option is right only if some reading makes it so; the marked one must be right in all of them, the rest in none.
  const works = (o, ops) => {
    const r = [...asks];
    r[gap] = typeof o === "function" ? o().getAttribute("aria-label") : o;
    return code(play(token(r[0]), r.slice(1, -1).map(sym), ops)) === code(token(r.at(-1)));
  };
  const always = q.options.map((o) => fits.every((ops) => works(o, ops))), ever = q.options.map((o) => fits.some((ops) => works(o, ops)));
  return { ok: always[q.answer] && ever.filter(Boolean).length === 1, want: `always ${always}, ever ${ever}` };
}

/** Fill the whole grid every way it can go: only one shape may end up in the gap. */
function latin(q) {
  const cells = byClass(q.stem(), "gg-cell"), size = Math.sqrt(cells.length);
  const names = q.options.map((o) => o().getAttribute("aria-label"));
  const g = cells.map((c) => (c.children[0] ? names.indexOf(c.children[0].getAttribute("aria-label")) : null));
  const gap = cells.findIndex((c) => c.textContent === "?");
  const free = (grid, i) => names.map((_, v) => v).filter((v) => !grid.some((x, j) => x === v && j !== i && (Math.floor(j / size) === Math.floor(i / size) || j % size === i % size)));
  const fill = (grid) => {
    let at = -1, few = null;
    grid.forEach((x, i) => {
      if (x != null) return;
      const f = free(grid, i);
      if (!few || f.length < few.length) (few = f), (at = i);
    });
    return at < 0 || few.some((v) => fill(grid.with(at, v)));
  };
  const can = free(g, gap).filter((v) => fill(g.with(gap, v)));
  return can.length === 1 ? index(q, can[0]) : { ok: false, want: `${can.length} shapes could go there` };
}

/** Which four-digit code turns the input into the output. */
function rearrange(q) {
  const [from, to] = byClass(q.stem(), "sym-row").map((r) => byTag(r, "svg").map((s) => s.getAttribute("aria-label")));
  const ops = byClass(q.stem(), "switch-op").map((x) => x.textContent);
  const hits = q.options.map((o, i) => [ops.map((x) => (x === "?" ? o : x)).reduce((row, c) => [...c].map((k) => row[k - 1]), from), i]).filter(([out]) => out.join() === to.join());
  return hits.length === 1 ? index(q, hits[0][1]) : { ok: false, want: `${hits.length} codes work` };
}

/* ---------- which one is it ---------- */

export function check(q) {
  const kind = q.kind || (q.options ? "choice" : "typed");
  const stem = stemOf(q);
  if (/Which operator|^\?$/.test(q.stemText || "")) return rearrange(q);
  if (/square marked/.test(q.stemText || "")) return latin(q);
  if (q.stemText === "How many dots?") return numeric(q, byClass(q.stem(), "dot").length);
  if (q.stemText === "The average of 48 numbers") {
    const shown = byTag(q.stem(), "span").map((x) => +x.textContent);
    return numeric(q, sum(shown) / shown.length);
  }
  if (/^Which tile doesn’t/.test(stem)) return oddTile(q);
  if (/^Which figure comes next/.test(stem)) return nextFigure(q);
  if (/^(What comes out|What went in|Which operator is missing)/.test(stem)) return operator(q);
  if (/^Taking the statements above/.test(stem)) return logic(q);
  if (/^(Who|On which day) /.test(stem) && q.context) return timetable(q, stem);
  if (q.options?.join() === "True,False,Cannot say" && byClass(q.context(), "ex-tab").some((b) => b.textContent === "Outlook")) {
    const d = company(q);
    for (const [re, f] of STATEMENTS)
      if (re.test(stem)) {
        const v = f(stem.match(re), d);
        return index(q, v === null ? 2 : v ? 0 : 1);
      }
    return null;
  }
  if (/^Which of these is most likely/.test(stem)) {
    const p = q.options.map(eventChance);
    return index(q, p.indexOf(Math.max(...p)));
  }
  if (/^Which is the smallest/.test(stem)) {
    const v = q.options.map(num);
    return index(q, v.indexOf(Math.min(...v)));
  }
  if (/what day will it be (\d+) days after tomorrow/.test(stem)) {
    const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const [, ago, was, on] = stem.match(/^If (yesterday|\d days ago) was (\w+), .* (\d+) days after/);
    return choose(q, week[(week.indexOf(was) + (ago === "yesterday" ? 1 : parseInt(ago)) + 1 + +on) % 7]);
  }
  if (/,\s+\?$/.test(stem)) return series(q, stem);
  if (q.context && kind === "choice") {
    const node = q.context();
    if (byTag(node, "table").length || byClass(node, "ex-chart").length) return exhibit(q, stem);
  }
  for (const [re, f] of [...WORDS, ...CHANCES]) if (re.test(stem)) return numeric(q, f(stem.match(re)));
  const v = sums(stem.replace(/^What is (√)/, "$1"));
  return v == null ? null : numeric(q, v);
}
