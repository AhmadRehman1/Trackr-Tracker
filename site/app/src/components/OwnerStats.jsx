import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { STATUS_LABELS } from "../lib/constants.js";
import { rise } from "../lib/motion.js";

/** The owner's Stats tab: sign-ups, tracking, the most-tracked programmes and feedback. */
export default function OwnerStats() {
  const { call } = useApp();
  const [s, setS] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    call("GET", "/api/stats").then(setS, () => setFailed(true));
  }, [call]);
  return (
    <section id="stats-panel" role="tabpanel" aria-labelledby="tab-stats">
      <div id="owner-stats">
        {failed ? (
          <p className="empty">Couldn't load stats.</p>
        ) : !s ? (
          <p className="empty">Loading…</p>
        ) : (
          <>
            <motion.div className="owner-grid" initial="hidden" animate="shown">
              {[
                [s.people.active, "people with a tracker"],
                [s.people.signups, "signed up from the site"],
                [s.people.signupsThisWeek, "signed up this week"],
                [s.people.tracking, "tracking applications"],
                [s.people.activeThisWeek, "active this week"],
                [s.people.weekly, "on weekly emails"],
                [s.people.emailsOff, "turned emails off"],
              ].map(([n, label], i) => (
                <motion.div className="tile" key={label} variants={rise} custom={i}>
                  <strong>{n}</strong>
                  <span>{label}</span>
                </motion.div>
              ))}
            </motion.div>
            <h2>New people each week</h2>
            <ol className="owner-list owner-weeks">
              {[...s.newByWeek].reverse().map((w, i) => (
                <li key={w.weekStart}>
                  <span>{i === 0 ? "This week" : `Week of ${new Date(`${w.weekStart}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`}</span>
                  <strong>{w.count}</strong>
                </li>
              ))}
            </ol>
            <h2>Applications by stage</h2>
            <p>
              {Object.entries(s.statuses)
                .map(([k, n]) => `${n} ${STATUS_LABELS[k]?.toLowerCase() ?? k}`)
                .join(" · ") || "No one's tracking anything yet."}
            </p>
            <h2>Most-tracked programmes</h2>
            {s.topTracked.length ? (
              <ol className="owner-list">
                {s.topTracked.map((t) => (
                  <li key={`${t.company}${t.title}`}>
                    {t.company}: {t.title}
                    <span className="muted">{t.count} tracking</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Nothing yet.</p>
            )}
            <h2>Feedback ({s.feedback.length})</h2>
            {s.feedback.length ? (
              <ul className="owner-list">
                {s.feedback.map((f, i) => (
                  <li key={i}>
                    {f.message}
                    <span className="muted">
                      {f.email ?? "no reply address"} · {new Date(f.at).toLocaleString("en-GB")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No messages yet.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
