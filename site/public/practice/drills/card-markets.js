import { fmt, h } from "../engine.js";
import { quoteGame } from "./dice-markets.js";

// Five cards from one deck (A = 1 up to K = 13), some face down. The dealer
// quotes the total. Cards come without replacement, so a face-down card is
// worth the average of what's left in the deck, not 7.

const NAMES = { 1: "A", 11: "J", 12: "Q", 13: "K" };
const label = (v) => NAMES[v] || String(v);

function deal(hiddenRange) {
  return (r) => {
    const deck = [];
    for (let v = 1; v <= 13; v++) for (let s = 0; s < 4; s++) deck.push(v);
    const hand = r.shuffle(deck).slice(0, 5);
    const nh = r.int(hiddenRange[0], hiddenRange[1]);
    const shown = hand.slice(nh);
    const restSum = 364 - shown.reduce((a, b) => a + b, 0);
    const each = restSum / (52 - shown.length);
    const fair = shown.reduce((a, b) => a + b, 0) + nh * each;
    const aria = `Cards face up: ${shown.map(label).join(", ")}; ${nh} face down.`;
    return {
      fair,
      aria,
      why: `the face-up cards plus ${nh} × ${fmt(each, 2)} (the average of the ${52 - shown.length} cards left).`,
      show: h("div", { class: "dice-row", role: "img", "aria-label": aria }, [...Array(nh)].map(() => h("span", { class: "die card is-hidden" }, "?")), shown.map((v) => h("span", { class: "die card" }, label(v)))),
    };
  };
}

const f = (id, lab, facts, opts) => ({ id, label: lab, facts, play: (ctx) => quoteGame(ctx, { ...opts, deal: deal(opts.hidden) }) });

export default {
  id: "card-markets",
  name: "Card markets",
  kind: "game",
  before: "A face-down card is worth the average of the cards still in the deck (the whole deck sums to 364). Keys: B to buy, S to sell, P to pass.",
  formats: [
    f("standard", "Standard", ["15 rounds", "8 seconds each", "1–3 face down"], { rounds: 15, secs: 8, hidden: [1, 3], width: [1, 2] }),
    f("hard", "Hard", ["20 rounds", "5 seconds each", "2–4 face down", "tight quotes"], { rounds: 20, secs: 5, hidden: [2, 4], width: [0.5, 1] }),
  ],
};
