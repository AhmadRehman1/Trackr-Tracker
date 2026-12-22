import { h } from "../engine.js";
import { KEY_TEXT, PASSAGES } from "./_passages.js";

// Ten passages, three statements each: true, false, or cannot say from the
// passage alone.

const KEYS = ["T", "F", "C"];

export function passageView(p) {
  const fn = () => h("div", { class: "exhibit prose" }, h("p", { class: "exhibit-title" }, p.title), p.text.map((t) => h("p", {}, t)));
  return fn;
}

export function statement(p, [text, key], ctx) {
  return {
    context: ctx,
    stem: text,
    options: KEYS.map((k) => KEY_TEXT[k]),
    answer: KEYS.indexOf(key),
    optionsClass: "is-row",
    topic: { T: "True statements", F: "False statements", C: "Cannot say" }[key],
    explain: key === "C" ? "The passage doesn’t say either way: don’t fill the gap with what you know or assume." : key === "T" ? "The passage says so, or it follows directly from what it says." : "The passage says something that contradicts this.",
  };
}

function paper(r) {
  return r.shuffle(PASSAGES).slice(0, 10).flatMap((p) => {
    const ctx = passageView(p);
    return r.shuffle(p.s).slice(0, 3).map((s) => statement(p, s, ctx));
  });
}

export default {
  id: "shl-verbal",
  name: "Verbal reasoning",
  kind: "paper",
  before: "Judge each statement only by the passage. ‘Cannot say’ means the passage doesn’t settle it, even if you know the answer.",
  formats: [{ id: "standard", label: "The standard form", facts: ["10 passages", "30 statements", "19:00", "true, false or cannot say"], time: 1140, nav: "free", build: paper }],
};
