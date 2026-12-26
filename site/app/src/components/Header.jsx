import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { PRODUCT, RESOURCES } from "../lib/nav.js";
import { Presence } from "../lib/motion.jsx";
import { signupHref } from "../lib/arrival.js";
import { PAGE } from "../lib/constants.js";
import { store } from "../lib/storage.js";

// On /city, someone with a tracker here goes back to it (as /nav.js has it on the other pages).
const hasTracker = () => PAGE === "city" && !!store("tracker-token");

/** The header: wordmark, greeting, save status, settings, and (for visitors) the site menus. */
export default function Header() {
  const { guest, demo, data, save, settingsOpen, setSettingsOpen, onboarding } = useApp();
  // Visitors get the same header as every other page (no line under the name).
  // Signed in, the greeting is the tracker's heading (Welcome.jsx); the header keeps it only while setting up.
  const hello = guest || !onboarding ? null : data?.me?.name ? `Hi ${data.me.name}` : "Your spring weeks, internships and placements";
  const [sheet, setSheet] = useState(false);
  // Signed in, on phones: the site's links behind a Menu button (the header row has no room for them).
  const [appSheet, setAppSheet] = useState(false);
  // Esc, on the button or in the sheet, closes it and goes back to the button.
  const appSheetKey = (e) => {
    if (e.key !== "Escape" || !appSheet) return;
    setAppSheet(false);
    document.getElementById("app-menu-button")?.focus();
  };
  return (
    <header className="top night">
      <div className="wrap">
        <div className="brand">
          <div>
            <p className="wordmark">
              <a href="/" className="wordmark-link">
                Ahmad’s Trackr
              </a>
            </p>
            {hello && (
              <p key={hello} id="hello" className="hello a-fade">
                {hello}
              </p>
            )}
          </div>
          {!guest && (
            <nav className="app-nav" aria-label="Site">
              <a href="/firms">Firms</a>
              <a href="/test-prep">Test prep</a>
              <a href="/practice">Practice</a>
              <a href="/faq">Help</a>
            </nav>
          )}
          <span id="save" className={`save${save.error ? " error" : ""}`} role="status" aria-live="polite">
            {save.text && (
              <span key={save.text} className={/^saved\b/i.test(save.text) ? "a-nudge a-pulse" : "a-nudge"}>
                {save.text}
              </span>
            )}
          </span>
          {!guest && !demo && data && !onboarding && (
            <button
              type="button"
              id="gear"
              className="gear press"
              aria-label="Settings"
              aria-expanded={settingsOpen}
              aria-controls="settings"
              onClick={() => {
                setSettingsOpen(!settingsOpen);
                if (!settingsOpen) requestAnimationFrame(() => document.getElementById("settings")?.scrollIntoView({ behavior: "smooth", block: "start" }));
              }}
            >
              Settings
            </button>
          )}
          {!guest && (
            <button type="button" className="nav-link app-menu-button" id="app-menu-button" aria-expanded={appSheet} aria-controls="app-menu" onClick={() => setAppSheet(!appSheet)} onKeyDown={appSheetKey}>
              <span key={appSheet ? "close" : "menu"} className="a-swap">
                {appSheet ? "Close" : "Menu"}
              </span>
            </button>
          )}
          <GuestNav sheet={sheet} setSheet={setSheet} />
        </div>
        {/* On phones, the Menu sheet opens below the header row, as on the other pages. */}
        <MenuSheet open={sheet} close={() => setSheet(false)} />
        {!guest && (
          <Presence show={appSheet}>
            {(exiting) => (
              <nav className={`app-menu a-drop${exiting ? " is-exiting" : ""}`} id="app-menu" aria-label="Site" inert={exiting ? "" : undefined} onKeyDown={appSheetKey}>
                <LinkList links={APP_LINKS} onPick={() => setAppSheet(false)} />
              </nav>
            )}
          </Presence>
        )}
      </div>
    </header>
  );
}

/** Product and Resources dropdowns (click, or hover with a mouse), and on phones a Menu sheet with the same links. */
function GuestNav({ sheet, setSheet }) {
  const [open, setOpen] = useState(null);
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
      <Presence show={open === id}>
        {(exiting) => (
          <div className={`nav-panel a-drop${exiting ? " is-exiting" : ""}`} id={`menu-${id}`} inert={exiting ? "" : undefined}>
            <LinkList links={links} two={two} onPick={() => setOpen(null)} />
          </div>
        )}
      </Presence>
    </div>
  );

  return (
    <>
      <nav className="guest-nav" aria-label="Site" ref={navRef}>
        {group("product", "Product", PRODUCT, true)}
        {group("resources", "Resources", RESOURCES, false)}
        <a href="/firms" className="nav-link nav-plain">
          Firms
        </a>
        <a href="/opportunities#search" className="nav-search press" aria-label="Search programmes" title="Search programmes">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.75" />
              <path d="m13 13 4.25 4.25" />
            </svg>
        </a>
        {hasTracker() ? (
          <a href="/" className="button small lift">
            My tracker
          </a>
        ) : (
          <>
            <a href="/signin" className="nav-link" id="sign-in">
              Sign in
            </a>
            <a href={signupHref()} rel="nofollow" className="button small lift" data-start="">
              Get started
            </a>
          </>
        )}
        <button type="button" className="nav-link menu-button" id="menu-button" aria-expanded={sheet} aria-controls="mobile-menu" onClick={() => setSheet(!sheet)}>
          <span key={sheet ? "close" : "menu"} className="a-swap">
            {sheet ? "Close" : "Menu"}
          </span>
        </button>
      </nav>
    </>
  );
}

// The signed-in phone menu: where the header's links go on a computer.
const APP_LINKS = [
  ["/firms", "Firms", "Every firm's programmes, closing dates and tests."],
  ["/test-prep", "Test prep", "What each firm asks you to sit, and its own advice."],
  ["/practice", "Practice", "Timed drills for the online tests firms send."],
  ["/faq", "Help", "Questions, privacy and how it works."],
];

/** The phone menu: the same links as the dropdowns, Get started and Sign in. */
function MenuSheet({ open, close }) {
  return (
    <>
      <Presence show={open}>
        {(exiting) => (
          <div className={`mobile-menu a-drop${exiting ? " is-exiting" : ""}`} id="mobile-menu" inert={exiting ? "" : undefined}>
            {[
              ["Product", PRODUCT],
              ["Resources", RESOURCES],
            ].map(([title, links], g) => (
              <div className="sheet-group" key={title}>
                <p className="sheet-title">{title}</p>
                <LinkList links={links} onPick={close} stagger={g * links.length} />
              </div>
            ))}
            {hasTracker() ? (
              <a href="/" className="button sheet-start">
                My tracker
              </a>
            ) : (
              <>
                <a href={signupHref()} rel="nofollow" className="button sheet-start" data-start="">
                  Get started
                </a>
                <a href="/signin" className="sheet-signin" onClick={close}>
                  Sign in
                </a>
              </>
            )}
          </div>
        )}
      </Presence>
    </>
  );
}

function LinkList({ links, two, onPick, stagger = 0 }) {
  return (
    <ul className={`panel-list${two ? " two" : ""}`}>
      {links.map(([href, title, text], i) => (
        <li key={title} className="a-item" style={{ "--i": stagger + i }}>
          <a href={href} onClick={onPick}>
            <strong>{title}</strong>
            <span>{text}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
