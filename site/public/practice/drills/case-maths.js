import { fmt, parseIn } from "../engine.js";

// The sums a consulting case asks for out loud. Typed answers; anything
// within 2% of the exact figure counts, as an interviewer would accept.

const within = (ans, tol = 0.02, unit = "") => (v) => {
  const n = parseIn(v, unit);
  return !isNaN(n) && Math.abs(n - ans) <= Math.abs(ans) * tol + 1e-9;
};

const KINDS = {
  pctOfBig(r) {
    const base = r.int(12, 95) / 10, p = r.pick([3, 4, 6, 7.5, 12, 15, 18, 22, 35]);
    const v = base * 1000 * (p / 100);
    return { stem: `${fmt(p)}% of £${fmt(base)}bn, in £m`, answer: v, unit: "£m", explain: `£${fmt(base)}bn is £${fmt(base * 1000)}m. × ${p / 100} = £${fmt(v, 1)}m.`, topic: "Percentages of big numbers" };
  },
  change(r) {
    const a = r.int(20, 90) * 10, b = Math.round(a * (1 + r.int(-30, 45) / 100));
    const v = (100 * (b - a)) / a;
    return { stem: `Sales went from £${fmt(a)}k to £${fmt(b)}k. The change in %?`, answer: v, unit: "%", explain: `(${b} − ${a}) ÷ ${a} = ${fmt(v, 1)}%.`, topic: "Percentage change" };
  },
  share(r) {
    const mkt = r.int(15, 80) / 10, ours = r.int(80, 900);
    const v = (100 * ours) / (mkt * 1000);
    return { stem: `The market is worth £${fmt(mkt)}bn and the client sells £${ours}m. Its market share in %?`, answer: v, unit: "%", explain: `${ours} ÷ ${fmt(mkt * 1000)} = ${fmt(v, 1)}%.`, topic: "Market share" };
  },
  compound(r) {
    const base = r.int(20, 400), g = r.pick([5, 8, 10, 12, 15, 20]), n = r.pick([2, 3]);
    const v = base * (1 + g / 100) ** n;
    return { stem: `£${base}m growing ${g}% a year for ${n} years. Revenue at the end, in £m?`, answer: v, unit: "£m", explain: `${base} × ${fmt(1 + g / 100, 2)}^${n} = ${fmt(v, 1)}.`, topic: "Growth" };
  },
  rule72(r) {
    const g = r.pick([3, 4, 6, 8, 9, 12, 18, 24]);
    return { stem: `Roughly how many years to double at ${g}% a year? (Rule of 72)`, answer: 72 / g, check: within(72 / g, 0.06), unit: "years", explain: `72 ÷ ${g} = ${fmt(72 / g, 1)} years.`, topic: "Growth" };
  },
  cagr(r) {
    const a = r.int(50, 200), n = r.pick([2, 3, 5]), g = r.pick([5, 8, 10, 15, 20]);
    const b = Math.round(a * (1 + g / 100) ** n);
    const v = 100 * ((b / a) ** (1 / n) - 1);
    return { stem: `Revenue grew from £${a}m to £${b}m over ${n} years. The annual growth rate (CAGR) in %?`, answer: v, check: within(v, 0.06), unit: "%", explain: `(${b} ÷ ${a})^(1/${n}) − 1 = ${fmt(v, 1)}%. A 6% tolerance here: it’s an estimate.`, topic: "Growth" };
  },
  breakeven(r) {
    const fixed = r.int(2, 30) * 100, price = r.int(12, 80), varc = r.int(4, price - 4);
    const v = (fixed * 1000) / (price - varc);
    return { stem: `Fixed costs £${fmt(fixed)}k a year, price £${price}, variable cost £${varc} a unit. Units to break even?`, answer: v, unit: "units", explain: `£${fmt(fixed * 1000)} ÷ (£${price} − £${varc}) = ${fmt(Math.round(v))} units.`, topic: "Break-even and margins" };
  },
  margin(r) {
    const rev = r.int(40, 900), cost = Math.round(rev * r.int(55, 95) / 100);
    const v = (100 * (rev - cost)) / rev;
    return { stem: `Revenue £${rev}m, costs £${cost}m. The operating margin in %?`, answer: v, unit: "%", explain: `${rev - cost} ÷ ${rev} = ${fmt(v, 1)}%.`, topic: "Break-even and margins" };
  },
  weighted(r) {
    const a = r.int(20, 80), pa = r.int(5, 40), pb = r.int(5, 40);
    const v = (a * pa + (100 - a) * pb) / 100;
    return { stem: `${a}% of customers pay £${pa}, the rest pay £${pb}. Average price, in £?`, answer: v, unit: "£", explain: `${a / 100} × ${pa} + ${(100 - a) / 100} × ${pb} = £${fmt(v, 2)}.`, topic: "Averages" };
  },
  sizing(r) {
    const pop = r.int(50, 70), share = r.pick([10, 20, 25, 40]), freq = r.pick([2, 4, 12, 52]), price = r.pick([3, 5, 8, 12, 20]);
    const v = pop * (share / 100) * freq * price;
    return { stem: `${pop}m people, ${share}% buy ${freq} times a year at £${price}. The market in £m a year?`, answer: v, unit: "£m", explain: `${pop} × ${share / 100} × ${freq} × ${price} = £${fmt(v)}m.`, topic: "Market sizing" };
  },
  payback(r) {
    const cost = r.int(2, 30) * 100, save = r.int(10, 90) * 10;
    const v = cost / save;
    return { stem: `A £${fmt(cost)}k machine saves £${save}k a year. Payback in years?`, answer: v, unit: "years", explain: `${fmt(cost)} ÷ ${save} = ${fmt(v, 2)} years.`, topic: "Investment" };
  },
  perpetuity(r) {
    const cf = r.int(5, 60), rate = r.pick([4, 5, 8, 10, 12]);
    const v = (cf * 100) / rate;
    return { stem: `£${cf}m a year forever, discounted at ${rate}%. Present value in £m?`, answer: v, unit: "£m", explain: `${cf} ÷ ${rate / 100} = £${fmt(v, 1)}m.`, topic: "Investment" };
  },
  bigMult(r) {
    const a = r.int(12, 95) * 10 ** r.int(3, 5), b = r.int(12, 85) * 10 ** r.int(1, 3);
    const v = a * b;
    return { stem: `${fmt(a)} × ${fmt(b)}, in millions`, answer: v / 1e6, unit: "million", explain: `${fmt(a)} × ${fmt(b)} = ${fmt(v)} = ${fmt(v / 1e6)} million.`, topic: "Big numbers" };
  },
  bigDiv(r) {
    const b = r.int(12, 65), q = r.int(15, 95) * 10 ** r.int(2, 4);
    return { stem: `${fmt(b * q)} ÷ ${b}`, answer: q, explain: `${fmt(b * q)} ÷ ${b} = ${fmt(q)}.`, topic: "Big numbers" };
  },
  annual(r) {
    const daily = r.int(12, 480), days = r.pick([365, 250, 300]);
    const v = (daily * days) / 1000;
    return { stem: `£${daily}k a day for ${days} days a year. The annual total in £m?`, answer: v, unit: "£m", explain: `${daily} × ${days} = ${fmt(daily * days)}k = £${fmt(v, 1)}m.`, topic: "Big numbers" };
  },
};

function paper(r) {
  return r.shuffle(Object.keys(KINDS)).slice(0, 10).map((k) => {
    const q = KINDS[k](r);
    const shown = fmt(+q.answer.toFixed(q.unit === "units" ? 0 : 2));
    const rightText = !q.unit ? shown : q.unit[0] === "£" ? `£${shown}${q.unit.slice(1)}` : q.unit === "%" ? `${shown}%` : `${shown} ${q.unit}`;
    return { ...q, check: q.check || within(q.answer, 0.02, q.unit), rightText, hint: q.check ? "Within 6% counts: it’s an estimate." : "Within 2% counts." };
  });
}

export default {
  id: "case-maths",
  name: "Case maths",
  kind: "paper",
  formats: [
    { id: "40s", label: "40 seconds each", facts: ["10 questions", "0:40 each", "type the answer", "within 2% counts"], perQuestion: 40, build: paper },
    { id: "60s", label: "60 seconds each", facts: ["10 questions", "1:00 each", "type the answer", "within 2% counts"], perQuestion: 60, build: paper },
  ],
};
