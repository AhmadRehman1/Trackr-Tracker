// The online test practice runner: every drill on /practice/<slug> is a spec
// (site/public/practice/drills/<slug>.js) that this file turns into a setup
// card, a timed run and a results page with a review of every miss.
//
// Two kinds of drill:
// - "paper": a list of questions (multiple choice, typed, ranked, a range,
//   or a custom widget), with a clock for the whole paper and/or each
//   question, marking (+1, -1, 0), skipping and going back as the format
//   allows, and an optional on-screen calculator.
// - "game": a real-time task (reaction, memory, markets) that draws itself
//   into the stage and reports a result when it ends.
//
// Plain ES modules with no build step, and no inline styles in markup (the
// site's Content-Security-Policy); positions set from script use el.style.
// Scores are kept on this device only, in localStorage under
// "trackr-practice" (the privacy policy lists it).

import { weakTopics } from "./weak-topics.js";

/* ---------- small helpers drills use ---------- */

/** Create an element: h("p", { class: "x", onclick }, "text", child). */
export function h(tag, props, ...kids) {
  const el = document.createElementNS(SVG_TAGS.has(tag) ? "http://www.w3.org/2000/svg" : "http://www.w3.org/1999/xhtml", tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.setAttribute("class", v);
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, kids);
  return el;
}
const SVG_TAGS = new Set(["svg", "g", "path", "circle", "rect", "line", "polygon", "polyline", "text", "ellipse"]);
function append(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

/** A seeded random number generator (mulberry32), so a run can be replayed. */
export function rng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.shuffle = (arr) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  next.chance = (p) => next() < p;
  next.seed = seed;
  return next;
}

export const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
/** "3/8" in lowest terms. */
export const frac = (n, d) => {
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return d / g === s ? `${(s * n) / g}` : `${(s * n) / g}/${(s * d) / g}`;
};
/** A number written the way the questions show it: thousands commas, a real minus sign. */
export function fmt(n, dp) {
  if (typeof n !== "number" || !isFinite(n)) return String(n);
  const s = dp == null ? String(+n.toFixed(6)) : n.toFixed(dp);
  const [i, d] = s.replace("-", "").split(".");
  return `${n < 0 && +s !== 0 ? "−" : ""}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${d ? `.${d}` : ""}`;
}
/** Parse what someone typed: commas, spaces, a real minus sign, %, a fraction, and a unit after it ("18 years", "£40m"). */
export function parseNum(text) {
  if (text == null) return NaN;
  let s = String(text).trim().replace(/[,\s£$€%]/g, "").replace(/[−–]/g, "-").toLowerCase();
  if (!s) return NaN;
  // 68m, 2.5bn, 40k, 9.5tn, 68 million
  const suffix = s.match(/^(-?(?:\d+\.?\d*|\.\d+))(k|m|bn|b|tn|t|thousand|million|billion|trillion)$/);
  if (suffix) return +suffix[1] * { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[suffix[2].startsWith("th") ? "k" : suffix[2][0]];
  s = s.replace(/(\d)[a-z²][a-z²/]*$/, "$1"); // 18years, 5570km
  const f = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (f) return +f[1] / +f[2];
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
}
/** The same, for a question that names its unit: "68m" is 68 when the answer is wanted in millions, and "330 m" is 330 metres. */
export function parseIn(text, unit = "") {
  const typed = String(text ?? "").trim();
  if (unit === "m") return parseNum(typed.replace(/m$/i, ""));
  const scale = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, "£m": 1e6 }[unit.split(" ")[0]];
  return scale && /\d\s*(k|m|bn?|tn?|thousand|million|billion|trillion)$/i.test(typed) ? +(parseNum(typed) / scale).toPrecision(12) : parseNum(typed);
}
export const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
/** "1:05" for 65 seconds. */
export const clock = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Multiple choice options for a number: the answer plus the values common
 * mistakes produce (`traps`), topped up with near misses, all distinct after
 * rounding, shuffled. Returns { options, answer }.
 */
export function numberOptions(r, answer, { traps = [], count = 5, dp = 0, spread = 0.15, show = (v) => fmt(v, dp), min = -Infinity, max = Infinity } = {}) {
  // Distinct as shown, so two values can't round to the same option.
  const key = (v) => show(+v);
  const seen = new Set([key(answer)]);
  const vals = [answer];
  for (const t of traps) {
    if (vals.length >= count) break;
    if (!isFinite(t) || t < min || t > max || seen.has(key(t))) continue;
    seen.add(key(t));
    vals.push(t);
  }
  let guard = 0;
  while (vals.length < count && guard++ < 200) {
    const step = Math.max(10 ** -dp, Math.abs(answer) * spread * (0.3 + r()));
    const v = +(answer + (r() < 0.5 ? -1 : 1) * step * r.int(1, 3)).toFixed(dp);
    if (v < min || v > max || seen.has(key(v))) continue;
    seen.add(key(v));
    vals.push(v);
  }
  const order = r.shuffle(vals);
  return { options: order.map(show), answer: order.indexOf(answer), values: order };
}

/* ---------- scores kept on this device ---------- */

