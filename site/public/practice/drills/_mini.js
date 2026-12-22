// Short games played back to back in the batteries (Battery, Neuro, the
// Pymetrics-style and Arctic Shores-style sets). Each game is
// { name, brief, run(g) }, where g has the drill's timers, a key handler
// for this game only, and g.done({ pct, label, lines }) to hand over to
// the next. pct is 0–100 for games with a right answer, or null for the
// trait games (risk, effort, trust), which have no better or worse score.
import { fmt, h } from "../engine.js";
import { SHAPES, glyph, inkName, toneName } from "./_shapes.js";

export function runSequence(ctx, games, { title } = {}) {
  const results = [];
  let i = 0;
  let keyFn = null;
  ctx.keys((e) => keyFn?.(e));
  const next = () => {
    keyFn = null;
    ctx.stage.replaceChildren();
    if (i >= games.length) {
      const scored = results.filter((x) => x.pct != null);
      const avg = scored.length ? Math.round(scored.reduce((s, x) => s + x.pct, 0) / scored.length) : 0;
      return ctx.done({
        score: avg,
        max: 100,
        label: `${avg}`,
        unit: "average across the scored games, out of 100",
        showPct: false,
        lines: results.flatMap((x) => [[x.name, x.label], ...(x.lines || [])]),
      });
    }
    const game = games[i++];
    const start = h("button", { type: "button", class: "button", onclick: () => begin() }, "Start this game");
    ctx.stage.append(
      h(
        "div",
        { class: "section-brief" },
        h("p", { class: "drill-label" }, `${title || "Game"} ${i} of ${games.length}`),
        h("h2", { class: "brief-title" }, game.name),
        h("p", { class: "brief-text" }, game.brief),
        h("div", { class: "button-row" }, start),
      ),
    );
    start.focus({ preventScroll: true });
    function begin() {
      ctx.stage.replaceChildren();
      let finished = false;
      const timers = [];
      const g = {
        r: ctx.r,
        stage: ctx.stage,
        after: (ms, fn) => {
          const t = ctx.after(ms, () => !finished && fn());
          timers.push(t);
          return t;
        },
        every: (ms, fn) => {
          const t = ctx.every(ms, () => !finished && fn());
          timers.push(t);
          return t;
        },
        cancel: (t) => ctx.cancel(t),
        keys: (fn) => (keyFn = fn),
        done: (res) => {
          if (finished) return;
          finished = true;
          timers.forEach((t) => ctx.cancel(t));
          results.push({ name: game.name, ...res });
          next();
        },
      };
      game.run(g);
    }
  };
  next();
}

const hud = (g, ...items) => {
  const el = h("div", { class: "game-hud" }, ...items);
  g.stage.append(el);
  return el;
};
const pctOf = (a, b) => (b ? Math.round((100 * a) / b) : 0);

/* ---------- games ---------- */

/** Pump and bank: 10 balloons with one hidden burst range. Trait game. */
export const balloon = (n = 10) => ({
  name: "Balloon",
  brief: `${n} balloons. Each pump adds 5p; collect to bank it. Pump too far and it bursts, losing that balloon’s money. Keys: P to pump, C to collect.`,
  run(g) {
    let k = 0, total = 0, pumps = 0, burst = 0, popped = 0, pumpsAll = 0;
    const info = hud(g);
    const ball = h("div", { class: "balloon is-blue" });
    const pot = h("p", { class: "balloon-pot" });
    const act = h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: () => pump() }, "Pump"), h("button", { type: "button", class: "button quiet", onclick: () => bank() }, "Collect"));
    g.stage.append(h("div", { class: "balloon-stage" }, ball), pot, act);
    let busy = false;
    const fresh = () => {
      if (k >= n) return g.done({ pct: null, label: `£${fmt(total, 2)} banked`, lines: [["Bursts", `${popped} of ${n}`], ["Average pumps", fmt(pumpsAll / n, 1)]] });
      k++;
      pumps = 0;
      burst = g.r.int(2, 24);
      busy = false;
      draw();
    };
    const draw = () => {
      ball.className = "balloon is-blue";
      ball.style.setProperty("--size", String(1 + pumps * 0.06));
      info.replaceChildren(h("span", {}, `Balloon ${k} of ${n}`), h("span", {}, `Banked £${fmt(total, 2)}`));
      pot.textContent = `This balloon: £${fmt(pumps * 0.05, 2)}`;
    };
    const pump = () => {
      if (busy) return;
      pumps++;
      if (pumps >= burst) {
        busy = true;
        popped++;
        pumpsAll += pumps;
        ball.className = "balloon is-blue is-burst";
        pot.textContent = "It burst.";
        return g.after(600, fresh);
      }
      draw();
    };
    const bank = () => {
      if (busy) return;
      busy = true;
      total += pumps * 0.05;
      pumpsAll += pumps;
      g.after(300, fresh);
    };
    g.keys((e) => (e.key === "p" ? pump() : e.key === "c" ? bank() : null));
    fresh();
  },
});

