import { sprintSum } from "./_arith.js";
import { letterSeries } from "./_letters.js";
import { typedQuestion, EASY } from "./_seq.js";
import { choice, draw } from "./_quant.js";
import { FAM } from "./probability.js";
import { intervalQuestion } from "./_interval.js";

// A market maker's four-part first test: a sprint of sums, number and
// letter series, probability with a penalty for guessing, and one estimate.

const ESTIMATES = [
  { stem: "How many seconds are there in a (non-leap) year?", answer: 31536000, unit: "seconds", explain: "365 × 24 × 3,600 = 31,536,000, about π × 10⁷." },
  { stem: "How far is it from London to New York in a straight line, in kilometres?", answer: 5570, unit: "km", explain: "About 5,570 km (3,460 miles): a flight of seven to eight hours at around 800 km/h." },
  { stem: "How tall is the Eiffel Tower, in metres, including its antennas?", answer: 330, unit: "m", explain: "About 330 m; it was 300 m when it opened in 1889." },
  { stem: "How many minutes are there in a week?", answer: 10080, unit: "minutes", explain: "7 × 24 × 60 = 10,080." },
  { stem: "What is 2 to the power 30?", answer: 1073741824, unit: "", explain: "2¹⁰ = 1,024, so 2³⁰ = 1,024³ ≈ 1.07 billion." },
  { stem: "How many days are there in 40 years?", answer: 14610, unit: "days", explain: "40 × 365 + 10 leap days = 14,610." },
];

export default {
  id: "maven-style",
  name: "Market maker four-part test",
  kind: "paper",
  before: "Four sections in a row, each with its own clock and rules. The probability section takes a point off for a wrong answer.",
  formats: [
    {
      id: "standard",
      label: "The full test",
      facts: ["4 sections", "about 43:00", "sums, series, probability, estimate"],
      briefSecs: 20,
      sections: [
        { name: "Mental arithmetic", short: "Sums", facts: ["50 sums", "5:00", "typed", "moves on when right"], brief: "Whole-number sums. Each moves on as soon as the answer is right.", time: 300, autoSubmit: true, skip: true, liveScore: true, unit: "right", build: (r) => Array.from({ length: 50 }, () => sprintSum(r)) },
        { name: "Number and letter series", short: "Series", facts: ["30 series", "6:00", "typed"], brief: "Find the next term. Letters stand for their place in the alphabet (A = 1).", time: 360, build: (r) => Array.from({ length: 30 }, (_, i) => (i % 3 === 2 ? letterSeries(r) : typedQuestion(r, EASY))) },
        { name: "Probability", short: "Probability", facts: ["18 questions", "30:00", "+1 right, −1 wrong", "skip for free"], brief: "Five options each. Skip anything you’d only be guessing.", time: 1800, marking: { right: 1, wrong: -1 }, build: (r) => Array.from({ length: 18 }, (_, i) => (i % 2 ? FAM[r.pick(Object.keys(FAM))](r) : choice(r, draw(r, ["maxTwoDice", "reroll", "boys", "bayes", "sameSuit", "exactHeads", "meet", "coinRun", "waitFace", "stickBreak"], 1)[0]))) },
        { name: "Estimate", short: "Estimate", facts: ["1 question", "2:00", "give a range"], brief: "Give a range you’re 90% sure holds the answer. Narrower scores more, but only if it’s right.", time: 120, unscored: true, build: (r) => [intervalQuestion({ ...r.pick(ESTIMATES), topic: "Estimate" }, 10)] },
      ],
    },
  ],
};
