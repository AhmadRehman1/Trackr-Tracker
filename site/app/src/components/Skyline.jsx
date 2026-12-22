import { useEffect, useRef, useState } from "react";
import { daysUntil, describeWhen, displayTitle, isOpenNow } from "../lib/dates.js";
import { firmPath } from "../lib/firms.js";
import { campusOf, closeExpired } from "../lib/listings.js";
import { reducedMotion } from "../lib/motion.jsx";

/** How a listing is lit, everywhere on the site: 2 in its last week, 1 taking applications, 0 not open (yet). */
export const lightOf = (l) => (!isOpenNow(l) ? 0 : l.deadline && daysUntil(l.deadline) <= 7 ? 2 : 1);

/** Today's list as firms, each with its programmes as floors: the lit ones at the bottom. */
export function firmsOf(listings) {
  const firms = new Map();
  for (const l of closeExpired(listings)) {
    if (!l.active || campusOf(l)) continue;
    if (!firms.has(l.company)) firms.set(l.company, []);
    firms.get(l.company).push({ l, state: lightOf(l) });
  }
  return [...firms].map(([name, floors]) => ({ name, floors: floors.sort((a, b) => b.state - a.state) }));
}

const LIGHT = ["var(--dim)", "var(--lit)", "var(--hot)"];

/** A firm as a tiny tower: a floor for each programme (up to eight), lit as in the skyline. */
export function Floors({ states }) {
  const s = [...states].sort((a, b) => b - a).slice(0, 8);
  const stops = s.map((v, i) => `${LIGHT[v]} ${i * 4}px ${i * 4 + 3}px, transparent ${i * 4 + 3}px ${i * 4 + 4}px`);
  return <span className="floors" aria-hidden="true" style={{ height: `${s.length * 4 - 1}px`, backgroundImage: `linear-gradient(to top, ${stops.join(", ")})` }} />;
}

/**
 * The hero's picture: today's list as the City before dawn (public/skyline.js
 * draws it, loaded once the page is up). Pointing at a tower names the firm
 * and the programme on that floor. The list itself says the same in words,
 * so it's hidden from screen readers; without WebGL the still picture shows.
 */
export default function Skyline({ listings }) {
  const box = useRef(null);
  const link = useRef(null);
  const [at, setAt] = useState(null);
  const [firms] = useState(() => firmsOf(listings));

  useEffect(() => {
    const hero = box.current.parentElement;
    const canvas = box.current.querySelector("canvas");
    const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
    let city = null;
    let gone = false;
    const frame = () => {
      const wide = innerWidth >= 960;
      const river = hero.querySelector(".hero-river").offsetTop;
      const copy = hero.querySelector(".hero-copy");
      return {
        shore: river,
        top: wide ? 150 : copy.offsetTop + copy.offsetHeight + 28,
        core: wide ? 0.71 : 0.56,
        quiet: wide ? 1 : 0,
        dawn: Math.min(1, scrollY / hero.offsetHeight),
      };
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
    // A path the build leaves alone: it's a file of its own, not part of the app's script.
    const file = "/skyline.js";
    import(/* @vite-ignore */ file)
      .then(({ skyline }) => {
        if (gone) return;
        city = skyline(canvas, firms, { frame, onPick: setAt, onReady: () => canvas.classList.add("is-on"), still: reducedMotion() });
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
      city?.stop();
    };
  }, []);

  const l = at?.floor.l;
  return (
    <div className="hero-sky" ref={box} aria-hidden="true">
      <canvas />
      {l && (
        <a ref={link} tabIndex={-1} className={`sky-tip${at.x > innerWidth - 300 ? " is-left" : ""}`} href={firmPath(l.company) ?? `/opportunities?q=${encodeURIComponent(l.company)}`} style={{ left: `${at.x}px`, top: `${at.y}px` }}>
          <strong>{l.company}</strong>
          <span>{displayTitle(l)}</span>
          <span className={`sky-when is-${at.floor.state}`}>{at.floor.state ? (describeWhen(l)?.label ?? "Open now") : "Not open yet"}</span>
        </a>
      )}
    </div>
  );
}
