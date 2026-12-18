import { h } from "../engine.js";

// Get the ball to the hole. Bars slide along their length, the ball moves
// one square any way, and nothing can pass through anything else. Every
// board is solved by search first, so the fewest moves is known: a solve
// scores 2, and doing it in the fewest moves scores one more.

const N = 6;

function solve(pieces, hole, cap = 60000) {
  const enc = (ps) => ps.map((p) => p.r * N + p.c).join(",");
  const start = pieces.map((p) => ({ ...p }));
  const seen = new Map([[enc(start), 0]]);
  let frontier = [start];
  for (let d = 0; frontier.length && seen.size < cap; d++) {
    const nextF = [];
    for (const ps of frontier) {
      if (ps[0].r * N + ps[0].c === hole) return d;
      for (const [i, np] of moves(ps)) {
        const ns = ps.slice();
        ns[i] = np;
        const k = enc(ns);
        if (!seen.has(k)) (seen.set(k, d + 1), nextF.push(ns));
      }
    }
    frontier = nextF;
  }
  return -1;
}

const cells = (p) => Array.from({ length: p.len }, (_, k) => (p.dir === "h" ? p.r * N + p.c + k : (p.r + k) * N + p.c));
function occupied(ps, skip) {
  const s = new Set();
  ps.forEach((p, i) => i !== skip && cells(p).forEach((c) => s.add(c)));
  return s;
}
function* moves(ps) {
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i], occ = occupied(ps, i);
    const dirs = p.dir === "ball" ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : p.dir === "h" ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    for (const [dr, dc] of dirs) {
      const np = { ...p, r: p.r + dr, c: p.c + dc };
      const cs = cells(np);
      const inside = np.r >= 0 && np.c >= 0 && (np.dir === "h" ? np.c + np.len <= N && np.r < N : np.r + np.len <= N && np.c < N);
      if (inside && cs.every((c) => !occ.has(c))) yield [i, np];
    }
  }
}

function board(r) {
  for (;;) {
    const ball = { dir: "ball", len: 1, r: r.int(0, N - 1), c: r.int(0, N - 1) };
    const ps = [ball];
    const nBars = r.int(6, 9);
    for (let k = 0; k < nBars * 4 && ps.length <= nBars; k++) {
      const dir = r.pick(["h", "v"]), len = r.pick([2, 2, 3]);
      const p = { dir, len, r: r.int(0, dir === "v" ? N - len : N - 1), c: r.int(0, dir === "h" ? N - len : N - 1) };
      const occ = occupied(ps, -1);
      if (cells(p).every((c) => !occ.has(c))) ps.push(p);
    }
    const occ = occupied(ps, -1);
    const free = [...Array(N * N).keys()].filter((c) => !occ.has(c) && Math.abs(Math.floor(c / N) - ball.r) + Math.abs((c % N) - ball.c) >= 4);
    if (!free.length) continue;
    const hole = r.pick(free);
    const best = solve(ps, hole);
    if (best >= 5 && best <= 14) return { ps, hole, best };
  }
}

function play(ctx) {
  const { r, stage } = ctx;
  const secs = ctx.format.secs;
  let score = 0, solved = 0, perfect = 0, n = 0, sel = 0, used = 0, b, ps;
  const t0 = performance.now();
  const hud = h("div", { class: "game-hud" });
  const timer = h("span", { class: "run-timer" });
  const grid = h("div", { class: "motion", role: "grid", "aria-label": "Board" });
  const note = h("p", { class: "q-hint", "aria-live": "polite" });
  const skip = h("button", { type: "button", class: "button quiet", onclick: () => fresh() }, "Skip this board");
  stage.append(hud, grid, note, h("div", { class: "button-row" }, skip));
  const draw = () => {
    hud.replaceChildren(h("span", {}, `Board ${n}`), h("span", {}, `Moves ${used} (fewest ${b.best})`), h("span", {}, `Score ${score}`), timer);
    const owner = new Map();
    ps.forEach((p, i) => cells(p).forEach((c) => owner.set(c, i)));
    const place = (el, r, c, rs = 1, cs = 1) => {
      el.style.gridRow = `${r + 1} / span ${rs}`;
      el.style.gridColumn = `${c + 1} / span ${cs}`;
      return el;
    };
    const empties = [...Array(N * N).keys()].filter((c) => !owner.has(c)).map((c) =>
      place(h("button", { type: "button", class: `mo-cell${c === b.hole ? " is-hole" : ""}`, "aria-label": `${c === b.hole ? "Hole" : "Empty square"}, row ${Math.floor(c / N) + 1}, column ${(c % N) + 1}`, onclick: () => tap(c, null) }), Math.floor(c / N), c % N),
    );
    const pieces = ps.map((p, i) =>
      place(
        h("button", { type: "button", class: `mo-piece ${i === 0 ? "is-ball" : `is-bar is-${p.dir}`}${i === sel ? " is-sel" : ""}`, "aria-pressed": String(i === sel), "aria-label": i === 0 ? "Ball" : `${p.dir === "h" ? "Across" : "Up and down"} bar ${i}, ${p.len} long`, onclick: () => tap(null, i) }),
        p.r, p.c, p.dir === "v" ? p.len : 1, p.dir === "h" ? p.len : 1,
      ),
    );
    if (owner.get(b.hole) === 0) empties.push(place(h("span", { class: "mo-cell is-hole is-under" }), Math.floor(b.hole / N), b.hole % N));
    grid.replaceChildren(...empties, ...pieces);
  };
  function step(i, dr, dc) {
    for (const [k, np] of moves(ps)) {
      if (k === i && np.r - ps[i].r === dr && np.c - ps[i].c === dc) {
        ps[i] = np;
        used++;
        if (ps[0].r * N + ps[0].c === b.hole) {
          solved++;
          score += 2 + (used <= b.best ? 1 : 0);
          if (used <= b.best) perfect++;
          note.textContent = used <= b.best ? "Solved in the fewest moves: 3 points." : `Solved in ${used}; the fewest was ${b.best}. 2 points.`;
          return fresh();
        }
        return draw();
      }
    }
  }
  function tap(c, i) {
    if (i != null) return ((sel = i), draw(), grid.querySelector(".mo-piece.is-sel")?.focus());
    const p = ps[sel], cr = Math.floor(c / N), cc = c % N;
    const cs = cells(p).map((x) => [Math.floor(x / N), x % N]);
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (cs.some(([rr, c2]) => rr + dr === cr && c2 + dc === cc)) return step(sel, dr, dc);
  }
  ctx.keys((e) => {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (d) (e.preventDefault(), step(sel, ...d));
    if (e.key === "Tab" && grid.contains(document.activeElement)) return;
  });
  function fresh() {
    n++;
    b = board(r);
    ps = b.ps.map((p) => ({ ...p }));
    sel = 0;
    used = 0;
    draw();
  }
  ctx.every(250, () => {
    const left = secs - (performance.now() - t0) / 1000;
    timer.textContent = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left) % 60)).padStart(2, "0")}`;
    if (left <= 0) ctx.done({ score, max: null, label: String(score), unit: "points", showPct: false, lines: [["Boards solved", solved], ["In the fewest moves", perfect]] });
  });
  fresh();
}

export default {
  id: "motion",
  name: "Motion",
  kind: "game",
  before: "Tap a piece to pick it, then tap the empty square next to it to slide it, or use the arrow keys. The ball is picked to start.",
  formats: [{ id: "standard", label: "Six minutes", facts: ["6:00", "2 points a solve", "+1 for the fewest moves", "skip any board"], secs: 360, play }],
};
