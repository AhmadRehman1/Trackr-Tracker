import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { PRODUCT, RESOURCES } from "../lib/nav.js";
import { drop, FAST } from "../lib/motion.js";

/** The header: wordmark, greeting, save status, settings, and (for visitors) the site menus. */
export default function Header({ tabs }) {
  const { guest, demo, data, save, settingsOpen, setSettingsOpen } = useApp();
  const hello = guest ? "Every spring week, tracked" : data?.me?.name ? `Hi ${data.me.name}` : "Your spring weeks, insights and events";
  return (
    <header className="top">
      <div className="wrap">
        <div className="brand">
          <div>
            <p className="wordmark">
              <a href="/" className="wordmark-link">
                Ahmad's <span className="struck">Trackr</span>
              </a>
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={hello} id="hello" className="hello" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
                {hello}
              </motion.p>
            </AnimatePresence>
          </div>
          <span id="save" className={`save${save.error ? " error" : ""}`} role="status" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {save.text && (
                <motion.span key={save.text} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: FAST }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
                  {save.text}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          {!guest && !demo && data && (
            <motion.button
              type="button"
              id="gear"
              className="gear"
              aria-label="Settings"
              aria-expanded={settingsOpen}
              aria-controls="settings"
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setSettingsOpen(!settingsOpen);
                if (!settingsOpen) requestAnimationFrame(() => document.getElementById("settings")?.scrollIntoView({ behavior: "smooth", block: "start" }));
              }}
            >
              Settings
            </motion.button>
          )}
          <GuestNav />
        </div>
        {tabs}
      </div>
    </header>
  );
}

/** Product and Resources dropdowns (click, or hover with a mouse), and on phones a Menu sheet with the same links. */
function GuestNav() {
  const [open, setOpen] = useState(null);
  const [sheet, setSheet] = useState(false);
  const navRef = useRef(null);
  const hoveredAt = useRef(0);
  const closeTimer = useRef(null);
  const hover = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (open) {
        document.getElementById(`trigger-${open}`)?.focus();
        setOpen(null);
      }
      if (sheet) {
        setSheet(false);
        document.getElementById("menu-button")?.focus();
      }
    };
    const onClick = (e) => {
      if (!navRef.current?.contains(e.target)) setOpen(null);
    };
    addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open, sheet]);

  useEffect(() => {
    document.body.classList.toggle("menu-open", sheet);
  }, [sheet]);

  const group = (id, label, links, two) => (
    <div
      className="menu-group"
      onMouseEnter={() => {
        if (!hover) return;
        clearTimeout(closeTimer.current);
        if (open !== id) hoveredAt.current = Date.now();
        setOpen(id);
      }}
      onMouseLeave={() => {
        if (!hover) return;
        closeTimer.current = setTimeout(() => setOpen((o) => (o === id ? null : o)), 120);
      }}
      onBlur={(e) => {
        // Focus going nowhere (a click on the panel's padding) isn't leaving.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(null);
      }}
    >
      <button
        type="button"
        className="nav-link nav-trigger"
        id={`trigger-${id}`}
        aria-expanded={open === id}
        aria-controls={`menu-${id}`}
        onClick={() => {
          // A click straight after the mouse opened it keeps it open, rather than closing it again.
          if (open === id && Date.now() - hoveredAt.current > 400) setOpen(null);
          else setOpen(id);
        }}
      >
        {label}
        <span className="caret" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open === id && (
          <motion.div className="nav-panel" id={`menu-${id}`} {...drop}>
            <LinkList links={links} two={two} onPick={() => setOpen(null)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      <nav className="guest-nav" aria-label="Site" ref={navRef}>
        {group("product", "Product", PRODUCT, true)}
        {group("resources", "Resources", RESOURCES, false)}
        <a href="/signin" className="nav-link" id="sign-in">
          Sign in
        </a>
        <motion.a href="/signup" className="button small" data-start="" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>
          Get started
        </motion.a>
        <button type="button" className="nav-link menu-button" id="menu-button" aria-expanded={sheet} aria-controls="mobile-menu" onClick={() => setSheet(!sheet)}>
          {sheet ? "Close" : "Menu"}
        </button>
      </nav>
      <AnimatePresence>
        {sheet && (
          <motion.div
            className="mobile-menu"
            id="mobile-menu"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0, transition: FAST }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
          >
            {[
              ["Product", PRODUCT],
              ["Resources", RESOURCES],
            ].map(([title, links], g) => (
              <div className="sheet-group" key={title}>
                <p className="sheet-title">{title}</p>
                <LinkList links={links} onPick={() => setSheet(false)} stagger={g * links.length} />
              </div>
            ))}
            <a href="/signup" className="button sheet-start" data-start="">
              Get started
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function LinkList({ links, two, onPick, stagger = 0 }) {
  return (
    <ul className={`panel-list${two ? " two" : ""}`}>
      {links.map(([href, title, text], i) => (
        <motion.li key={title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { ...FAST, delay: (stagger + i) * 0.035 } }}>
          <a href={href} onClick={onPick}>
            <strong>{title}</strong>
            <span>{text}</span>
          </a>
        </motion.li>
      ))}
    </ul>
  );
}
