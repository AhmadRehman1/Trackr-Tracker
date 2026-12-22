import { fmt, h } from "../engine.js";

// 30 balloons in three colours, one at a time. Each pump adds 5p; collect
// to bank it, or pump once too often and it bursts and that balloon's
// money is gone. Each colour bursts in a different range, never shown.

const COLOURS = [
  { name: "Blue", cls: "is-blue", max: 32 },
  { name: "Amber", cls: "is-amber", max: 16 },
  { name: "Red", cls: "is-red", max: 8 },
];

function play(ctx) {
  const { r, stage } = ctx;
  const order = r.shuffle([...Array(10).fill(0), ...Array(10).fill(1), ...Array(10).fill(2)]);
  const stats = COLOURS.map(() => ({ banked: 0, bursts: 0, pumps: 0, n: 0 }));
  let i = 0, total = 0;
  const hud = h("div", { class: "game-hud" });
  const balloon = h("div", { class: "balloon", "aria-hidden": "true" });
  const pot = h("p", { class: "balloon-pot", "aria-live": "polite" });
  const pump = h("button", { type: "button", class: "button", onclick: () => doPump() }, "Pump (P)");
  const bank = h("button", { type: "button", class: "button quiet", onclick: () => collect() }, "Collect (C)");
  stage.append(hud, h("div", { class: "balloon-stage" }, balloon), pot, h("div", { class: "button-row" }, pump, bank));
  let cur, pumps, burstAt, busy = false;
  function next() {
    if (i >= order.length) {
      return ctx.done({
        score: +total.toFixed(2),
        max: null,
        label: `£${fmt(total, 2)}`,
        unit: "banked",
        showPct: false,
        lines: COLOURS.map((c, k) => [`${c.name}: banked, bursts, average pumps`, `£${fmt(stats[k].banked, 2)} · ${stats[k].bursts} · ${stats[k].n ? fmt(stats[k].pumps / stats[k].n, 1) : "–"}`]),
      });
    }
    cur = order[i++];
    pumps = 0;
    burstAt = r.int(1, COLOURS[cur].max);
    busy = false;
    draw();
  }
  function draw() {
    balloon.className = `balloon ${COLOURS[cur].cls}`;
    balloon.style.setProperty("--size", String(1 + pumps * (1.6 / COLOURS[cur].max)));
    hud.replaceChildren(h("span", {}, `Balloon ${i} of ${order.length}`), h("span", {}, `${COLOURS[cur].name}`), h("span", {}, `Banked £${fmt(total, 2)}`));
    pot.textContent = `This balloon: £${fmt(pumps * 0.05, 2)}`;
  }
  function doPump() {
    if (busy) return;
    pumps++;
    if (pumps >= burstAt) {
      busy = true;
      stats[cur].bursts++;
      stats[cur].pumps += pumps;
      stats[cur].n++;
      balloon.className = `balloon ${COLOURS[cur].cls} is-burst`;
      pot.textContent = "It burst. Nothing banked from this one.";
      return ctx.after(700, next);
    }
    draw();
  }
  function collect() {
    if (busy) return;
    busy = true;
    const v = pumps * 0.05;
    total += v;
    stats[cur].banked += v;
    stats[cur].pumps += pumps;
    stats[cur].n++;
    pot.textContent = `Banked £${fmt(v, 2)}`;
    ctx.after(400, next);
  }
  ctx.keys((e) => {
    if (e.key.toLowerCase() === "p") (e.preventDefault(), doPump());
    if (e.key.toLowerCase() === "c") (e.preventDefault(), collect());
  });
  next();
}

export default {
  id: "balloons",
  name: "Balloons",
  kind: "game",
  before: "Keys: P to pump, C to collect. There’s no clock.",
  formats: [{ id: "standard", label: "30 balloons", facts: ["30 balloons", "three colours", "5p a pump", "no clock"], play }],
};
