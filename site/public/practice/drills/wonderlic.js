import { fmt, frac, numberOptions } from "../engine.js";
import { choiceQuestion, EASY } from "./_seq.js";
import { letterSeries } from "./_letters.js";

// Fifty short questions of every kind in twelve minutes: words, sums,
// series, days and dates, simple logic. Nobody is meant to finish.

const WORDS = [
  ["Which word means the same as BRIEF?", ["Short", "Strong", "Polite", "Distant"]],
  ["Which word means the same as AMPLE?", ["Plenty", "Sample", "Tidy", "Narrow"]],
  ["Which word means the opposite of SCARCE?", ["Abundant", "Rare", "Frightened", "Small"]],
  ["Which word means the opposite of CONCEAL?", ["Reveal", "Hide", "Receive", "Conclude"]],
  ["Which word means the same as CANDID?", ["Frank", "Sweet", "Hidden", "Careful"]],
  ["Which word means the opposite of ASCEND?", ["Descend", "Climb", "Extend", "Agree"]],
  ["Which word means the same as PROMPT?", ["Punctual", "Proud", "Slow", "Prone"]],
  ["Which word means the opposite of OPTIMISTIC?", ["Pessimistic", "Hopeful", "Realistic", "Cheerful"]],
  ["Which is the odd one out?", ["Carrot", "Apple", "Pear", "Plum"]],
  ["Which is the odd one out?", ["Kilogram", "Metre", "Mile", "Inch"]],
  ["Which is the odd one out?", ["Trumpet", "Violin", "Cello", "Harp"]],
  ["Which is the odd one out?", ["Brazil", "Lisbon", "Madrid", "Rome"]],
  ["HAND is to GLOVE as FOOT is to …", ["Sock", "Toe", "Leg", "Walk"]],
  ["BOOK is to READ as SONG is to …", ["Listen", "Paper", "Music", "Write"]],
  ["HOUR is to DAY as MONTH is to …", ["Year", "Week", "Minute", "Calendar"]],
  ["Which word means the same as ROBUST?", ["Sturdy", "Rude", "Fragile", "Quick"]],
];
const WHY = {
  "Carrot": "Carrot is a vegetable; the others are fruit.",
  "Kilogram": "Kilogram measures weight; the others measure length.",
  "Trumpet": "Trumpet is a brass instrument; the others have strings.",
  "Brazil": "Brazil is a country; the others are capital cities.",
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const MAKERS = {
  word(r) {
    const [stem, opts] = r.pick(WORDS);
    const order = r.shuffle([0, 1, 2, 3]);
    return { stem, options: order.map((k) => opts[k]), answer: order.indexOf(0), topic: "Words", explain: WHY[opts[0]] || `${opts[0]}.` };
  },
  price(r) {
    const p = r.pick([20, 40, 60, 80, 120, 150]), off = r.pick([10, 15, 20, 25, 30]);
    const v = p * (1 - off / 100);
    const { options, answer } = numberOptions(r, v, { traps: [p - off, p * (off / 100), p * (1 + off / 100)], count: 4, show: (x) => `£${fmt(x, 2)}` });
    return { stem: `A coat costs £${p}. In a sale it is ${off}% off. What does it cost in the sale?`, options, answer, optionsClass: "is-row", topic: "Sums", explain: `${off}% of £${p} is £${fmt((p * off) / 100, 2)}; £${p} − that = £${fmt(v, 2)}.` };
  },
  speed(r) {
    const s = r.pick([30, 40, 45, 50, 60]), m = r.pick([20, 30, 40, 45, 90]);
    const v = (s * m) / 60;
    const { options, answer } = numberOptions(r, v, { traps: [s * m, s / m, (s * 60) / m], count: 4, show: (x) => `${fmt(x, 1)} miles`, min: 0 });
    return { stem: `A car travels at ${s} miles an hour for ${m} minutes. How far does it go?`, options, answer, optionsClass: "is-row", topic: "Sums", explain: `${s} × ${m}/60 = ${fmt(v, 1)} miles.` };
  },
  share(r) {
    const a = r.int(1, 4), b = r.int(2, 5), tot = (a + b) * r.int(3, 20);
    const v = (tot * a) / (a + b);
    const { options, answer } = numberOptions(r, v, { traps: [tot / a, tot - v, tot / (a + b)], count: 4, show: (x) => `£${fmt(x, 2)}` });
    return { stem: `£${tot} is shared between Ana and Ben in the ratio ${a} : ${b}. How much does Ana get?`, options, answer, optionsClass: "is-row", topic: "Sums", explain: `${a + b} parts of £${fmt(tot / (a + b), 2)}; Ana has ${a}.` };
  },
  smallest(r) {
    const vals = r.shuffle([[1, 3], [2, 7], [3, 8], [5, 16], [4, 11], [3, 10], [2, 5], [7, 20]]).slice(0, 4);
    const v = vals.map(([n, d]) => n / d);
    const k = v.indexOf(Math.min(...v));
    return { stem: "Which is the smallest?", options: vals.map(([n, d]) => frac(n, d)), answer: k, optionsClass: "is-row", topic: "Numbers", explain: vals.map(([n, d]) => `${frac(n, d)} ≈ ${fmt(n / d, 3)}`).join(", ") + "." };
  },
  day(r) {
    const today = r.int(0, 6), back = r.int(1, 3), fwd = r.int(2, 9);
    const ans = (today + 1 + fwd) % 7;
    const opts = r.shuffle([ans, (ans + 1) % 7, (ans + 6) % 7, (ans + 2) % 7]);
    return { stem: `If ${back === 1 ? "yesterday" : `${back} days ago`} was ${DAYS[(today - back + 7) % 7]}, what day will it be ${fwd} days after tomorrow?`, options: opts.map((d) => DAYS[d]), answer: opts.indexOf(ans), topic: "Days and dates", explain: `Today is ${DAYS[today]}, tomorrow ${DAYS[(today + 1) % 7]}; ${fwd} days later is ${DAYS[ans]}.` };
  },
  series(r) {
    const q = choiceQuestion(r, EASY);
    return { ...q, stem: `What comes next?  ${q.stem}` };
  },
  letters(r) {
    const q = letterSeries(r);
    return { ...q, stem: `What comes next?  ${q.stem}` };
  },
  logic(r) {
    const [p, c, a, why] = r.pick([
      ["All bankers are early risers. Lee is a banker.", "Lee is an early riser.", 0, "It follows directly."],
      ["All bankers are early risers. Lee is an early riser.", "Lee is a banker.", 2, "Others can be early risers too."],
      ["No cats bark. Tom barks.", "Tom is not a cat.", 0, "If Tom were a cat, he wouldn’t bark."],
      ["Some managers are lawyers. All lawyers passed the bar.", "Some managers passed the bar.", 0, "The managers who are lawyers passed it."],
      ["Ann is taller than Bo. Bo is taller than Cy.", "Cy is taller than Ann.", 1, "Ann is tallest."],
    ]);
    return { stem: `${p} Is it true that ${/^Some /.test(c) ? "s" : c[0]}${c.slice(1, -1)}?`, options: ["Yes", "No", "Can’t tell"], answer: a, optionsClass: "is-row", topic: "Logic", explain: why };
  },
};

function paper(r) {
  const plan = ["word", "price", "series", "day", "word", "smallest", "logic", "speed", "letters", "share"];
  return Array.from({ length: 50 }, (_, i) => MAKERS[i < 10 ? plan[i] : r.pick(Object.keys(MAKERS))](r));
}

export default {
  id: "wonderlic",
  name: "Fifty in twelve",
  kind: "paper",
  before: "Fifty questions, twelve minutes: about fourteen seconds each. Skip anything slow and come back if there’s time.",
  formats: [{ id: "standard", label: "The standard form", facts: ["50 questions", "12:00", "mixed types", "move back and forth"], time: 720, nav: "free", build: paper }],
};
