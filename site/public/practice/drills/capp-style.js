import { numerical, sjtRank, sliders } from "./_employer.js";

export default {
  id: "capp-style",
  name: "Strengths-based assessment",
  kind: "paper",
  before: "Three parts: ranked scenarios, work-style questions that aren’t scored, and short numerical items on a clock each.",
  formats: [
    {
      id: "standard",
      label: "The full assessment",
      facts: ["3 parts", "12 scenarios", "20 work-style pairs", "12 numerical items"],
      briefSecs: 20,
      sections: [
        { name: "Situational judgement", short: "Scenarios", facts: ["12 scenarios", "untimed (15:00 cap)", "rank four responses"], brief: "Rank the responses from most to least effective.", time: 900, build: (r) => sjtRank(r, 12) },
        { name: "Work style", short: "Work style", facts: ["20 pairs", "not scored"], brief: "Answer quickly and honestly. There are no right answers, so this part isn’t scored.", time: 600, unscored: true, skip: false, review: false, build: (r) => sliders(r, 20) },
        { name: "Numerical reasoning", short: "Numerical", facts: ["12 items", "1:30 each", "calculator"], brief: "Each item has its own clock and moves on when it runs out.", perQuestion: 90, calculator: true, build: (r) => numerical(r, 12) },
      ],
    },
  ],
};
