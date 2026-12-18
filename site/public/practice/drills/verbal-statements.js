import { h, tabs } from "../engine.js";
import { PASSAGES } from "./_passages.js";
import { statement } from "./shl-verbal.js";

// Six passages in tabs, and a stream of statements about any of them: find
// the right tab, then judge it. Quick, and it rewards knowing where things are.

function paper(r) {
  const ps = r.shuffle(PASSAGES).slice(0, 6);
  const view = () => tabs(ps.map((p) => ({ name: p.title, body: h("div", { class: "exhibit prose" }, p.text.map((t) => h("p", {}, t))) })));
  return r.shuffle(ps.flatMap((p) => p.s.map((s) => statement(p, s, view))));
}

export default {
  id: "verbal-statements",
  name: "Verbal statements",
  kind: "paper",
  before: "Six passages sit in tabs above the questions. Each statement is about one of them: find it, then judge it.",
  formats: [{ id: "standard", label: "The standard form", facts: ["6 passages in tabs", "30 statements", "7:30", "true, false or cannot say"], time: 450, build: paper }],
};
