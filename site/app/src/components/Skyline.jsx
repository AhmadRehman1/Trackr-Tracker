import { STATUS_LABELS } from "../lib/constants.js";
import { useEffect, useRef, useState } from "react";
import { describeWhen, displayTitle } from "../lib/dates.js";
import { firmPath } from "../lib/firms.js";
import { routeAt, stepAt } from "../lib/flight.js";
import { reducedMotion } from "../lib/motion.jsx";

export { lightOf } from "../lib/flight.js";

const LIGHT = ["var(--dim)", "var(--lit)", "var(--hot)"];

/** A firm as a tiny tower: a floor for each programme (up to eight), lit as in the skyline. */
export function Floors({ states }) {
  const s = [...states].sort((a, b) => b - a).slice(0, 8);
  const stops = s.map((v, i) => `${LIGHT[v]} ${i * 4}px ${i * 4 + 3}px, transparent ${i * 4 + 3}px ${i * 4 + 4}px`);
  return <span className="floors" aria-hidden="true" style={{ height: `${s.length * 4 - 1}px`, backgroundImage: `linear-gradient(to top, ${stops.join(", ")})` }} />;
}

// Where the example's applications have got to, for the ones that are named.
const STAGES = ["Applied", "Online test", "Interview", "Applied", "Offer", "Applied", "Online test"];

/** The page's own colour, for the river to turn into at daybreak: [r, g, b], 0 to 1. */
const pageColour = () => (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? [239, 244, 244]).slice(0, 3).map((v) => v / 255);

/**
 * The picture behind the hero and the flight after it (Flight.jsx): today's
 * list as the City before dawn (public/skyline.js draws it, loaded once the
 * page is up). It stays put while the page scrolls over it, and where the
 * scroll has got to decides where the camera is. Pointing at a tower names
 * the firm and the programme on that floor. The page says the same in words,
 * so it's hidden from screen readers; without WebGL the still picture shows.
 */
