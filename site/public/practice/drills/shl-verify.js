import { KINDS } from "./numerical-reasoning.js";
import { question as inductive } from "./inductive-reasoning.js";
import { puzzle } from "./shl-deductive.js";

// A mixed screen: numerical, deductive and inductive items taken in turn,
// on one clock, the way a combined online test runs them.

const NUM = ["largest", "share", "change", "perHead", "projection", "conversion", "margin", "combined"];

function paper(r) {
  const out = [];
  for (let i = 0; i < 12; i++) {
    out.push({ ...KINDS[NUM[i % NUM.length]](r), section: null, topic: "Numerical" });
    out.push({ ...puzzle(r), topic: "Deductive" });
    out.push({ ...inductive(r, i + 4), autoAdvance: false, topic: "Inductive" });
  }
  return out;
}

export default {
  id: "shl-verify",
  name: "Mixed reasoning screen",
  kind: "paper",
  before: "Numerical, deductive and inductive questions take turns. A calculator is allowed. Don’t sink time into one question.",
  formats: [{ id: "standard", label: "The standard form", facts: ["36 questions", "36:00", "three types in turn", "calculator"], time: 2160, calculator: true, build: paper }],
};
