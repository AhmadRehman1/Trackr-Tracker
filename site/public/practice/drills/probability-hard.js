import { choice, Q } from "./_quant.js";
import { FAM } from "./probability.js";

// Harder probability, thirty questions on a clock each: the closest of the
// options counts, and a wrong pick costs a point.

const MINE = ["maxTwoDice", "minTwoDice", "reroll", "coinRun", "boys", "bayes", "sameSuit", "stickBreak", "meet", "exactHeads", "waitFace", "geomSum"];
const THEIRS = ["twoCards", "atLeastOneAce", "bayes", "waits", "ruin", "birthday", "urn", "diceAtLeast"];

function next(r) {
  if (r.chance(0.5)) return choice(r, Q[r.pick(MINE)](r));
  return FAM[r.pick(THEIRS)](r);
}

export default {
  id: "probability-hard",
  name: "Probability, harder",
  kind: "paper",
  before: "Pick the option closest to the true answer. Rough working beats exact working when the clock is short.",
  formats: [
    {
      id: "standard",
      label: "Thirty questions",
      facts: ["30 questions", "1:30 each", "+1 right, −1 wrong", "skip for free"],
      blurb: "Expected values, conditional probability, waits and random walks, each on its own 90-second clock.",
      perQuestion: 90,
      marking: { right: 1, wrong: -1 },
      liveScore: true,
      unit: "points",
      build: (r) => Array.from({ length: 30 }, () => next(r)),
    },
  ],
};
