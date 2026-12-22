import { h } from "../engine.js";

// Numbers scattered on a grid; they hide when you click 1. Click the rest
// in order from memory. One more number each round; three strikes.

function play(ctx) {
  const { r, stage } = ctx;
  let n = 4, strikes = 0, best = 0;
  const hud = h("div", { class: "game-hud" });
  const holder = h("div", {});
  stage.append(hud, holder);
  function round() {
    hud.replaceChildren(h("span", {}, `${n} numbers`), h("span", {}, `Strikes ${strikes} of 3`));
    const W = 8, H = 5;
    const spots = r.shuffle([...Array(W * H).keys()]).slice(0, n);
    let nextNum = 1, hidden = false, over = false; // over: between rounds, a stray second click mustn’t count
    const cells = Array.from({ length: W * H }, () => h("span", { class: "chimp-gap" }));
    spots.forEach((spot, k) => {
      const num = k + 1;
      const b = h(
        "button",
        {
          type: "button",
          class: "chimp-num",
          "aria-label": hidden ? "Hidden number" : `Number ${num}`,
          onclick: () => {
            if (over) return;
            if (num !== nextNum) {
              over = true;
              strikes++;
              if (strikes >= 3) return ctx.done({ score: best, max: null, label: String(best), unit: "numbers", showPct: false, lines: [["Most numbers cleared", best]] });
              return ctx.after(400, round);
            }
            if (num === 1) {
              hidden = true;
              board.classList.add("is-hidden");
            }
            b.classList.add("is-done");
            b.disabled = true;
            nextNum++;
            if (nextNum > n) {
              over = true;
              best = Math.max(best, n);
              n++;
              ctx.after(400, round);
            }
          },
        },
        String(num),
      );
      cells[spot] = b;
    });
    const board = h("div", { class: "chimp" }, cells);
    holder.replaceChildren(board);
  }
  round();
}

export default {
  id: "chimp-test",
  name: "Number order",
  kind: "game",
  formats: [{ id: "standard", label: "Number order", facts: ["starts at 4 numbers", "one more each round", "three strikes"], play }],
};