/** Flanker arrows with a reversal on red. */
export const arrows = (secs = 40) => ({
  name: "Arrows",
  brief: `${secs} seconds. Answer the direction of the middle arrow with the arrow keys or buttons, and the opposite when the arrows are red.`,
  run(g) {
    let right = 0, wrong = 0, want;
    const info = hud(g);
    const row = h("p", { class: "arrows" });
    g.stage.append(row, h("div", { class: "button-row arrow-buttons" }, h("button", { type: "button", class: "button quiet", onclick: () => ans("left") }, "Left"), h("button", { type: "button", class: "button quiet", onclick: () => ans("right") }, "Right")));
    const t0 = performance.now();
    const next = () => {
      const dir = g.r.chance(0.5) ? "left" : "right";
      const fl = g.r.chance(0.5) ? dir : dir === "left" ? "right" : "left";
      const red = g.r.chance(0.35);
      const c = (d) => (d === "left" ? "←" : "→");
      want = red ? (dir === "left" ? "right" : "left") : dir;
      row.className = `arrows${red ? " is-red" : ""}`;
      row.textContent = `${c(fl)} ${c(fl)} ${c(dir)} ${c(fl)} ${c(fl)}`;
    };
    const ans = (d) => {
      d === want ? right++ : wrong++;
      next();
    };
    g.keys((e) => (e.key === "ArrowLeft" ? (e.preventDefault(), ans("left")) : e.key === "ArrowRight" ? (e.preventDefault(), ans("right")) : null));
    g.every(200, () => {
      const left = secs - (performance.now() - t0) / 1000;
      info.replaceChildren(h("span", {}, `Right ${right}`), h("span", {}, `${Math.max(0, Math.ceil(left))}s`));
      if (left <= 0) g.done({ pct: Math.min(100, Math.max(0, Math.round(((right - wrong) / 40) * 100))), label: `${right} right, ${wrong} wrong` });
    });
    next();
  },
});

/** Squares light up in order; click them back. */
export const sequence = () => ({
  name: "Sequence",
  brief: "Squares light up one after another. Click them back in the same order. Each round adds one; a mistake ends it.",
  run(g) {
    const seq = [];
    const info = hud(g);
    const cells = Array.from({ length: 9 }, (_, k) => h("button", { type: "button", class: "mem-cell", "aria-label": `Square ${k + 1}`, onclick: () => tap(k) }));
    g.stage.append(h("div", { class: "mem-grid is-3" }, cells));
    let input = null;
    const round = () => {
      seq.push(g.r.int(0, 8));
      info.replaceChildren(h("span", {}, `Length ${seq.length}`));
      input = null;
      let k = 0;
      const step = () => {
        if (k >= seq.length) return (input = []);
        const c = cells[seq[k++]];
        c.classList.add("is-lit");
        g.after(420, () => (c.classList.remove("is-lit"), g.after(160, step)));
      };
      g.after(500, step);
    };
    const tap = (k) => {
      if (!input) return;
      if (seq[input.length] !== k) return g.done({ pct: Math.min(100, Math.round(((seq.length - 1) / 12) * 100)), label: `${seq.length - 1} in a row` });
      input.push(k);
      if (input.length === seq.length) (input = null), g.after(400, round);
    };
    round();
  },
});

/** Pick the code that matches exactly. */
export const codeMatch = (n = 15) => ({
  name: "Code match",
  brief: `${n} codes. Pick the copy that matches the code exactly; the rest are one swap or one lookalike digit away. Keys 1 to 4.`,
  run(g) {
    const LOOK = { 0: "8", 1: "7", 2: "7", 3: "8", 4: "9", 5: "6", 6: "8", 7: "1", 8: "3", 9: "4" };
    let k = 0, right = 0, list, code;
    const info = hud(g);
    const box = h("div", { class: "digit-match" });
    g.stage.append(box);
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n}` });
      k++;
      code = Array.from({ length: 6 }, () => g.r.int(0, 9)).join("");
      const opts = new Set([code]);
      while (opts.size < 4) {
        const d = code.split("");
        const i = g.r.int(0, 4);
        if (g.r.chance(0.5)) [d[i], d[i + 1]] = [d[i + 1], d[i]];
        else d[i] = LOOK[d[i]];
        opts.add(d.join(""));
      }
      list = g.r.shuffle([...opts]);
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
      box.replaceChildren(h("p", { class: "dm-target" }, code), h("div", { class: "q-options is-row is-code" }, list.map((c, j) => h("button", { type: "button", class: "opt", onclick: () => pick(c) }, h("span", { class: "opt-key" }, String(j + 1)), h("span", { class: "opt-text" }, c)))));
    };
    const pick = (c) => {
      if (c === code) right++;
      next();
    };
    g.keys((e) => /^[1-4]$/.test(e.key) && pick(list[+e.key - 1]));
    next();
  },
});

/** Reach the target: which expression of the four numbers makes it? */
export const target = (n = 8) => ({
  name: "Reach the target",
  brief: `${n} rounds. Four numbers and a target: pick the calculation that uses them to make the target exactly.`,
  run(g) {
    let k = 0, right = 0;
    const info = hud(g);
    const box = h("div", {});
    g.stage.append(box);
    const ops = [
      ["+", (a, b) => a + b],
      ["−", (a, b) => a - b],
      ["×", (a, b) => a * b],
    ];
    const make = (nums) => {
      const [a, b, c, d] = g.r.shuffle(nums);
      const [o1, o2, o3] = [g.r.pick(ops), g.r.pick(ops), g.r.pick(ops)];
      const v = o3[1](o1[1](a, b), o2[1](c, d));
      return { text: `(${a} ${o1[0]} ${b}) ${o3[0]} (${c} ${o2[0]} ${d})`, v };
    };
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n}` });
      k++;
      const nums = Array.from({ length: 4 }, () => g.r.int(1, 12));
      const good = make(nums);
      const opts = [good];
      let guard = 0;
      while (opts.length < 4 && guard++ < 200) {
        const x = make(nums);
        if (x.v !== good.v && !opts.some((o) => o.text === x.text)) opts.push(x);
      }
      const list = g.r.shuffle(opts);
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
      box.replaceChildren(h("p", { class: "q-stem" }, `Numbers ${nums.join(", ")}. Target ${good.v}.`), h("div", { class: "q-options" }, list.map((o, j) => h("button", { type: "button", class: "opt", onclick: () => ((o === good && right++), next()) }, h("span", { class: "opt-key" }, String.fromCharCode(65 + j)), h("span", { class: "opt-text" }, o.text)))));
    };
    next();
  },
});

