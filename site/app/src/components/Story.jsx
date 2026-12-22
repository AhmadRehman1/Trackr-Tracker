import { useLayoutEffect, useRef } from "react";
import { EASE, EMPH, MOVE, reducedMotion, Words } from "../lib/motion.jsx";
import { SOON_DAYS } from "../lib/constants.js";
import { displayTitle } from "../lib/dates.js";
import { isNew } from "../lib/listings.js";
import { londonDay } from "../lib/live.js";

// The front page's "how it works", told by the product itself as you scroll.
// The section pins in place and the scroll plays one continuous animation,
// forwards and backwards: new listings slide into the list, a tap marks one
// applied, that row turns into a card on your board and is moved on to
// Online test, then the board steps back as the morning email rises in.
//
// How: each moving part has a Web Animation whose keyframe offsets are
// points in the scroll (0 where the section pins, 1 where it lets go).
// On phones and tablets the browser drives them from the scroll itself
// (a ViewTimeline), on the compositor, so the picture stays locked to your
// finger through every flick, with no script running per frame. Elsewhere
// (and where the browser can't), script sets them every frame, easing the
// shown point towards the real one so a mouse wheel's steps don't show.
// Only transform and opacity move, each on its own layer. The picture is
// HTML drawn on a fixed 400 by 340 canvas, scaled to fit, so the moves can
// be written in pixels. It's decoration (aria-hidden): the steps' text says
// the same thing. With reduced motion it jumps between the four finished
// pictures instead.

const STEPS = [
  {
    title: "Everything in one list",
    text: "Spring weeks, internships and placements at hundreds of firms, from the big student job boards and over 200 firms’ own careers sites, checked through the day. New ones are marked.",
  },
  {
    title: "Mark what you apply to",
    text: "One tap moves a programme from To do to Applied. Add a note about which CV you used.",
  },
  {
    title: "Follow every stage",
    text: "Online test, interview, offer. Add the date and it goes in your calendar, with a reminder the evening before.",
  },
  {
    title: "Hear before anything closes",
    text: "A short email at 6am with what’s new and what’s closing soon. Nothing on a day with nothing for you.",
  },
];

// The picture's listings are real ones, open now with their real closing
// dates (storyPicks in lib/live.js), never made-up examples: four rows in
// the list, two more as cards already on the board. Each row has a part to
// play, by its id: r-new arrives at the top, r-tap is marked applied, r-soon
// is the one closing soonest (and leads the email).
const SLOTS = ["r-new", "r-tap", "r-soon", "r-last"];

