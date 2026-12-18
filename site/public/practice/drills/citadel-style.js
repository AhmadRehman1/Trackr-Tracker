import { draw, Q, typed } from "./_quant.js";

const NAMES = ["maxTwoDice", "reroll", "choose", "anagram", "boys", "exactHeads", "bayes", "varSum", "slope", "upDown", "product", "percentOf", "linear", "geomSum", "waitFace", "sameSuit"];

export default {
  id: "citadel-style",
  name: "Hedge fund quant test",
  kind: "paper",
  before: "No going back: once you move on, the answer is locked. One question is a t-statistic.",
  formats: [
    {
      id: "standard",
      label: "Thirty minutes",
      facts: ["15 questions", "30:00", "typed exact answers", "no going back"],
      blurb: "Statistics (a t-test, regression, variance), probability and arithmetic, typed in, in a fixed order.",
      time: 1800,
      build: (r) => {
        const qs = draw(r, NAMES, 14).map(typed);
        qs.splice(r.int(4, 12), 0, typed(Q.tStat(r)));
        return qs;
      },
    },
  ],
};