/** Find a hidden figure from how many of its three properties each guess matched. */
export const deduce = (n = 4) => ({
  name: "Hidden figure",
  brief: `${n} rounds. A figure is hidden: a shape, a colour and a fill. Each guess tells you how many of the three you matched. Find it in as few guesses as you can.`,
  run(g) {
    const shapes = SHAPES.slice(0, 4), tones = ["ink", "accent"], fills = [true, false];
    let k = 0, guesses = 0;
    const info = hud(g);
    const box = h("div", {});
    g.stage.append(box);
    let secret, log;
    const next = () => {
      if (k >= n) {
        const avg = guesses / n;
        return g.done({ pct: Math.max(0, Math.min(100, Math.round(((8 - avg) / 5) * 100))), label: `${fmt(avg, 1)} guesses a figure` });
      }
      k++;
      secret = [g.r.pick(shapes), g.r.pick(tones), g.r.pick(fills)];
      log = [];
      draw();
    };
    const draw = () => {
      info.replaceChildren(h("span", {}, `Figure ${k} of ${n}`), h("span", {}, `Guesses so far ${guesses}`));
      const grid = [];
      for (const s of shapes) for (const t of tones) for (const f of fills) grid.push(h("button", { type: "button", class: "opt fig-opt", "aria-label": `${f ? "filled" : "hollow"} ${toneName(t)} ${s}`, onclick: () => guess([s, t, f]) }, glyph(s, { tone: t, solid: f }, 34)));
      box.replaceChildren(h("div", { class: "q-options is-glyphs fig-grid" }, grid), h("ol", { class: "guess-log" }, log.map(([gs, m]) => h("li", {}, glyph(gs[0], { tone: gs[1], solid: gs[2] }, 22), ` ${m} of 3 matched`))));
    };
    const guess = (gs) => {
      guesses++;
      const m = gs.filter((x, j) => x === secret[j]).length;
      if (m === 3) return next();
      log.push([gs, m]);
      draw();
    };
    next();
  },
});

/** Click inside a box that shrinks after every hit. */
export const shrinking = (secs = 30) => ({
  name: "Shrinking target",
  brief: `${secs} seconds. Click inside the box; it moves and shrinks after every hit. A miss grows it a little.`,
  run(g) {
    let hits = 0, misses = 0, size = 90;
    const info = hud(g);
    const field = h("div", { class: "shrink-field" });
    const box = h("button", { type: "button", class: "shrink-box", "aria-label": "Target" });
    field.append(box);
    g.stage.append(field);
    const place = () => {
      const w = field.clientWidth || 600;
      box.style.width = box.style.height = `${size}px`;
      box.style.left = `${g.r() * Math.max(0, w - size)}px`;
      box.style.top = `${g.r() * (260 - size)}px`;
    };
    box.addEventListener("click", (e) => {
      e.stopPropagation();
      hits++;
      size = Math.max(14, size * 0.88);
      place();
    });
    field.addEventListener("click", () => {
      misses++;
      size = Math.min(90, size * 1.1);
      place();
    });
    const t0 = performance.now();
    g.every(200, () => {
      const left = secs - (performance.now() - t0) / 1000;
      info.replaceChildren(h("span", {}, `Hits ${hits}`), h("span", {}, `${Math.max(0, Math.ceil(left))}s`));
      if (left <= 0) g.done({ pct: Math.min(100, Math.round((hits / 35) * 100)), label: `${hits} hits, ${misses} misses` });
    });
    place();
  },
});

