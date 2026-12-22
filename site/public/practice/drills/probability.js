import { fmt, frac, gcd, numberOptions } from "../engine.js";

// Probability questions with exact answers, from the families trading
// firms ask: dice, cards, coins, Bayes, expected waits, gambler's ruin and
// the birthday problem. Five options each, and the wrong ones are what the
// usual mistakes give (with replacement instead of without, the
// complement, an order that shouldn't matter).

export const C = (n, k) => {
  if (k < 0 || k > n) return 0;
  let v = 1;
  for (let i = 1; i <= k; i++) v = (v * (n - k + i)) / i;
  return Math.round(v);
};
export const asFrac = (v, maxD = 100000) => {
  for (let d = 1; d <= maxD; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-10) return frac(n, d);
  }
  return fmt(v, 4);
};

function choice(r, value, traps, stem, explain, topic, show = asFrac) {
  const { options, answer } = numberOptions(r, value, { traps, dp: 6, spread: 0.25, show, min: 0, max: / chance /.test(stem) ? 0.999 : Infinity });
  return { stem, options, answer, explain, topic, optionsClass: "is-row" };
}

export const FAM = {
  diceSum(r) {
    const k = r.int(3, 11);
    const ways = 6 - Math.abs(7 - k);
    return choice(r, ways / 36, [(ways + 1) / 36, (ways - 1) / 36, 1 / 11, ways / 18, 1 - ways / 36], `Two fair dice are rolled. What is the chance their total is ${k}?`, `${ways} of the 36 equally likely pairs total ${k}: ${frac(ways, 36)}.`, "Dice");
  },
  diceAtLeast(r) {
    const n = r.int(2, 4);
    const v = 1 - (5 / 6) ** n;
    return choice(r, v, [n / 6, (1 / 6) ** n, 1 - (1 / 6) ** n, (5 / 6) ** n], `A fair die is rolled ${n} times. What is the chance of at least one six?`, `1 − (5/6)^${n} = ${asFrac(v)}. Work out the chance of no six and subtract it.`, "Dice");
  },
  twoCards(r) {
    const [what, good] = r.pick([["hearts", 13], ["aces", 4], ["picture cards (J, Q, K)", 12]]);
    const v = (good / 52) * ((good - 1) / 51);
    return choice(r, v, [(good / 52) ** 2, (good / 52) * (good / 51), (2 * good) / 52, ((good - 1) / 51) ** 2], `Two cards are drawn from a shuffled deck without replacement. What is the chance both are ${what}?`, `${good}/52 × ${good - 1}/51 = ${asFrac(v)}. The second draw has one fewer of them and one fewer card.`, "Cards");
  },
  atLeastOneAce(r) {
    const n = r.pick([2, 3]);
    let none = 1;
    for (let i = 0; i < n; i++) none *= (48 - i) / (52 - i);
    const v = 1 - none;
    return choice(r, v, [(4 * n) / 52, 1 - (48 / 52) ** n, none, n / 13], `${n} cards are dealt from a shuffled deck. What is the chance at least one is an ace?`, `1 − (48/52 × 47/51${n === 3 ? " × 46/50" : ""}) = ${asFrac(v)}.`, "Cards");
  },
  coins(r) {
    const n = r.int(4, 6), k = r.int(1, n - 1);
    const v = C(n, k) / 2 ** n;
    return choice(r, v, [1 / 2 ** n, k / n, C(n, k) / 2 ** (n - 1), 1 / (n + 1)], `A fair coin is tossed ${n} times. What is the chance of exactly ${k} head${k > 1 ? "s" : ""}?`, `C(${n},${k}) = ${C(n, k)} arrangements out of 2^${n} = ${2 ** n}: ${asFrac(v)}.`, "Coins and counting");
  },
  bayes(r) {
    const prev = r.pick([1, 2, 5, 10]), sens = r.pick([90, 95, 99]), fp = r.pick([5, 10, 20]);
    const v = (prev * sens) / (prev * sens + (100 - prev) * fp);
    return choice(r, v, [sens / 100, prev / 100, 1 - fp / 100, (prev * sens) / 10000], `${prev}% of people have a condition. A test catches ${sens}% of those who have it, and wrongly flags ${fp}% of those who don’t. Someone tests positive. What is the chance they have the condition?`, `True positives ${prev} × ${sens}% against false positives ${100 - prev} × ${fp}%: ${fmt(prev * sens / 100, 2)} ÷ (${fmt(prev * sens / 100, 2)} + ${fmt(((100 - prev) * fp) / 100, 2)}) ≈ ${fmt(v, 3)}.`, "Bayes", (x) => fmt(x, 3));
  },
  waits(r) {
    const [stem, v, traps, why] = r.pick([
      ["How many tosses of a fair coin do you expect until the first head?", 2, [1, 1.5, 3, 4], "Each toss is a head half the time, so on average 1 ÷ ½ = 2."],
      ["How many rolls of a fair die do you expect until the first six?", 6, [3.5, 5, 7, 36], "1 ÷ (1/6) = 6."],
      ["How many tosses of a fair coin do you expect until two heads in a row?", 6, [4, 3, 8, 5], "From the start, E = 6: set up states (no head, one head) and solve E₀ = 1 + ½E₁ + ½E₀, E₁ = 1 + ½E₀."],
      ["How many tosses of a fair coin do you expect until a head followed by a tail?", 4, [6, 3, 2, 5], "Wait for a head (2 tosses on average), then for a tail (2 more): 4."],
      ["How many rolls of a fair die do you expect until every face has appeared?", 14.7, [6, 12, 21, 36], "6/6 + 6/5 + 6/4 + 6/3 + 6/2 + 6/1 = 14.7."],
    ]);
    return choice(r, v, traps, stem, why, "Expected value", (x) => fmt(x, 1));
  },
  maxDice(r) {
    const v = 161 / 36;
    return choice(r, v, [3.5, 4, 5, 4.25], "Two fair dice are rolled. What is the expected value of the higher of the two?", "P(max = k) = (2k − 1)/36. Σ k(2k − 1)/36 = 161/36 ≈ 4.47.", "Expected value", (x) => fmt(x, 2));
  },
  ruin(r) {
    const fair = r.chance(0.5);
    // A long shot at £20 is 0.000 to three places, which is no answer at all.
    const N = r.pick(fair ? [5, 8, 10, 20] : [5, 8, 10]), i = r.int(!fair && N === 10 ? 2 : 1, N - 1);
    if (fair) return choice(r, i / N, [0.5, (N - i) / N, i / (N + i), 1 / N], `You start with £${i} and bet £1 on fair coin tosses until you have £${N} or nothing. What is the chance you reach £${N}?`, `In a fair game your expected money stays at £${i}, so P × ${N} = ${i}: ${asFrac(i / N)}.`, "Random walks");
    const p = 0.4, q = 0.6, ratio = q / p;
    const v = (ratio ** i - 1) / (ratio ** N - 1);
    return choice(r, v, [i / N, 0.4, (p / q) ** (N - i), 1 - v], `You start with £${i} and bet £1 a time, winning each bet with chance 0.4, until you have £${N} or nothing. What is the chance you reach £${N}?`, `With r = q/p = 1.5: (rⁱ − 1)/(rᴺ − 1) = ${fmt(v, 3)}.`, "Random walks", (x) => fmt(x, 3));
  },
  birthday(r) {
    const m = r.pick([10, 12, 20]), n = r.int(3, 5);
    let same = 1;
    for (let k = 0; k < n; k++) same *= (m - k) / m;
    const v = 1 - same;
    return choice(r, v, [same, n / m, C(n, 2) / m, 1 - ((m - 1) / m) ** n], `${n} people each pick a whole number from 1 to ${m} at random. What is the chance at least two pick the same number?`, `1 − (${m}/${m} × ${m - 1}/${m}${n > 2 ? ` × …` : ""}) = ${fmt(v, 3)}.`, "Coins and counting", (x) => fmt(x, 3));
  },
  urn(r) {
    const red = r.int(2, 6), blue = r.int(2, 6);
    const tot = red + blue;
    const v = ((red / tot) * (blue / (tot - 1))) * 2;
    return choice(r, v, [(red / tot) * (blue / (tot - 1)), 2 * (red / tot) * (blue / tot), 0.5, (red * blue) / (tot * tot)], `A bag has ${red} red and ${blue} blue balls. Two are taken out without replacement. What is the chance they are different colours?`, `Red then blue or blue then red: 2 × ${red}/${tot} × ${blue}/${tot - 1} = ${asFrac(v)}.`, "Coins and counting");
  },
  sumDice(r) {
    const n = r.int(3, 10);
    return choice(r, 3.5 * n, [3 * n, 3.5 * n + 3.5, 6 * n, 4 * n], `${n} fair dice are rolled. What is the expected total?`, `Each die averages 3.5, and expectations add: ${n} × 3.5 = ${fmt(3.5 * n, 1)}.`, "Expected value", (x) => fmt(x, 1));
  },
};

const WARM = ["sumDice", "diceSum"];
const MAIN = Object.keys(FAM).filter((k) => !WARM.includes(k));

export default {
  id: "probability",
  name: "Probability",
  kind: "paper",
  formats: [
    {
      id: "standard",
      label: "Six minutes",
      facts: ["6:00", "five options", "+1 right, −1 wrong", "skip for free", "no going back"],
      blurb: "Two warm-ups, then cards, dice, coins, Bayes, expected waits, random walks and the birthday problem.",
      endless: true,
      time: 360,
      marking: { right: 1, wrong: -1 },
      liveScore: true,
      unit: "points",
      next: (r, n) => FAM[n < 2 ? WARM[n] : r.pick(MAIN)](r),
    },
  ],
};

export { gcd };
