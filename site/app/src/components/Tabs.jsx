import { useLayoutEffect, useRef } from "react";
import { useApp } from "../App.jsx";
import { EASE, reducedMotion } from "../lib/motion.jsx";

/** Opportunities / My applications / Stats (owner only), with an underline that slides between them. */
export default function Tabs({ tab, owner }) {
  const { data, updateView } = useApp();
  // Only listings still here (the demo keeps progress on ones that have gone).
  const tracked = data ? data.listings.filter((l) => (data.progress[l.key]?.status ?? "not_started") !== "not_started").length : 0;
  const tabs = [
    ["browse", "Opportunities", null],
    ["mine", "My applications", tracked || null],
    ...(owner ? [["stats", "Stats", null]] : []),
  ];
  // The underline slides from the tab it was under.
  const line = useRef(null);
  const lineWas = useRef(null);
  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const now = el.getBoundingClientRect();
    const was = lineWas.current;
    lineWas.current = { left: now.left + scrollX, width: now.width };
    if (!was || !el.animate || reducedMotion() || !now.width) return;
    const dx = was.left - (now.left + scrollX);
    if (Math.abs(dx) < 1) return;
    el.animate([{ transformOrigin: "left", transform: `translateX(${dx}px) scaleX(${was.width / now.width})` }, { transformOrigin: "left", transform: "none" }], { duration: 450, easing: EASE });
  }, [tab]);
  const onKey = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const at = tabs.findIndex(([id]) => id === tab);
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    updateView({ tab: tabs[next][0] });
    requestAnimationFrame(() => document.getElementById(`tab-${tabs[next][0]}`)?.focus());
  };
  return (
    <nav className="tabs animated" role="tablist" onKeyDown={onKey}>
      {tabs.map(([id, label, count]) => (
        <button
          key={id}
          role="tab"
          id={`tab-${id}`}
          aria-controls={id === "stats" ? "stats-panel" : id}
          aria-selected={tab === id}
          tabIndex={tab === id ? 0 : -1}
          onClick={() => updateView({ tab: id })}
        >
          {label}
          {count !== null && (
            <span key={count} className="count a-tick">
              {" "}
              {count}
            </span>
          )}
          {tab === id && <span className="tab-line" ref={line} />}
        </button>
      ))}
    </nav>
  );
}