/** Respond when the letter matches the one two back. */
export const nBack = (n = 30) => ({
  name: "Two back",
  brief: `${n} letters, one at a time. Press the space bar (or the button) when a letter is the same as the one two before it.`,
  run(g) {
    const L = "BCDFGHKLMNPRST".split("");
    const seq = [];
    for (let k = 0; k < n; k++) seq.push(k >= 2 && g.r.chance(0.3) ? seq[k - 2] : g.r.pick(L));
    let k = -1, pressed = false, hit = 0, miss = 0, fa = 0, targets = 0;
    const show = h("p", { class: "flash-digit" });
    const btn = h("button", { type: "button", class: "button", onclick: () => press() }, "Match");
    hud(g);
    g.stage.append(show, h("div", { class: "button-row" }, btn));
    const press = () => {
      if (k < 0 || pressed) return;
      pressed = true;
      seq[k] === seq[k - 2] ? hit++ : fa++;
    };
    const step = () => {
      if (k >= 0 && seq[k] === seq[k - 2]) {
        targets++;
        if (!pressed) miss++;
      }
      if (++k >= n) return g.done({ pct: Math.max(0, pctOf(hit - fa, targets)), label: `${hit} of ${targets} caught, ${fa} false alarms` });
      pressed = false;
      show.textContent = seq[k];
      g.after(1500, () => (show.textContent = ""));
      g.after(2000, step);
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), press()));
    g.after(600, step);
  },
});

/** A marker travels towards a line and disappears; press when it would reach it. */
export const anticipation = (n = 8) => ({
  name: "Timing",
  brief: `${n} rounds. A marker moves towards the line and vanishes partway. Press the space bar (or the button) when you think it reaches the line.`,
  run(g) {
    let k = 0;
    const errs = [];
    const track = h("div", { class: "anti-track" }, h("span", { class: "anti-line" }));
    const dot = h("span", { class: "anti-dot" });
    track.append(dot);
    const info = hud(g);
    const btn = h("button", { type: "button", class: "button", onclick: () => press() }, "Now");
    g.stage.append(track, h("div", { class: "button-row" }, btn));
    let start, dur, active = false;
    const round = () => {
      if (k >= n) {
        const avg = errs.reduce((a, b) => a + Math.abs(b), 0) / errs.length;
        return g.done({ pct: Math.max(0, Math.round(100 - avg / 6)), label: `${Math.round(avg)} ms off on average` });
      }
      k++;
      info.replaceChildren(h("span", {}, `Round ${k} of ${n}`));
      dur = 1400 + g.r() * 1400;
      start = performance.now();
      active = true;
      dot.hidden = false;
      const vanish = 0.35 + g.r() * 0.25;
      const anim = g.every(16, () => {
        const f = (performance.now() - start) / dur;
        dot.style.left = `${Math.min(1, f) * 85}%`;
        if (f > vanish) dot.hidden = true;
        if (f > 2.2 && active) press();
        if (!active) g.cancel(anim);
      });
    };
    const press = () => {
      if (!active) return;
      active = false;
      errs.push(performance.now() - start - dur);
      g.after(700, round);
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), press()));
    round();
  },
});

