import { HARD, typedQuestion } from "./_seq.js";

export default {
  id: "sequences-hard",
  name: "Number sequences (hard)",
  kind: "paper",
  formats: [
    {
      id: "sprint-180",
      label: "3 minutes",
      facts: ["3:00", "type the next term", "fractions as 5/8", "skip any time"],
      blurb: "Cycles of three operations, terms built from the two before, prime steps, powers with a twist and fraction runs that only show their pattern over one denominator.",
      endless: true,
      time: 180,
      liveScore: true,
      unit: "right",
      next: (r) => typedQuestion(r, HARD),
    },
  ],
};
