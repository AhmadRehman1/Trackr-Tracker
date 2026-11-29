import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";

// The site's motion: noticeable but calm, never bouncy (see
// .claude/skills/trackr-design). Things rise into place one after another,
// cards glide when the list changes, panels open smoothly.
//
// Entrances are CSS animations (the `a-*` classes in styles.css; `--i`
// staggers a list). The few things CSS can't do on its own live here:
// panels that open from their own height, cards gliding to a new place,
// reveals on scroll and the counting numbers. They use the browser's own
// animation API, so nothing is injected that the site's
// Content-Security-Policy would block. Movement is switched off for people
// who ask for reduced motion, here and in the CSS.

// The site's only three curves (the same as --ease-out, --ease-emph and
// --ease-move in styles.css). Ease-out for things arriving, leaving or
// settling; emphasis (a quick start, a long soft landing) for the bigger
// moves in the front page's story; ease-in-out for things that move from
// one place on screen to another (a card gliding, the tab underline).
export const EASE = "cubic-bezier(0.25, 1, 0.5, 1)";
export const EMPH = "cubic-bezier(0.32, 0.72, 0, 1)";
export const MOVE = "cubic-bezier(0.65, 0, 0.35, 1)";
const FAST = 200;
// A panel opening (How to apply, Details, Settings); closing is 20% shorter.
const OPEN = 300;
const CLOSE = 240;
// Cards gliding to their new place in a list: soft, no overshoot.
const GLIDE = 450;

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `--i` for a staggered entrance (capped, so a long list doesn't wait). */
export const stagger = (i, max = 12) => ({ "--i": Math.min(i, max) });

/**
 * A panel that opens downwards from its own height and closes the same way.
 * Stays in the tree while `show` is false only for as long as it takes to
 * close. Open on the first render, it just appears.
 */
export function Reveal({ show = true, as: Tag = "div", children, ...rest }) {
  const [mounted, setMounted] = useState(show);
  const ref = useRef(null);
  const wasShown = useRef(show);
  // What it held while open, so it doesn't empty before it has closed.
  const kept = useRef(children);
  if (show) kept.current = children;
  if (show && !mounted) setMounted(true);

  useLayoutEffect(() => {
    const el = ref.current;
    const changed = wasShown.current !== show;
    wasShown.current = show;
    if (!el || !changed) return;
    if (reducedMotion() || !el.animate) {
      if (!show) setMounted(false);
      return;
    }
    const height = `${el.offsetHeight}px`;
    el.style.overflow = "hidden";
    const anim = show
      ? el.animate([{ height: 0, opacity: 0 }, { height, opacity: 1 }], { duration: OPEN, easing: EASE })
      : el.animate([{ height, opacity: 1 }, { height: 0, opacity: 0 }], { duration: CLOSE, easing: EASE, fill: "forwards" });
    // As it opens, what's inside settles in one piece after another (30ms apart).
    if (show) {
      [...el.children].slice(0, 8).forEach((child, i) =>
        child.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: FAST, delay: 80 + i * 30, easing: EASE, fill: "backwards" }),
      );
    }
    anim.onfinish = () => {
      if (show) el.style.overflow = "";
      else setMounted(false);
    };
    return () => anim.cancel();
  }, [show, mounted]);

  if (!mounted) return null;
  return (
    <Tag ref={ref} {...rest}>
      {show ? children : kept.current}
    </Tag>
  );
}

/**
 * Adds `in` to the element's classes the first time it scrolls into view
 * (the `a-view` classes in styles.css do the rest).
 */
