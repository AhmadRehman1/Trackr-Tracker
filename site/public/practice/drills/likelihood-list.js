import { fmt } from "../engine.js";
import { C } from "./probability.js";

// Four outcomes: which is most likely? Every chance is worked out exactly,
// and the four are kept far enough apart that one is clearly ahead.

const EVENTS = [
  (r) => { const n = r.int(2, 5); return [`At least one six in ${n} rolls of a die`, 1 - (5 / 6) ** n]; },
  (r) => { const k = r.int(2, 12); return [`A total of ${k} with two dice`, (6 - Math.abs(7 - k)) / 36]; },
  (r) => { const n = r.int(3, 6), k = r.int(1, n - 1); return [`Exactly ${k} head${k > 1 ? "s" : ""} in ${n} coin tosses`, C(n, k) / 2 ** n]; },
  () => ["Two cards from a deck are the same colour", 25 / 51],
  () => ["Two cards from a deck are the same suit", 12 / 51],
  () => ["A card from a deck is a picture card (J, Q or K)", 12 / 52],
  () => ["A card from a deck is a heart or an ace", 16 / 52],
  (r) => { const n = r.int(2, 4); return [`${n} coin tosses all land the same way`, 2 / 2 ** n]; },
  () => ["Three dice all show different numbers", (6 * 5 * 4) / 216],
  () => ["Two dice show a double", 1 / 6],
  () => ["The product of two dice is even", 3 / 4],
  () => ["The higher of two dice is 6", 11 / 36],
  () => ["Two dice differ by exactly 1", 10 / 36],
  (r) => { const n = r.int(4, 6); return [`At least one head in ${n} coin tosses`, 1 - 1 / 2 ** n]; },
  () => ["A random whole number from 1 to 100 is a multiple of 3 or 5", 47 / 100],
  () => ["Of 4 people, at least two share a birth month", 1 - (12 * 11 * 10 * 9) / 12 ** 4],
  () => ["Two cards from a deck include at least one ace", 1 - (48 * 47) / (52 * 51)],
  () => ["Five coin tosses give more heads than tails", 1 / 2],
  () => ["A die shows a prime number", 1 / 2],
  () => ["Three coin tosses give at least two heads", 1 / 2],
  () => ["The sum of two dice is at least 10", 6 / 36],
  () => ["A family of three children has at least one girl", 7 / 8],
];

function question(r) {
  for (;;) {
    const picks = r.shuffle(EVENTS).slice(0, 4).map((f) => f(r));
    const ps = picks.map((x) => x[1]).sort((a, b) => b - a);
    if (ps[0] - ps[1] < 0.03 || new Set(picks.map((x) => x[0])).size < 4) continue;
    const best = picks.reduce((b, x, i) => (x[1] > picks[b][1] ? i : b), 0);
    return {
      stem: "Which of these is most likely?",
      options: picks.map((x) => x[0]),
      answer: best,
      topic: "Most likely",
      explain: picks.map((x) => `${x[0]}: ${fmt(x[1], 3)}`).join(". ") + ".",
    };
  }
}

export default {
  id: "likelihood-list",
  name: "Most likely",
  kind: "paper",
  before: "Rough each chance out in your head. You need the order, not the exact values.",
  formats: [{ id: "standard", label: "Fifteen sets", facts: ["15 questions", "1:00 each", "pick the most likely of four"], perQuestion: 60, build: (r) => Array.from({ length: 15 }, () => question(r)) }],
};