const KEY = "trackr-practice";
export function loadAll() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY)) || {};
    // Games stopped part way used to be kept as a run called "Stopped", which
    // could even be the best (reaction time counts down from nought).
    // They're cleared from the store too, for the scores in the tracker.
    let cleared = false;
    for (const [drill, runs] of Object.entries(all)) {
      all[drill] = Array.isArray(runs) ? runs.filter((r) => r && r.l !== "Stopped") : [];
      cleared ||= all[drill].length !== runs?.length;
    }
    if (cleared) localStorage.setItem(KEY, JSON.stringify(all));
    return all;
  } catch {
    return {};
  }
}
/** The best of some runs: by percentage where a run has one, as formats have different maximums (the tracker's bestRun does the same). */
export const bestOf = (runs) => runs.reduce((a, b) => ((b.p ?? b.s) > (a.p ?? a.s) ? b : a));
function saveRun(drill, entry) {
  try {
    const all = loadAll();
    const list = (all[drill] ||= []);
    list.push(entry);
    if (list.length > 40) list.splice(0, list.length - 40);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage blocked or full: the run still shows its result
  }
}
function best(drill, format) {
  const runs = (loadAll()[drill] || []).filter((r) => r.f === format);
  return runs.length ? runs.reduce((a, b) => (b.s > a.s ? b : a)) : null;
}

/* ---------- the runner ---------- */

/** Mount a drill's spec into `root`. */
export function runDrill(root, spec) {
  const state = { format: spec.formats[0], cleanup: [] };
  const params = new URLSearchParams(location.search);
  const asked = spec.formats.find((f) => f.id === params.get("format"));
  if (asked) state.format = asked;

  const leaveGuard = (e) => {
    e.preventDefault();
    e.returnValue = "";
  };
  function clear() {
    for (const fn of state.cleanup.splice(0)) fn();
    removeEventListener("beforeunload", leaveGuard);
    root.replaceChildren();
    root.className = "drill";
  }

  function setup() {
    clear();
    const list = h("div", { class: "fmt-list", role: "radiogroup", "aria-label": "Format" });
    for (const f of spec.formats) {
      const id = `fmt-${f.id}`;
      const b = best(spec.id, f.id);
      list.append(
        h(
          "label",
          { class: "fmt", for: id },
          h("input", { type: "radio", name: "format", id, value: f.id, checked: f === state.format, onchange: () => (state.format = f) }),
          h(
            "span",
            { class: "fmt-body" },
            h("span", { class: "fmt-name" }, f.label),
            f.facts?.length ? h("span", { class: "fmt-facts" }, f.facts.join(" · ")) : null,
            f.blurb ? h("span", { class: "fmt-blurb" }, f.blurb) : null,
            b ? h("span", { class: "fmt-best" }, `Your best: ${b.l}`) : null,
          ),
        ),
      );
    }
    const start = h("button", { type: "button", class: "button", onclick: () => begin() }, spec.startLabel || "Start the test");
    root.append(
      h(
        "div",
        { class: "drill-setup" },
        h("p", { class: "drill-label" }, spec.formats.length > 1 ? "Choose a format" : "The format"),
        list,
        spec.before ? h("p", { class: "drill-note" }, spec.before) : null,
        h("div", { class: "button-row" }, start),
      ),
    );
    if (spec.formats.length === 1) list.querySelector("input").setAttribute("hidden", "");
  }

  function begin() {
    clear();
    addEventListener("beforeunload", leaveGuard);
    root.classList.add("is-running");
    const r = rng();
    const finish = (result) => {
      removeEventListener("beforeunload", leaveGuard);
      results(result);
    };
    if (spec.kind === "game") playGame(root, spec, state, r, finish);
    else if (state.format.sections) sitSections(root, spec, state, r, finish);
    else sitPaper(root, spec, state, r, finish);
    root.scrollIntoView({ block: "start" });
  }

  function results(res) {
    clear();
    const f = state.format;
    const pct = res.max ? Math.round((100 * Math.max(0, res.score)) / res.max) : null;
    const label = res.label || (res.max ? `${fmt(res.score)} / ${fmt(res.max)}` : fmt(res.score));
    const prev = best(spec.id, f.id);
    // Stopping a game, or handing in a blank paper, isn't a score to keep.
    const kept = !res.stopped && !res.blank;
    if (kept) saveRun(spec.id, { f: f.id, s: res.score, m: res.max || null, p: pct, l: label, t: Date.now(), topics: res.topics || null });
    const isBest = !prev || res.score > prev.s;
    const standing = !kept ? (res.stopped ? "stopped early, so this run isn’t kept" : "nothing answered, so this run isn’t kept") : prev ? (isBest ? "a new best on this device" : `your best is ${prev.l}`) : "your first run on this device";
    const box = h("div", { class: "results", tabindex: "-1" });
    box.append(h(
      "div",
      { class: "result-top night" },
      h("p", { class: "drill-label" }, `${f.label}: your result`),
      h("p", { class: "score-fig" }, h("span", { class: "score-main" }, label), res.unit ? h("span", { class: "score-unit" }, res.unit) : null),
      h("p", { class: "score-note" }, [pct != null && res.showPct !== false ? `${pct}%` : null, standing].filter(Boolean).join(" · ")),
    ));
    if (res.lines?.length) {
      box.append(h("dl", { class: "result-lines" }, res.lines.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))));
    }
    if (res.topics && Object.keys(res.topics).length > 1) {
      const rows = Object.entries(res.topics).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
      box.append(
        h("h3", { class: "result-head" }, "By question type"),
        h(
          "table",
          { class: "topic-table" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Type"), h("th", { scope: "col", class: "num" }, "Right"), h("th", { scope: "col", class: "num" }, "Of"))),
          h("tbody", {}, rows.map(([t, [ok, n]]) => h("tr", {}, h("td", {}, spec.topicName?.(t) ?? t), h("td", { class: "num" }, ok), h("td", { class: "num" }, n)))),
        ),
      );
    }
    if (res.review?.length) {
      const missed = res.review.filter((x) => !x.ok);
      const list = h("ol", { class: "review" });
      const draw = (all) => {
        list.replaceChildren(
          ...(all ? res.review : missed).map((x) =>
            h(
              "li",
              { class: x.ok ? "is-ok" : x.skipped ? "is-skip" : "is-miss", value: x.n },
              h("p", { class: "rv-stem" }, x.stem),
              h("p", { class: "rv-line" }, h("span", { class: "rv-tag" }, x.ok ? "Right" : x.skipped ? "Skipped" : "Wrong"), x.yours != null && !x.skipped ? ` You said ${x.yours}.` : "", x.ok ? "" : ` The answer is ${x.right}.`),
              x.explain ? h("p", { class: "rv-why" }, x.explain) : null,
              x.again ? again(x) : null,
            ),
          ),
        );
      };
      draw(missed.length === 0);
      const toggle = h(
        "button",
        {
          type: "button",
          class: "text-button",
          onclick: () => {
            const all = toggle.dataset.all !== "1";
            toggle.dataset.all = all ? "1" : "0";
            toggle.textContent = all ? "Show only the misses" : "Show every question";
            draw(all);
          },
        },
        "Show every question",
      );
      box.append(h("h3", { class: "result-head" }, missed.length ? `Review: ${missed.length} to look at` : "Review: every answer right"));
      if (missed.length && missed.length < res.review.length) box.append(toggle);
      box.append(list);
    }
    box.append(
      h(
        "div",
        { class: "button-row result-actions" },
        h("button", { type: "button", class: "button", onclick: () => (spec.again ? spec.again() : begin()) }, "Try again"),
        spec.formats.length > 1 ? h("button", { type: "button", class: "button quiet", onclick: () => setup() }, "Change the format") : null,
        // Once there's something to work on: a paper made of just that.
        !spec.again && weakTopics(loadAll()).length ? h("a", { href: "/practice/weak-spots", class: "button quiet" }, "Practise your weak spots") : null,
        h("a", { href: "/practice", class: "button quiet" }, "See every drill"),
      ),
    );
    root.append(box);
    box.focus({ preventScroll: true });
    root.scrollIntoView({ block: "start" });
  }

  setup();
}

