// /practice/weak-spots: a short paper made from the kinds of question you
// get wrong most (weak-topics.js), each made by the drill it belongs to. It
// changes as you do: get a kind right for a while and it drops out.
import { h, loadAll, rng, runDrill } from "./engine.js";
import { WEAK_ID, weakTopics } from "./weak-topics.js";

const QUESTIONS = 12;
const KINDS = 5;

/** A question this page can ask on its own: one answer to pick or type, with no widget or marking of its own. */
const plain = (q) => !q.render && !q.score && !q.items && (q.options ? typeof q.answer === "number" : q.answer != null && (!q.kind || q.kind === "typed"));

/** Every question one go at a drill asks, each with the name its results give its kind. */
function* asked(spec, r) {
  for (const f of spec.formats) {
    if (f.play) continue;
    if (f.sections) for (const s of f.sections) for (const q of s.build(r)) yield [`${s.short || s.name}: ${q.topic}`, q];
    else if (f.endless)
      for (let i = 0; i < 24; i++) {
        const q = f.next(r, i, []);
        yield [q.topic, q];
      }
    else for (const q of f.build(r)) yield [q.topic, q];
  }
}

/** Up to `n` different questions of one kind from a drill. */
export function questionsOf(spec, topic, n, r) {
  const out = [];
  const stems = new Set();
  for (let go = 0; go < 12 && out.length < n; go++) {
    for (const [name, q] of asked(spec, r)) {
      if (out.length >= n) break;
      if (name !== topic || !plain(q)) continue;
      const said = `${q.reviewStem ?? (typeof q.stem === "string" ? q.stem : q.stemText)}|${q.options?.join?.("|") ?? ""}|${q.answer}`;
      if (stems.has(said)) continue;
      stems.add(said);
      out.push(q);
    }
  }
  return out;
}

/** The paper: the weakest kinds, the very weakest asked most, taking turns. `load` fetches a drill's spec. */
export async function weakPaper(topics, load, r = rng()) {
  const kinds = [];
  for (const t of topics) {
    if (kinds.length === KINDS) break;
    try {
      const spec = await load(t.drill);
      const qs = questionsOf(spec, t.topic, 5, r);
      if (qs.length) kinds.push({ ...t, name: spec.name, qs });
    } catch {
      // a drill that has gone, or didn't load: the rest still make a paper
    }
  }
  const out = [];
  for (let turn = 0; out.length < QUESTIONS && kinds.some((k) => k.qs.length); turn++) {
    for (const k of kinds) {
      const q = k.qs.shift();
      if (q && out.length < QUESTIONS) out.push({ ...q, topic: `${k.drill}/${k.topic}`, autoAdvance: false });
    }
  }
  return { kinds, questions: out };
}

const root = typeof document === "undefined" ? null : document.getElementById("weak-drill");
if (root) {
  const load = (slug) => import(`./drills/${slug}.js`).then((m) => m.default);
  const start = async () => {
    const topics = weakTopics(loadAll());
    const { kinds, questions } = await weakPaper(topics, load);
    if (!questions.length) {
      root.replaceChildren(
        h("div", { class: "weak-none" },
          h("h2", {}, "No weak spots yet"),
          h("p", {}, "Once you’ve done a drill or two, the kinds of question you get wrong most turn up here, made into a short paper of their own."),
          h("p", {}, h("a", { class: "button", href: "/practice/numerical-reasoning" }, "Start with numerical reasoning"))),
      );
      return;
    }
    const names = new Map(kinds.map((k) => [`${k.drill}/${k.topic}`, k.topic]));
    let next = questions;
    const spec = {
      id: WEAK_ID,
      name: "Your weak spots",
      kind: "paper",
      before: `Made from what you’ve been getting wrong: ${kinds.map((k) => `${k.topic.toLowerCase()} (${k.right} of your last ${k.of} right)`).join(", ")}.`,
      topicName: (key) => names.get(key) ?? key,
      formats: [{ id: "standard", label: "Your weak spots", facts: [`${questions.length} questions`, `${questions.length}:00`, "calculator", "+1 right, nothing off for wrong"], time: questions.length * 60, calculator: true, build: () => next }],
      // Another go is a new paper, from how you're doing now.
      again: start,
    };
    root.replaceChildren();
    runDrill(root, spec);
  };
  start();
}
