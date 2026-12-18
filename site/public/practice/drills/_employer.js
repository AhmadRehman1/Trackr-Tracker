// Pieces of the big employers’ combined assessments: situational judgement
// (ranked, or most and least likely), work-style sliders (not scored) and
// short numerical items.
import { h } from "../engine.js";
import { BANK } from "./situational-judgement.js";
import { KINDS } from "./numerical-reasoning.js";

const L = (k) => String.fromCharCode(65 + k);

/** Rank four responses, best first. 10 points, 1.25 off per place out. */
export function sjtRank(r, n) {
  return r.shuffle(BANK).slice(0, n).map((item) => {
    const order = r.shuffle([0, 1, 2, 3]);
    const key = [0, 1, 2, 3].map((rank) => order.indexOf(rank));
    return {
      kind: "rank",
      stem: item.s,
      items: order.map((k) => item.r[k]),
      points: 10,
      okAt: 1,
      score: (resp) => Math.max(0, 10 - resp.reduce((d, disp, place) => d + Math.abs(key.indexOf(disp) - place), 0) * 1.25),
      showResp: (resp) => resp.map(L).join(", "),
      rightText: key.map(L).join(", "),
      explain: item.why,
      topic: "Situational judgement",
    };
  });
}

/** Pick the response you’d be most likely and least likely to give. 2 points. */
export function sjtMostLeast(r, n) {
  return r.shuffle(BANK).slice(0, n).map((item) => {
    const order = r.shuffle([0, 1, 2, 3]);
    const best = order.indexOf(0), worst = order.indexOf(3);
    return {
      kind: "custom",
      stem: item.s,
      points: 2,
      okAt: 1,
      score: (resp) => (resp ? (resp[0] === best) + (resp[1] === worst) : 0),
      showResp: (resp) => `most ${L(resp[0])}, least ${L(resp[1])}`,
      rightText: `most ${L(best)}, least ${L(worst)}`,
      explain: item.why,
      topic: "Situational judgement",
      render(set, prior) {
        const pick = prior ? [...prior] : [null, null];
        const table = h("div", { class: "ml-grid", role: "group", "aria-label": "Most and least likely" });
        const draw = () => {
          table.replaceChildren(
            h("span", { class: "ml-head" }, "Most likely"),
            h("span", { class: "ml-head" }, "Response"),
            h("span", { class: "ml-head" }, "Least likely"),
            ...order.flatMap((k, d) => {
              const btn = (side) =>
                h("button", { type: "button", class: `ml-pick${pick[side] === d ? " is-on" : ""}`, "aria-pressed": String(pick[side] === d), "aria-label": `${side ? "Least" : "Most"} likely: ${L(d)}`, onclick: () => {
                  pick[side] = d;
                  if (pick[1 - side] === d) pick[1 - side] = null;
                  set(pick[0] != null && pick[1] != null ? [...pick] : null);
                  draw();
                } }, side ? "Least" : "Most");
              return [btn(0), h("span", { class: "ml-text" }, h("span", { class: "opt-key" }, L(d)), ` ${item.r[k]}`), btn(1)];
            }),
          );
        };
        draw();
        return table;
      },
    };
  });
}

const PAIRS = [
  ["I like to plan my work well in advance.", "I like to keep my options open and adapt as I go."],
  ["I prefer working on one thing until it’s done.", "I prefer juggling several things at once."],
  ["I enjoy meeting new people.", "I enjoy working on my own."],
  ["I trust data more than instinct.", "I trust my instinct when the data is thin."],
  ["I like clear rules.", "I like the freedom to find my own way."],
  ["I prefer to lead.", "I prefer to support someone else’s plan."],
  ["I keep calm under pressure.", "Pressure gives me energy."],
  ["I like detail.", "I like the big picture."],
  ["I’d rather be right than fast.", "I’d rather be fast than perfect."],
  ["I say what I think straight away.", "I think things over before I speak."],
  ["I like routine.", "I like variety."],
  ["I like competing with others.", "I like collaborating with others."],
  ["I set my own high standards.", "I take my standards from the team."],
  ["I enjoy taking risks.", "I prefer the safe option."],
  ["I like to finish things early.", "I do my best work close to a deadline."],
  ["I like feedback often.", "I like to be left to get on with it."],
  ["I enjoy solving practical problems.", "I enjoy thinking about ideas."],
  ["I like to know exactly what’s expected.", "I like working things out as I go."],
  ["I enjoy persuading people.", "I enjoy listening to people."],
  ["I like a fast pace.", "I like a steady pace."],
];

/** Work-style pairs on a 1–5 slider; nothing is scored. */
export function sliders(r, n) {
  return r.shuffle(PAIRS).slice(0, n).map(([a, b], i) => ({
    kind: "custom",
    stem: "Where do you sit between these two?",
    points: 0,
    okAt: 0,
    score: () => 0,
    showResp: (v) => `${v} of 5`,
    rightText: "Any answer",
    topic: "Work style",
    render(set, prior) {
      const id = `sl-${i}`;
      const input = h("input", { type: "range", min: 1, max: 5, step: 1, value: prior ?? 3, id, class: "slider", "aria-valuetext": `${prior ?? 3} of 5` });
      set(prior ?? 3);
      input.addEventListener("input", () => (set(+input.value), input.setAttribute("aria-valuetext", `${input.value} of 5`)));
      return h("div", { class: "slider-pair" }, h("label", { class: "sl-end", for: id }, a), input, h("span", { class: "sl-end is-right" }, b));
    },
  }));
}

/** Short table questions. */
export function numerical(r, n) {
  const kinds = ["largest", "share", "change", "perHead", "projection", "conversion", "margin", "combined"];
  return Array.from({ length: n }, (_, i) => KINDS[kinds[i % kinds.length]](r));
}
