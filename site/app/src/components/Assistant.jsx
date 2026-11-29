import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { reducedMotion } from "../lib/motion.jsx";
import Suggest from "./Suggest.jsx";

// "Find programmes for you", out of the way: a button in the bottom corner
// that opens a panel in its place. It's a native <dialog>: on wide screens
// a non-modal panel (show()), so the list stays usable beside it; on phones
// a modal sheet from the bottom (showModal()), with the page behind it dimmed,
// still and out of reach. The panel grows from the corner and shrinks back
// into it; the sheet slides up and back down. The panel stays in the page
// when closed, so a question, its answer, or one still on its way are kept.
// While an answer is on its way with the panel closed, the button says so
// with a rail filling along its foot, then says how many picks are ready
// (one pulse, no loop).

// Below this width it's a sheet over the whole page.
const PHONE = "(max-width: 767px)";
const isPhone = () => typeof matchMedia === "function" && matchMedia(PHONE).matches;
// The exit (styles.css: assistant-shut / assistant-sink).
const CLOSE_MS = 240;

export default function Assistant() {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  // What the panel is doing, for the button: { busy, count }.
  const [status, setStatus] = useState({ busy: false, count: null });
  // An answer that came while the panel was closed: the button offers it.
  const [ready, setReady] = useState(false);
  // The bar under the title gets its hairline once the panel's content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  const dialog = useRef(null);
  const button = useRef(null);
  const openRef = useRef(false);
  openRef.current = open && !closing;
  // Focus goes back to the button once it's shown again (after the close has re-rendered it).
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [open]);

  const onStatus = useCallback((s) => {
    setStatus((was) => ({ ...was, ...s }));
    if (s.count !== undefined && s.count !== null && !openRef.current) setReady(true);
  }, []);

  const show = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    const sheet = isPhone();
    d.classList.toggle("is-sheet", sheet);
    if (sheet) {
      d.showModal();
      document.documentElement.classList.add("assistant-locked");
    } else {
      d.show();
    }
    setOpen(true);
    setReady(false);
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
    setTimeout(done, CLOSE_MS);
  }, []);

  // There's a button in the corner: the page scrolls clear of it, and toasts and the footer leave it room.
  useEffect(() => {
    document.documentElement.classList.add("has-assistant");
    return () => document.documentElement.classList.remove("has-assistant", "assistant-locked");
  }, []);

  if (!data) return null;
  const label = status.busy ? "Finding programmes…" : ready && status.count ? `See ${status.count} ${status.count === 1 ? "pick" : "picks"}` : "Find programmes";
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
      <button
        ref={button}
        type="button"
        className={`assistant-launcher lift${open ? " is-open" : ""}${status.busy ? " is-busy" : ""}`}
        aria-expanded={open && !closing}
        aria-controls="assistant"
        aria-hidden={open && !closing ? "true" : undefined}
        tabIndex={open && !closing ? -1 : 0}
        onClick={show}
      >
        <span key={label} className={`a-swap${ready && !status.busy ? " a-pulse" : ""}`}>
          {label}
        </span>
      </button>
    </>
  );
}
