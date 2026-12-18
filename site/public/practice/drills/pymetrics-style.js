import { runSequence, towers, cards, keypresses, easyHard, lengths, magnitudes, stop, moneyExchange } from "./_mini.js";

export default {
  id: "pymetrics-style",
  name: "Pymetrics-style games",
  kind: "game",
  before: "Eight games back to back. Several measure traits (risk, effort, trust) rather than right answers, so their score isn’t better or worse: play them as you naturally would.",
  formats: [
    { id: "all", label: "All eight games", facts: ["8 games", "about 20 minutes"], play: (ctx) => runSequence(ctx, [towers([2, 3, 4, 5]), cards(40), keypresses(), easyHard(8), lengths(30), magnitudes(20), stop(30), moneyExchange()], { title: "Game" }) },
    { id: "short", label: "Four scored games", facts: ["4 games", "about 8 minutes"], blurb: "Towers, lengths, magnitudes and stop: the ones with a right answer.", play: (ctx) => runSequence(ctx, [towers([2, 3, 4]), lengths(24), magnitudes(16), stop(24)], { title: "Game" }) },
  ],
};
