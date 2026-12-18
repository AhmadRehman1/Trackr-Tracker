import { fmt, parseNum } from "../engine.js";

// Four kinds of question, all answered as a whole percentage. Sizes are
// round at first and stop dividing nicely after a few questions.

const C2 = (n) => (n * (n - 1)) / 2;

function question(r, n) {
  const ugly = n >= 6;
  const pot = ugly ? r.int(37, 380) : r.pick([10, 20, 40, 60, 100, 120]);
  const bet = ugly ? r.int(9, Math.round(pot * 1.5)) : r.pick([pot / 4, pot / 3, pot / 2, pot, 2 * pot].filter(Number.isInteger));
  const kind = r.int(0, 3);
  let stem, v, explain, topic;
  if (kind === 0) {
    v = (100 * bet) / (pot + 2 * bet);
    stem = `The pot is ${pot}. Your opponent bets ${bet}. What equity do you need to call?`;
    explain = `Call ÷ final pot: ${bet} ÷ (${pot} + ${bet} + ${bet}) = ${fmt(v, 1)}%.`;
    topic = "Break-even equity";
  } else if (kind === 1) {
    v = (100 * pot) / (pot + bet);
    stem = `The pot is ${pot} and you bet ${bet}. What share of hands must your opponent continue with so your bluffs don’t profit automatically (minimum defence frequency)?`;
    explain = `Pot ÷ (pot + bet): ${pot} ÷ ${pot + bet} = ${fmt(v, 1)}%.`;
    topic = "Minimum defence frequency";
  } else if (kind === 2) {
    v = (100 * bet) / (pot + bet);
    stem = `You bluff ${bet} into a pot of ${pot}. How often must your opponent fold for the bluff to break even?`;
    explain = `Risk ÷ (risk + reward): ${bet} ÷ (${bet} + ${pot}) = ${fmt(v, 1)}%.`;
    topic = "Bluff frequency";
  } else {
    const outs = r.int(4, 15), two = r.chance(0.5);
    v = two ? 100 * (1 - C2(47 - outs) / C2(47)) : (100 * outs) / 46;
    stem = `You have ${outs} outs with ${two ? "two cards to come (47 unseen)" : "one card to come (46 unseen)"}. What is your chance of hitting?`;
    explain = two ? `1 − C(${47 - outs},2)/C(47,2) = ${fmt(v, 1)}%. The rule of 4 gives ${outs * 4}%.` : `${outs} ÷ 46 = ${fmt(v, 1)}%. The rule of 2 gives ${outs * 2}%.`;
    topic = "Outs to equity";
  }
  return {
    stem,
    answer: v,
    rightText: `${Math.round(v)}%`,
    check: (x) => {
      const y = parseNum(x);
      return !isNaN(y) && Math.abs(y - v) <= 1.0;
    },
    unit: "%",
    hint: "A whole percentage; within one point counts.",
    explain,
    topic,
  };
}

export default {
  id: "pot-odds",
  name: "Pot odds",
  kind: "paper",
  formats: [{ id: "standard", label: "Two minutes", facts: ["2:00", "type a whole %", "within 1 point counts"], endless: true, time: 120, liveScore: true, unit: "right", next: question }],
};
