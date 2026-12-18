import { h } from "../engine.js";

// Digits flash one at a time; type them back. One more digit after each
// success; two misses in a row end the game.

function play(ctx) {
  const { r, stage } = ctx;
  let len = 3, best = 0, misses = 0;
  const hud = h("div", { class: "game-hud" });
  const box = h("div", { class: "memory" });
  stage.append(hud, box);
  function round() {
    hud.replaceChildren(h("span", {}, `${len} digits`), h("span", {}, `Best ${best}`), h("span", {}, misses ? "One miss: the next ends it" : ""));
    const seq = Array.from({ length: len }, () => r.int(0, 9));
    const show = h("p", { class: "flash-digit", "aria-live": "assertive" }, "");
    box.replaceChildren(h("p", { class: "q-hint" }, "Watch the digits."), show);
    let k = 0;
    const step = () => {
      if (k >= seq.length) return ask(seq);
      show.textContent = String(seq[k++]);
      ctx.after(700, () => {
        show.textContent = "";
        ctx.after(250, step);
      });
    };
    ctx.after(500, step);
  }
  function ask(seq) {
    const input = h("input", { class: "q-input", type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": "The digits in order", id: "md-in" });
    const go = () => {
      const ok = input.value.replace(/\D/g, "") === seq.join("");
      if (ok) {
        best = Math.max(best, len);
        len++;
        misses = 0;
      } else if (++misses >= 2) {
        return ctx.done({ score: best, max: null, label: String(best), unit: "digits", showPct: false, lines: [["Longest run typed back", best], ["Last sequence", seq.join(" ")]] });
      }
      box.replaceChildren(h("p", { class: `flash-note ${ok ? "is-ok" : "is-miss"}` }, ok ? "Right" : `It was ${seq.join(" ")}`));
      ctx.after(900, round);
    };
    input.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), go()));
    box.replaceChildren(h("label", { class: "field", for: "md-in" }, h("span", { class: "field-label" }, "Type the digits in order"), input), h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: go }, "Check my answer")));
    input.focus();
  }
  round();
}

export default {
  id: "memory-digits",
  name: "Digit span",
  kind: "game",
  formats: [{ id: "standard", label: "Digit span", facts: ["starts at 3 digits", "one more each time", "two misses in a row end it"], play }],
};
