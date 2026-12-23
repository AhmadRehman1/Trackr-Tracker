import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TYPES } from "../lib/constants.js";
import { nextDateOf, formatDate } from "../lib/dates.js";
import { marksOf } from "../lib/listings.js";
import { lightOf } from "./Skyline.jsx";

// Finding your place in a list of hundreds of firms. On phones, once the
// search and filters have scrolled away, a slim bar under the header keeps
// them: search, the type you're on, where you are (press it to jump), and
// the filters. From 1200px, "where you are" is a rail beside the list: a
// row for each week of closing dates, then what has no date, then each month
// of openings, with a floor for each firm. Both follow the scroll by asking
// the browser which firm is under the header; nothing is measured on scroll,
// and only the bar and the rail are drawn again, never the list.

const BAR = 48; // styles.css .list-bar

export const isWide = () => matchMedia("(min-width: 1024px)").matches;
const headerHeight = () => document.querySelector(".top")?.offsetHeight ?? 72;
/** Where the list starts to show, under the header and (on phones) the bar. */
export const listLine = () => headerHeight() + (isWide() ? 0 : BAR);

/**
 * Wraps the list: the bar comes before it and the rail after it, in the
 * order you'd tab through them. `at` is told the firm you're on (its place
 * in `firms`), for coming back to it.
 */