/** A reviewed question's table, passage or pictures, drawn when it's opened. */
function again({ again: q, yours }) {
  const box = h("details", { class: "rv-again" }, h("summary", {}, "See the question again"));
  box.addEventListener("toggle", () => {
    if (!box.open || box.children.length > 1) return;
    const letter = (k) => String.fromCharCode(65 + k);
    const pictures = q.options?.some((o) => typeof o === "function");
    box.append(
      h(
        "div",
        { class: "rv-question" },
        q.context ? q.context() : null,
        typeof q.stem === "function" ? q.stem() : null,
        q.options
          ? h(
              "ul",
              { class: pictures ? "rv-options is-pictures" : "rv-options" },
              q.options.map((o, k) => h("li", { class: k === q.answer ? "is-right" : null }, h("span", { class: "opt-key" }, letter(k)), typeof o === "function" ? o() : h("span", {}, o), k === q.answer ? h("span", { class: "rv-mark" }, "Right answer") : yours?.startsWith(letter(k)) ? h("span", { class: "rv-mark" }, "Yours") : null)),
            )
          : null,
      ),
    );
  });
  return box;
}

/* ---------- a game: the drill draws itself ---------- */

function playGame(root, spec, state, r, finish) {
  const stage = h("div", { class: "game-stage" });
  const quit = h("button", { type: "button", class: "text-button", onclick: () => done({ stopped: true, score: 0, max: 0, label: "Stopped", lines: [], showPct: false }) }, "Stop");
  root.append(h("div", { class: "run-bar night" }, h("span", { class: "run-name" }, `${spec.name} · ${state.format.label}`), quit), stage);
  const timers = new Set();
  let over = false;
  const ctx = {
    r,
    stage,
    format: state.format,
    after(ms, fn) {
      const t = setTimeout(() => {
        timers.delete(t);
        if (!over) fn();
      }, ms);
      timers.add(t);
      return t;
    },
    every(ms, fn) {
      const t = setInterval(() => !over && fn(), ms);
      timers.add(t);
      return t;
    },
    cancel(t) {
      clearTimeout(t);
      clearInterval(t);
      timers.delete(t);
    },
    keys(fn) {
      const k = (e) => {
        if (over) return;
        // A held key is one press: it mustn't count as many, or scroll the page.
        if (e.repeat) return void (/^( |Arrow.*)$/.test(e.key) && e.preventDefault());
        fn(e);
      };
      addEventListener("keydown", k);
      state.cleanup.push(() => removeEventListener("keydown", k));
    },
    frame(fn) {
      let id = requestAnimationFrame(function loop(t) {
        if (over) return;
        if (fn(t) !== false) id = requestAnimationFrame(loop);
      });
      state.cleanup.push(() => cancelAnimationFrame(id));
    },
    done,
  };
  state.cleanup.push(() => {
    over = true;
    for (const t of timers) {
      clearTimeout(t);
      clearInterval(t);
    }
  });
  function done(result) {
    if (over) return;
    over = true;
    finish(result);
  }
  state.format.play(ctx);
}

