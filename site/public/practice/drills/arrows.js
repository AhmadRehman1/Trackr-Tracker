import { h } from "../engine.js";
import { inkName } from "./_shapes.js";

// Five arrows; answer the direction of the middle one. When they are red,
// answer the opposite. Flankers point the same way or the other way.

function play(ctx) {
  const { r, stage } = ctx;
  const secs = ctx.format.secs;
  let score = 0, right = 0, wrong = 0;
  const hud = h("div", { class: "game-hud" });
  const left = h("span", { class: "run-timer" });
  const row = h("p", { class: "arrows", "aria-live": "polite" });
  const buttons = h(
    "div",
    { class: "button-row arrow-buttons" },
    h("button", { type: "button", class: "button quiet", onclick: () => answer("left") }, "Left (←)"),
    h("button", { type: "button", class: "button quiet", onclick: () => answer("right") }, "Right (→)"),
  );
  stage.append(hud, row, buttons);
  const start = performance.now();
  let cur;
  function next() {
    const dir = r.chance(0.5) ? "left" : "right";
    const same = r.chance(0.5);
    const red = r.chance(ctx.format.redShare);
    const fl = same ? dir : dir === "left" ? "right" : "left";
    const ch = (d) => (d === "left" ? "←" : "→");
    cur = { want: red ? (dir === "left" ? "right" : "left") : dir };
    row.className = `arrows${red ? " is-red" : ""}`;
    row.setAttribute("aria-label", `${red ? "Red" : inkName() === "white" ? "White" : "Black"} arrows; middle points ${dir}`);
    row.textContent = `${ch(fl)} ${ch(fl)} ${ch(dir)} ${ch(fl)} ${ch(fl)}`;
    hud.replaceChildren(h("span", {}, `Score ${score}`), left);
  }
  function answer(d) {
    if (!cur) return;
    if (d === cur.want) (score++, right++);
    else (score--, wrong++);
    next();
  }
  ctx.keys((e) => {
    if (e.key === "ArrowLeft") (e.preventDefault(), answer("left"));
    if (e.key === "ArrowRight") (e.preventDefault(), answer("right"));
  });
  ctx.every(100, () => {
    const remain = secs - (performance.now() - start) / 1000;
    left.textContent = `${Math.max(0, remain).toFixed(0)}s`;
    if (remain <= 0) ctx.done({ score, max: null, label: String(score), unit: "points", showPct: false, lines: [["Right", right], ["Wrong", wrong], ["Accuracy", right + wrong ? `${Math.round((100 * right) / (right + wrong))}%` : "–"]] });
  });
  next();
}

export default {
  id: "arrows",
  name: "Arrows",
  kind: "game",
  before: "Use the arrow keys or the buttons. Answer the middle arrow’s direction. When the arrows are red, answer the opposite.",
  formats: [
    { id: "standard", label: "60 seconds", facts: ["1:00", "+1 right, −1 wrong", "about a third red"], secs: 60, redShare: 0.33, play },
    { id: "switching", label: "60 seconds, more switching", facts: ["1:00", "half red"], secs: 60, redShare: 0.5, play },
  ],
};
