import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { reducedMotion } from "../lib/motion.jsx";
import Suggest from "./Suggest.jsx";

// "Find programmes for you": a button under the list's search (Launcher,
// below) opens a panel. It's a native <dialog>: on wide screens a non-modal
// panel down the right-hand side (show()), so the list stays usable beside
// it; on phones a modal sheet from the bottom (showModal()), with the page
// behind it dimmed, still and out of reach. The panel slides in from the
// right edge and back out; the sheet slides up and back down. The panel
// stays in the page when closed (App.jsx keeps it), so a question, its
// answer, or one still on its way are kept, whichever tab is showing. While
// an answer is on its way with the panel closed, the button says so with a
// rail filling along its foot, then says how many picks are ready (one
// pulse, no loop). /opportunities#find opens it (the site menu links there).

// Below this width it's a sheet over the whole page.
const PHONE = "(max-width: 767px)";
const isPhone = () => typeof matchMedia === "function" && matchMedia(PHONE).matches;
// The exit (styles.css: assistant-shut / assistant-sink).
const CLOSE_MS = 240;

export default function Assistant() {
  const { data, assistant, setAssistant, assistantApi, findOnLoad } = useApp();
  const { open, closing } = assistant;
  const setOpen = (v) => setAssistant((a) => ({ ...a, open: v }));
  const setClosing = (v) => setAssistant((a) => ({ ...a, closing: v }));
  // The bar under the title gets its hairline once the panel's content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  const dialog = useRef(null);
  const openRef = useRef(false);
  openRef.current = open && !closing;
  // Focus goes back to the button once it's shown again (after the close has re-rendered it).
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    document.getElementById("assistant-launcher")?.focus();
  }, [open]);

  const onStatus = useCallback(
    (s) =>
      setAssistant((a) => ({
        ...a,
        busy: s.busy ?? a.busy,
        count: s.count !== undefined ? s.count : a.count,
        // An answer that came while the panel was closed: the button offers it.
        ready: a.ready || (s.count !== undefined && s.count !== null && !openRef.current),
      })),
    [setAssistant],
  );

  // The close in progress, so pressing the button again during it keeps the panel open.
  const closeTimer = useRef(null);

  const show = () => {
    const d = dialog.current;
    if (!d) return;
    if (d.open) {
      if (!closeTimer.current) return;
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
      d.classList.remove("is-closing");
      refocus.current = false;
      setClosing(false);
      return;
    }
    const sheet = isPhone();
    d.classList.toggle("is-sheet", sheet);
    if (sheet) {
      d.showModal();
      document.documentElement.classList.add("assistant-locked");
    } else {
      d.show();
    }
    setAssistant((a) => ({ ...a, open: true, ready: false }));
    // Focus goes in: to the answer's heading if there is one, else the question box
    // (on phones once the sheet has risen, so the keyboard doesn't fight it).
    const into = () => (document.getElementById("suggest-found") ?? document.getElementById("suggest-ask"))?.focus({ preventScroll: true });
    if (sheet && !reducedMotion()) setTimeout(into, 300);
    else requestAnimationFrame(into);
  };

  const hide = useCallback((andFocus = true) => {
    const d = dialog.current;
    if (!d?.open) return;
    const done = () => {
      d.close();
      d.classList.remove("is-closing");
      document.documentElement.classList.remove("assistant-locked");
      refocus.current = andFocus;
      setClosing(false);
      setOpen(false);
    };
    if (reducedMotion()) return done();
    setClosing(true);
    d.classList.add("is-closing");
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      done();
    }, CLOSE_MS);
  }, []);

  // The button anywhere on the page opens it; so does a link to /opportunities#find.
  assistantApi.current = { show };
  useEffect(() => {
    if (!data) return;
    if (findOnLoad.current) {
      findOnLoad.current = false;
      requestAnimationFrame(() => assistantApi.current?.show());
    }
    // The menu's link followed while already on the list.
    const fromHash = () => {
      if (location.hash !== "#find") return;
      history.replaceState(null, "", location.pathname + location.search);
      requestAnimationFrame(() => assistantApi.current?.show());
    };
    addEventListener("hashchange", fromHash);
    return () => {
      removeEventListener("hashchange", fromHash);
      document.documentElement.classList.remove("assistant-locked");
    };
  }, [!data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;
  return (
    <>
      <dialog
        ref={dialog}
        className="assistant-panel"
        id="assistant"
        aria-labelledby="assistant-title"
        // Esc: the browser's own for the sheet (cancel), and from inside the panel on wide screens.
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            hide();
          }
        }}
        // A tap on the dimmed page around the sheet closes it.
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) hide();
        }}
      >
        <div className={`assistant-bar${scrolled ? " is-scrolled" : ""}`}>
          <h2 id="assistant-title">Find programmes for you</h2>
          <button type="button" className="assistant-close" onClick={() => hide()}>
            Close<span className="visually-hidden"> Find programmes for you</span>
          </button>
        </div>
        <div className="assistant-body" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
          <Suggest onStatus={onStatus} open={open && !closing} />
        </div>
      </dialog>
    </>
  );
}

/**
 * The button that opens the panel, under the list's search: what it's for,
 * and while an answer is on its way or waiting, that instead.
 */
export function Launcher() {
  const { assistant, assistantApi } = useApp();
  const { open, closing, busy, count, ready } = assistant;
  const shown = open && !closing;
  const label = busy ? "Finding programmes…" : ready && count ? `See ${count} ${count === 1 ? "pick" : "picks"}` : "Find programmes for you";
  return (
    <button
      type="button"
      id="assistant-launcher"
      className={`assistant-launcher press${busy ? " is-busy" : ""}`}
      aria-expanded={shown}
      aria-controls="assistant"
      onClick={() => assistantApi.current?.show()}
    >
      <span key={label} className={`launcher-label a-swap${ready && !busy ? " a-pulse" : ""}`}>
        {label}
      </span>
      <span className="launcher-hint">Describe what you want in your own words</span>
    </button>
  );
}
