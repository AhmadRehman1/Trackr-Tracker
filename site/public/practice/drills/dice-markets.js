import { fmt, h } from "../engine.js";

// Some dice face up, some hidden. The dealer quotes a bid and an ask on
// the total. Fair value is the shown dice plus 3.5 for each hidden one:
// buy if the ask is below it, sell if the bid is above it, else pass.

const PIPS = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

/** A two-way price around fair value. An edge too thin to see from the quote as shown (it's rounded) isn't one to be judged on. */
export function quote(r, fair, width) {
  for (;;) {
    const w = r.pick(width);
    const mid = fair + r.pick([-3, -2, -1.5, -1, 0, 0, 0, 1, 1.5, 2, 3]);
    const bid = +(mid - w / 2).toFixed(1), ask = +(mid + w / 2).toFixed(1);
    const edge = Math.max(fair - ask, bid - fair);
    if (edge > 1e-9 && edge < 0.2) continue;
    return { bid, ask, right: edge <= 1e-9 ? "pass" : fair > ask ? "buy" : "sell" };
  }
}

/**
 * A quoting game: each round deal(r) gives { show: Node, aria, fair, why },
 * the dealer quotes around fair value and you buy, sell or pass.
 */
export function quoteGame(ctx, { rounds, secs, width, deal }) {
  const { r, stage } = ctx;
  let round = 0, pnl = 0, good = 0;
  const log = [];
  const hud = h("div", { class: "game-hud" });
  const board = h("div", { class: "market" });
  stage.append(hud, board);

  function next() {
    if (round >= rounds) {
      return ctx.done({
        score: +pnl.toFixed(1),
        max: null,
        label: `${pnl >= 0 ? "+" : "−"}${fmt(Math.abs(pnl), 1)}`,
        unit: "profit",
        showPct: false,
        lines: [["Right calls", `${good} of ${rounds}`], ["Profit", fmt(pnl, 1)]],
        review: log,
      });
    }
    round++;
    const d = deal(r);
    const fair = d.fair;
    const { bid, ask, right } = quote(r, fair, width);
    const left = h("span", { class: "run-qtimer" });
    let t0 = performance.now();
    hud.replaceChildren(h("span", {}, `Round ${round} of ${rounds}`), h("span", {}, `Profit ${fmt(pnl, 1)}`), left);
    let settled = false;
    const act = (choice) => {
      if (settled) return;
      settled = true;
      keyAct = null;
      ctx.cancel(timer);
      let gain = 0;
      if (choice === "buy") gain = fair - ask;
      else if (choice === "sell") gain = bid - fair;
      else if (choice === "pass" && right === "pass") gain = 1;
      pnl += gain;
      const ok = choice === right;
      if (ok) good++;
      log.push({ n: round, ok, skipped: choice === "timeout", stem: `${d.aria} Quote ${fmt(bid, 1)} – ${fmt(ask, 1)}.`, yours: choice, right, explain: `Fair value ${fmt(fair, 2)}: ${d.why} ${choice === "buy" || choice === "sell" ? `That trade made ${fmt(gain, 2)}.` : ""}`.trim() });
      board.classList.add(ok ? "is-ok" : "is-miss");
      ctx.after(450, () => {
        board.classList.remove("is-ok", "is-miss");
        next();
      });
    };
    board.replaceChildren(
      d.show,
      h("p", { class: "quote" }, h("span", {}, "Bid ", h("strong", {}, fmt(bid, 1))), h("span", {}, "Ask ", h("strong", {}, fmt(ask, 1)))),
      h(
        "div",
        { class: "button-row market-actions" },
        h("button", { type: "button", class: "button", onclick: () => act("buy") }, "Buy at the ask (B)"),
        h("button", { type: "button", class: "button quiet", onclick: () => act("pass") }, "Pass (P)"),
        h("button", { type: "button", class: "button", onclick: () => act("sell") }, "Sell at the bid (S)"),
      ),
    );
    const timer = ctx.every(100, () => {
      const remain = secs - (performance.now() - t0) / 1000;
      left.textContent = `${Math.max(0, remain).toFixed(1)}s`;
      if (remain <= 0) act("timeout");
    });
    keyAct = (k) => act(k);
  }
  let keyAct = null;
  ctx.keys((e) => {
    const k = { b: "buy", s: "sell", p: "pass" }[e.key.toLowerCase()];
    if (k && keyAct) {
      e.preventDefault();
      const f = keyAct;
      keyAct = null;
      f(k);
    }
  });
  next();
}

function diceDeal({ dice, hidden }) {
  return (r) => {
    const n = r.int(dice[0], dice[1]);
    const nh = Math.min(n - 1, r.int(hidden[0], hidden[1]));
    const shown = Array.from({ length: n - nh }, () => r.int(1, 6));
    const aria = `Dice face up: ${shown.join(", ")}; ${nh} hidden.`;
    return {
      fair: shown.reduce((a, b) => a + b, 0) + 3.5 * nh,
      aria,
      why: `the face-up dice plus ${nh} × 3.5 for the hidden ones.`,
      show: h("div", { class: "dice-row", role: "img", "aria-label": aria }, [...Array(nh)].map(() => h("span", { class: "die is-hidden" }, "?")), shown.map((f) => h("span", { class: "die" }, h("span", { class: "die-face", "aria-hidden": "true" }, PIPS[f]), h("span", { class: "die-num" }, String(f))))),
    };
  };
}

const fmtSpec = (id, label, facts, opts) => ({ id, label, facts, play: (ctx) => quoteGame(ctx, { ...opts, deal: diceDeal(opts) }) });

export default {
  id: "dice-markets",
  name: "Dice markets",
  kind: "game",
  before: "Fair value is the face-up dice plus 3.5 for each hidden die. Keys: B to buy, S to sell, P to pass.",
  formats: [
    fmtSpec("easy", "Easy", ["15 rounds", "8 seconds each", "2–3 dice, one hidden", "wide quotes"], { rounds: 15, secs: 8, dice: [2, 3], hidden: [1, 1], width: [2, 3] }),
    fmtSpec("standard", "Standard", ["15 rounds", "6 seconds each", "3–5 dice, 1–3 hidden"], { rounds: 15, secs: 6, dice: [3, 5], hidden: [1, 3], width: [1, 2] }),
    fmtSpec("hard", "Hard", ["20 rounds", "4 seconds each", "4–6 dice, 2–4 hidden", "tight quotes"], { rounds: 20, secs: 4, dice: [4, 6], hidden: [2, 4], width: [0.5, 1] }),
  ],
};
