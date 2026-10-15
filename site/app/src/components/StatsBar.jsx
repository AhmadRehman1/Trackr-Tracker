import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { SOON_DAYS, STAT_LABELS } from "../lib/constants.js";
import { closesWithin } from "../lib/dates.js";
import { BASE, FAST } from "../lib/motion.js";

/** "154 to do · 1 closing this week · 2 applied …": counts that tick when they change. */
export default function StatsBar() {
  const { data, demo } = useApp();
  if (!data) return <div id="stats" className="stats" aria-label="Summary" />;
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const counts = {};
  for (const l of data.listings) {
    const s = statusOf(l.key);
    if (s === "not_started" && !l.active) continue;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  const soon = data.listings.filter((l) => l.active && statusOf(l.key) === "not_started" && closesWithin(l, SOON_DAYS)).length;
  const items = [
    ...(demo ? [] : [["todo", counts.not_started ?? 0, "to do"]]),
    ...(soon ? [["soon", soon, "closing this week", "alert"]] : []),
    ...Object.entries(STAT_LABELS)
      .filter(([s]) => counts[s])
      .map(([s, [one, many]]) => [s, counts[s], counts[s] === 1 ? one : many]),
  ];
  return (
    <div id="stats" className="stats" aria-label="Summary">
      <AnimatePresence initial={false}>
        {items.map(([id, n, label, tone]) => (
          <motion.span key={id} layout="position" className={tone ? `stat ${tone}` : "stat"} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            <motion.strong key={n} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: BASE }}>
              {n}
            </motion.strong>{" "}
            {label}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}
