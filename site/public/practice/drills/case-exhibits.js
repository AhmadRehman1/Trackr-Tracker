import { fmt, h, numberOptions, table } from "../engine.js";

// A consulting case’s exhibits, one a minute: read the chart or table and
// answer one thing, a sum, what it shows, or what you’d look at next.

const SVG = "http://www.w3.org/2000/svg";
const s = (tag, attrs, ...kids) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
};

/** Paired bars: two years for each label, values printed on the bars. */
function bars(title, labels, a, b, years) {
  const W = 480, H = 220, pad = 28, top = 16, max = Math.max(...a, ...b) * 1.15;
  const band = (W - pad * 2) / labels.length, bw = band * 0.32;
  const y = (v) => top + (H - top - pad) * (1 - v / max);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "ex-chart", role: "img", "aria-label": `${title}. ${labels.map((l, i) => `${l}: ${years[0]} ${a[i]}, ${years[1]} ${b[i]}`).join("; ")}` });
  svg.append(s("line", { x1: pad, x2: W - pad, y1: H - pad, y2: H - pad, class: "ex-axis" }));
  labels.forEach((l, i) => {
    const x = pad + band * i + band / 2;
    for (const [k, v] of [[0, a[i]], [1, b[i]]]) {
      const bx = x - bw + k * bw;
      svg.append(s("rect", { x: bx + 1, y: y(v), width: bw - 2, height: H - pad - y(v), class: k ? "ex-bar is-new" : "ex-bar" }));
      svg.append(s("text", { x: bx + bw / 2, y: y(v) - 4, class: "ex-val", "text-anchor": "middle" }, fmt(v)));
    }
    svg.append(s("text", { x, y: H - 8, class: "ex-lab", "text-anchor": "middle" }, l));
  });
  return h("figure", { class: "exhibit" }, h("figcaption", { class: "exhibit-title" }, title), svg, h("p", { class: "ex-key" }, h("span", { class: "ex-sw" }), ` ${years[0]}  `, h("span", { class: "ex-sw is-new" }), ` ${years[1]}`));
}

const opts = (r, right, wrong) => {
  const order = r.shuffle([right, ...wrong.slice(0, 3)]);
  return { options: order, answer: order.indexOf(right) };
};

