import { h } from "../engine.js";

// Tiles flash for a moment; click every one. Each level adds a tile and
// the grid grows; three wrong clicks in one level lose a life, three lives.

function play(ctx) {
  const { r, stage } = ctx;
  let level = 1, lives = 3;
  const hud = h("div", { class: "game-hud" });
  const holder = h("div", {});
  stage.append(hud, holder);
  function round() {
    const n = level < 3 ? 3 : level < 6 ? 4 : level < 10 ? 5 : 6;
    const count = level + 2;
    const lit = new Set(r.shuffle([...Array(n * n).keys()]).slice(0, count));
    let found = 0, wrong = 0, open = false;
    hud.replaceChildren(h("span", {}, `Level ${level}`), h("span", {}, `Lives ${lives}`));
    const cells = Array.from({ length: n * n }, (_, k) =>
      h("button", {
        type: "button",
        class: `mem-cell${lit.has(k) ? " is-lit" : ""}`,
        "aria-label": `Tile ${k + 1}`,
        onclick: (e) => {
          if (!open || e.currentTarget.classList.contains("is-found") || e.currentTarget.classList.contains("is-wrong")) return;
          if (lit.has(k)) {
            e.currentTarget.classList.add("is-found");
            if (++found === count) {
              open = false;
              level++;
              ctx.after(500, round);
            }
          } else {
            e.currentTarget.classList.add("is-wrong");
            if (++wrong >= 3) {
              open = false;
              if (--lives <= 0) return ctx.done({ score: level, max: null, label: String(level), unit: "level reached", showPct: false, lines: [["Level reached", level]] });
              ctx.after(700, round);
            }
          }
        },
      }),
    );
    holder.replaceChildren(h("div", { class: `mem-grid is-${n}` }, cells));
    ctx.after(1200, () => {
      cells.forEach((c) => c.classList.remove("is-lit"));
      open = true;
    });
  }
  round();
}

export default {
  id: "visual-memory",
  name: "Visual memory",
  kind: "game",
  formats: [{ id: "standard", label: "Visual memory", facts: ["tiles flash for 1.2 seconds", "the grid grows", "three lives"], play }],
};
