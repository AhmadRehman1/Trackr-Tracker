// Shapes for the abstract drills, drawn as SVG in the page's own colours
// (the text colour and a blue, set by CSS classes), filled or hollow.
import { h } from "../engine.js";

/** The two colours by name, as they look now: the text colour is black by day and white in the dark theme. */
export const inkName = () => {
  const set = globalThis.document?.documentElement?.dataset?.theme;
  return (set ? set === "dark" : globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches) ? "white" : "black";
};
export const toneName = (tone) => (tone === "ink" ? inkName() : "blue");

export const SHAPES = ["circle", "square", "triangle", "diamond", "star", "cross", "hexagon"];
export const SHAPE_NAMES = { circle: "circle", square: "square", triangle: "triangle", diamond: "diamond", star: "star", cross: "cross", hexagon: "hexagon" };

/** One shape centred at (cx, cy) with radius s. */
export function shapeEl(kind, cx, cy, s, { solid = true, tone = "ink" } = {}) {
  const cls = `sh sh-${tone}${solid ? " is-solid" : ""}`;
  const pts = (list) => list.map(([x, y]) => `${(cx + x * s).toFixed(2)},${(cy + y * s).toFixed(2)}`).join(" ");
  switch (kind) {
    case "circle":
      return h("circle", { cx, cy, r: s * 0.9, class: cls });
    case "square":
      return h("rect", { x: cx - s * 0.8, y: cy - s * 0.8, width: s * 1.6, height: s * 1.6, class: cls });
    case "triangle":
      return h("polygon", { points: pts([[0, -0.95], [0.95, 0.75], [-0.95, 0.75]]), class: cls });
    case "diamond":
      return h("polygon", { points: pts([[0, -1], [0.8, 0], [0, 1], [-0.8, 0]]), class: cls });
    case "star": {
      const p = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? 0.42 : 1;
        p.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      return h("polygon", { points: pts(p), class: cls });
    }
    case "cross":
      return h("polygon", { points: pts([[-0.3, -0.9], [0.3, -0.9], [0.3, -0.3], [0.9, -0.3], [0.9, 0.3], [0.3, 0.3], [0.3, 0.9], [-0.3, 0.9], [-0.3, 0.3], [-0.9, 0.3], [-0.9, -0.3], [-0.3, -0.3]]), class: cls });
    case "hexagon": {
      const p = [];
      for (let k = 0; k < 6; k++) p.push([Math.cos((k * Math.PI) / 3) * 0.95, Math.sin((k * Math.PI) / 3) * 0.95]);
      return h("polygon", { points: pts(p), class: cls });
    }
  }
}

/** A single shape in its own small SVG. */
export function glyph(kind, opts = {}, size = 40) {
  return h("svg", { viewBox: "0 0 40 40", width: size, height: size, class: "glyph", role: "img", "aria-label": opts.label || `${opts.solid === false ? "hollow " : ""}${SHAPE_NAMES[kind]}` }, shapeEl(kind, 20, 20, 15, opts));
}