const MAKERS = {
  segments(r) {
    const labels = r.shuffle(["Retail", "Online", "Wholesale", "Licensing", "Services"]).slice(0, 4);
    const a = labels.map(() => r.int(20, 90)), b = a.map((v) => Math.round(v * (1 + r.int(-25, 60) / 100)));
    const yrs = [2024, 2025];
    const growth = a.map((v, i) => (b[i] - v) / v);
    const best = growth.indexOf(Math.max(...growth)), most = b.map((v, i) => v - a[i]).reduce((m, v, i, arr) => (v > arr[m] ? i : m), 0);
    const ctx = () => bars("Revenue by channel (£m)", labels, a, b, yrs);
    const ask = r.pick(["growth", "total"]);
    if (ask === "growth" && best !== most && growth.filter((g) => g === growth[best]).length === 1) {
      return { context: ctx, stem: "Which channel grew fastest in percentage terms?", ...opts(r, labels[best], labels.filter((_, i) => i !== best)), topic: "Insight", explain: `${labels[best]} grew ${fmt(growth[best] * 100, 0)}%. ${labels[most]} added the most pounds, but from a bigger base.` };
    }
    const ta = a.reduce((x, y) => x + y), tb = b.reduce((x, y) => x + y), v = (100 * (tb - ta)) / ta;
    const { options, answer } = numberOptions(r, +v.toFixed(1), { traps: [growth.reduce((x, y) => x + y) * 25, tb - ta, (100 * (tb - ta)) / tb], dp: 1, show: (x) => `${fmt(x, 1)}%`, count: 4 });
    return { context: ctx, stem: "By how much did total revenue change from 2024 to 2025?", options, answer, optionsClass: "is-row", topic: "Compute", explain: `${ta} to ${tb}: (${tb} − ${ta}) ÷ ${ta} = ${fmt(v, 1)}%. Averaging the channels’ growth rates gives the wrong answer.` };
  },
  margin(r) {
    const rev = [r.int(400, 600)], cost = { Materials: [], Labour: [], Logistics: [], Overheads: [] };
    rev.push(Math.round(rev[0] * (1 + r.int(2, 10) / 100)));
    const keys = Object.keys(cost), culprit = r.pick(keys);
    // The margin has to fall, by at least half a point, for the questions to make sense.
    const margin = (y) => 1 - keys.reduce((s, k) => s + cost[k][y], 0) / rev[y];
    do {
      for (const k of keys) {
        const base = Math.round(rev[0] * r.int(10, 20) / 100);
        cost[k] = [base, Math.round(base * (k === culprit ? 1 + r.int(35, 60) / 100 : 1 + r.int(0, 6) / 100))];
      }
    } while (margin(1) > margin(0) - 0.005);
    const ctx = () => table({ title: "Revenue and costs (£m)", cols: ["Line", "2024", "2025"], rows: [["Revenue", ...rev.map(String)], ...keys.map((k) => [k, ...cost[k].map(String)])] });
    const ask = r.pick(["driver", "next"]);
    if (ask === "driver") return { context: ctx, stem: "What explains most of the fall in profit margin?", ...opts(r, `${culprit} costs rose much faster than revenue`, [...keys.filter((k) => k !== culprit).map((k) => `${k} costs rose faster than revenue`), "Revenue fell"]), topic: "Insight", explain: `${culprit} rose from ${cost[culprit][0]} to ${cost[culprit][1]} while revenue grew ${fmt((100 * (rev[1] - rev[0])) / rev[0], 0)}%.` };
    return { context: ctx, stem: "What would you look into first?", ...opts(r, `Why ${culprit.toLowerCase()} costs rose, and whether prices or volumes drove it`, ["Whether revenue can grow faster next year", "How the other cost lines compare with competitors", "Whether to cut every cost line by the same share"]), topic: "Next step", explain: `${culprit} is the line that moved; split its rise into price and volume before anything else.` };
  },
  market(r) {
    const size = r.int(12, 60) / 10, share = r.pick([4, 6, 8, 12, 15, 18, 25]), price = r.pick([20, 25, 40, 50, 80]);
    const units = (size * 1e9 * share) / 100 / price;
    const ctx = () => table({ title: "Market facts", cols: ["Item", "Value"], rows: [["Market size", `£${fmt(size)}bn`], ["Client’s share", `${share}%`], ["Average price per unit", `£${price}`]] });
    const { options, answer } = numberOptions(r, units / 1e6, { traps: [(size * 1e9) / price / 1e6, units / 1e5, (size * share * price) / 100], dp: 2, show: (x) => `${fmt(x, 2)}m`, count: 4, min: 0 });
    return { context: ctx, stem: "How many units does the client sell a year?", options, answer, optionsClass: "is-row", topic: "Compute", explain: `£${fmt(size)}bn × ${share}% = £${fmt((size * share) / 100, 3)}bn; ÷ £${price} = ${fmt(units / 1e6, 2)} million units.` };
  },
  churn(r) {
    const start = r.int(20, 60) * 1000, lost = Math.round(start * r.int(8, 25) / 100);
    let won;
    do won = Math.round(start * r.int(5, 30) / 100);
    while (Math.abs(won - lost) < start * 0.02);
    const ctx = () => table({ title: "Customers this year", cols: ["Item", "Customers"], rows: [["At the start", fmt(start)], ["Lost", fmt(lost)], ["New", fmt(won)], ["At the end", fmt(start - lost + won)]] });
    const ask = r.pick(["rate", "next"]);
    if (ask === "rate") {
      const v = (100 * lost) / start;
      const { options, answer } = numberOptions(r, v, { traps: [(100 * lost) / (start - lost + won), (100 * (lost - won)) / start, (100 * won) / start], dp: 1, show: (x) => `${fmt(x, 1)}%`, count: 4, min: 0 });
      return { context: ctx, stem: "What was the churn rate (customers lost as a share of those at the start)?", options, answer, optionsClass: "is-row", topic: "Compute", explain: `${fmt(lost)} ÷ ${fmt(start)} = ${fmt(v, 1)}%.` };
    }
    const growing = won > lost;
    return { context: ctx, stem: "The client wants more customers. What do the numbers suggest first?", ...opts(r, growing ? "Find out why customers leave: cutting churn adds to growth that’s already there" : "Cut churn: more leave than join, so new sales alone can’t grow the base", [growing ? "Stop spending on winning new customers" : "Spend more on marketing to win new customers", "Raise prices to make up the lost revenue", "Nothing: the base is stable"]), topic: "Next step", explain: `${fmt(lost)} left and ${fmt(won)} joined. Churn is the cheaper lever to pull first.` };
  },
  breakEven(r) {
    const fixed = r.pick([200, 300, 450, 600, 900]) * 1000, price = r.pick([25, 30, 40, 50]), varc = price - r.pick([5, 10, 15].filter((x) => fixed % x === 0 && x < price));
    const v = fixed / (price - varc);
    const ctx = () => table({ title: "New product economics", cols: ["Item", "Value"], rows: [["Fixed costs a year", `£${fmt(fixed)}`], ["Price per unit", `£${price}`], ["Variable cost per unit", `£${varc}`]] });
    const { options, answer } = numberOptions(r, v, { traps: [fixed / price, fixed / varc, (fixed / (price - varc)) * 2], dp: 0, show: (x) => fmt(Math.round(x)), count: 4, min: 0 });
    return { context: ctx, stem: "How many units a year does the product need to sell to break even?", options, answer, optionsClass: "is-row", topic: "Compute", explain: `Each unit contributes £${price - varc}. £${fmt(fixed)} ÷ £${price - varc} = ${fmt(v)}.` };
  },
};

export default {
  id: "case-exhibits",
  name: "Case exhibits",
  kind: "paper",
  before: "A minute an exhibit. Read the title and units first.",
  formats: [{ id: "standard", label: "Ten exhibits", facts: ["10 exhibits", "1:00 each", "four options", "sums, insights and next steps"], perQuestion: 60, calculator: true, build: (r) => r.shuffle(Array.from({ length: 10 }, (_, i) => MAKERS[Object.keys(MAKERS)[i % 5]](r))) }],
};
