import { fmt, h } from "../engine.js";

// Boards of quotes on goods and bundles of goods, each with a price to buy
// at and a price to sell at. Find trades that leave you short of no good
// (a bundle counts as the goods in it) and with money left over. Every
// board has at least one; any trade set that works scores.

const GOODS = ["Tea", "Rice", "Salt", "Wool"];

function board(r) {
  const goods = r.shuffle(GOODS).slice(0, r.int(3, 4));
  const value = Object.fromEntries(goods.map((g) => [g, r.int(6, 24)]));
  const quotes = [];
  const fair = (mix) => Object.entries(mix).reduce((s, [g, n]) => s + value[g] * n, 0);
  const add = (mix) => {
    const v = fair(mix);
    const half = r.int(1, 2);
    quotes.push({ mix, bid: v - half, ask: v + half });
  };
  for (const g of goods) add({ [g]: 1 });
  const nBundles = r.int(2, 3);
  for (let k = 0; k < nBundles; k++) {
    const [a, b] = r.shuffle(goods);
    const mix = r.chance(0.4) ? { [a]: 2 } : { [a]: r.int(1, 2), [b]: 1 };
    add(mix);
  }
  // Plant one opportunity: a bundle priced away from its parts.
  const q = r.pick(quotes.filter((x) => Object.values(x.mix).reduce((a, b) => a + b, 0) > 1));
  const parts = Object.entries(q.mix);
  const costParts = parts.reduce((s, [g, n]) => s + quotes.find((x) => x.mix[g] === 1 && Object.keys(x.mix).length === 1).ask * n, 0);
  const saleParts = parts.reduce((s, [g, n]) => s + quotes.find((x) => x.mix[g] === 1 && Object.keys(x.mix).length === 1).bid * n, 0);
  let how;
  if (r.chance(0.5)) {
    q.bid = costParts + r.int(1, 4);
    q.ask = q.bid + r.int(1, 3);
    how = `Buy the parts of ${name(q.mix)} for ${costParts} and sell the bundle at ${q.bid}.`;
  } else {
    q.ask = saleParts - r.int(1, 4);
    q.bid = q.ask - r.int(1, 3);
    how = `Buy ${name(q.mix)} at ${q.ask} and sell its parts for ${saleParts}.`;
  }
  return { quotes: r.shuffle(quotes), goods, how };
}

const name = (mix) =>
  Object.entries(mix)
    .map(([g, n]) => (n > 1 ? `${n} ${g}` : g))
    .join(" + ");

function play(ctx) {
  const { r, stage } = ctx;
  const secs = 360, boards = 20;
  let n = 0, solved = 0, penalty = 0;
  const t0 = performance.now();
  const hud = h("div", { class: "game-hud" });
  const timer = h("span", { class: "run-timer" });
  const box = h("div", {});
  stage.append(hud, box);
  const log = [];
  function next() {
    if (n >= boards) return finish();
    n++;
    const b = board(r);
    const qty = b.quotes.map(() => ({ buy: 0, sell: 0 }));
    const msg = h("p", { class: "q-hint", "aria-live": "polite" });
    const rows = b.quotes.map((q, k) => {
      const cell = (side) => {
        const out = h("output", { class: "ob-qty" }, "0");
        const set = (d) => {
          qty[k][side] = Math.max(0, Math.min(5, qty[k][side] + d));
          out.textContent = String(qty[k][side]);
        };
        return h("span", { class: "ob-step" }, h("button", { type: "button", class: "ob-btn", "aria-label": `One fewer to ${side} of ${name(q.mix)}`, onclick: () => set(-1) }, "−"), out, h("button", { type: "button", class: "ob-btn", "aria-label": `One more to ${side} of ${name(q.mix)}`, onclick: () => set(1) }, "+"));
      };
      return h("tr", {}, h("th", { scope: "row" }, name(q.mix)), h("td", { class: "num" }, String(q.bid)), h("td", { class: "num" }, String(q.ask)), h("td", {}, cell("buy")), h("td", {}, cell("sell")));
    });
    const submit = () => {
      const held = Object.fromEntries(b.goods.map((g) => [g, 0]));
      let cash = 0;
      b.quotes.forEach((q, k) => {
        for (const [g, c] of Object.entries(q.mix)) held[g] += c * (qty[k].buy - qty[k].sell);
        cash += qty[k].sell * q.bid - qty[k].buy * q.ask;
      });
      const short = Object.entries(held).filter(([, v]) => v < 0).map(([g]) => g);
      if (!short.length && cash > 0) {
        solved++;
        log.push({ n, ok: true, stem: `Board ${n}`, explain: `Profit ${fmt(cash)}. ${b.how}` });
        return next();
      }
      penalty += 10;
      msg.textContent = short.length ? `You’d be short of ${short.join(" and ")}. 10 seconds off.` : `That leaves ${cash === 0 ? "no money" : `a loss of ${fmt(-cash)}`}. 10 seconds off.`;
    };
    const skip = () => {
      log.push({ n, ok: false, skipped: true, stem: `Board ${n}`, explain: b.how });
      next();
    };
    hud.replaceChildren(h("span", {}, `Board ${n} of ${boards}`), h("span", {}, `Solved ${solved}`), timer);
    box.replaceChildren(
      h(
        "div",
        { class: "table-scroll" },
        h("table", { class: "data-table orderbook" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Goods"), h("th", { scope: "col", class: "num" }, "You sell at"), h("th", { scope: "col", class: "num" }, "You buy at"), h("th", { scope: "col" }, "Buy"), h("th", { scope: "col" }, "Sell"))), h("tbody", {}, rows)),
      ),
      msg,
      h("div", { class: "button-row run-actions" }, h("button", { type: "button", class: "button quiet", onclick: skip }, "Skip this board"), h("button", { type: "button", class: "button", onclick: submit }, "Submit my trades")),
    );
  }
  function finish() {
    ctx.done({ score: solved, max: boards, lines: [["Boards solved", `${solved} of ${boards}`], ["Time lost to wrong submissions", `${penalty}s`]], review: log });
  }
  ctx.every(200, () => {
    const left = secs - penalty - (performance.now() - t0) / 1000;
    timer.textContent = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left) % 60)).padStart(2, "0")}`;
    if (left <= 0) finish();
  });
  next();
}

export default {
  id: "orderbooks",
  name: "Orderbooks",
  kind: "game",
  before: "Set how many of each quote to buy and sell, then submit. A bundle counts as the goods in it. You mustn’t end short of any good, and you must end with more money than you started.",
  formats: [{ id: "standard", label: "Six minutes", facts: ["20 boards", "6:00", "a point a board", "10 seconds off for a wrong submission"], play }],
};
