// /practice: fills in "Your progress" and each drill card's best score
// from the scores kept on this device (engine.js, "trackr-practice").
import { h, loadAll } from "./engine.js";

const all = loadAll();
const names = Object.fromEntries([...document.querySelectorAll(".drill-card-title a")].map((a) => [a.getAttribute("href").split("/").pop(), a.textContent]));

for (const el of document.querySelectorAll("[data-best]")) {
  const runs = all[el.dataset.best];
  if (!runs?.length) continue;
  const best = runs.reduce((a, b) => (b.s > a.s ? b : a));
  el.textContent = `Your best: ${best.l} · ${runs.length} run${runs.length === 1 ? "" : "s"}`;
}

const board = document.getElementById("progress-board");
const tried = Object.entries(all).filter(([slug, runs]) => runs.length && names[slug]);
if (board && tried.length) {
  const rows = tried
    .map(([slug, runs]) => {
      const best = runs.reduce((a, b) => (b.s > a.s ? b : a));
      const last = runs[runs.length - 1];
      return { slug, best, last, n: runs.length };
    })
    .sort((a, b) => b.last.t - a.last.t);
  // Question types across every run, weakest first.
  const topics = {};
  for (const [, runs] of tried)
    for (const run of runs)
      for (const [t, [ok, n]] of Object.entries(run.topics || {})) {
        const x = (topics[t] ||= [0, 0]);
        x[0] += ok;
        x[1] += n;
      }
  const weak = Object.entries(topics)
    .filter(([, [, n]]) => n >= 3)
    .sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])
    .slice(0, 5);
  const when = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  board.replaceChildren(
    h(
      "div",
      { class: "table-scroll" },
      h(
        "table",
        { class: "progress-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Drill"), h("th", { scope: "col", class: "num" }, "Best"), h("th", { scope: "col", class: "num" }, "Latest"), h("th", { scope: "col", class: "num" }, "Runs"), h("th", { scope: "col", class: "num" }, "Last played"))),
        h("tbody", {}, rows.map((x) => h("tr", {}, h("th", { scope: "row" }, h("a", { href: `/practice/${x.slug}` }, names[x.slug])), h("td", { class: "num" }, x.best.l), h("td", { class: "num" }, x.last.l), h("td", { class: "num" }, String(x.n)), h("td", { class: "num" }, when(x.last.t))))),
      ),
    ),
    weak.length
      ? h(
          "div",
          { class: "weak-spots" },
          h("h3", { class: "result-head" }, "Your weak spots"),
          h("p", { class: "section-lede" }, "The question types you get wrong most often, across every drill."),
          h("ul", { class: "weak-list" }, weak.map(([t, [ok, n]]) => h("li", {}, h("span", {}, t), h("span", { class: "num" }, `${Math.round((100 * ok) / n)}% right of ${n}`)))),
        )
      : "",
    h(
      "p",
      {},
      h(
        "button",
        {
          type: "button",
          class: "text-button",
          onclick: () => {
            if (!confirm("Clear every practice score on this device?")) return;
            localStorage.removeItem("trackr-practice");
            location.reload();
          },
        },
        "Clear my practice scores",
      ),
    ),
  );
}