/* ---------- a test in sections, each with its own brief and clock ---------- */

function sitSections(root, spec, state, r, finish) {
  const f = state.format;
  const parts = [];
  let k = 0;
  const next = () => {
    for (const fn of state.cleanup.splice(0)) fn();
    root.replaceChildren();
    if (k >= f.sections.length) return finish(combine(parts));
    const sec = { ...(f.defaults || {}), ...f.sections[k] };
    sec.label = sec.name;
    const at = ++k;
    const wait = sec.briefSecs ?? f.briefSecs ?? 30;
    const left = h("span", { class: "brief-count" }, clock(wait));
    const go = () => {
      clearInterval(t);
      root.replaceChildren();
      sitPaper(root, { ...spec, name: `${spec.name} · ${sec.name}` }, { format: sec, cleanup: state.cleanup }, r, (res) => {
        parts.push([sec, res]);
        next();
      });
      root.scrollIntoView({ block: "start" });
    };
    const started = performance.now();
    const t = setInterval(() => {
      const remain = wait - (performance.now() - started) / 1000;
      left.textContent = clock(remain);
      if (remain <= 0) go();
    }, 250);
    state.cleanup.push(() => clearInterval(t));
    root.append(
      h(
        "div",
        { class: "section-brief" },
        h("p", { class: "drill-label" }, `Section ${at} of ${f.sections.length}`),
        h("h2", { class: "brief-title" }, sec.name),
        sec.facts?.length ? h("p", { class: "fmt-facts" }, sec.facts.join(" · ")) : null,
        sec.brief ? h("p", { class: "brief-text" }, sec.brief) : null,
        h("p", { class: "q-hint" }, "Starts by itself in ", left, "."),
        h("div", { class: "button-row" }, h("button", { type: "button", class: "button", onclick: go }, "Start this section")),
      ),
    );
    root.querySelector(".section-brief .button").focus({ preventScroll: true });
  };
  next();
}

/** One result from a test's sections: scored sections add up; each gets a line. */
function combine(parts) {
  const scored = parts.filter(([sec]) => !sec.unscored);
  const score = +scored.reduce((s, [, res]) => s + (res.score || 0), 0).toFixed(2);
  const max = scored.every(([, res]) => res.max != null) ? scored.reduce((s, [, res]) => s + res.max, 0) : null;
  const topics = {};
  const review = [];
  let n = 0;
  for (const [sec, res] of parts) {
    if (sec.unscored) {
      // Not in the total, but still worth seeing (a work-style part has nothing to review).
      for (const item of res.review || []) review.push({ ...item, n: ++n, stem: `${sec.short || sec.name}. ${item.stem}` });
      continue;
    }
    for (const [t, [ok, all]] of Object.entries(res.topics || {})) {
      const x = (topics[`${sec.short || sec.name}: ${t}`] ||= [0, 0]);
      x[0] += ok;
      x[1] += all;
    }
    for (const item of res.review || []) review.push({ ...item, n: ++n, stem: `${sec.short || sec.name}. ${item.stem}` });
  }
  return {
    score,
    max,
    label: max == null ? fmt(score) : null,
    lines: parts.map(([sec, res]) => {
      const got = res.label || (res.max != null ? `${fmt(res.score)} / ${fmt(res.max)}` : fmt(res.score));
      return [sec.name, !sec.unscored ? got : sec.review === false ? "Not scored" : `${got}, not in the total`];
    }),
    blank: scored.every(([, res]) => res.blank),
    topics,
    review,
  };
}

/* ---------- a paper: questions with a clock ---------- */

