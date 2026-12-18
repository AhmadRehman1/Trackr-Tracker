import { draw, typed } from "./_quant.js";

const NAMES = ["maxTwoDice", "reroll", "coinRun", "choose", "anagram", "boys", "exactHeads", "sameSuit", "bayes", "waitFace", "varSum", "upDown", "sumTo", "product", "percentOf", "stickBreak", "meet", "linear", "geomSum", "minTwoDice"];

export default {
  id: "sig-style-quant",
  name: "Options firm quant test",
  kind: "paper",
  before: "Every answer is typed. Fractions are fine. No calculator: work on paper.",
  formats: [
    {
      id: "standard",
      label: "The hour-long paper",
      facts: ["17 questions", "60:00", "typed exact answers", "move back and forth"],
      blurb: "Probability, expected value, counting and mental arithmetic, the way an options trading firm sets its first test.",
      time: 3600,
      nav: "free",
      build: (r) => draw(r, NAMES, 17).map(typed),
    },
  ],
};
