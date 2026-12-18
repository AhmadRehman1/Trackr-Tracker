import { fmt, numberOptions, table } from "../engine.js";

// Each question has its own table of three to five rows, and asks one
// thing. Every wrong option is what a particular slip gives: the wrong
// base for a percentage, simple instead of compound growth, dividing by
// an exchange rate instead of multiplying, and so on.

const THEMES = [
  { unit: "region", rows: ["North", "South", "East", "West", "Central"], what: "sales" },
  { unit: "office", rows: ["London", "Paris", "Frankfurt", "Madrid", "Milan"], what: "revenue" },
  { unit: "product line", rows: ["Cards", "Loans", "Savings", "Mortgages", "Insurance"], what: "revenue" },
  { unit: "fund", rows: ["Atlas", "Beacon", "Cedar", "Delta", "Ember"], what: "income" },
  { unit: "store", rows: ["Leeds", "Bristol", "Glasgow", "Cardiff", "Belfast"], what: "sales" },
];

function makeData(r) {
  const th = r.pick(THEMES);
  const n = r.int(4, 5);
  const names = r.shuffle(th.rows).slice(0, n);
  const y1 = r.int(2022, 2025);
  const rows = names.map((name) => {
    const a = r.int(18, 240) + r.int(0, 9) / 10;
    const g = r.int(-18, 30) / 100;
    const b = +(a * (1 + g)).toFixed(1);
    const staff = r.int(40, 900);
    const cost = +(b * r.int(55, 92) / 100).toFixed(1);
    return { name, a, b, staff, cost };
  });
  return { th, rows, y1, y2: y1 + 1 };
}

function tableOf(d, cols) {
  const all = {
    a: [`${d.th.what[0].toUpperCase()}${d.th.what.slice(1)} ${d.y1} (£m)`, (x) => fmt(x.a, 1)],
    b: [`${d.th.what[0].toUpperCase()}${d.th.what.slice(1)} ${d.y2} (£m)`, (x) => fmt(x.b, 1)],
    staff: [`Staff ${d.y2}`, (x) => fmt(x.staff)],
    cost: [`Costs ${d.y2} (£m)`, (x) => fmt(x.cost, 1)],
  };
  return () =>
    table({
      title: `${d.th.what[0].toUpperCase()}${d.th.what.slice(1)} by ${d.th.unit}`,
      cols: [d.th.unit[0].toUpperCase() + d.th.unit.slice(1), ...cols.map((c) => all[c][0])],
      rows: d.rows.map((x) => [x.name, ...cols.map((c) => all[c][1](x))]),
    });
}

const pct = (v) => `${fmt(v, 1)}%`;

