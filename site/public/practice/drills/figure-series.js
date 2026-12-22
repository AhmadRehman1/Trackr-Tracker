import { h } from "../engine.js";
import { shapeEl } from "./_shapes.js";

// Figures in a row change by fixed rules: a marker steps round the edge of
// a 3 × 3 frame, a shape turns into the next, a fill alternates, a second
// marker runs the other way. Pick the figure that comes next.

const SHAPES = ["circle", "square", "triangle", "star"];
const RING = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];

function figure(f, label) {
  const at = ([x, y]) => [15 + x * 15, 15 + y * 15];
  const kids = [h("rect", { x: 3, y: 3, width: 54, height: 54, class: "fig-frame" })];
  const [cx, cy] = at(RING[f.a]);
  kids.push(shapeEl(f.shape, cx, cy, 6, { solid: f.solid, tone: "ink" }));
  if (f.b != null) {
    const [bx, by] = at(RING[f.b]);
    kids.push(h("circle", { cx: bx, cy: by, r: 3, class: "sh sh-accent is-solid" }));
  }
  if (f.dots) for (let k = 0; k < f.dots; k++) kids.push(h("circle", { cx: 21 + k * 6, cy: 30, r: 1.8, class: "sh sh-ink is-solid" }));
  return h("svg", { viewBox: "0 0 60 60", class: "fig-svg", role: "img", "aria-label": label }, kids);
}
const describe = (f) => `${f.solid ? "filled" : "hollow"} ${f.shape} at place ${f.a + 1}${f.b != null ? `, blue dot at place ${f.b + 1}` : ""}${f.dots ? `, ${f.dots} centre dot${f.dots > 1 ? "s" : ""}` : ""}`;
const same = (x, y) => x.a === y.a && x.b === y.b && x.shape === y.shape && x.solid === y.solid && x.dots === y.dots;

function question(r, level) {
  const stepA = r.pick([1, 2, 3, -1]), stepB = level >= 2 ? r.pick([-1, -2, 1]) : null;
  const cycle = level >= 1, alt = level >= 1 && r.chance(0.6), dots = level >= 2 && r.chance(0.5);
  const s0 = r.int(0, 3), a0 = r.int(0, 7), b0 = r.int(0, 7), solid0 = r.chance(0.5);
  const d0 = r.int(1, 3); // never from one: the four shown must include going from four back to one
  const at = (i) => ({
    a: (((a0 + stepA * i) % 8) + 8) % 8,
    b: stepB == null ? null : (((b0 + stepB * i) % 8) + 8) % 8,
    shape: SHAPES[(s0 + (cycle ? i : 0)) % 4],
    solid: alt ? (i % 2 ? !solid0 : solid0) : solid0,
    dots: dots ? ((d0 + i) % 4) + 1 : 0,
  });
  const shown = [0, 1, 2, 3].map(at), right = at(4);
  const wrong = [];
  const variants = [
    { ...right, a: (right.a + 1) % 8 },
    { ...right, a: (right.a + 7) % 8 },
    { ...right, shape: SHAPES[(SHAPES.indexOf(right.shape) + 1) % 4] },
    { ...right, shape: shown[3].shape },
    { ...right, solid: !right.solid },
    right.b != null ? { ...right, b: (right.b + 1) % 8 } : null,
    right.dots ? { ...right, dots: right.dots === 4 ? 1 : right.dots + 1 } : null,
    { ...right, a: shown[3].a },
  ].filter(Boolean);
  for (const v of r.shuffle(variants)) if (wrong.length < 4 && !same(v, right) && !wrong.some((w) => same(w, v))) wrong.push(v);
  const opts = r.shuffle([right, ...wrong]);
  const rules = [`the shape moves ${Math.abs(stepA)} place${Math.abs(stepA) > 1 ? "s" : ""} ${stepA > 0 ? "clockwise" : "anticlockwise"} round the frame`];
  if (cycle) rules.push("it turns into the next shape (circle, square, triangle, star)");
  if (alt) rules.push("its fill alternates");
  if (stepB != null) rules.push(`the blue dot moves ${Math.abs(stepB)} ${stepB > 0 ? "clockwise" : "anticlockwise"}`);
  if (dots) rules.push("the centre dots count up to four, then start again at one");
  return {
    context: () => h("div", { class: "fig-row" }, shown.map((f, i) => figure(f, `Figure ${i + 1}: ${describe(f)}`)), h("span", { class: "op-gap", "aria-label": "Next figure" }, "?")),
    stem: "Which figure comes next?",
    options: opts.map((f, k) => () => figure(f, `Option ${String.fromCharCode(65 + k)}: ${describe(f)}`)),
    answer: opts.indexOf(right),
    optionsClass: "is-tiles",
    topic: ["One rule", "Two or three rules", "Three or more rules"][level],
    explain: `Each step, ${rules.join("; ")}.`,
  };
}

export default {
  id: "figure-series",
  name: "Figure series",
  kind: "paper",
  before: "Look for each thing that changes on its own: position, shape, fill, count.",
  formats: [{ id: "standard", label: "The standard form", facts: ["15 series", "18:00", "five options", "move back and forth"], time: 1080, nav: "free", build: (r) => Array.from({ length: 15 }, (_, i) => question(r, i < 4 ? 0 : i < 10 ? 1 : 2)) }],
};