function sitPaper(root, spec, state, r, finish) {
  const f = state.format;
  const marking = { right: 1, wrong: 0, skip: 0, ...f.marking };
  const free = f.nav === "free";
  const questions = f.endless ? [] : f.build(r);
  const answers = []; // per question: { resp, pts, ok, time, wrongPicks }
  const flags = new Set();
  let i = 0;
  let qStart = performance.now();
  const started = performance.now();
  let ended = false;

  const timerEl = h("span", { class: "run-timer", role: "timer", "aria-label": "Time left" });
  const countEl = h("span", { class: "run-count" });
  const qTimerEl = h("span", { class: "run-qtimer" });
  const scoreEl = f.liveScore ? h("span", { class: "run-live" }) : null;
  const calcBtn = f.calculator ? h("button", { type: "button", class: "text-button", "aria-expanded": "false", onclick: () => toggleCalc() }, "Calculator") : null;
  const finishBtn = h("button", { type: "button", class: "text-button", onclick: () => confirmFinish() }, f.endless ? "Stop" : "Finish");
  // The rail along the bar's foot is the time left.
  const bar = h("div", { class: "run-bar night" }, h("span", { class: "run-name" }, spec.name), countEl, scoreEl, qTimerEl, timerEl, calcBtn, finishBtn, f.time ? h("span", { class: "run-rail", "aria-hidden": "true" }) : null);
  const body = h("div", { class: "q-body" });
  const palette = free ? h("nav", { class: "palette", "aria-label": "Questions" }) : null;
  const calc = f.calculator ? calculator() : null;
  root.append(bar, h("div", { class: "run-main" }, body, calc));
  if (palette) root.append(palette);
  if (calc) calc.hidden = true;

  function toggleCalc() {
    calc.hidden = !calc.hidden;
    calcBtn.setAttribute("aria-expanded", String(!calc.hidden));
    // Straight to typing sums, unless there's a box to type the answer in.
    if (!calc.hidden && !body.querySelector(".q-input")) calc.focus({ preventScroll: true });
  }

  const q = (n) => {
    if (f.endless) while (questions.length <= n) questions.push(f.next(r, questions.length, answers));
    return questions[n];
  };

  // Clocks.
  const tick = setInterval(() => {
    if (ended) return;
    const used = (performance.now() - started) / 1000;
    if (f.time) {
      const left = f.time - used;
      timerEl.textContent = clock(left);
      bar.style.setProperty("--left", String(Math.max(0, left / f.time)));
      timerEl.classList.toggle("is-low", left <= Math.min(60, f.time * 0.1));
      if (left <= 0) {
        // An answer picked but not yet sent still counts. A half-typed number doesn't, where a wrong one costs a point.
        const resp = pendingResp();
        if (!f.endless && resp != null && resp !== "" && !(typedNow && marking.wrong < 0)) record(resp);
        return end();
      }
    } else timerEl.textContent = clock(used);
    if (f.perQuestion) {
      const leftQ = f.perQuestion - (performance.now() - qStart) / 1000;
      qTimerEl.textContent = `This question ${clock(leftQ)}`;
      qTimerEl.classList.toggle("is-low", leftQ <= 5);
      if (leftQ <= 0) {
        record(pendingResp());
        advance();
      }
    }
  }, 200);
  state.cleanup.push(() => clearInterval(tick));

  let pendingResp = () => undefined;
  let typedNow = false;
  let drawnFor = -1;

  function record(resp) {
    const qq = q(i);
    const prev = answers[i];
    const time = (prev?.time || 0) + (performance.now() - qStart) / 1000;
    qStart = performance.now();
    if (resp === undefined || resp === null || resp === "") {
      answers[i] = { resp: null, pts: marking.skip, ok: false, skipped: true, time, wrongPicks: prev?.wrongPicks || 0 };
      return;
    }
    const g = grade(qq, resp, marking);
    if (prev?.wrongPicks && f.untilRight) g.pts = 0; // a wrong pick voids it
    answers[i] = { resp, ...g, time, wrongPicks: prev?.wrongPicks || 0 };
    if (scoreEl) scoreEl.textContent = `Score ${fmt(total())}`;
  }

  function advance() {
    if (ended) return;
    if (!f.endless && i >= questions.length - 1) {
      if (free) {
        draw();
        return;
      }
      return end();
    }
    i++;
    draw();
  }

  function go(n) {
    record(pendingResp());
    i = n;
    draw();
  }

  function draw() {
    const qq = q(i);
    if (drawnFor !== i) qStart = performance.now();
    drawnFor = i;
    // The buttons are drawn again with each question: someone on the keyboard stays on the one they pressed.
    const on = body.contains(document.activeElement) && ["flag", "go-next"].find((c) => document.activeElement.classList.contains(c));
    countEl.textContent = f.endless ? `Question ${i + 1}` : `Question ${i + 1} of ${questions.length}`;
    body.replaceChildren();
    const prior = answers[i]?.resp ?? null;
    let resp = prior;
    pendingResp = () => resp;
    const set = (v) => (resp = v);
    const submit = (v = resp) => {
      record(v);
      advance();
    };

    if (qq.section && (i === 0 || q(i - 1).section !== qq.section)) body.append(h("p", { class: "q-section" }, qq.section));
    if (qq.context) body.append(contextNode(qq));
    // A bare sum ("48 + 19") is set as large as it can be.
    const sum = typeof qq.stem === "string" && qq.stem.length <= 18 && /\d/.test(qq.stem) && !/[a-z]{3}/i.test(qq.stem);
    const stem = h("div", { class: `q-stem${sum ? " is-sum" : ""}`, id: "q-stem" }, typeof qq.stem === "function" ? qq.stem() : qq.stem);
    body.append(stem);

    const kind = qq.kind || (qq.options ? "choice" : "typed");
    const actions = h("div", { class: "run-actions" });
    typedNow = kind === "typed";

    if (kind === "choice") {
      const group = h("div", { class: `q-options${qq.optionsClass ? ` ${qq.optionsClass}` : ""}`, role: "radiogroup", "aria-labelledby": "q-stem" });
      qq.options.forEach((o, k) => {
        const b = h(
          "button",
          {
            type: "button",
            class: "opt",
            role: "radio",
            "aria-checked": String(prior === k),
            onclick: () => {
              if (f.untilRight) {
                if (k === qq.answer) {
                  submit(k);
                } else {
                  b.classList.add("is-wrong");
                  b.disabled = true;
                  answers[i] = { ...(answers[i] || { time: 0 }), wrongPicks: (answers[i]?.wrongPicks || 0) + 1 };
                }
                return;
              }
              set(k);
              for (const x of group.children) x.setAttribute("aria-checked", String(x === b));
              if (f.autoAdvance || qq.autoAdvance) submit(k);
            },
          },
          h("span", { class: "opt-key" }, String.fromCharCode(65 + k)),
          h("span", { class: "opt-text" }, typeof o === "function" ? o() : o),
        );
        group.append(b);
      });
      body.append(group);
      keyHandler = (e) => {
        const n = e.key.toUpperCase().charCodeAt(0) - 65;
        const d = /^[1-9]$/.test(e.key) ? +e.key - 1 : n;
        if (e.defaultPrevented || e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key.length === 1 && d >= 0 && d < qq.options.length) {
          e.preventDefault();
          group.children[d].click();
        }
      };
    } else if (kind === "typed") {
      const input = h("input", {
        class: "q-input",
        type: "text",
        inputmode: qq.text ? "text" : "decimal",
        autocomplete: "off",
        spellcheck: "false",
        "aria-labelledby": "q-stem",
        value: prior ?? "",
      });
      input.addEventListener("input", () => {
        set(input.value);
        if ((f.autoSubmit || qq.autoSubmit) && input.value.trim() && grade(qq, input.value, marking).ok) submit(input.value);
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (f.autoSubmit && !f.skip) return; // a sprint moves on only when right
          if (input.value.trim() || !free) submit(input.value);
        }
      });
      const row = h("div", { class: "q-typed" }, input, qq.unit ? h("span", { class: "q-unit" }, qq.unit) : null);
      body.append(row);
      if (qq.hint) body.append(h("p", { class: "q-hint" }, qq.hint));
      queueMicrotask(() => input.focus({ preventScroll: true }));
      keyHandler = null;
    } else if (kind === "rank") {
      body.append(rankWidget(qq, prior, set));
      keyHandler = null;
    } else if (kind === "interval") {
      const lo = h("input", { class: "q-input", type: "text", inputmode: "decimal", autocomplete: "off", id: "q-lo", value: prior?.[0] ?? "" });
      const hi = h("input", { class: "q-input", type: "text", inputmode: "decimal", autocomplete: "off", id: "q-hi", value: prior?.[1] ?? "" });
      const upd = () => set(lo.value.trim() && hi.value.trim() ? [lo.value, hi.value] : null);
      lo.addEventListener("input", upd);
      hi.addEventListener("input", upd);
      hi.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), submit()));
      lo.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), hi.focus()));
      body.append(
        h(
          "div",
          { class: "q-interval" },
          h("label", { class: "field" }, h("span", { class: "field-label" }, "Low"), lo),
          h("label", { class: "field" }, h("span", { class: "field-label" }, "High"), hi),
          qq.unit ? h("span", { class: "q-unit" }, qq.unit) : null,
        ),
      );
      queueMicrotask(() => lo.focus({ preventScroll: true }));
      keyHandler = null;
    } else if (kind === "custom") {
      body.append(qq.render(set, prior, submit));
      keyHandler = null;
    }

    // Buttons under the question.
    if (free) {
      actions.append(
        h("button", { type: "button", class: "button quiet", disabled: i === 0, onclick: () => go(i - 1) }, "Previous"),
        h(
          "button",
          {
            type: "button",
            class: `text-button flag${flags.has(i) ? " is-on" : ""}`,
            "aria-pressed": String(flags.has(i)),
            onclick: () => {
              flags.has(i) ? flags.delete(i) : flags.add(i);
              record(pendingResp()); // an answer just picked stays picked
              draw();
            },
          },
          flags.has(i) ? "Flagged" : "Flag for later",
        ),
        i < questions.length - 1 ? h("button", { type: "button", class: "button go-next", onclick: () => go(i + 1) }, "Next") : h("button", { type: "button", class: "button go-next", onclick: () => (record(pendingResp()), confirmFinish()) }, "Finish the test"),
      );
      if (kind === "choice" && prior != null) {
        actions.prepend(
          h(
            "button",
            {
              type: "button",
              class: "text-button",
              onclick: () => {
                set(null);
                answers[i] = undefined;
                draw();
              },
            },
            "Clear answer",
          ),
        );
      }
    } else {
      if (f.skip !== false) actions.append(h("button", { type: "button", class: "button quiet", onclick: () => submit(null) }, "Skip"));
      if (!(f.untilRight && kind === "choice") && !(f.autoSubmit && kind === "typed") && !(f.autoAdvance && kind === "choice"))
        actions.append(h("button", { type: "button", class: "button go-next", onclick: () => submit() }, i < questions.length - 1 || f.endless ? "Next" : "Submit and finish"));
    }
    if (actions.children.length) body.append(actions);
    if (on && kind === "choice") actions.querySelector(`.${on}`)?.focus({ preventScroll: true });
    if (palette) drawPalette();
  }

  let keyHandler = null;
  const onKey = (e) => keyHandler?.(e);
  addEventListener("keydown", onKey);
  state.cleanup.push(() => removeEventListener("keydown", onKey));

  function drawPalette() {
    palette.replaceChildren(
      ...questions.map((_, n) =>
        h(
          "button",
          {
            type: "button",
            class: ["pal", n === i && "is-here", answers[n] && !answers[n].skipped && "is-done", flags.has(n) && "is-flag"].filter(Boolean).join(" "),
            "aria-label": `Question ${n + 1}${answers[n] && !answers[n].skipped ? ", answered" : ""}${flags.has(n) ? ", flagged" : ""}`,
            "aria-current": n === i ? "true" : null,
            onclick: () => go(n),
          },
          String(n + 1),
        ),
      ),
    );
  }

  function confirmFinish() {
    if (f.endless) return end();
    record(pendingResp());
    pendingResp = () => answers[i]?.resp; // the clock may still run out on this screen
    keyHandler = null;
    const open = questions.filter((_, n) => !answers[n] || answers[n].skipped).length;
    body.replaceChildren(
      h("div", { class: "confirm" }, h("p", { class: "confirm-text" }, open ? `${open} question${open === 1 ? "" : "s"} still unanswered. Finish anyway?` : "Every question has an answer. Finish and see your result?"), h("div", { class: "button-row" }, h("button", { type: "button", class: "button quiet", onclick: () => draw() }, "Back to the paper"), h("button", { type: "button", class: "button", onclick: () => end() }, "Finish and mark it"))),
    );
    body.querySelector(".button").focus({ preventScroll: true });
  }

  function total() {
    return answers.reduce((s, a) => s + (a?.pts || 0), 0);
  }

  function end() {
    if (ended) return;
    ended = true;
    const seen = f.endless ? Math.max(answers.length, 0) : questions.length;
    const review = [];
    const topics = {};
    let right = 0,
      wrong = 0,
      skipped = 0,
      max = 0;
    for (let n = 0; n < seen; n++) {
      const qq = questions[n];
      const a = answers[n];
      if (f.endless && !a) continue;
      const pts = qq.points ?? marking.right;
      max += pts;
      const ok = !!a?.ok && !(f.untilRight && a.wrongPicks);
      if (!a || a.skipped) skipped++;
      else if (ok) right++;
      else wrong++;
      if (qq.topic) {
        const t = (topics[qq.topic] ||= [0, 0]);
        t[1]++;
        if (ok) t[0]++;
      }
      review.push({
        n: n + 1,
        stem: qq.reviewStem || (typeof qq.stem === "string" ? qq.stem : qq.stemText || "Question " + (n + 1)),
        ok,
        skipped: !a || a.skipped,
        yours: a && !a.skipped ? show(qq, a.resp) : null,
        right: rightAnswer(qq),
        explain: qq.explain,
        // A table, a passage or pictures: the words alone don't bring the question back.
        again: (qq.context || typeof qq.stem === "function" || qq.options?.some((o) => typeof o === "function")) && !ok ? qq : null,
      });
    }
    const score = +total().toFixed(2);
    const used = (performance.now() - started) / 1000;
    const res = {
      score,
      max: f.endless ? null : max,
      label: f.endless ? `${fmt(score)}` : null,
      unit: f.endless ? (f.unit || "correct") : null,
      lines: [
        ["Right", right],
        ["Wrong", wrong],
        ...(f.endless ? [] : [["Skipped or blank", skipped]]),
        ["Time used", clock(Math.min(used, f.time || used))],
        ...(right + wrong ? [["Accuracy", `${Math.round((100 * right) / (right + wrong))}%`]] : []),
        ...(right + wrong ? [["Average per answer", `${(used / Math.max(1, right + wrong + (f.endless ? 0 : 0))).toFixed(1)}s`]] : []),
      ],
      review: f.review === false ? null : review,
      blank: right + wrong === 0,
      topics,
    };
    if (f.result) Object.assign(res, f.result({ answers, questions, score, right, wrong, skipped, used }));
    finish(res);
  }

  draw();
}

