import { h } from "../engine.js";

// A seven-digit code and five near copies; one is identical. The others
// are a single slip away: two neighbours swapped or one digit turned into
// a lookalike.

const LOOK = { 0: "8", 1: "7", 2: "7", 3: "8", 4: "9", 5: "6", 6: "8", 7: "1", 8: "3", 9: "4" };

function slip(r, code) {
  const d = code.split("");
  if (r.chance(0.5)) {
    const i = r.int(0, 5);
    if (d[i] === d[i + 1]) return slip(r, code);
    [d[i], d[i + 1]] = [d[i + 1], d[i]];
  } else {
    const i = r.int(0, 6);
    d[i] = LOOK[d[i]];
  }
  return d.join("");
}

function play(ctx) {
  const { r, stage } = ctx;
  const N = 30;
  let n = 0, score = 0, right = 0, wrong = 0, missed = 0;
  const hud = h("div", { class: "game-hud" });
  const box = h("div", { class: "digit-match" });
  stage.append(hud, box);
  let current = null;
  function next() {
    if (n >= N) return ctx.done({ score, max: N, lines: [["Right", right], ["Wrong", wrong], ["Ran out of time", missed]] });
    n++;
    const secs = 5 - (2 * (n - 1)) / (N - 1);
    const code = Array.from({ length: 7 }, () => r.int(0, 9)).join("");
    const opts = new Set([code]);
    while (opts.size < 5) opts.add(slip(r, code));
    const list = r.shuffle([...opts]);
    const bar = h("span", { class: "time-rail" });
    const start = performance.now();
    hud.replaceChildren(h("span", {}, `Code ${n} of ${N}`), h("span", {}, `Score ${score}`));
    const pick = (c) => {
      ctx.cancel(t);
      current = null;
      if (c === null) missed++;
      else if (c === code) (score++, right++);
      else (score--, wrong++);
      next();
    };
    current = { list, pick };
    box.replaceChildren(
      h("p", { class: "dm-target", "aria-label": `Target ${code.split("").join(" ")}` }, code),
      h("div", { class: "time-track" }, bar),
      h("div", { class: "q-options is-row is-code" }, list.map((c, k) => h("button", { type: "button", class: "opt", onclick: () => pick(c) }, h("span", { class: "opt-key" }, String(k + 1)), h("span", { class: "opt-text" }, c)))),
    );
    const t = ctx.every(50, () => {
      const f = 1 - (performance.now() - start) / 1000 / secs;
      bar.style.transform = `scaleX(${Math.max(0, f)})`;
      if (f <= 0) pick(null);
    });
  }
  ctx.keys((e) => {
    if (current && /^[1-5]$/.test(e.key)) {
      e.preventDefault();
      current.pick(current.list[+e.key - 1]);
    }
  });
  next();
}

export default {
  id: "digit-match",
  name: "Digit match",
  kind: "game",
  before: "Keys 1 to 5 pick a code.",
  formats: [{ id: "standard", label: "30 codes", facts: ["30 codes", "5 seconds down to 3", "+1 right, −1 wrong"], play }],
};
