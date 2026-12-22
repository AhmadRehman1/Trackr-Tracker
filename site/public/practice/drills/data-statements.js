import { fmt, h, table, tabs } from "../engine.js";

// One fictional company in six tabs, and statements to judge true, false
// or cannot say. "Cannot say" is right whenever no tab settles it: a cause
// the figures don't give, a split they don't make, a forecast nobody made.

const NAMES = ["Harlow Group", "Northgate plc", "Kestrel Holdings", "Marlowe & Finch", "Tidewell plc", "Orbis Partners"];
const DIVISIONS = ["Retail banking", "Wealth", "Payments", "Corporate lending"];
const COUNTRIES = ["UK", "Germany", "France", "Spain", "Italy"];
const REGIONS = ["Europe", "Americas", "Asia Pacific", "Middle East"];
const COSTS = ["Staff", "Technology", "Premises", "Marketing", "Other"];

function company(r) {
  const y0 = r.int(2021, 2023);
  const years = [y0, y0 + 1, y0 + 2];
  const income = DIVISIONS.map((d) => {
    let v = r.int(120, 900);
    return [d, ...years.map(() => (v = Math.round(v * (1 + r.int(-12, 22) / 100))))];
  });
  const costs = COSTS.map((c) => {
    let v = c === "Staff" ? r.int(400, 700) : r.int(40, 320);
    return [c, ...years.map(() => (v = Math.round(v * (1 + r.int(-15, 40) / 100))))];
  });
  const share = COUNTRIES.map((c) => {
    let v = r.int(4, 28);
    return [c, ...years.map(() => (v = Math.max(1, v + r.int(-3, 3))))];
  });
  const staff = REGIONS.map((g) => {
    let v = r.int(300, 4200);
    return [g, ...years.map(() => (v = Math.round(v * (1 + r.int(-10, 18) / 100))))];
  });
  let roe = r.int(70, 140) / 10;
  const roes = years.map(() => (roe = +(roe + r.int(-25, 25) / 10).toFixed(1)));
  const growth = [r.int(2, 5), 0];
  growth[1] = growth[0] + r.int(1, 4);
  const outlook = {
    growth,
    cut: r.pick(COSTS.filter((c) => c !== "Staff")),
    hire: r.pick(REGIONS),
    exit: r.pick(COUNTRIES),
    div: r.pick(DIVISIONS),
  };
  return { name: r.pick(NAMES), years, income, costs, share, staff, roes, outlook };
}

function exhibit(c) {
  const [y1, y2, y3] = c.years;
  const yrs = (label) => [label, String(y1), String(y2), String(y3)];
  return () =>
    tabs([
      { name: "Income", body: table({ title: `${c.name}: income by division (£m)`, cols: yrs("Division"), rows: c.income }) },
      { name: "Costs", body: table({ title: "Operating costs (£m)", cols: yrs("Cost"), rows: c.costs }) },
      { name: "Market share", body: table({ title: "Share of each country’s market (%)", cols: yrs("Country"), rows: c.share }) },
      { name: "Employees", body: table({ title: "Employees at year end", cols: yrs("Region"), rows: c.staff }) },
      { name: "Return on equity", body: table({ title: "Return on equity (%)", cols: ["Year", "Return on equity"], rows: c.years.map((y, k) => [String(y), fmt(c.roes[k], 1)]) }) },
      {
        name: "Outlook",
        body: h(
          "div",
          { class: "exhibit prose" },
          h("p", { class: "exhibit-title" }, `${y3 + 1} outlook`),
          h("p", {}, `${c.name} expects total income to grow by between ${c.outlook.growth[0]}% and ${c.outlook.growth[1]}% in ${y3 + 1}, led by ${c.outlook.div}.`),
          h("p", {}, `It plans to reduce ${c.outlook.cut.toLowerCase()} costs and to add staff in ${c.outlook.hire}. It will stop taking new customers in ${c.outlook.exit} from the middle of the year.`),
        ),
      },
    ]);
}