function contextNode(qq) {
  // A shared exhibit (the same function object across questions) is drawn
  // once and kept, so an open tab stays open from one question to the next.
  const make = qq.context;
  if (!make.__node) make.__node = h("div", { class: "q-context" }, make());
  return make.__node;
}

/** { pts, ok } for a response. */
export function grade(q, resp, marking = { right: 1, wrong: 0 }) {
  const kind = q.kind || (q.options ? "choice" : "typed");
  if (q.score) {
    const pts = q.score(resp);
    return { pts, ok: pts >= (q.points ?? 1) * (q.okAt ?? 0.999) };
  }
  let ok;
  if (kind === "choice") ok = resp === q.answer;
  else if (kind === "typed") {
    if (q.check) ok = q.check(resp);
    else if (typeof q.answer === "string" && q.text) ok = String(resp).replace(/\s/g, "").toLowerCase() === q.answer.toLowerCase();
    else {
      const v = parseNum(resp);
      ok = !isNaN(v) && Math.abs(v - +q.answer) <= (q.tol ?? 1e-9) + 1e-9;
    }
  } else ok = false;
  return { pts: ok ? (q.points ?? marking.right) : marking.wrong, ok };
}

function show(q, resp) {
  if (q.showResp) return q.showResp(resp);
  const kind = q.kind || (q.options ? "choice" : "typed");
  if (kind === "choice") return optionText(q, resp);
  if (kind === "interval") return `${resp[0]} to ${resp[1]}`;
  if (kind === "rank") return resp.map((k) => String.fromCharCode(65 + k)).join(", ");
  return String(resp);
}
function optionText(q, k) {
  const o = q.options[k];
  return `${String.fromCharCode(65 + k)}${typeof o === "string" ? ` (${o})` : ""}`;
}
function rightAnswer(q) {
  if (q.rightText) return q.rightText;
  const kind = q.kind || (q.options ? "choice" : "typed");
  if (kind === "choice") return optionText(q, q.answer);
  return typeof q.answer === "number" ? fmt(q.answer) : String(q.answer);
}