export const KINDS = {
  largest(r) {
    const d = makeData(r);
    const by = r.pick(["increase", "fall", "b"]);
    let score;
    let ask;
    if (by === "increase") {
      score = (x) => x.b - x.a;
      ask = `Which ${d.th.unit} had the largest increase in ${d.th.what} from ${d.y1} to ${d.y2}, in pounds?`;
    } else if (by === "fall") {
      score = (x) => x.a - x.b;
      ask = `Which ${d.th.unit} had the largest fall (or smallest rise) in ${d.th.what} from ${d.y1} to ${d.y2}, in pounds?`;
    } else {
      score = (x) => x.b / x.staff;
      ask = `Which ${d.th.unit} had the highest ${d.th.what} per member of staff in ${d.y2}?`;
    }
    const sorted = [...d.rows].sort((p, q) => score(q) - score(p));
    if (Math.abs(score(sorted[0]) - score(sorted[1])) < 1e-6) return KINDS.largest(r);
    const best = sorted[0];
    return {
      context: tableOf(d, by === "b" ? ["b", "staff"] : ["a", "b"]),
      stem: ask,
      options: d.rows.map((x) => x.name),
      answer: d.rows.indexOf(best),
      topic: "Reading and comparing",
      explain: by === "b" ? `${best.name}: £${fmt(best.b, 1)}m ÷ ${fmt(best.staff)} = £${fmt((best.b * 1e6) / best.staff, 0)} a head, the highest.` : `${best.name}: ${fmt(best.a, 1)} to ${fmt(best.b, 1)}, a change of ${fmt(best.b - best.a, 1)}.`,
    };
  },
  share(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const total = d.rows.reduce((s, y) => s + y.b, 0);
    const v = (100 * x.b) / total;
    const totalA = d.rows.reduce((s, y) => s + y.a, 0);
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [(100 * x.a) / totalA, (100 * x.b) / (total - x.b), (100 * x.a) / total], dp: 1, show: pct, min: 0 });
    return {
      context: tableOf(d, ["a", "b"]),
      stem: `What percentage of total ${d.y2} ${d.th.what} came from ${x.name}?`,
      options,
      answer,
      topic: "Share of a total",
      explain: `Total ${d.y2}: ${fmt(total, 1)}. ${fmt(x.b, 1)} ÷ ${fmt(total, 1)} = ${pct(v)}.`,
    };
  },
  change(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const v = (100 * (x.b - x.a)) / x.a;
    if (Math.abs(v) < 1) return KINDS.change(r);
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [(100 * (x.b - x.a)) / x.b, x.b - x.a, -v, (100 * x.b) / x.a], dp: 1, show: (y) => `${y > 0 ? "+" : ""}${pct(y)}` });
    return {
      context: tableOf(d, ["a", "b"]),
      stem: `By what percentage did ${x.name}’s ${d.th.what} change from ${d.y1} to ${d.y2}?`,
      options,
      answer,
      topic: "Percentage change",
      explain: `(${fmt(x.b, 1)} − ${fmt(x.a, 1)}) ÷ ${fmt(x.a, 1)} = ${pct(v)}. The base is the earlier year.`,
    };
  },
  perHead(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const v = (x.b * 1000) / x.staff; // £ thousands
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [v / 1000, v * 10, (x.a * 1000) / x.staff, x.staff / x.b], dp: 1, show: (y) => `£${fmt(y, 1)}k`, min: 0 });
    return {
      context: tableOf(d, ["b", "staff"]),
      stem: `What was ${x.name}’s ${d.y2} ${d.th.what} per member of staff, in thousands of pounds?`,
      options,
      answer,
      topic: "Per head and rates",
      explain: `£${fmt(x.b, 1)}m is £${fmt(x.b * 1000, 0)}k. ÷ ${fmt(x.staff)} = £${fmt(v, 1)}k.`,
    };
  },
  projection(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const g = r.pick([4, 5, 6, 8, 10, 12, 15]);
    const years = r.pick([2, 3]);
    const v = x.b * (1 + g / 100) ** years;
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [x.b * (1 + (g * years) / 100), x.b * (1 + g / 100), x.a * (1 + g / 100) ** years, x.b * (1 + g / 100) ** (years + 1)], dp: 1, show: (y) => `£${fmt(y, 1)}m`, min: 0 });
    return {
      context: tableOf(d, ["a", "b"]),
      stem: `If ${x.name}’s ${d.th.what} grows by ${g}% a year from its ${d.y2} figure, what will it be in ${d.y2 + years}?`,
      options,
      answer,
      topic: "Projections and growth",
      explain: `${fmt(x.b, 1)} × ${fmt(1 + g / 100, 2)}^${years} = ${fmt(v, 1)}. Growth compounds: each year’s ${g}% is on the year before.`,
    };
  },
  conversion(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const [cur, rate] = r.pick([["$", +(1.2 + r.int(0, 15) / 100).toFixed(2)], ["€", +(1.1 + r.int(0, 12) / 100).toFixed(2)]]);
    const v = x.b * rate;
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [x.b / rate, x.a * rate, v * 10, x.b + rate], dp: 1, show: (y) => `${cur}${fmt(y, 1)}m`, min: 0 });
    return {
      context: tableOf(d, ["a", "b"]),
      stem: `At £1 = ${cur}${rate.toFixed(2)}, what was ${x.name}’s ${d.y2} ${d.th.what} in ${cur === "$" ? "dollars" : "euros"}?`,
      options,
      answer,
      topic: "Currency conversion",
      explain: `£${fmt(x.b, 1)}m × ${rate.toFixed(2)} = ${cur}${fmt(v, 1)}m. Pounds to ${cur === "$" ? "dollars" : "euros"} at more than 1: the number gets bigger.`,
    };
  },
  margin(r) {
    const d = makeData(r);
    const x = r.pick(d.rows);
    const v = (100 * (x.b - x.cost)) / x.b;
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [(100 * x.cost) / x.b, (100 * (x.b - x.cost)) / x.cost, x.b - x.cost, 100 - (100 * (x.b - x.cost)) / x.cost], dp: 1, show: pct });
    return {
      context: tableOf(d, ["b", "cost"]),
      stem: `What was ${x.name}’s profit margin in ${d.y2} (profit as a percentage of ${d.th.what})?`,
      options,
      answer,
      topic: "Margins and two-step",
      explain: `Profit ${fmt(x.b, 1)} − ${fmt(x.cost, 1)} = ${fmt(x.b - x.cost, 1)}. ÷ ${fmt(x.b, 1)} = ${pct(v)}.`,
    };
  },
  combined(r) {
    const d = makeData(r);
    const totalB = d.rows.reduce((s, y) => s + y.b, 0);
    const totalStaff = d.rows.reduce((s, y) => s + y.staff, 0);
    const v = (totalB * 1000) / totalStaff;
    const avgOfAvgs = d.rows.reduce((s, y) => s + (y.b * 1000) / y.staff, 0) / d.rows.length;
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [avgOfAvgs, v / 1000, totalB / d.rows.length, (totalB * 1000) / (totalStaff / d.rows.length)], dp: 1, show: (y) => `£${fmt(y, 1)}k`, min: 0 });
    return {
      context: tableOf(d, ["b", "staff"]),
      stem: `Across all ${d.rows.length} ${d.th.unit === "fund" ? "funds" : `${d.th.unit}s`}, what was the ${d.y2} ${d.th.what} per member of staff, in thousands of pounds?`,
      options,
      answer,
      topic: "Margins and two-step",
      explain: `Total £${fmt(totalB, 1)}m ÷ ${fmt(totalStaff)} staff = £${fmt(v, 1)}k. Averaging each row’s figure gives the wrong answer, because the rows have different headcounts.`,
    };
  },
};

