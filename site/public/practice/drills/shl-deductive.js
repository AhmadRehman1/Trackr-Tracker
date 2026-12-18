import { h } from "../engine.js";

// Scheduling puzzles: five people, five days, one each. Clues are added
// until exactly one timetable fits them, then the question asks about it.

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const THEMES = [
  { who: ["Asha", "Ben", "Chloe", "Dev", "Elena"], what: "presents at the weekly review", base: "present at the weekly review", lead: "Five analysts each present at the weekly review on a different day, Monday to Friday." },
  { who: ["Farid", "Grace", "Hugo", "Ines", "Jack"], what: "covers the client desk", base: "cover the client desk", lead: "Five associates each cover the client desk on one day, Monday to Friday, one each." },
  { who: ["Kemi", "Liam", "Maya", "Noah", "Olu"], what: "runs the training session", base: "run the training session", lead: "Five managers each run a training session on a different weekday." },
  { who: ["Petra", "Quinn", "Ravi", "Sara", "Theo"], what: "visits the site", base: "visit the site", lead: "Five engineers each visit the site on a different day of the working week." },
];

function perms(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
const ALL = perms([0, 1, 2, 3, 4]); // ALL[k][person] = day

function clue(r, sol, who) {
  const [x, y] = r.shuffle([0, 1, 2, 3, 4]);
  const dx = sol[x], dy = sol[y];
  const kinds = [];
  const notDay = (dx + r.int(1, 4)) % 5;
  kinds.push({ t: `${who[x]} is not on ${DAYS[notDay]}.`, ok: (s) => s[x] !== notDay });
  if (dx < dy) kinds.push({ t: `${who[x]} is earlier in the week than ${who[y]}.`, ok: (s) => s[x] < s[y] });
  else kinds.push({ t: `${who[x]} is later in the week than ${who[y]}.`, ok: (s) => s[x] > s[y] });
  if (dy - dx === 1) kinds.push({ t: `${who[x]} is the day before ${who[y]}.`, ok: (s) => s[y] - s[x] === 1 });
  if (Math.abs(dx - dy) === 2) kinds.push({ t: `${who[x]} and ${who[y]} are two days apart.`, ok: (s) => Math.abs(s[x] - s[y]) === 2 });
  if (Math.abs(dx - dy) > 1) kinds.push({ t: `${who[x]} and ${who[y]} are not on neighbouring days.`, ok: (s) => Math.abs(s[x] - s[y]) > 1 });
  if (dx === 0 || dx === 4) kinds.push({ t: `${who[x]} is on ${DAYS[dx]}.`, ok: (s) => s[x] === dx });
  if (dx >= 1 && dx <= 3 && r.chance(0.3)) kinds.push({ t: `${who[x]} is in the middle three days.`, ok: (s) => s[x] >= 1 && s[x] <= 3 });
  return r.pick(kinds);
}

export function puzzle(r) {
  for (;;) {
    const th = r.pick(THEMES), sol = r.pick(ALL);
    const clues = [];
    let left = ALL;
    for (let k = 0; k < 40 && left.length > 1; k++) {
      const c = clue(r, sol, th.who);
      if (clues.some((x) => x.t === c.t)) continue;
      const keep = left.filter(c.ok);
      if (keep.length < left.length) (clues.push(c), (left = keep));
    }
    if (left.length !== 1 || clues.length < 4 || clues.length > 7) continue;
    const askDay = r.chance(0.5);
    let stem, options, answer, explain;
    if (askDay) {
      const d = r.int(0, 4), p = sol.indexOf(d);
      stem = `Who ${th.what} on ${DAYS[d]}?`;
      options = th.who.slice();
      answer = p;
    } else {
      const p = r.int(0, 4);
      stem = `On which day does ${th.who[p]} ${th.base}?`;
      options = DAYS.slice();
      answer = sol[p];
    }
    explain = `The only timetable that fits: ${DAYS.map((d, k) => `${d} ${th.who[sol.indexOf(k)]}`).join(", ")}.`;
    return {
      context: () => h("div", { class: "exhibit prose" }, h("p", {}, th.lead), h("ul", { class: "clue-list" }, clues.map((c) => h("li", {}, c.t)))),
      stem,
      options,
      answer,
      topic: askDay ? "Who is on a day" : "Which day",
      explain,
    };
  }
}

export default {
  id: "shl-deductive",
  name: "Deductive scheduling",
  kind: "paper",
  before: "Sketch a grid of people against days and cross out what the clues rule out.",
  formats: [{ id: "standard", label: "The standard form", facts: ["12 puzzles", "18:00", "five options", "move back and forth"], time: 1080, nav: "free", build: (r) => Array.from({ length: 12 }, () => puzzle(r)) }],
};
