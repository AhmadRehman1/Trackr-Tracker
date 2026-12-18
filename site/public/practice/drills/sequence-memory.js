import { h } from "../engine.js";

// Squares in a 3 by 3 grid light up one after another; click them back in
// order. Each level adds a step to the same sequence.

function play(ctx) {
  const { r, stage } = ctx;
  const seq = [];
  let level = 0;
  const hud = h("div", { class: "game-hud" });
  const cells = Array.from({ length: 9 }, (_, k) => h("button", { type: "button", class: "mem-cell", "aria-label": `Square ${k + 1}`, onclick: () => tap(k) }));
  const grid = h("div", { class: "mem-grid is-3" }, cells);
  stage.append(hud, grid);
  let input = null;
  function round() {
    seq.push(r.int(0, 8));
    level = seq.length;
    hud.replaceChildren(h("span", {}, `Level ${level}`), h("span", {}, "Watch"));
    input = null;
    grid.classList.add("is-showing");
    let k = 0;
    const step = () => {
      if (k >= seq.length) {
        grid.classList.remove("is-showing");
        hud.lastChild.textContent = "Your turn";
        input = [];
        return;
      }
      const c = cells[seq[k++]];
      c.classList.add("is-lit");
      ctx.after(450, () => {
        c.classList.remove("is-lit");
        ctx.after(180, step);
      });
    };
    ctx.after(600, step);
  }
  function tap(k) {
    if (!input) return;
    cells[k].classList.add("is-tap");
    ctx.after(150, () => cells[k].classList.remove("is-tap"));
    if (seq[input.length] !== k) {
      input = null;
      return ctx.done({ score: level - 1, max: null, label: String(level - 1), unit: "levels", showPct: false, lines: [["Levels completed", level - 1]] });
    }
    input.push(k);
    if (input.length === seq.length) {
      input = null;
      ctx.after(500, round);
    }
  }
  round();
}

export default {
  id: "sequence-memory",
  name: "Sequence memory",
  kind: "game",
  formats: [{ id: "standard", label: "Sequence memory", facts: ["a 3 by 3 grid", "one more step each level", "one mistake ends it"], play }],
};
