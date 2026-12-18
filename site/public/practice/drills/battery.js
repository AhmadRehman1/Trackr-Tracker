import { runSequence, target, codeMatch, deduce, balloon, shrinking } from "./_mini.js";

export default {
  id: "battery",
  name: "Game battery",
  kind: "game",
  before: "Five short games back to back, each with a brief first. About nine minutes.",
  formats: [{ id: "standard", label: "Five games", facts: ["5 games", "about 9 minutes", "a breakdown per game"], play: (ctx) => runSequence(ctx, [target(8), codeMatch(15), deduce(4), balloon(10), shrinking(30)], { title: "Game" }) }],
};
