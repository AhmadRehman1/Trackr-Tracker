import { runSequence, balloon, arrows, sequence, tickets, dial, tokenSearch, patterns } from "./_mini.js";

export default {
  id: "arctic-shores-style",
  name: "Arctic Shores-style tasks",
  kind: "game",
  before: "Seven tasks back to back, each with a brief first. About fifteen minutes. The balloon measures how you take risk, so it has no right score.",
  formats: [{ id: "standard", label: "Seven tasks", facts: ["7 tasks", "about 15 minutes", "a readout after each"], play: (ctx) => runSequence(ctx, [balloon(15), arrows(45), sequence(), tickets(30), dial(8), tokenSearch(), patterns(4)], { title: "Task" }) }],
};
