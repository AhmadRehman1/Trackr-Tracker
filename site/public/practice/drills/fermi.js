import { intervalQuestion, intervalResult } from "./_interval.js";

// Estimation questions with settled answers: physical constants, counts
// that follow from arithmetic, and figures from official statistics
// (rounded, with the source year where it moves).

const BANK = [
  ["How many seconds are there in a (non-leap) year?", 31536000, "", "365 × 24 × 60 × 60."],
  ["How many minutes are there in a week?", 10080, "", "7 × 24 × 60."],
  ["How many hours are there in a leap year?", 8784, "", "366 × 24."],
  ["How many times does a heart beating 70 times a minute beat in a day?", 100800, "", "70 × 60 × 24."],
  ["What is 2 to the power 20?", 1048576, "", "2¹⁰ = 1,024, squared."],
  ["What is 10 factorial (10!)?", 3628800, "", "10 × 9 × … × 1."],
  ["What is 3 to the power 10?", 59049, "", "3⁵ = 243, squared."],
  ["How many different 5-card hands can be dealt from a 52-card deck?", 2598960, "", "C(52,5)."],
  ["How many squares of any size are on a chessboard?", 204, "", "1² + 2² + … + 8² = 204."],
  ["What is the sum of the whole numbers from 1 to 1,000?", 500500, "", "1,000 × 1,001 ÷ 2."],
  ["How many prime numbers are there below 100?", 25, "", "2, 3, 5, 7, … 97."],
  ["How many days are there in 100 years of the Gregorian calendar (including leap years, a typical century)?", 36524, "days", "100 × 365 + 24 leap days."],
  ["How high is Mount Everest, in metres?", 8849, "m", "8,849 m (2020 survey)."],
  ["How far is the Moon from the Earth on average, in kilometres?", 384400, "km", "About 384,400 km."],
  ["How far is the Sun from the Earth on average, in millions of kilometres?", 149.6, "million km", "About 149.6 million km."],
  ["What is the circumference of the Earth at the equator, in kilometres?", 40075, "km", "About 40,075 km."],
  ["What is the speed of light, in kilometres per second?", 299792, "km/s", "299,792 km/s."],
  ["How far does light travel in a year, in trillions of kilometres?", 9.46, "trillion km", "About 9.46 trillion km."],
  ["How long is a marathon, in kilometres?", 42.195, "km", "42.195 km."],
  ["How many bones are in the adult human body?", 206, "", "206."],
  ["How many keys are on a standard piano?", 88, "", "88."],
  ["How many elements are in the periodic table?", 118, "", "118."],
  ["How many member states does the United Nations have?", 193, "", "193."],
  ["How many stations does the London Underground serve?", 272, "", "272."],
  ["How long is the River Thames, in kilometres?", 346, "km", "About 346 km."],
  ["How long is the Nile, in kilometres?", 6650, "km", "About 6,650 km."],
  ["How tall is the Eiffel Tower, in metres (to its tip)?", 330, "m", "About 330 m."],
  ["How tall is the Shard in London, in metres?", 310, "m", "About 310 m."],
  ["How long is the M25 around London, in kilometres?", 188, "km", "About 188 km (117 miles)."],
  ["What was the population of the UK in mid-2023, in millions?", 68.3, "million", "68.3 million (ONS, mid-2023)."],
  ["What is the population of the world in 2024, in billions?", 8.1, "billion", "About 8.1 billion (UN)."],
  ["What was the population of the United States in 2023, in millions?", 335, "million", "About 335 million (US Census estimate)."],
  ["What is the land area of the UK, in thousands of square kilometres?", 243, "thousand km²", "About 243,000 km²."],
  ["How far is it from London to New York, in kilometres (great circle)?", 5570, "km", "About 5,570 km."],
  ["How much does a £1 coin weigh, in grams?", 8.75, "g", "8.75 g."],
  ["How many seconds are there in a day?", 86400, "", "24 × 60 × 60."],
  ["How many possible 4-digit PINs are there (0000 to 9999)?", 10000, "", "10⁴."],
  ["What is 17 × 23 × 31?", 12121, "", "17 × 23 = 391, × 31 = 12,121."],
  ["How many ways can 6 people stand in a line?", 720, "", "6! = 720."],
  ["How many litres of water does a bath of 1.5 m × 0.7 m filled 0.4 m deep hold?", 420, "litres", "1.5 × 0.7 × 0.4 = 0.42 m³ = 420 litres."],
];

function paper(r) {
  return r.shuffle(BANK).slice(0, 8).map(([stem, answer, unit, why]) => ({
    ...intervalQuestion({ stem: `${stem} Give a range you’re 90% sure of.`, answer, unit, explain: why, topic: "Estimates" }, 10),
    hint: "You can type 68m, 2.5bn or 40k.",
  }));
}

export default {
  id: "fermi",
  name: "Fermi estimation",
  kind: "paper",
  before: "Type a low and a high. A hit scores low ÷ high out of 10, so a tight range that still holds the answer pays most.",
  formats: [
    { id: "45s", label: "45 seconds each", facts: ["8 questions", "0:45 each", "a low and a high"], perQuestion: 45, build: paper, result: intervalResult },
    { id: "90s", label: "90 seconds each", facts: ["8 questions", "1:30 each", "a low and a high"], perQuestion: 90, build: paper, result: intervalResult },
  ],
};