/** A number-letter pair; the rule depends on where it appears. */
export const ruleSwitch = (n = 24) => ({
  name: "Rule switch",
  brief: `${n} pairs like “7G”. In the top box, say whether the number is even. In the bottom box, say whether the letter is a vowel. Keys: F for yes, J for no.`,
  run(g) {
    let k = 0, right = 0, want;
    const t0 = performance.now();
    const top = h("div", { class: "rs-box" }), bottom = h("div", { class: "rs-box" });
    const info = hud(g);
    g.stage.append(h("div", { class: "rs" }, h("p", { class: "rs-rule" }, "Top: is the number even?"), top, h("p", { class: "rs-rule" }, "Bottom: is the letter a vowel?"), bottom), h("div", { class: "button-row" }, h("button", { type: "button", class: "button quiet", onclick: () => ans(true) }, "Yes (F)"), h("button", { type: "button", class: "button quiet", onclick: () => ans(false) }, "No (J)")));
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n} in ${fmt((performance.now() - t0) / 1000, 0)}s` });
      k++;
      const num = g.r.int(1, 9), let_ = g.r.pick("AEIUKMRSTG".split(""));
      const up = g.r.chance(0.5);
      want = up ? num % 2 === 0 : "AEIU".includes(let_);
      top.textContent = up ? `${num}${let_}` : "";
      bottom.textContent = up ? "" : `${num}${let_}`;
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
    };
    const ans = (v) => {
      if (v === want) right++;
      next();
    };
    g.keys((e) => (e.key === "f" ? ans(true) : e.key === "j" ? ans(false) : null));
    next();
  },
});

/** Respond to every digit except one (go / no-go). */
export const goNoGo = (n = 40) => ({
  name: "Every digit but 3",
  brief: `${n} digits, quickly. Press the space bar (or the button) for every digit except 3. Hold back on a 3.`,
  run(g) {
    let k = -1, pressed = false, hits = 0, misses = 0, fa = 0;
    const show = h("p", { class: "flash-digit" });
    hud(g);
    g.stage.append(show, h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: () => press() }, "Press")));
    let cur;
    const press = () => {
      if (cur == null || pressed) return;
      pressed = true;
      cur === 3 ? fa++ : hits++;
    };
    const step = () => {
      if (cur != null && cur !== 3 && !pressed) misses++;
      if (++k >= n) {
        return g.done({ pct: Math.max(0, Math.round(100 - fa * 12 - misses * 3)), label: `${fa} presses on a 3, ${misses} digits missed`, lines: [["Go trials answered", `${hits} of ${hits + misses}`]] });
      }
      pressed = false;
      cur = g.r.chance(0.12) ? 3 : g.r.pick([1, 2, 4, 5, 6, 7, 8, 9]);
      show.textContent = String(cur);
      g.after(600, () => (show.textContent = ""));
      g.after(1000, step);
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), press()));
    g.after(500, step);
  },
});

/** Four decks; two pay big but lose more. Trait-ish, but there's a better strategy. */
export const cards = (n = 40) => ({
  name: "Cards",
  brief: `${n} draws from four decks. Each card wins money and some also lose some. Learn which decks pay off over time.`,
  run(g) {
    const decks = [
      { win: 100, loss: [250, 0.5] },
      { win: 100, loss: [1250, 0.1] },
      { win: 50, loss: [50, 0.5] },
      { win: 50, loss: [250, 0.1] },
    ];
    const order = g.r.shuffle([0, 1, 2, 3]);
    let k = 0, money = 2000, good = 0;
    const info = hud(g);
    const msg = h("p", { class: "balloon-pot" });
    const row = h("div", { class: "q-options is-row" }, ["A", "B", "C", "D"].map((L, j) => h("button", { type: "button", class: "opt", onclick: () => draw(j) }, h("span", { class: "opt-key" }, L), h("span", { class: "opt-text" }, `Deck ${L}`))));
    g.stage.append(row, msg);
    const upd = () => info.replaceChildren(h("span", {}, `Draw ${k} of ${n}`), h("span", {}, `£${fmt(money)}`));
    const draw = (j) => {
      const d = decks[order[j]];
      const lose = g.r.chance(d.loss[1]) ? d.loss[0] : 0;
      money += d.win - lose;
      if (order[j] >= 2) good++;
      k++;
      msg.textContent = `Won £${d.win}${lose ? `, lost £${lose}` : ""}.`;
      upd();
      if (k >= n) g.after(500, () => g.done({ pct: pctOf(good, n), label: `£${fmt(money)} at the end`, lines: [["Draws from the two steady decks", `${good} of ${n}`]] }));
    };
    upd();
  },
});

/** Two 10-second rounds of pressing as fast as you can. */
export const keypresses = () => ({
  name: "Keypresses",
  brief: "Two rounds of 10 seconds: press the space bar (or tap the button) as many times as you can.",
  run(g) {
    const counts = [];
    let n = 0, live = false;
    const info = hud(g);
    const btn = h("button", { type: "button", class: "react-pad", onclick: () => live && n++ }, "Tap");
    g.stage.append(btn);
    const round = () => {
      if (counts.length >= 2) return g.done({ pct: null, label: `${counts.join(" and ")} presses` });
      n = 0;
      info.replaceChildren(h("span", {}, `Round ${counts.length + 1} of 2: get ready`));
      g.after(1500, () => {
        live = true;
        const t0 = performance.now();
        const t = g.every(100, () => {
          const left = 10 - (performance.now() - t0) / 1000;
          info.replaceChildren(h("span", {}, `Round ${counts.length + 1}: ${Math.max(0, Math.ceil(left))}s`), h("span", {}, `${n} presses`));
          if (left <= 0) {
            g.cancel(t);
            live = false;
            counts.push(n);
            g.after(800, round);
          }
        });
      });
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), live && n++));
    round();
  },
});

/** Choose easy (few presses, small reward) or hard (many presses, more) at a shown chance of payout. */
export const easyHard = (n = 8) => ({
  name: "Easy or hard",
  brief: `${n} rounds. Each shows a chance of being paid. Choose easy (15 presses for £1) or hard (60 presses for a bigger reward), then press the space bar that many times in time.`,
  run(g) {
    let k = 0, total = 0, hardChosen = 0;
    const info = hud(g);
    const box = h("div", {});
    g.stage.append(box);
    const next = () => {
      if (k >= n) return g.done({ pct: null, label: `£${fmt(total, 2)} won`, lines: [["Chose hard", `${hardChosen} of ${n}`]] });
      k++;
      const p = g.r.pick([12, 50, 88]);
      const big = +(1.24 + g.r() * 3).toFixed(2);
      info.replaceChildren(h("span", {}, `Round ${k} of ${n}`), h("span", {}, `£${fmt(total, 2)}`));
      box.replaceChildren(
        h("p", { class: "q-stem" }, `${p}% chance of being paid. Hard pays £${fmt(big, 2)}.`),
        h("div", { class: "button-row" }, h("button", { type: "button", class: "button quiet", onclick: () => play(15, 1, p, 7) }, "Easy: 15 presses, £1"), h("button", { type: "button", class: "button", onclick: () => (hardChosen++, play(60, big, p, 21)) }, `Hard: 60 presses, £${fmt(big, 2)}`)),
      );
    };
    const play = (need, prize, p, secs) => {
      let c = 0;
      const t0 = performance.now();
      const bar = h("span", { class: "time-rail" });
      const btn = h("button", { type: "button", class: "react-pad", onclick: () => tick() }, `0 of ${need}`);
      box.replaceChildren(h("div", { class: "time-track" }, bar), btn);
      const tick = () => {
        c++;
        btn.textContent = `${c} of ${need}`;
        if (c >= need) finish(true);
      };
      g.keys((e) => e.key === " " && (e.preventDefault(), tick()));
      const t = g.every(50, () => {
        const f = 1 - (performance.now() - t0) / 1000 / secs;
        bar.style.transform = `scaleX(${Math.max(0, f)})`;
        if (f <= 0) finish(false);
      });
      let over = false;
      const finish = (ok) => {
        if (over) return;
        over = true;
        g.cancel(t);
        g.keys(null);
        const paid = ok && g.r() * 100 < p;
        if (paid) total += prize;
        box.replaceChildren(h("p", { class: "flash-note" }, !ok ? "Out of time." : paid ? `Paid £${fmt(prize, 2)}.` : "Finished, but not paid this time."));
        g.after(900, next);
      };
    };
    next();
  },
});

/** Long or short? Learn from feedback; one answer is rewarded more often. */
export const lengths = (n = 30) => ({
  name: "Lengths",
  brief: `${n} lines, shown briefly. Say whether each is long or short. The difference is small, so learn from the feedback.`,
  run(g) {
    let k = 0, right = 0;
    const info = hud(g);
    const line = h("div", { class: "len-line" });
    const msg = h("p", { class: "balloon-pot" });
    g.stage.append(h("div", { class: "len-stage" }, line), msg, h("div", { class: "button-row" }, h("button", { type: "button", class: "button quiet", onclick: () => ans("short") }, "Short (F)"), h("button", { type: "button", class: "button quiet", onclick: () => ans("long") }, "Long (J)")));
    let want, open = false;
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n}` });
      k++;
      want = g.r.chance(0.5) ? "long" : "short";
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
      line.style.width = `${want === "long" ? 46 : 41}%`;
      line.hidden = false;
      open = true;
      g.after(250, () => (line.hidden = true));
    };
    const ans = (v) => {
      if (!open) return;
      open = false;
      const ok = v === want;
      if (ok) right++;
      msg.textContent = ok ? "Right" : "Wrong";
      g.after(400, () => ((msg.textContent = ""), next()));
    };
    g.keys((e) => (e.key === "f" ? ans("short") : e.key === "j" ? ans("long") : null));
    next();
  },
});

