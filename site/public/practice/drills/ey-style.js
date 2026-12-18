import { numerical, sjtMostLeast, sliders } from "./_employer.js";

export default {
  id: "ey-style",
  name: "Professional services assessment",
  kind: "paper",
  before: "Three parts: most and least likely responses, work-style questions that aren’t scored, and numerical items.",
  formats: [
    {
      id: "standard",
      label: "The full assessment",
      facts: ["3 parts", "12 scenarios", "20 work-style pairs", "12 numerical items"],
      briefSecs: 20,
      sections: [
        { name: "Situational judgement", short: "Scenarios", facts: ["12 scenarios", "15:00", "most and least likely"], brief: "For each scenario, pick the response you’d be most likely to give and the one you’d be least likely to give.", time: 900, build: (r) => sjtMostLeast(r, 12) },
        { name: "Work style", short: "Work style", facts: ["20 pairs", "not scored"], brief: "There are no right answers, so this part isn’t scored.", time: 600, unscored: true, skip: false, review: false, build: (r) => sliders(r, 20) },
        { name: "Numerical reasoning", short: "Numerical", facts: ["12 items", "18:00", "calculator"], brief: "Charts and tables. A calculator is allowed.", time: 1080, calculator: true, build: (r) => numerical(r, 12) },
      ],
    },
  ],
};
