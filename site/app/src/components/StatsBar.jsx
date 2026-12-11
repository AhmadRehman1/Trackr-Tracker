import { useApp } from "../App.jsx";
import { STAT_LABELS } from "../lib/constants.js";
import { kindsFor, matchingListings, resolveType } from "../lib/listings.js";

/** With `band` (My applications), large figures over their labels under an ink rule. "154 to do · 1 closing this week · 2 applied …": counts that tick when they change. */
export default function StatsBar({ band = false }) {
  const { data, demo, view } = useApp();
  const cls = band ? "stats band" : "stats";
  if (!data) return <div id="stats" className={cls} aria-label="Summary" />;
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  // "To do" counts what you're applying for, not every internship on the site.
  const mine = kindsFor(data.me?.types);
  const counts = {};
  for (const l of data.listings) {
    const s = statusOf(l.key);
    if (s === "not_started" && (!l.active || !mine.has(l.kind))) continue;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  // "Closing this week" is what the "Closing within 7 days" filter would show
  // on the list as it is now (its tab and search), still to do.
  const soon = matchingListings(data, { ...view, type: resolveType(view, data.me), soon: true, status: "todo" }).length;
  const items = [
    ...(demo ? [] : [["todo", counts.not_started ?? 0, "to do"]]),
    ...(soon ? [["soon", soon, "closing this week", "alert"]] : []),
    ...Object.entries(STAT_LABELS)
      .filter(([s]) => counts[s])
      .map(([s, [one, many]]) => [s, counts[s], counts[s] === 1 ? one : many]),
  ];
  return (
    <div id="stats" className={cls} aria-label="Summary">
      {items.map(([id, n, label, tone]) => (
        <span key={id} className={tone ? `stat a-fade ${tone}` : "stat a-fade"}>
          <strong key={n} className="a-tick">
            {n}
          </strong>{" "}
          <span className="stat-label">{label}</span>
        </span>
      ))}
    </div>
  );
}
