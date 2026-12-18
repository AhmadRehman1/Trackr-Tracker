import { fmt, h, parseNum } from "../engine.js";

// You make the market: quote a bid and an ask on the sum of some dice. A
// counterparty trades one lot against you. Some of the time it already
// knows the total and only trades when your quote is wrong; the rest of
// the time it trades at random, but only if your quote is narrow enough.
// One more die is revealed after each round, and the position settles at
// the true total at the end of each game.

function play(ctx) {
  const { r, stage } = ctx;
  const games = ctx.format.games, nDice = ctx.format.dice, informed = ctx.format.informed, maxWidth = ctx.format.maxWidth;
  let g = 0, pnl = 0, trades = 0, pickedOff = 0;
  const lines = [];
  const hud = h("div", { class: "game-hud" });
  const box = h("div", { class: "market" });
  stage.append(hud, box);

  function newGame() {
    if (g >= games) return ctx.done({ score: +pnl.toFixed(1), max: null, label: `${pnl >= 0 ? "+" : "−"}${fmt(Math.abs(pnl), 1)}`, unit: "profit", showPct: false, lines: [["Trades", trades], ["Trades with someone who knew the total", pickedOff], ...lines] });
    g++;
    const dice = Array.from({ length: nDice }, () => r.int(1, 6));
    const total = dice.reduce((a, b) => a + b, 0);
    let shown = 0, position = 0, cash = 0;
    const round = () => {
      const known = dice.slice(0, shown);
      const fair = known.reduce((a, b) => a + b, 0) + 3.5 * (nDice - shown);
      hud.replaceChildren(h("span", {}, `Game ${g} of ${games}`), h("span", {}, `Position ${position > 0 ? "+" : ""}${position}`), h("span", {}, `Profit so far ${fmt(pnl, 1)}`));
      const bid = h("input", { class: "q-input", type: "text", inputmode: "decimal", id: "mm-bid", autocomplete: "off" });
      const ask = h("input", { class: "q-input", type: "text", inputmode: "decimal", id: "mm-ask", autocomplete: "off" });
      const err = h("p", { class: "q-hint", "aria-live": "polite" });
      const submit = () => {
        const b = parseNum(bid.value), a = parseNum(ask.value);
        if (isNaN(b) || isNaN(a) || a <= b) return (err.textContent = "Enter a bid below your ask.");
        let side = null;
        if (r.chance(informed)) {
          if (a < total) side = "buy";
          else if (b > total) side = "sell";
          if (side) pickedOff++;
        } else if (a - b <= maxWidth) side = r.chance(0.5) ? "buy" : "sell";
        if (side === "buy") (position--, (cash += a), trades++);
        if (side === "sell") (position++, (cash -= b), trades++);
        shown++;
        const note = side === "buy" ? `They bought from you at ${fmt(a, 1)}.` : side === "sell" ? `They sold to you at ${fmt(b, 1)}.` : a - b > maxWidth ? "No trade: your quote was too wide." : "No trade.";
        if (shown >= nDice) {
          const result = cash + position * total;
          pnl += result;
          lines.push([`Game ${g}`, `total ${total}, ${result >= 0 ? "made" : "lost"} ${fmt(Math.abs(result), 1)}`]);
          box.replaceChildren(h("p", { class: "flash-note" }, `${note} The total was ${total}. This game: ${result >= 0 ? "+" : "−"}${fmt(Math.abs(result), 1)}.`));
          return ctx.after(1800, newGame);
        }
        box.replaceChildren(h("p", { class: "flash-note" }, note));
        ctx.after(1000, round);
      };
      [bid, ask].forEach((el) => el.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), el === bid ? ask.focus() : submit())));
      box.replaceChildren(
        h("p", { class: "q-hint" }, `${nDice} dice. Fair value now: ${shown ? "the shown dice" : "nothing shown"} + 3.5 for each hidden.`),
        h("div", { class: "dice-row", role: "img", "aria-label": `Shown: ${known.join(", ") || "none"}` }, dice.map((d, k) => h("span", { class: `die${k < shown ? "" : " is-hidden"}` }, k < shown ? String(d) : "?"))),
        h("div", { class: "q-interval" }, h("label", { class: "field", for: "mm-bid" }, h("span", { class: "field-label" }, "Your bid"), bid), h("label", { class: "field", for: "mm-ask" }, h("span", { class: "field-label" }, "Your ask"), ask)),
        err,
        h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: submit }, "Send my quote")),
      );
      bid.focus();
      void fair;
    };
    round();
  }
  newGame();
}

export default {
  id: "make-market",
  name: "Make a market",
  kind: "game",
  before: "Quote a bid and an ask on the total. Too wide and nobody trades with you; off fair value and the informed side picks you off.",
  formats: [
    { id: "standard", label: "Five games", facts: ["5 games", "4 dice each", "a third of the flow is informed", "quotes wider than 4 don’t trade"], games: 5, dice: 4, informed: 0.33, maxWidth: 4, play },
    { id: "hard", label: "Five games, sharper flow", facts: ["5 games", "5 dice each", "half the flow is informed", "quotes wider than 3 don’t trade"], games: 5, dice: 5, informed: 0.5, maxWidth: 3, play },
  ],
};
