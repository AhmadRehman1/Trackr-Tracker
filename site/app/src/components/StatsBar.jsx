import { useApp } from "../App.jsx";
import { SOON_DAYS, STAT_LABELS } from "../lib/constants.js";
import { closesWithin } from "../lib/dates.js";
import { kindsFor } from "../lib/listings.js";

/** "154 to do · 1 closing this week · 2 applied …": counts that tick when they change. */
export default function StatsBar() {
  const { data, demo } = useApp();
  if (!data) return <div id="stats" className="stats" aria-label="Summary" />;
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  // "To do" and "closing this week" count what you're applying for, not every internship on the site.
  const mine = kindsFor(data.me?.types);
  const counts = {};
  for (const l of data.listings) {
    const s = statusOf(l.key);
    if (s === "not_started" && (!l.active || !mine.has(l.kind))) continue;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  const soon = data.listings.filter((l) => l.active && mine.has(l.kind) && statusOf(l.key) === "not_started" && closesWithin(l, SOON_DAYS)).length;
  const items = [
    ...(demo ? [] : [["todo", counts.not_started ?? 0, "to do"]]),
    ...(soon ? [["soon", soon, "closing this week", "alert"]] : []),
    ...Object.entries(STAT_LABELS)
      .filter(([s]) => counts[s])
      .map(([s, [one, many]]) => [s, counts[s], counts[s] === 1 ? one : many]),
  ];
  return (
    <div id="stats" className="stats" aria-label="Summary">
      {items.map(([id, n, label, tone]) => (
        <span key={id} className={tone ? `stat a-fade ${tone}` : "stat a-fade"}>
          <strong key={n} className="a-tick">
            {n}
          </strong>{" "}
          {label}
        </span>
      ))}
    </div>
  );
}
