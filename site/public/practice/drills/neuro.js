import { runSequence, nBack, anticipation, ruleSwitch, goNoGo } from "./_mini.js";

export default {
  id: "neuro",
  name: "Attention and control",
  kind: "game",
  before: "Four tasks back to back, each with a brief first. About eight minutes.",
  formats: [{ id: "standard", label: "Four tasks", facts: ["4 tasks", "about 8 minutes", "a breakdown per task"], play: (ctx) => runSequence(ctx, [nBack(30), anticipation(8), ruleSwitch(24), goNoGo(40)], { title: "Task" }) }],
};