/** Which side is bigger: dots or fractions. */
export const magnitudes = (n = 20) => ({
  name: "Magnitudes",
  brief: `${n} pairs. Pick the side with more dots, or the bigger fraction. Keys: F for left, J for right.`,
  run(g) {
    let k = 0, right = 0, want;
    const info = hud(g);
    const box = h("div", { class: "mag" });
    g.stage.append(box);
    const dots = (n) => {
      const s = h("svg", { viewBox: "0 0 140 100", class: "mag-dots" });
      for (let j = 0; j < n; j++) s.append(h("circle", { cx: 8 + g.r() * 124, cy: 8 + g.r() * 84, r: 3.5, class: "dot" }));
      return s;
    };
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n}` });
      k++;
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
      let L, R;
      if (g.r.chance(0.5)) {
        const a = g.r.int(10, 30), b = a + g.r.pick([-6, -4, -3, 3, 4, 6]);
        want = a > b ? 0 : 1;
        L = dots(a);
        R = dots(b);
      } else {
        let a, b;
        do {
          a = [g.r.int(1, 8), g.r.int(2, 9)];
          b = [g.r.int(1, 8), g.r.int(2, 9)];
        } while (a[0] >= a[1] || b[0] >= b[1] || a[0] / a[1] === b[0] / b[1]);
        want = a[0] / a[1] > b[0] / b[1] ? 0 : 1;
        L = h("p", { class: "mag-frac" }, `${a[0]}/${a[1]}`);
        R = h("p", { class: "mag-frac" }, `${b[0]}/${b[1]}`);
      }
      box.replaceChildren(h("button", { type: "button", class: "opt mag-side", onclick: () => ans(0) }, L), h("button", { type: "button", class: "opt mag-side", onclick: () => ans(1) }, R));
    };
    const ans = (v) => {
      if (v === want) right++;
      next();
    };
    g.keys((e) => (e.key === "f" ? ans(0) : e.key === "j" ? ans(1) : null));
    next();
  },
});

/** Press on red, hold back on green. */
export const stop = (n = 30) => ({
  name: "Stop",
  brief: `${n} circles. Press the space bar (or the button) when a circle is red, and hold back when it’s green.`,
  run(g) {
    let k = -1, pressed = false, hit = 0, fa = 0, miss = 0, cur;
    const c = h("div", { class: "stop-circle" });
    hud(g);
    g.stage.append(h("div", { class: "len-stage" }, c), h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: () => press() }, "Press")));
    const press = () => {
      if (!cur || pressed) return;
      pressed = true;
      cur === "red" ? hit++ : fa++;
    };
    const step = () => {
      if (cur === "red" && !pressed) miss++;
      if (++k >= n) return g.done({ pct: Math.max(0, Math.round(100 - fa * 10 - miss * 5)), label: `${fa} presses on green, ${miss} reds missed` });
      pressed = false;
      cur = g.r.chance(0.7) ? "red" : "green";
      c.className = `stop-circle is-${cur}`;
      g.after(700, () => ((c.className = "stop-circle"), (cur = cur)));
      g.after(1100, step);
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), press()));
    g.after(500, step);
  },
});

/** The trust game, both seats. Trait game. */
export const moneyExchange = () => ({
  name: "Money exchange",
  brief: "Three rounds in each seat. As the sender, choose how much of £10 to send: it’s tripled for the other player, who may send some back. As the receiver, decide how much of the tripled amount to return.",
  run(g) {
    let round = 0, kept = 0, sent = 0, returnedShare = 0;
    const info = hud(g);
    const box = h("div", {});
    g.stage.append(box);
    const next = () => {
      round++;
      if (round > 6) return g.done({ pct: null, label: `£${fmt(kept, 2)} in all`, lines: [["Average sent", `£${fmt(sent / 3, 2)} of £10`], ["Average returned", `${Math.round((100 * returnedShare) / 3)}% of what you got`]] });
      info.replaceChildren(h("span", {}, `Round ${round} of 6`), h("span", {}, `£${fmt(kept, 2)}`));
      const sender = round <= 3;
      const input = h("input", { type: "range", min: "0", max: sender ? "10" : "0", step: "1", value: "0", class: "trust-range", id: "trust-in" });
      const out = h("output", { for: "trust-in" }, "£0");
      let got = 0;
      if (!sender) {
        got = 3 * g.r.int(2, 8);
        input.max = String(got);
      }
      input.addEventListener("input", () => (out.textContent = `£${input.value}`));
      box.replaceChildren(
        h("p", { class: "q-stem" }, sender ? "You have £10. How much do you send?" : `The other player sent you money; tripled, you have £${got}. How much do you return?`),
        h("label", { class: "field", for: "trust-in" }, h("span", { class: "field-label" }, sender ? "Send" : "Return"), input, out),
        h(
          "div",
          { class: "button-row" },
          h(
            "button",
            {
              type: "button",
              class: "button",
              onclick: () => {
                const v = +input.value;
                if (sender) {
                  const back = Math.round(3 * v * (0.2 + g.r() * 0.4));
                  kept += 10 - v + back;
                  sent += v;
                  box.replaceChildren(h("p", { class: "flash-note" }, `They got £${3 * v} and sent back £${back}.`));
                } else {
                  kept += got - v;
                  returnedShare += got ? v / got : 0;
                  box.replaceChildren(h("p", { class: "flash-note" }, `You kept £${got - v}.`));
                }
                g.after(1000, next);
              },
            },
            "Confirm this amount",
          ),
        ),
      );
    };
    next();
  },
});

/** Tower of London with a peg capacity of 3, 2, 1. */
export const towers = (plan = [2, 3, 4, 5]) => ({
  name: "Towers",
  brief: `${plan.length} puzzles. Move the top block of one peg onto another until yours match the target, in as few moves as you can.`,
  async run(g) {
    const { playTowers } = await import("./towers.js");
    playTowers(g, plan, (results) => {
      const perfect = results.filter((x) => x.moves === x.min).length;
      g.done({ pct: pctOf(perfect, plan.length), label: `${perfect} of ${plan.length} in the fewest moves` });
    });
  },
});

/** Stop a turning dial on a number. */
export const dial = (n = 8) => ({
  name: "Security door",
  brief: `${n} codes. A dial counts round from 0 to 99. Press the space bar (or the button) to stop it on the number shown.`,
  run(g) {
    let k = 0, errSum = 0;
    const info = hud(g);
    const num = h("p", { class: "flash-digit" }, "0");
    const want = h("p", { class: "q-stem" });
    g.stage.append(want, num, h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: () => press() }, "Stop")));
    let v = 0, aim, spin, speed;
    const round = () => {
      if (k >= n) return g.done({ pct: Math.max(0, Math.round(100 - (errSum / n) * 8)), label: `${fmt(errSum / n, 1)} off on average` });
      k++;
      aim = g.r.int(5, 95);
      speed = 0.04 + k * 0.006;
      info.replaceChildren(h("span", {}, `Code ${k} of ${n}`));
      want.textContent = `Stop on ${aim}`;
      const t0 = performance.now();
      spin = g.every(16, () => {
        v = Math.floor(((performance.now() - t0) * speed) % 100);
        num.textContent = String(v);
      });
    };
    const press = () => {
      if (!spin) return;
      g.cancel(spin);
      spin = null;
      const d = Math.min(Math.abs(v - aim), 100 - Math.abs(v - aim));
      errSum += d;
      g.after(600, round);
    };
    g.keys((e) => e.key === " " && (e.preventDefault(), press()));
    round();
  },
});

/** Search boxes for tokens; a box that had one is never used again. */
export const tokenSearch = () => ({
  name: "Token search",
  brief: "Open boxes one at a time to find the hidden token. Once found, the next token is in a box that has never held one. Opening the same box twice in a search, or a box that already gave a token, is an error.",
  run(g) {
    const n = 6;
    const pos = g.r.shuffle([...Array(12).keys()]).slice(0, 8);
    const boxes = pos.slice(0, n);
    const used = new Set();
    let found = 0, errors = 0, opened = new Set(), token;
    const info = hud(g);
    const grid = h("div", { class: "mem-grid is-4 token-grid" });
    g.stage.append(grid);
    const cells = boxes.map((b, j) => h("button", { type: "button", class: "mem-cell", "aria-label": `Box ${j + 1}`, onclick: () => open(j) }));
    grid.append(...cells);
    const newToken = () => {
      opened = new Set();
      const left = [...Array(n).keys()].filter((j) => !used.has(j));
      token = g.r.pick(left);
      info.replaceChildren(h("span", {}, `Tokens ${found} of ${n}`), h("span", {}, `Errors ${errors}`));
    };
    const open = (j) => {
      if (opened.has(j) || used.has(j)) errors++;
      opened.add(j);
      cells[j].classList.add("is-tap");
      g.after(200, () => cells[j].classList.remove("is-tap"));
      if (j === token) {
        used.add(j);
        found++;
        cells[j].classList.add("is-found");
        g.after(250, () => cells[j].classList.remove("is-found"));
        if (found >= n) return g.done({ pct: Math.max(0, 100 - errors * 8), label: `${errors} errors` });
        newToken();
      }
      info.replaceChildren(h("span", {}, `Tokens ${found} of ${n}`), h("span", {}, `Errors ${errors}`));
    };
    newToken();
  },
});

/** Sort tickets by a rule that depends on their colour. */
export const tickets = (n = 24) => ({
  name: "Tickets",
  brief: `${n} tickets. Blue ticket: is the number odd or even? ${inkName() === "white" ? "White" : "Black"} ticket: is it above or below 5? Keys: F for the left answer, J for the right.`,
  run(g) {
    let k = 0, right = 0, want;
    const t0 = performance.now();
    const info = hud(g);
    const tk = h("p", { class: "ticket" });
    const left = h("button", { type: "button", class: "button quiet", onclick: () => ans(0) });
    const rightB = h("button", { type: "button", class: "button quiet", onclick: () => ans(1) });
    g.stage.append(tk, h("div", { class: "button-row" }, left, rightB));
    const next = () => {
      if (k >= n) return g.done({ pct: pctOf(right, n), label: `${right} of ${n} in ${fmt((performance.now() - t0) / 1000, 0)}s` });
      k++;
      const v = g.r.pick([1, 2, 3, 4, 6, 7, 8, 9]);
      const blue = g.r.chance(0.5);
      tk.className = `ticket${blue ? " is-blue" : ""}`;
      tk.textContent = String(v);
      left.textContent = blue ? "Odd (F)" : "Below 5 (F)";
      rightB.textContent = blue ? "Even (J)" : "Above 5 (J)";
      want = blue ? (v % 2 ? 0 : 1) : v < 5 ? 0 : 1;
      info.replaceChildren(h("span", {}, `${k} of ${n}`));
    };
    const ans = (v) => {
      if (v === want) right++;
      next();
    };
    g.keys((e) => (e.key === "f" ? ans(0) : e.key === "j" ? ans(1) : null));
    next();
  },
});

/** Four buttons; one hidden rule says which lights the lamp. Work it out. */
export const patterns = (n = 5) => ({
  name: "Patterns",
  brief: `${n} rounds. Each round shows a shape, and one of four buttons is right for it by a hidden rule (its colour, its shape or its fill). Find the rule from the feedback; a round ends after six right in a row.`,
  run(g) {
    let k = 0, tries = 0;
    const info = hud(g);
    const box = h("div", {});
    g.stage.append(box);
    const rules = ["shape", "tone", "fill"];
    let rule, streak, cur;
    const next = () => {
      if (k >= n) return g.done({ pct: Math.max(0, Math.round(100 - ((tries - n * 6) / n) * 10)), label: `${tries} answers for ${n} rules` });
      k++;
      rule = g.r.pick(rules);
      streak = 0;
      show();
    };
    const shapes = ["circle", "square", "triangle", "star"];
    const show = () => {
      cur = { shape: g.r.pick(shapes), tone: g.r.pick(["ink", "accent"]), fill: g.r.chance(0.5) };
      const keyOf = (c) => (rule === "shape" ? shapes.indexOf(c.shape) : rule === "tone" ? (c.tone === "ink" ? 0 : 1) + (c.fill ? 0 : 2) * 0 : c.fill ? 2 : 3);
      const want = keyOf(cur);
      info.replaceChildren(h("span", {}, `Rule ${k} of ${n}`), h("span", {}, `${streak} right in a row`));
      box.replaceChildren(
        h("div", { class: "pattern-shape" }, glyph(cur.shape, { tone: cur.tone, solid: cur.fill }, 72)),
        h(
          "div",
          { class: "q-options is-row" },
          ["1", "2", "3", "4"].map((L, j) =>
            h(
              "button",
              {
                type: "button",
                class: "opt",
                onclick: () => {
                  tries++;
                  if (j === want) {
                    if (++streak >= 6) return next();
                  } else streak = 0;
                  show();
                },
              },
              h("span", { class: "opt-text" }, `Button ${L}`),
            ),
          ),
        ),
      );
    };
    next();
  },
});
