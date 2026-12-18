import { h } from "../engine.js";

// The box turns green after an unpredictable wait; click (or press space)
// as fast as you can. Clicking early restarts the round.

function play(ctx) {
  const { r, stage } = ctx;
  const times = [];
  let state = "idle", greenAt = 0, timer = null;
  const pad = h("button", { type: "button", class: "react-pad", onclick: () => hit() }, "");
  const hud = h("div", { class: "game-hud" });
  stage.append(hud, pad);
  function wait() {
    state = "waiting";
    pad.className = "react-pad is-wait";
    pad.textContent = "Wait for green";
    hud.replaceChildren(h("span", {}, `Round ${times.length + 1} of 5`), times.length ? h("span", {}, `Last ${times[times.length - 1]} ms`) : "");
    timer = ctx.after(1200 + r() * 2800, () => {
      state = "go";
      greenAt = performance.now();
      pad.className = "react-pad is-go";
      pad.textContent = "Click";
    });
  }
  function hit() {
    if (state === "waiting") {
      ctx.cancel(timer);
      state = "early";
      pad.className = "react-pad is-early";
      pad.textContent = "Too early. Click to try that round again.";
      return;
    }
    if (state === "early" || state === "idle") return wait();
    if (state === "go") {
      times.push(Math.round(performance.now() - greenAt));
      if (times.length >= 5) {
        const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
        // Lower is better: store the negative so "best" is the fastest.
        return ctx.done({ score: -avg, max: null, label: `${avg}`, unit: "ms average", showPct: false, lines: times.map((t, k) => [`Round ${k + 1}`, `${t} ms`]) });
      }
      wait();
    }
  }
  ctx.keys((e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      hit();
    }
  });
  pad.textContent = "Click to start";
}

export default {
  id: "reaction-time",
  name: "Reaction time",
  kind: "game",
  before: "Click the box or press the space bar.",
  formats: [{ id: "standard", label: "Five rounds", facts: ["5 rounds", "averaged", "early clicks restart the round"], play }],
};