export function InView({ as: Tag = "div", className = "", margin = "-60px", children, ...rest }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver !== "function") return setSeen(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setSeen(true);
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen, margin]);
  return (
    <Tag ref={ref} className={`${className}${seen ? " in" : ""}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Everything marked `data-flip` inside `ref` glides to its new place when a
 * render moves it (a card leaving the list, a filter, a stage change).
 * Things that are new just arrive with their own entrance.
 */
export function useGlide(ref) {
  const before = useRef(new Map());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const still = !root.animate || reducedMotion();
    const now = new Map();
    const moves = [];
    for (const el of root.querySelectorAll("[data-flip]")) {
      const box = el.getBoundingClientRect();
      const at = { x: box.left + scrollX, y: box.top + scrollY };
      now.set(el.dataset.flip, at);
      const was = before.current.get(el.dataset.flip);
      if (!was || still) continue;
      const dx = was.x - at.x;
      const dy = was.y - at.y;
      // Not moved, or from so far away it would only streak across the screen.
      if (Math.abs(dx) + Math.abs(dy) < 2 || Math.abs(dy) > innerHeight * 1.5) continue;
      // Only what can be seen, before or after.
      if (box.bottom < 0 && box.bottom + dy < 0) continue;
      if (box.top > innerHeight && box.top + dy > innerHeight) continue;
      moves.push([el, dx, dy]);
    }
    before.current = now;
    for (const [el, dx, dy] of moves) {
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: GLIDE, easing: MOVE });
    }
  });
}

/**
 * `items` with anything that has just left kept in its old place for a
 * moment, marked `leaving`, so it can fade out instead of vanishing. A big
 * change (a filter emptying the list) isn't held back.
 */
export function useLinger(items, keyOf, ms = 200) {
  const last = useRef([]);
  const leaving = useRef(new Map());
  const [, redraw] = useState(0);
  useEffect(() => () => leaving.current.forEach((l) => clearTimeout(l.timer)), []);
  if (!items) return items;
  const keys = new Set(items.map(keyOf));
  for (const key of keys) {
    clearTimeout(leaving.current.get(key)?.timer);
    leaving.current.delete(key);
  }
  if (last.current !== items && !reducedMotion()) {
    const gone = last.current.map((item, index) => ({ item, index })).filter(({ item }) => !keys.has(keyOf(item)) && !leaving.current.has(keyOf(item)));
    if (gone.length <= 6) {
      for (const g of gone) {
        const key = keyOf(g.item);
        g.timer = setTimeout(() => {
          leaving.current.delete(key);
          redraw((n) => n + 1);
        }, ms);
        leaving.current.set(key, g);
      }
    }
  }
  last.current = items;
  if (!leaving.current.size) return items;
  const out = items.map((item) => ({ item, leaving: false }));
  for (const g of [...leaving.current.values()].sort((x, y) => x.index - y.index)) out.splice(Math.min(g.index, out.length), 0, { item: g.item, leaving: true });
  return out;
}

/**
 * Keeps something on screen while it plays its exit, then removes it:
 * `children(exiting)` is drawn while `show` is true and for `ms` after,
 * with exiting true (styles.css plays the exit, e.g. `.is-exiting`).
 */
export function Presence({ show, ms = 160, children }) {
  const [present, setPresent] = useState(show);
  const [exiting, setExiting] = useState(false);
  useEffect(() => {
    if (show) {
      setPresent(true);
      setExiting(false);
      return;
    }
    if (!present) return;
    if (reducedMotion()) {
      setPresent(false);
      return;
    }
    setExiting(true);
    const timer = setTimeout(() => {
      setPresent(false);
      setExiting(false);
    }, ms);
    return () => clearTimeout(timer);
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  return present || show ? children(!show && exiting) : null;
}

/** A number that counts up from zero the first time it's on screen. */
export function CountUp({ to }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || typeof IntersectionObserver !== "function") return;
    let frame = 0;
    let wait = 0;
    el.textContent = "0";
    // Once it's well in view (not a sliver at the foot of the screen), and
    // not before the page's own entrance has played, so it's seen: the
    // figure rises into place (styles.css: .is-counting) as it counts.
    const loaded = performance.now();
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        wait = setTimeout(() => {
          el.classList.add("is-counting");
          const start = performance.now();
          const tick = (t) => {
            const p = Math.min((t - start) / 1600, 1);
            el.textContent = String(Math.round(to * (1 - (1 - p) ** 4)));
            if (p < 1) frame = requestAnimationFrame(tick);
          };
          frame = requestAnimationFrame(tick);
        }, Math.max(0, 900 - (performance.now() - loaded)));
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(wait);
      cancelAnimationFrame(frame);
      el.textContent = String(to);
    };
  }, [to]);
  return <span ref={ref}>{to}</span>;
}

/** A brief accent outline around `el`, so you see which card changed. */
export function flash(el) {
  if (!el?.animate) return;
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  el.animate([{ borderColor: accent, boxShadow: `0 0 0 2px ${accent}` }, { borderColor: accent, boxShadow: "0 0 0 0 transparent" }], { duration: 900, easing: "ease-out" });
}

/**
 * A headline split into words, each in its own clipped box, so styles.css
 * can raise them into view from behind a clean edge one after another:
 * `words-in` plays it on load, `words-scroll` plays it with the scroll.
 * Only position moves (never opacity), so the text's contrast never dips,
 * and the words and spaces read as one heading.
 */
export function Words({ text, start = 0 }) {
  const words = text.split(" ");
  return words.map((w, i) => (
    <Fragment key={i}>
      <span className="w">
        <span style={{ "--wi": start + i }}>{w}</span>
      </span>
      {i < words.length - 1 ? " " : null}
    </Fragment>
  ));
}