export default function Skyline({ firms, plan }) {
  const box = useRef(null);
  const link = useRef(null);
  const [at, setAt] = useState(null);

  useEffect(() => {
    const root = box.current.parentElement;
    const pin = box.current.firstElementChild;
    const canvas = pin.querySelector("canvas");
    const hero = root.querySelector(".hero");
    const legs = [...root.querySelectorAll(".leg")];
    const labels = [...pin.querySelectorAll(".sky-label")];
    const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const dark = matchMedia("(prefers-color-scheme: dark)");
    let city = null;
    let gone = false;
    let m = null; // where everything is on the page: read when sizes change, never while scrolling
    let floors = [];
    let ground = pageColour();

    const measure = () => {
      root.style.setProperty("--hero-h", `${hero.offsetHeight + hero.offsetTop + 12}px`);
      const wide = innerWidth >= 960;
      // Phones leave the last ones out (styles.css).
      floors = [...root.querySelectorAll(".is-floors > li")].filter((li) => li.offsetHeight);
      const copy = hero.querySelector(".hero-copy");
      const river = hero.querySelector(".hero-river").offsetTop + 12;
      const start = root.getBoundingClientRect().top + scrollY - 12;
      const screen = pin.offsetHeight + (parseFloat(getComputedStyle(pin).top) || 0);
      const marks = [0, hero.offsetHeight * 0.05];
      for (const leg of legs) {
        const words = leg.firstElementChild;
        const from = leg.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(words).top) || 0);
        marks.push(from, from + Math.max(1, leg.offsetHeight - words.offsetHeight));
      }
      if (legs.length) marks.push(start + root.offsetHeight + 12 - screen, start + root.offsetHeight + 12);
      m = { wide, river, start, screen, marks, pin: pin.offsetHeight, hero: hero.offsetHeight, top: wide ? 150 : copy.offsetTop + copy.offsetHeight + 40 };
    };
    const frame = () => {
      const stuck = Math.min(m.pin - m.screen, Math.max(0, scrollY - m.start));
      return {
        shore: m.river,
        top: m.top,
        core: m.wide ? 0.71 : 0.56,
        quiet: m.wide ? 1 : 0,
        dawn: Math.min(1, scrollY / m.hero) * (legs.length ? 0.3 : 1),
        stops: plan.stops,
        at: routeAt(m.marks, scrollY),
        steps: floors.length,
        win: { top: stuck, h: m.screen },
        // A dark page gets first light, not broad day.
        day: dark.matches ? 0.12 : 1,
      };
    };
    // What the words show at this point of the scroll: the floor the camera is on.
    let step = -1;
    let shown = 0;
    const onScroll = () => {
      const route = routeAt(m.marks, scrollY);
      const stop = plan.stops[Math.floor(route) >> 1];
      const now = stop === "firm" ? stepAt(Math.floor(route) % 2 ? 1 : route % 1, floors.length) : 0;
      if (now !== step) {
        step = now;
        floors.forEach((li, i) => li.classList.toggle("is-at", i === now));
      }
      if (!city) return;
      city.pick(null); // the tower under the pointer has moved
      // A still picture changes only when the words do.
      const shot = Math.round((route - 0.5) / 2);
      if (city.still && shot !== shown) city.redraw();
      shown = shot;
    };
    // Your applications' names stay on their floors as the camera moves. Only
    // those with room of their own, clear of the words, are named: worked out
    // as the camera arrives, so none comes or goes while you look.
    let named = null;
    const onDraw = ({ stop, moving, where }) => {
      const show = stop === "mine" && !moving;
      if (!show) {
        if (named) pin.classList.remove("is-mine");
        named = null;
        return;
      }
      const spots = plan.mine.map(({ l, k }) => where(l.company, k));
      if (!named) {
        const low = m.pin - m.screen;
        const [left, above] = m.wide ? [innerWidth * 0.43, low + 110] : [8, low + m.screen * 0.44];
        const taken = [];
        named = labels.map((el, i) => {
          const p = spots[i];
          const [w, h] = [el.offsetWidth + 14, el.offsetHeight];
          if (!p?.seen || p.x > innerWidth - 4 || p.left < 0 || taken.length >= (m.wide ? 7 : 4) || p.y - 24 < above || p.y + h > m.pin - 24) return null;
          // On the right of the floor, or the left where that would run off the screen.
          const side = p.x + w < innerWidth - 12 ? "x" : "left";
          const from = side === "x" ? p.x : p.left - w;
          if (from < left || !taken.every((o) => Math.abs(o.y - p.y) > h + 8 || from > o.from + o.w + 10 || o.from > from + w + 10)) return null;
          if (!plan.yours) el.lastChild.textContent = STAGES[taken.length];
          taken.push({ y: p.y, from, w });
          return { side, w: side === "x" ? 0 : w };
        });
        labels.forEach((el, i) => {
          el.classList.toggle("is-named", !!named[i]);
          el.classList.toggle("is-left", !!named[i]?.w);
        });
        pin.classList.add("is-mine");
      }
      labels.forEach((el, i) => {
        if (named[i] && spots[i]) el.style.transform = `translate(${(spots[i][named[i].side] - named[i].w).toFixed(1)}px, ${spots[i].y.toFixed(1)}px)`;
      });
    };
    const resized = () => {
      measure();
      ground = pageColour();
      step = -1;
      named = null;
      onScroll();
      if (city?.still) city.redraw();
    };
    const move = (e) => {
      const r = canvas.getBoundingClientRect();
      city.lean((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
      city.pick(e.clientX - r.left, e.clientY - r.top);
    };
    const leave = () => city.pick(null);
    const press = (e) => {
      if (mouse) return link.current?.click();
      const r = canvas.getBoundingClientRect();
      city.pick(e.clientX - r.left, e.clientY - r.top);
    };
    resized();
    const sizes = new ResizeObserver(resized);
    sizes.observe(root);
    sizes.observe(hero);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", resized);
    // A path the build leaves alone: it's a file of its own, not part of the app's script.
    const file = "/skyline.js";
    import(/* @vite-ignore */ file)
      .then(({ skyline }) => {
        if (gone) return;
        city = skyline(canvas, firms, { frame, onPick: setAt, onDraw, star: plan.firm?.name, climb: plan.firm?.floors.map((f) => f.k), ground: () => ground, onReady: () => canvas.classList.add("is-on"), still: reducedMotion(), winter: document.documentElement.classList.contains("is-winter") });
        if (!city) return;
        if (mouse) {
          canvas.addEventListener("pointermove", move);
          canvas.addEventListener("pointerleave", leave);
        }
        canvas.addEventListener("click", press);
      })
      .catch(() => {}); // the still picture stays
    return () => {
      gone = true;
      sizes.disconnect();
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", resized);
      city?.stop();
    };
  }, []);

  const l = at?.floor.l;
  return (
    <div className="hero-sky" ref={box} aria-hidden="true">
      <div className="sky-pin">
        <canvas />
        {plan.mine.map(({ l: one, status }) => (
          <span className="sky-label" key={one.key}>
            <strong>{one.company}</strong>
            <span>{STATUS_LABELS[status] ?? STAGES[0]}</span>
          </span>
        ))}
        {l && (
          <a ref={link} tabIndex={-1} className={`sky-tip${at.x > innerWidth - 300 ? " is-left" : ""}`} href={firmPath(l.company) ?? `/opportunities?q=${encodeURIComponent(l.company)}`} style={{ left: `${at.x}px`, top: `${at.y}px` }}>
            <strong>{l.company}</strong>
            <span>{displayTitle(l)}</span>
            <span className={`sky-when is-${at.floor.state}`}>{at.floor.state ? (describeWhen(l)?.label ?? "Open now") : "Not open yet"}</span>
          </a>
        )}
      </div>
    </div>
  );
}