/** "Closes today", "Closes tomorrow", "Closes in 3 days" or "Closes 4 Jan", and whether that's within SOON_DAYS. */
export function closesLabel(deadline, now = new Date()) {
  const days = Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${londonDay(now)}T00:00:00Z`)) / 86_400_000);
  const label = days <= 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : days <= SOON_DAYS ? `Closes in ${days} days` : `Closes ${SHORT.format(new Date(`${deadline}T12:00:00Z`))}`;
  return { label, urgent: days <= SOON_DAYS };
}
const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The rows for the picture from storyPicks' listings, or null with fewer than four. */
export function storyRows(picks, firstUpload, now = new Date()) {
  if (!picks || picks.length < 4) return null;
  const four = picks.slice(0, 4);
  const soon = four.reduce((a, b) => (b.deadline < a.deadline ? b : a));
  const rest = four.filter((l) => l !== soon);
  const fresh = rest.find((l) => isNew(l, firstUpload)) ?? rest[0];
  const [tap, last] = rest.filter((l) => l !== fresh);
  const row = (id, l) => ({ id, firm: l.company, title: displayTitle(l), isNew: isNew(l, firstUpload), ...closesLabel(l.deadline, now) });
  const byId = { "r-new": fresh, "r-tap": tap, "r-soon": soon, "r-last": last };
  return {
    rows: SLOTS.map((id) => row(id, byId[id])),
    board: picks.slice(4, 6).map((l) => ({ firm: l.company, title: displayTitle(l) })),
  };
}

const CANVAS_W = 400;
// Where each step comes to rest, for reduced motion: inside each step's
// pause, after its moves have finished.
const REST = [0.2, 0.43, 0.71, 1];

export default function Story({ picture }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    const el = root.current;
    const sticky = el?.querySelector(".story-sticky");
    const track = el?.querySelector(".story-track");
    const runway = el?.querySelector(".story-runway");
    const fit = el?.querySelector(".story-fit");
    if (!el || !sticky || !track || !runway || !fit || !el.animate) return;

    // The canvas fills its frame at any width.
    const canvas = fit.firstElementChild;
    const scale = () => canvas.style.setProperty("--s", String(fit.clientWidth / CANVAS_W));
    scale();
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(scale) : null;
    sizes?.observe(fit);
    const all = (sel) => [...el.querySelectorAll(`[data-t="${sel}"]`)];
    const still = reducedMotion();
    // Its moving parts get their own layers only while it's on or near the
    // screen (is-near in styles.css), not for the whole visit.
    const near = typeof IntersectionObserver === "function" ? new IntersectionObserver(([e]) => el.classList.toggle("is-near", e.isIntersecting), { rootMargin: "100% 0px" }) : null;
    near?.observe(el);

    // Touch screens: the browser plays it straight from the scroll. The
    // runway spans exactly the pinned stretch, so "contain" is 0 to 1.
    if (!still && scrollLinked()) {
      const anims = timeline(all, { timeline: new ViewTimeline({ subject: runway }), rangeStart: "contain 0%", rangeEnd: "contain 100%" });
      return () => {
        sizes?.disconnect();
        near?.disconnect();
        for (const a of anims) a.cancel();
      };
    }

    const anims = timeline(all);
    let target = 0;
    let shown = 0;
    let frame = 0;
    let last = 0;
    // Where pinning starts (in page terms) and how far it lasts: read when
    // anything changes size, never while scrolling, so a scroll never makes
    // the browser lay the page out again.
    let start = 0;
    let span = 0;
    const layout = () => {
      const pinTop = parseFloat(getComputedStyle(sticky).top) || 0;
      const box = track.getBoundingClientRect();
      start = box.top + scrollY - pinTop;
      span = box.height - sticky.offsetHeight;
    };
    const show = (p) => {
      for (const a of anims) a.currentTime = p * 1000;
    };
    const measure = () => {
      target = span > 0 ? Math.min(1, Math.max(0, (scrollY - start) / span)) : 0;
    };
    const rest = (p) => REST[Math.min(3, Math.floor(p * 4))];
    const tick = (t) => {
      const dt = Math.min(64, last ? t - last : 16);
      last = t;
      // A wheel or trackpad: a soft 110ms catch-up. A big jump (Page Down, a
      // link, dragging the scroll bar): 50ms, so it doesn't trail the page.
      const lag = Math.abs(target - shown) > 0.25 ? 50 : 110;
      shown += (target - shown) * (1 - Math.exp(-dt / lag));
      if (Math.abs(target - shown) < 0.0004) shown = target;
      show(shown);
      if (shown === target) {
        frame = 0;
        last = 0;
      } else frame = requestAnimationFrame(tick);
    };
    const update = () => {
      measure();
      if (still) return show(rest(target));
      if (!frame) frame = requestAnimationFrame(tick);
    };
    layout();
    measure();
    shown = still ? rest(target) : target;
    show(shown);
    // Listings arriving above the story move it down the page.
    const relayout = () => {
      layout();
      update();
    };
    const page = typeof ResizeObserver === "function" ? new ResizeObserver(relayout) : null;
    page?.observe(document.body);
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", relayout);
    return () => {
      removeEventListener("scroll", update);
      removeEventListener("resize", relayout);
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      near?.disconnect();
      page?.disconnect();
      for (const a of anims) a.cancel();
    };
  }, [!!picture]);

  if (!picture) return null;
  return (
    <section className="story" aria-labelledby="story-title" ref={root}>
      <div className="story-head">
        <p className="kicker">How it works</p>
        <h2 className="section-title words-scroll" id="story-title">
          <Words text="From first look to offer, in one place." />
        </h2>
      </div>
      <div className="story-track">
        <span className="story-runway" aria-hidden="true" />
        <div className="story-sticky">
          <div className="story-copy">
            <ol className="story-rail" aria-hidden="true">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="story-n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="rail-bar">
                    <span className="rail-fill" data-t="rail" />
                  </span>
                </li>
              ))}
            </ol>
            <ol className="story-steps">
              {STEPS.map((s) => (
                <li key={s.title} className="story-step" data-t="step">
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="story-frame" aria-hidden="true">
            <div className="story-fit">
              <Canvas rows={picture.rows} board={picture.board} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The picture: the list, the board and the email, drawn like the app. */
function Canvas({ rows, board }) {
  const tap = rows.find((r) => r.id === "r-tap");
  const soon = rows.find((r) => r.id === "r-soon");
  const others = rows.filter((r) => r !== soon && r !== tap).slice(0, 2);
  return (
    <div className="st-canvas">
      <p className="st-label" data-t="list-label">
        Opportunities
      </p>
      {rows.map((r, i) => (
        <div key={r.id} className="st-row" data-t={r.id} style={{ top: `${44 + i * 62}px` }}>
          {r.id === "r-tap" && <span className="st-tint" data-t="tint" />}
          <span className="st-text">
            <strong>
              {r.firm}
              {r.isNew && (
                <span className="st-new" data-t="new">
                  New
                </span>
              )}
            </strong>
            <span>{r.title}</span>
          </span>
          <span className={`st-when${r.urgent ? " urgent" : ""}`}>{r.label}</span>
          <span className="st-pill" data-t={r.id === "r-tap" ? "pill" : undefined}>
            <span data-t={r.id === "r-tap" ? "todo" : undefined}>To do</span>
            {r.id === "r-tap" && (
              <span className="st-applied" data-t="applied">
                Applied
              </span>
            )}
          </span>
        </div>
      ))}
      <span className="st-ripple" data-t="ripple" />
      <span className="st-cursor" data-t="cursor" />

      <div className="st-board" data-t="board">
        <p className="st-label" data-t="board-label">
          My applications
        </p>
        {["Applied", "Online test", "Interview"].map((name, i) => (
          <div key={name} className="st-col" data-t="col" style={{ left: `${20 + i * 125}px` }}>
            <span className="st-col-name">{name}</span>
            {i === 0 && board[0] && (
              <span className="st-card is-faint">
                <strong>{board[0].firm}</strong>
                <span>{board[0].title}</span>
              </span>
            )}
            {i === 2 && board[1] && (
              <span className="st-card is-faint">
                <strong>{board[1].firm}</strong>
                <span>{board[1].title}</span>
              </span>
            )}
          </div>
        ))}
        <div className="st-card st-moving" data-t="card">
          <strong>{tap.firm}</strong>
          <span>{tap.title}</span>
          <span className="st-due" data-t="due">
            Test tomorrow
          </span>
        </div>
      </div>

      <p className="st-label" data-t="mail-label">
        6:00 · Inbox
      </p>
      <div className="st-mail" data-t="mail">
        <p className="st-from">Ahmad’s Trackr</p>
        <p className="st-subject">
          {soon.firm} {soon.label.replace(/^Closes/, "closes")}
        </p>
        <div className={`st-mail-row${soon.urgent ? " urgent" : ""}`} data-t="mail-row">
          <strong>{soon.label}</strong>
          <span>
            {soon.firm} · {soon.title}
          </span>
        </div>
        {others.map((r) => (
          <div key={r.id} className="st-mail-row" data-t="mail-row">
            <strong>{r.isNew ? "New" : r.label}</strong>
            <span>
              {r.firm} · {r.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Phones and tablets whose browser can drive animations from the scroll itself. */
function scrollLinked() {
  return typeof ViewTimeline === "function" && "rangeStart" in Animation.prototype && matchMedia("(pointer: coarse)").matches;
}

/**
 * An animation of one property of `el`, its keyframes at points in the
 * scroll: stops are [point, value, easing to the next stop]. With `drive`
 * (a scroll timeline and its range) the browser plays it from the scroll;
 * without, it's paused for script to set.
 */
function scrub(el, prop, stops, ease = EASE, drive = null) {
  const frames = stops.map(([offset, value, easing]) => ({ offset, [prop]: value, easing: easing ?? ease }));
  if (frames[0].offset > 0) frames.unshift({ ...frames[0], offset: 0 });
  if (frames.at(-1).offset < 1) frames.push({ ...frames.at(-1), offset: 1 });
  if (drive) return el.animate(frames, { ...drive, duration: "auto", fill: "both" });
  const anim = el.animate(frames, { duration: 1000, fill: "both" });
  anim.pause();
  return anim;
}

const y = (px) => `translateY(${px}px)`;
const at = (x, yy, s = 1) => `translate(${x}px, ${yy}px) scale(${s})`;

/**
 * Every moving part's keyframes, by scroll point. Steps change at 0.25,
 * 0.5 and 0.75; each step's moves finish in about the first two thirds of
 * its quarter and the rest is a pause, so the picture settles before the
 * next step starts.
 */
function timeline(all, drive = null) {
  const anims = [];
  const add = (sel, prop, stops, ease) => {
    all(sel).forEach((el, i) => anims.push(scrub(el, prop, typeof stops === "function" ? stops(i) : stops, ease, drive)));
  };

  // The text: each step slides up into place as the last one slides away.
  const B = [0, 0.25, 0.5, 0.75, 1];
  add("step", "opacity", (i) => [...(i ? [[B[i] - 0.005, 0], [B[i] + 0.03, 1]] : [[0, 1]]), ...(i < 3 ? [[B[i + 1] - 0.025, 1, "ease-in"], [B[i + 1] + 0.005, 0]] : [])]);
  add("step", "transform", (i) => [...(i ? [[B[i] - 0.005, y(18)], [B[i] + 0.03, y(0)]] : [[0, y(0)]]), ...(i < 3 ? [[B[i + 1] - 0.025, y(0), "ease-in"], [B[i + 1] + 0.005, y(-18)]] : [])]);
  add("rail", "transform", (i) => [[B[i], "scaleX(0)"], [B[i + 1], "scaleX(1)"]], "linear");

  // 1. A new listing arrives at the top and the others make room.
  add("r-new", "opacity", [[0.03, 0], [0.11, 1], [0.5, 1], [0.535, 0]]);
  add("r-new", "transform", [[0.03, `${y(-14)} scale(0.98)`], [0.12, `${y(0)} scale(1)`], [0.5, `${y(0)} scale(1)`], [0.54, `${y(12)} scale(1)`]]);
  add("new", "opacity", [[0.11, 0], [0.15, 1]]);
  add("new", "transform", [[0.11, "scale(0.6)"], [0.16, "scale(1)"]]);
  add("r-soon", "transform", [[0.03, y(-62)], [0.12, y(0)], [0.506, y(0)], [0.546, y(12)]]);
  add("r-soon", "opacity", [[0.506, 1], [0.541, 0]]);
  add("r-last", "transform", [[0.03, y(-62)], [0.12, y(0)], [0.512, y(0)], [0.552, y(12)]]);
  add("r-last", "opacity", [[0.512, 1], [0.547, 0]]);

  // 2. A tap marks the second listing applied.
  add("cursor", "opacity", [[0.27, 0], [0.31, 1], [0.44, 1], [0.48, 0]]);
  add("cursor", "transform", [[0.27, at(70, 110), MOVE], [0.36, at(0, 0)], [0.372, at(0, 0, 0.8)], [0.395, at(0, 0)], [0.44, at(0, 0)], [0.48, at(16, 24)]]);
  add("ripple", "opacity", [[0.366, 0], [0.372, 0.5], [0.42, 0]]);
  add("ripple", "transform", [[0.366, "scale(0.5)"], [0.42, "scale(2)"]]);
  add("pill", "transform", [[0.36, "scale(1)"], [0.372, "scale(0.92)"], [0.4, "scale(1)"]]);
  add("todo", "opacity", [[0.372, 1], [0.392, 0]]);
  add("applied", "opacity", [[0.372, 0], [0.392, 1]]);
  add("tint", "opacity", [[0.372, 0], [0.41, 1]]);

  // 3. The list gives way to the board: the row shrinks into a card in
  //    Applied, then the card is picked up and moved on to Online test.
  add("list-label", "opacity", [[0.5, 1], [0.54, 0]]);
  add("r-tap", "transform", [[0.03, at(0, -62)], [0.12, at(0, 0)], [0.5, at(0, 0), EMPH], [0.58, at(-125, 41, 0.35)]]);
  add("r-tap", "opacity", [[0.525, 1], [0.56, 0]]);
  add("board-label", "opacity", [[0.525, 0], [0.56, 1]]);
  add("board-label", "transform", [[0.525, y(6)], [0.56, y(0)]]);
  add("col", "opacity", (i) => [[0.53 + 0.012 * i, 0], [0.565 + 0.012 * i, 1]]);
  add("col", "transform", (i) => [[0.53 + 0.012 * i, y(14)], [0.565 + 0.012 * i, y(0)]]);
  add("card", "opacity", [[0.525, 0], [0.56, 1]]);
  add("card", "transform", [[0.5, at(125, -41, 1.25), EMPH], [0.58, at(0, 0)], [0.595, at(0, 0), EMPH], [0.645, at(125, -60)]]);
  add("due", "opacity", [[0.635, 0], [0.66, 1]]);
  add("due", "transform", [[0.635, y(4)], [0.66, y(0)]]);

  // 4. The board steps back and the morning email rises in.
  add("board", "transform", [[0.75, `${y(0)} scale(1)`], [0.82, `${y(-18)} scale(0.94)`]]);
  add("board", "opacity", [[0.755, 1], [0.805, 0]]);
  add("mail-label", "opacity", [[0.775, 0], [0.81, 1]]);
  add("mail", "transform", [[0.755, `${y(80)} scale(0.97)`, EMPH], [0.84, `${y(0)} scale(1)`]]);
  add("mail", "opacity", [[0.755, 0], [0.8, 1]]);
  add("mail-row", "opacity", (i) => [[0.82 + 0.025 * i, 0], [0.85 + 0.025 * i, 1]]);
  add("mail-row", "transform", (i) => [[0.82 + 0.025 * i, y(8)], [0.85 + 0.025 * i, y(0)]]);
  return anims;
}
