import { examTyped } from "./_arith.js";
import { typedQuestion, HARD } from "./_seq.js";
import { choice, draw } from "./_quant.js";

export default {
  id: "gsa-style",
  name: "Quant fund numerical test",
  kind: "paper",
  before: "Three sections, each with its own clock. No calculator.",
  formats: [
    {
      id: "standard",
      label: "The full test",
      facts: ["25 questions", "40:00 in all", "three sections"],
      briefSecs: 20,
      sections: [
        { name: "Arithmetic", short: "Arithmetic", facts: ["10 questions", "10:00", "typed"], brief: "Products, divisions, decimals and percentages. Type the exact answer.", time: 600, build: (r) => Array.from({ length: 10 }, () => examTyped(r, ["product", "divide", "decimal", "percent", "fraction"])) },
        { name: "Number series", short: "Series", facts: ["8 questions", "15:00", "typed"], brief: "Find the next term. Some series interleave two rules.", time: 900, build: (r) => Array.from({ length: 8 }, () => typedQuestion(r, HARD, "Number series")) },
        { name: "Probability", short: "Probability", facts: ["7 questions", "15:00", "five options"], brief: "Pick the right value from five.", time: 900, build: (r) => draw(r, ["maxTwoDice", "reroll", "boys", "bayes", "sameSuit", "exactHeads", "meet", "coinRun", "waitFace"], 7).map((q) => choice(r, q)) },
      ],
    },
  ],
};