function paper(r) {
  const order = ["largest", "largest", "share", "change", "share", "change", "perHead", "projection", "conversion", "margin", "combined", "margin"];
  return order.map((k) => KINDS[k](r));
}

export default {
  id: "numerical-reasoning",
  name: "Numerical reasoning",
  kind: "paper",
  before: "Use the calculator button in the bar, or your own. Rough working on paper helps.",
  formats: [
    {
      id: "fixed",
      label: "The standard form",
      facts: ["12 questions", "18:00", "calculator", "no going back"],
      blurb: "Easiest first: reading and comparing rows, then percentages and rates, then projections, conversions and two-step questions.",
      time: 1080,
      calculator: true,
      build: paper,
    },
    {
      id: "per-question",
      label: "90 seconds a question",
      facts: ["12 questions", "1:30 each", "calculator"],
      blurb: "Each question on its own clock, the way Cappfinity times its numerical items. It moves on when the clock runs out.",
      perQuestion: 90,
      calculator: true,
      build: paper,
    },
    {
      id: "free",
      label: "With back and forward",
      facts: ["12 questions", "18:00", "calculator", "go back and change answers"],
      blurb: "The same paper with a question grid, flags and changes allowed until you finish.",
      time: 1080,
      calculator: true,
      nav: "free",
      build: paper,
    },
  ],
};