export default function Finder({ list, firms, drawn, sort, view, type, counts, total, narrowing, updateView, filterCount, panel, setPanel, onJump, at, children }) {
  const [place, setPlace] = useState(0);
  const [on, setOn] = useState(false);
  const [searching, setSearching] = useState(false);
  const bar = useRef(null);
  const rail = useRef(null);
  const input = useRef(null);
  // A search puts its best match first, so its dates aren't in order; a few firms need no contents.
  const long = !view.q.trim() && firms?.length > 8;
  const { marks, of } = useMemo(() => (long ? marksOf(firms, sort, lightOf) : { marks: [], of: [] }), [long, firms, sort]);

  // Which firm is just under the header (and its section's heading).
  useEffect(() => {
    if (typeof IntersectionObserver !== "function" || !list.current) return;
    let io;
    const watch = () => {
      io?.disconnect();
      const y = listLine() + 60;
      // Each row's firm; a section's heading counts as the firm after it.
      const rows = new Map();
      let n = 0;
      for (const li of list.current.children) rows.set(li, li.matches(".firm-group") ? n++ : n);
      const under = new Set();
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) under[e.isIntersecting ? "add" : "delete"](e.target);
          if (under.size) setPlace((at.current = Math.min(n - 1, ...[...under].map((li) => rows.get(li)))));
        },
        { rootMargin: `-${y}px 0px -${Math.max(0, innerHeight - y - 1)}px` },
      );
      // Not on a sticky heading's own account: it's always under the header.
      for (const li of rows.keys()) if (getComputedStyle(li).position !== "sticky") io.observe(li);
    };
    watch();
    addEventListener("resize", watch);
    return () => {
      removeEventListener("resize", watch);
      io?.disconnect();
    };
  }, [firms, drawn]);

  // The bar is there once the types above the list have gone under the header, until the list ends.
  // Starting the list from its top (a new filter or type) can leave the types' foot exactly at the
  // header's: a fraction of a pixel under it in Safari, so the bar hid. Their last 16px count as
  // gone, which the bar covers anyway.
  const look = useRef(() => {});
  look.current = () => {
    const header = headerHeight();
    const types = document.getElementById("type-chips");
    if (!types || !list.current) return; // the list is on its way out (another tab, a tracker just deleted)
    setOn(types.getBoundingClientRect().bottom <= header + 16 && list.current.getBoundingClientRect().bottom > header);
  };
  useEffect(() => {
    let due = 0;
    const later = () => (due ||= requestAnimationFrame(() => ((due = 0), look.current())));
    addEventListener("scroll", later, { passive: true });
    addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(due);
      removeEventListener("scroll", later);
      removeEventListener("resize", later);
    };
  }, []);
  // And when the list itself changes, which can move it without a scroll.
  useEffect(() => look.current(), [firms, drawn]);

  // A new search, filter or type starts from the top of the list.
  useEffect(() => {
    setPlace((at.current = 0));
  }, [narrowing]);

  // A panel opened from the bar (Filters, or the rail): closed by Esc, or a tap or focus anywhere else.
  // Listening before it's on the screen, or an Esc straight after opening it is missed.
  useLayoutEffect(() => {
    if (!panel) return;
    const el = panel === "filters" ? document.getElementById("filter-body") : rail.current;
    el.querySelector("button, input, select")?.focus({ preventScroll: true });
    const outside = (e) => !el.contains(e.target) && !bar.current.contains(e.target) && setPanel(null);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setPanel(null);
      document.getElementById(`bar-${panel}`)?.focus({ preventScroll: true });
    };
    addEventListener("pointerdown", outside);
    addEventListener("focusin", outside);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("focusin", outside);
      removeEventListener("keydown", onKey);
    };
  }, [panel, setPanel]);

  const mark = of[Math.min(place, of.length - 1)];
  // The rail scrolls itself, if it's taller than the screen, to keep your place in sight.
  useEffect(() => {
    const row = rail.current?.querySelector("[aria-current]");
    const box = rail.current;
    if (!row || box.scrollHeight <= box.clientHeight) return;
    const top = row.offsetTop - box.clientHeight / 2;
    box.scrollTop = top;
  }, [mark?.id, panel]);

  const first = firms?.[place]?.rows[0].item;
  const closes = first?.active && mark?.section === "Taking applications" && nextDateOf(first);
  const shown = on || !!panel || searching;
  const searchOpen = searching || !!view.q;
  const closeSearch = () => {
    updateView({ q: "" });
    input.current.blur();
  };
  const most = Math.max(...marks.map((m) => m.n));
  let section;
  return (
    <>
      <div className={`list-bar${shown ? " is-on" : ""}${searchOpen ? " is-searching" : ""}`} ref={bar} role="group" aria-label="Search, type and filters">
        {/* Always there, unseen until it has the focus or a search: focused by the tap itself, or phones don't bring up the keyboard. */}
        <div className="bar-search" aria-hidden={!searchOpen}>
          <input
            ref={input}
            type="search"
            aria-label="Search the list"
            placeholder="Firm or programme"
            autoComplete="off"
            enterKeyHint="search"
            tabIndex={searchOpen ? 0 : -1}
            value={view.q}
            onChange={(e) => updateView({ q: e.target.value })}
            onFocus={() => setSearching(true)}
            onBlur={() => setSearching(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") closeSearch();
            }}
          />
          {searchOpen && (
            <button type="button" className="bar-clear" onMouseDown={(e) => e.preventDefault()} onClick={closeSearch}>
              {view.q ? "Clear" : "Close"}
              <span className="visually-hidden"> search</span>
            </button>
          )}
        </div>
        {!searchOpen && (
          <>
            <button type="button" className="bar-find" id="bar-search" onClick={() => (setPanel(null), input.current.focus({ preventScroll: true }))}>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.75" />
                <path d="m13 13 4.25 4.25" />
              </svg>
              <span className="visually-hidden">Search</span>
            </button>
            <label className="bar-type bar-pick">
              <span aria-hidden="true">
                <b>{TYPES.find((t) => t.id === type)?.label}</b>
                <small>{total} listed</small>
              </span>
              <select aria-label="Type" value={type} onChange={(e) => updateView({ type: e.target.value })}>
                {TYPES.filter((t) => t.tab !== false && (t.id === type || t.id === "all" || counts?.[t.id] > 0)).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({counts?.[t.id].toLocaleString("en-GB")})
                  </option>
                ))}
              </select>
            </label>
            {mark ? (
              <button type="button" className="bar-place bar-pick" id="bar-places" aria-expanded={panel === "places"} aria-controls="list-rail" onClick={() => setPanel(panel === "places" ? null : "places")}>
                <span>
                  <b>
                    {closes && <span className="bar-word">Closes </span>}
                    {closes ? formatDate(closes).replace(/ \d{4}$/, "") : mark.label}
                  </b>
                  <small>{mark.section ?? `${mark.n} firms`}</small>
                  <span className="visually-hidden">. Jump to another part of the list</span>
                </span>
              </button>
            ) : null}
          </>
        )}
        <button type="button" className="bar-filters" id="bar-filters" aria-expanded={panel === "filters"} aria-controls="filter-body" onClick={() => setPanel(panel === "filters" ? null : "filters")}>
          Filters{filterCount > 0 && <span className="bar-count"> {filterCount}</span>}
        </button>
      </div>
      {children}
      <nav className={`list-rail${panel === "places" ? " is-open" : ""}`} id="list-rail" ref={rail} aria-label="Jump to a part of the list">
        {marks.length > 1 && (
          <>
            {marks.flatMap((m) => {
              const head = m.section !== section && m.section;
              section = m.section;
              const [dim, lit] = m.lights.map((n) => (n / m.n) * 100);
              return [
                head && (
                  <p key={head} className="side-label">
                    {head}
                  </p>
                ),
                <button key={m.id} type="button" className={`mark${m.section ? "" : " is-alone"}`} aria-current={m === mark ? "true" : undefined} onClick={() => (setPlace((at.current = m.at)), onJump(m.at))}>
                  <span className="mark-label">{m.label}</span>
                  <span className="mark-n">
                    {m.n}
                    <span className="visually-hidden"> {m.n === 1 ? "firm" : "firms"}</span>
                  </span>
                  <span
                    className="mark-bar"
                    aria-hidden="true"
                    style={{ width: `${(m.n / most) * 100}%`, backgroundImage: `linear-gradient(to left, var(--dim) ${dim}%, var(--lit) ${dim}% ${dim + lit}%, var(--hot) ${dim + lit}%)` }}
                  />
                </button>,
              ];
            })}
            <button type="button" className="link-button to-top" onClick={() => (setPanel(null), scrollTo(0, 0))}>
              Back to top
            </button>
          </>
        )}
      </nav>
    </>
  );
}