/** Tap the responses in order, from first to last. */
function rankWidget(q, prior, set) {
  let order = prior ? [...prior] : [];
  const wrap = h("div", { class: "rank" });
  const draw = () => {
    wrap.replaceChildren(
      h("p", { class: "q-hint" }, q.rankHint || "Tap the responses in order, starting with the one you would most likely do. Tap one again to take it out."),
      h(
        "div",
        { class: "q-options" },
        q.items.map((text, k) => {
          const at = order.indexOf(k);
          return h(
            "button",
            {
              type: "button",
              class: `opt${at >= 0 ? " is-ranked" : ""}`,
              "aria-pressed": String(at >= 0),
              onclick: () => {
                order = at >= 0 ? order.filter((x) => x !== k) : [...order, k];
                set(order.length === q.items.length ? [...order] : null);
                draw();
              },
            },
            h("span", { class: "opt-key" }, at >= 0 ? String(at + 1) : "·"),
            h("span", { class: "opt-text" }, text),
          );
        }),
      ),
    );
  };
  draw();
  return wrap;
}

/** A plain four-function calculator, as the numerical tests allow. */
function calculator() {
  let expr = "";
  let fresh = false; // an answer is showing: a new number starts a new sum, an operator carries on from it
  const screen = h("output", { class: "calc-screen", "aria-live": "polite" }, "0");
  const press = (k) => {
    if (fresh && /[\d.(]/.test(k)) expr = "";
    fresh = false;
    if (k === "C") expr = "";
    else if (k === "⌫") expr = expr.slice(0, -1);
    else if (k === "=") {
      const v = evaluate(expr);
      expr = isFinite(v) ? String(+v.toFixed(10)) : "";
      screen.textContent = isFinite(v) ? fmt(+v.toFixed(10)) : "Error";
      fresh = true;
      return;
    } else expr += k;
    screen.textContent = expr || "0";
  };
  const keys = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ".", "%", "+", "(", ")", "⌫", "C", "="];
  const pad = h(
    "div",
    { class: "calc-keys" },
    keys.map((k) => h("button", { type: "button", class: `calc-key${k === "=" ? " is-eq" : ""}`, onclick: () => press(k) }, k)),
  );
  const box = h("aside", { class: "calc", "aria-label": "Calculator", tabindex: "-1" }, screen, pad);
  box.addEventListener("keydown", (e) => {
    const map = { "*": "×", "/": "÷", "-": "−", Enter: "=", Backspace: "⌫", Escape: "C" };
    const k = map[e.key] || e.key;
    if (keys.includes(k)) {
      e.preventDefault();
      press(k);
    }
  });
  return box;
}

