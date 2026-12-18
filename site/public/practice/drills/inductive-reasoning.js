import { h } from "../engine.js";
import { shapeEl } from "./_shapes.js";

// Nine tiles; eight follow a rule and one doesn't. Each tile has a shape,
// a count (1–4), a fill and a colour. Early rules use one feature; later
// ones tie two together. Every set is checked against the other simple
// rules, so no second tile can be the odd one out by some other reading.

const KINDS = ["circle", "square", "triangle", "star"];
const ATTRS = {
  shape: KINDS,
  count: [1, 2, 3, 4],
  solid: [true, false],
  tone: ["ink", "accent"],
};

const randTile = (r) => ({ shape: r.pick(KINDS), count: r.int(1, 4), solid: r.chance(0.5), tone: r.chance(0.5) ? "ink" : "accent" });

// Rules: { test(tile), text, level }.
function rules(r) {
  const out = [];
  for (const [attr, vals] of Object.entries(ATTRS)) {
    if (attr === "shape" || attr === "count") continue;
    for (const v of vals) out.push({ test: (t) => t[attr] === v, text: describe(attr, v, "Every tile is"), level: 0, attr });
  }
  out.push({ test: (t) => t.count % 2 === 0, text: "Every tile has an even number of shapes.", level: 0, attr: "count" });
  out.push({ test: (t) => t.count % 2 === 1, text: "Every tile has an odd number of shapes.", level: 0, attr: "count" });
  for (const k of KINDS) out.push({ test: (t) => t.shape !== k, text: `No tile has a ${k}.`, level: 0, attr: "shape" });
  // Two features tied together.
  const pairs = [
    [(t) => t.count % 2 === 0, "has an even number of shapes", (t) => t.solid, "they are filled"],
    [(t) => t.count % 2 === 1, "has an odd number of shapes", (t) => t.tone === "accent", "they are blue"],
    [(t) => t.shape === "circle", "has circles", (t) => !t.solid, "they are hollow"],
    [(t) => t.shape === "triangle", "has triangles", (t) => t.count === 3, "there are three of them"],
    [(t) => t.solid, "has filled shapes", (t) => t.tone === "ink", "they are black"],
    [(t) => t.tone === "accent", "has blue shapes", (t) => t.count <= 2, "there are at most two"],
    [(t) => t.shape === "star", "has stars", (t) => t.count % 2 === 0, "there is an even number"],
    [(t) => t.count >= 3, "has three or more shapes", (t) => !t.solid, "they are hollow"],
  ];
  for (const [a, at, b, bt] of pairs) out.push({ test: (t) => !a(t) || b(t), cond: a, text: `Whenever a tile ${at}, ${bt}.`, level: 1 });
  return out;
}

function describe(attr, v, lead) {
  if (attr === "solid") return `${lead} ${v ? "filled" : "hollow"}.`;
  if (attr === "tone") return `${lead} ${v === "ink" ? "black" : "blue"}.`;
  return lead;
}

function set(r, level) {
  const all = rules(r);
  for (let tries = 0; tries < 2000; tries++) {
    const rule = r.pick(all.filter((x) => x.level === level));
    const tiles = [];
    let guard = 0;
    while (tiles.length < 8 && guard++ < 500) {
      const t = randTile(r);
      if (rule.test(t)) tiles.push(t);
    }
    // For a tied rule, show the condition met (so the rule can be seen) at least three times.
    if (rule.cond && tiles.filter(rule.cond).length < 3) continue;
    let odd;
    guard = 0;
    do odd = randTile(r);
    while (rule.test(odd) && guard++ < 200);
    if (rule.test(odd)) continue;
    const pos = r.int(0, 8);
    tiles.splice(pos, 0, odd);
    // No other rule may single out a different tile.
    const clash = all.some((x) => {
      if (x === rule) return false;
      const bad = tiles.map((t, k) => (x.test(t) ? -1 : k)).filter((k) => k >= 0);
      return bad.length === 1 && bad[0] !== pos;
    });
    if (clash) continue;
    // Nor may one tile be the only one with some feature value.
    const unique = Object.entries(ATTRS).some(([attr]) => {
      const counts = new Map();
      for (const t of tiles) counts.set(t[attr], (counts.get(t[attr]) || 0) + 1);
      return tiles.some((t, k) => k !== pos && counts.get(t[attr]) === 1);
    });
    if (unique) continue;
    return { tiles, pos, rule };
  }
  return set(r, 0);
}

function tileSvg(t, k) {
  const spots = { 1: [[30, 30]], 2: [[18, 30], [42, 30]], 3: [[30, 17], [17, 42], [43, 42]], 4: [[18, 18], [42, 18], [18, 42], [42, 42]] }[t.count];
  return h("svg", { viewBox: "0 0 60 60", class: "tile-svg", role: "img", "aria-label": `Tile ${String.fromCharCode(65 + k)}: ${t.count} ${t.solid ? "filled" : "hollow"} ${t.tone === "ink" ? "black" : "blue"} ${t.shape}${t.count > 1 ? "s" : ""}` }, spots.map(([x, y]) => shapeEl(t.shape, x, y, t.count === 1 ? 16 : 9, { solid: t.solid, tone: t.tone })));
}

export function question(r, n) {
  const level = n < 8 ? 0 : 1;
  const { tiles, pos, rule } = set(r, level);
  return {
    stem: "Which tile doesn’t follow the rule the others follow?",
    options: tiles.map((t, k) => () => tileSvg(t, k)),
    answer: pos,
    optionsClass: "is-tiles",
    autoAdvance: true,
    topic: level ? "Two features tied" : "One feature",
    explain: `The rule: ${rule.text}`,
  };
}

export default {
  id: "inductive-reasoning",
  name: "Inductive reasoning",
  kind: "paper",
  formats: [
    {
      id: "standard",
      label: "The standard form",
      facts: ["20 sets", "5:00", "pick the odd one out"],
      blurb: "Eight tiles on one feature, then twelve where two features are tied together.",
      time: 300,
      autoAdvance: true,
      build: (r) => Array.from({ length: 20 }, (_, n) => question(r, n)),
    },
  ],
};
