import { h } from "../engine.js";
import { SHAPES, glyph } from "./_shapes.js";

// A grid where no shape repeats in any row or column (a Latin square),
// most squares blank and one marked "?". The puzzle is checked so the "?"
// follows from the shown shapes by filling in forced squares one by one;
// harder grids need more of those steps first.

function latin(r, n) {
  const base = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i + j) % n));
  const rows = r.shuffle([...Array(n).keys()]), cols = r.shuffle([...Array(n).keys()]), syms = r.shuffle([...Array(n).keys()]);
  return rows.map((i) => cols.map((j) => syms[base[i][j]]));
}

/** Steps of forced filling until the target is known, or -1. */
function stepsTo(grid, shown, target, n) {
  const known = grid.map((row, i) => row.map((v, j) => (shown[i][j] ? v : null)));
  for (let step = 0; step < n * n; step++) {
    if (known[target[0]][target[1]] != null) return step;
    let progressed = false;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (known[i][j] != null) continue;
        const used = new Set([...known[i], ...known.map((row) => row[j])].filter((v) => v != null));
        if (used.size === n - 1) {
          known[i][j] = [...Array(n).keys()].find((v) => !used.has(v));
          progressed = true;
        }
      }
    if (!progressed) return -1;
  }
  return -1;
}

function puzzle(r, level) {
  const n = level < 4 ? 4 : 5;
  const want = level < 2 ? [0, 0] : level < 4 ? [1, 2] : level < 6 ? [0, 1] : [1, 3];
  for (let tries = 0; tries < 300; tries++) {
    const grid = latin(r, n);
    const target = [r.int(0, n - 1), r.int(0, n - 1)];
    const density = 0.35 + r() * 0.2;
    const shown = grid.map((row, i) => row.map((_, j) => !(i === target[0] && j === target[1]) && r() < density));
    const s = stepsTo(grid, shown, target, n);
    if (s < 1) continue;
    if (s - 1 < want[0] || s - 1 > want[1]) continue;
    const syms = r.shuffle(SHAPES).slice(0, n);
    const answer = grid[target[0]][target[1]];
    const board = h(
      "div",
      { class: `grid-gap is-${n}`, role: "img", "aria-label": `A ${n} by ${n} grid. ${grid.map((row, i) => `Row ${i + 1}: ${row.map((v, j) => (i === target[0] && j === target[1] ? "the gap" : shown[i][j] ? syms[v] : "blank")).join(", ")}`).join(". ")}` },
      grid.flatMap((row, i) => row.map((v, j) => h("span", { class: `gg-cell${i === target[0] && j === target[1] ? " is-target" : ""}` }, i === target[0] && j === target[1] ? "?" : shown[i][j] ? glyph(syms[v], { tone: "ink" }, 34) : ""))),
    );
    return {
      stem: () => board,
      stemText: "Which shape goes in the square marked ?",
      options: syms.map((s) => () => glyph(s, { tone: "ink" }, 30)),
      showResp: (k) => syms[k],
      rightText: syms[answer],
      answer,
      optionsClass: "is-row is-glyphs",
      autoAdvance: true,
      topic: s === 1 ? "Direct" : "Needs other squares first",
      explain: s === 1 ? "The row and column of the gap already hold every other shape." : `First fill the squares whose row and column between them hold every shape but one${s > 2 ? ", then do that again with what you’ve filled in" : ""}. That leaves one shape for the gap.`,
    };
  }
  return puzzle(r, Math.max(0, level - 1));
}

export default {
  id: "grid-gap",
  name: "Grid gap",
  kind: "paper",
  before: "No shape appears twice in any row or column. Pick the shape that belongs in the square marked ?.",
  formats: [
    {
      id: "standard",
      label: "Six minutes",
      facts: ["6:00", "as many grids as you can", "+1 right, −1 wrong"],
      blurb: "The grids get harder as you go: from 4 by 4 with the answer in plain sight to 5 by 5 needing several squares worked out first.",
      endless: true,
      time: 360,
      skip: false,
      autoAdvance: true,
      liveScore: true,
      marking: { right: 1, wrong: -1 },
      unit: "points",
      next: (r, n) => puzzle(r, Math.min(7, Math.floor(n / 3))),
    },
  ],
};
