import { EASY, typedQuestion } from "./_seq.js";

export default {
  id: "sequences",
  name: "Number sequences",
  kind: "paper",
  formats: [
    {
      id: "sprint-120",
      label: "2 minutes",
      facts: ["2:00", "type the next term", "skip any time"],
      blurb: "Differences, ratios, squares, primes, alternating steps and two sequences taking turns. Press Enter to answer; a wrong answer moves on and scores nothing.",
      endless: true,
      time: 120,
      liveScore: true,
      unit: "right",
      next: (r) => typedQuestion(r, EASY),
    },
    {
      id: "sprint-300",
      label: "5 minutes",
      facts: ["5:00", "type the next term", "skip any time"],
      endless: true,
      time: 300,
      liveScore: true,
      unit: "right",
      next: (r) => typedQuestion(r, EASY),
    },
  ],
};