/** Evaluate + − × ÷ % and brackets without eval (the CSP forbids it). */
export function evaluate(s) {
  const toks = s.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").match(/\d*\.?\d+|[-+*/%()]/g) || [];
  let p = 0;
  const peek = () => toks[p];
  const expr = () => {
    let v = term();
    while (peek() === "+" || peek() === "-") v = toks[p++] === "+" ? v + term() : v - term();
    return v;
  };
  const term = () => {
    let v = factor();
    while (peek() === "*" || peek() === "/") v = toks[p++] === "*" ? v * factor() : v / factor();
    return v;
  };
  const factor = () => {
    let t = toks[p++];
    let v;
    if (t === "-") return -factor();
    if (t === "(") {
      v = expr();
      p++;
    } else v = parseFloat(t);
    if (peek() === "%") {
      p++;
      v /= 100;
    }
    return v;
  };
  try {
    const v = expr();
    return p === toks.length ? v : NaN;
  } catch {
    return NaN;
  }
}

/* ---------- pieces several drills draw ---------- */

/** A data table: { title, cols: [..], rows: [[..]], note }. Numbers right-aligned. */
export function table({ title, cols, rows, note, caption }) {
  return h(
    "figure",
    { class: "exhibit" },
    title ? h("p", { class: "exhibit-title" }, title) : null,
    h(
      "div",
      { class: "table-scroll" },
      h(
        "table",
        { class: "data-table" },
        caption ? h("caption", { class: "visually-hidden" }, caption) : null,
        h("thead", {}, h("tr", {}, cols.map((c, k) => h("th", { scope: "col", class: k ? "num" : null }, c)))),
        h("tbody", {}, rows.map((row) => h("tr", {}, row.map((v, k) => (k ? h("td", { class: "num" }, typeof v === "number" ? fmt(v) : v) : h("th", { scope: "row" }, v)))))),
      ),
    ),
    note ? h("figcaption", { class: "exhibit-note" }, note) : null,
  );
}

/** Tabs over panels: [{ name, body: Node }]. Remembers the open tab on the element. */
export function tabs(panels) {
  const wrap = h("div", { class: "ex-tabs" });
  const list = h("div", { class: "ex-tab-list", role: "tablist" });
  const bodies = panels.map((p, k) => h("div", { class: "ex-tab-panel", role: "tabpanel", id: `tp-${k}`, hidden: k !== 0 }, p.body));
  const btns = panels.map((p, k) =>
    h(
      "button",
      {
        type: "button",
        role: "tab",
        class: "ex-tab",
        id: `tb-${k}`,
        "aria-controls": `tp-${k}`,
        "aria-selected": String(k === 0),
        onclick: () => open(k),
      },
      p.name,
    ),
  );
  function open(k) {
    btns.forEach((b, j) => b.setAttribute("aria-selected", String(j === k)));
    bodies.forEach((b, j) => (b.hidden = j !== k));
    wrap.dataset.open = panels[k].name;
  }
  list.append(...btns);
  wrap.append(list, ...bodies);
  wrap.dataset.open = panels[0].name;
  return wrap;
}
