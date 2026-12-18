import { EASY, HARD, choiceQuestion } from "./_seq.js";

export default {
  id: "sequences-test",
  name: "Sequences paper",
  kind: "paper",
  formats: [
    {
      id: "paper",
      label: "Full paper",
      facts: ["26 questions", "25:00", "five options", "+1 right, −1 wrong, 0 blank", "go back and change answers"],
      blurb: "Easy questions first, then the hard families. Flag what you skip, come back to it, and nothing is marked until you finish.",
      time: 1500,
      nav: "free",
      marking: { right: 1, wrong: -1, skip: 0 },
      build: (r) => [...Array.from({ length: 12 }, () => choiceQuestion(r, EASY)), ...Array.from({ length: 14 }, () => choiceQuestion(r, HARD))],
    },
  ],
};
