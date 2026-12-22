import { h } from "../engine.js";
import { inkName } from "./_shapes.js";

// Three pegs (holding 3, 2 and 1 blocks), three coloured blocks, and a
// target picture. Move the top block of one peg onto another until yours
// matches. The fewest moves for each puzzle is found by searching every
// position, so your count can be shown against it.

const CAP = [3, 2, 1];
const key = (s) => s.map((p) => p.join("")).join("|");

function movesFrom(s) {
  const out = [];
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++) {
      if (a === b || !s[a].length || s[b].length >= CAP[b]) continue;
      const t = s.map((p) => [...p]);
      t[b].push(t[a].pop());
      out.push(t);
    }
  return out;
}

function fewest(from, to) {
  const goal = key(to);
  let frontier = [from];
  const seen = new Set([key(from)]);
  for (let d = 0; d < 20; d++) {
    if (frontier.some((s) => key(s) === goal)) return d;
    const next = [];
    for (const s of frontier) for (const t of movesFrom(s)) if (!seen.has(key(t))) (seen.add(key(t)), next.push(t));
    frontier = next;
  }
  return -1;
}

function randomState(r) {
  const s = [[], [], []];
  for (const ball of r.shuffle(["a", "b", "c"])) {
    const open = [0, 1, 2].filter((p) => s[p].length < CAP[p]);
    s[r.pick(open)].push(ball);
  }
  return s;
}

function puzzle(r, want) {
  for (let t = 0; t < 500; t++) {
    const from = randomState(r), to = randomState(r);
    if (fewest(from, to) === want) return { from, to, min: want };
  }
  return puzzle(r, want - 1);
}

function pegs(state, onPeg, held) {
  return h(
    "div",
    { class: "pegs" },
    state.map((p, k) =>
      h(
        onPeg ? "button" : "div",
        { type: onPeg ? "button" : null, class: `peg is-cap-${CAP[k]}${held === k ? " is-held" : ""}`, "aria-label": `Peg ${k + 1}: ${p.length ? p.map(name).join(", ") + " from the bottom" : "empty"}`, onclick: onPeg ? () => onPeg(k) : null },
        h("span", { class: "peg-pole" }),
        p.map((b, i) => h("span", { class: `block is-${b}${held === k && i === p.length - 1 ? " is-up" : ""}` })),
      ),
    ),
  );
}
const name = (b) => ({ a: "blue", b: inkName(), c: "red" })[b];

/** Run the puzzles in `plan` (fewest moves each) in ctx.stage, then onDone(results). */
export function playTowers(ctx, plan, onDone) {
  const { r, stage } = ctx;
  const results = [];
  let level = 0;
  const hud = h("div", { class: "game-hud" });
  const area = h("div", { class: "towers" });
  stage.append(hud, area);
  function start() {
    if (level >= plan.length) return onDone(results);
    const pz = puzzle(r, plan[level]);
    let state = pz.from.map((p) => [...p]);
    let held = null, moves = 0, solved = false;
    const t0 = performance.now();
    let think = null;
    const draw = () => {
      hud.replaceChildren(h("span", {}, `Puzzle ${level + 1} of ${plan.length}`), h("span", {}, `Moves ${moves} (fewest ${pz.min})`));
      area.replaceChildren(h("div", { class: "tower-side" }, h("p", { class: "drill-label" }, "Target"), pegs(pz.to)), h("div", { class: "tower-side" }, h("p", { class: "drill-label" }, "Yours: click a peg to lift its top block, then a peg to drop it"), pegs(state, onPeg, held)));
    };
    const onPeg = (k) => {
      if (solved) return;
      if (held === null) {
        if (state[k].length) held = k;
      } else if (held === k) held = null;
      else if (state[k].length < CAP[k]) {
        state[k].push(state[held].pop());
        held = null;
        moves++;
        if (think === null) think = performance.now() - t0;
        if (key(state) === key(pz.to)) {
          solved = true;
          results.push({ moves, min: pz.min, think });
          draw();
          level++;
          return ctx.after(600, start);
        }
      }
      draw();
    };
    draw();
  }
  start();
}

function play(ctx) {
  const plan = [2, 3, 3, 4, 5, 5, 6, 7];
  playTowers(ctx, plan, (results) => {
    const perfect = results.filter((x) => x.moves === x.min).length;
    const extra = results.reduce((s, x) => s + x.moves - x.min, 0);
    ctx.done({
      score: perfect,
      max: plan.length,
      label: `${perfect} of ${plan.length}`,
      unit: "in the fewest moves",
      showPct: false,
      lines: [["Extra moves in all", extra], ...results.map((x, k) => [`Puzzle ${k + 1}`, `${x.moves} moves (fewest ${x.min}), first move after ${(x.think / 1000).toFixed(1)}s`])],
    });
  });
}

export default {
  id: "towers",
  name: "Towers",
  kind: "game",
  before: "The pegs hold three, two and one blocks. Plan the whole route before your first move.",
  formats: [{ id: "standard", label: "Eight puzzles", facts: ["8 puzzles", "2 to 7 moves", "your moves against the fewest"], play }],
};