const T = 0, F = 1, CS = 2;

function statements(r, c) {
  const [y1, y2, y3] = c.years;
  const out = [];
  const add = (text, ans, tab, why) => out.push({ text, ans, tab, why });
  const sum = (rows, k) => rows.reduce((s, row) => s + row[k], 0);
  for (let n = 0; n < 12; n++) {
    // Income
    const d = r.pick(c.income);
    const [a, b] = r.shuffle([1, 2, 3]).slice(0, 2).sort();
    add(`${d[0]} income was higher in ${c.years[b - 1]} than in ${c.years[a - 1]}.`, d[b] > d[a] ? T : F, "Income", `${d[0]}: £${d[a]}m in ${c.years[a - 1]}, £${d[b]}m in ${c.years[b - 1]}.`);
    const tot = sum(c.income, 3);
    const line = Math.round(tot / 50) * 50 + r.pick([-50, 50]);
    add(`Total income in ${y3} was more than £${fmt(line)}m.`, tot > line ? T : F, "Income", `The four divisions add up to £${fmt(tot)}m.`);
    const top = [...c.income].sort((p, q) => q[2] - p[2])[0];
    const claim = r.chance(0.5) ? top : r.pick(c.income.filter((x) => x !== top));
    if (top[2] > Math.max(...c.income.filter((x) => x !== top).map((x) => x[2]))) add(`${claim[0]} was the largest division by income in ${y2}.`, claim === top ? T : F, "Income", `${top[0]} was largest in ${y2}, at £${top[2]}m.`);
    // Only for a division whose income did rise: said of one that fell, it would be false.
    const up = r.pick(c.income.filter((x) => x[3] > x[2]));
    if (up) add(`${up[0]} income rose in ${y3} because of new customers.`, CS, "Income", `It rose from £${up[2]}m to £${up[3]}m, but the figures don’t say why.`);
    // Costs
    const st = c.costs[0];
    const maxOther = Math.max(...c.costs.slice(1).map((x) => x[3]));
    if (st[3] !== maxOther) add(`Staff was the largest operating cost in ${y3}.`, st[3] > maxOther ? T : F, "Costs", `Staff £${st[3]}m against the next largest at £${maxOther}m.`);
    const cc = r.pick(c.costs.slice(1));
    add(`${cc[0]} costs more than doubled between ${y1} and ${y3}.`, cc[3] > 2 * cc[1] ? T : F, "Costs", `${cc[0]}: £${cc[1]}m to £${cc[3]}m.`);
    add(`${r.pick(DIVISIONS)} had the highest technology costs of any division in ${y3}.`, CS, "Costs", "Costs aren’t split by division.");
    // Market share
    const [p, q] = r.shuffle(c.share).slice(0, 2);
    if (p[3] !== q[3]) add(`${c.name}’s market share in ${p[0]} was higher than in ${q[0]} in ${y3}.`, p[3] > q[3] ? T : F, "Market share", `${p[0]} ${p[3]}%, ${q[0]} ${q[3]}%.`);
    const lead = r.pick(c.share);
    add(`${c.name} was the largest company in the ${lead[0] === "UK" ? "UK" : lead[0]} market in ${y3}.`, lead[3] > 50 ? T : CS, "Market share", `A ${lead[3]}% share doesn’t say whether any competitor was bigger.`);
    if (p[1] !== p[3]) add(`${c.name}’s market share in ${p[0]} fell between ${y1} and ${y3}.`, p[3] < p[1] ? T : F, "Market share", `${p[0]}: ${p[1]}% to ${p[3]}%.`);
    // Employees
    const g = r.pick(c.staff);
    const ch = (100 * (g[3] - g[2])) / g[2];
    const cut = r.pick([5, 10]);
    if (Math.abs(ch - cut) > 0.5) add(`The number of employees in ${g[0]} grew by more than ${cut}% in ${y3}.`, ch > cut ? T : F, "Employees", `${g[0]}: ${fmt(g[2])} to ${fmt(g[3])}, a change of ${fmt(ch, 1)}%.`);
    add(`Employees in ${g[0]} were paid more on average than those in ${r.pick(REGIONS.filter((x) => x !== g[0]))}.`, CS, "Employees", "There is nothing on pay by region.");
    const totS = sum(c.staff, 3), totS1 = sum(c.staff, 1);
    add(`${c.name} had more employees at the end of ${y3} than at the end of ${y1}.`, totS > totS1 ? T : F, "Employees", `${fmt(totS1)} in ${y1}, ${fmt(totS)} in ${y3}.`);
    // ROE
    const rising = c.roes[1] > c.roes[0] && c.roes[2] > c.roes[1];
    add(`Return on equity rose in both ${y2} and ${y3}.`, rising ? T : F, "Return on equity", `${c.roes.map((x) => fmt(x, 1)).join("%, ")}%.`);
    add(`Return on equity fell in ${y3}.`, c.roes[2] < c.roes[1] ? T : F, "Return on equity", `${fmt(c.roes[1], 1)}% in ${y2}, ${fmt(c.roes[2], 1)}% in ${y3}.`);
    add(`${c.name}’s return on equity was above the industry average in ${y2}.`, CS, "Return on equity", "No industry figure is given.");
    // Outlook
    const o = c.outlook;
    const at = r.int(o.growth[0] - 2, o.growth[1] + 2);
    if (at !== o.growth[0] && at !== o.growth[1]) add(`${c.name} expects total income to grow by at least ${at}% in ${y3 + 1}.`, at < o.growth[0] ? T : at > o.growth[1] ? F : CS, "Outlook", `It expects ${o.growth[0]}% to ${o.growth[1]}%. ${at > o.growth[0] && at < o.growth[1] ? "A figure inside the range may or may not be reached." : ""}`.trim());
    add(`${c.name} plans to cut jobs in ${o.hire}.`, F, "Outlook", `It plans to add staff in ${o.hire}.`);
    add(`${c.name} plans to reduce ${o.cut.toLowerCase()} costs in ${y3 + 1}.`, T, "Outlook", `The outlook says so.`);
    add(`${c.name} will close all of its offices in ${o.exit}.`, CS, "Outlook", `It will stop taking new customers there; nothing is said about offices.`);
    add(`${o.div} is expected to lead income growth in ${y3 + 1}.`, T, "Outlook", "The outlook names it.");
    const other = r.pick(DIVISIONS.filter((x) => x !== o.div));
    add(`${other} is expected to lead income growth in ${y3 + 1}.`, F, "Outlook", `${o.div} is.`);
  }
  // Distinct statements, a mix of answers, shuffled.
  const seen = new Set();
  const uniq = r.shuffle(out).filter((s) => !seen.has(s.text) && seen.add(s.text));
  const pickN = (ans, n) => uniq.filter((s) => s.ans === ans).slice(0, n);
  return r.shuffle([...pickN(T, 13), ...pickN(F, 13), ...pickN(CS, 11)]);
}

function paper(r) {
  const c = company(r);
  const ctx = exhibit(c);
  return statements(r, c).map((s) => ({
    context: ctx,
    stem: s.text,
    options: ["True", "False", "Cannot say"],
    answer: s.ans,
    optionsClass: "is-row",
    topic: s.tab,
    explain: `${s.tab} tab. ${s.why}`,
  }));
}

export default {
  id: "data-statements",
  name: "Data statements",
  kind: "paper",
  before: "Six tabs hold one company’s figures. Judge each statement only on what the tabs show.",
  formats: [
    {
      id: "standard",
      label: "One statement at a time",
      facts: ["37 statements", "12:00", "true, false or cannot say", "no going back"],
      time: 720,
      autoAdvance: true,
      build: paper,
    },
    {
      id: "free",
      label: "With back and forward",
      facts: ["37 statements", "12:00", "go back and change answers"],
      blurb: "A numbered grid and arrows, with answers you can change until time is up.",
      time: 720,
      nav: "free",
      build: paper,
    },
  ],
};
