import { motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { GLIDE } from "../lib/motion.js";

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
            <motion.span key={count} className="count" initial={{ opacity: 0, y: -8, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
              {" "}
              {count}
            </motion.span>
          )}
          {tab === id && <motion.span className="tab-line" layoutId="tab-line" transition={GLIDE} />}
        </button>
      ))}
    </nav>
  );
}
