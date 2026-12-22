import { useEffect, useState } from "react";
import { useApp } from "../App.jsx";
import { PIPELINE, STATUS_LABELS } from "../lib/constants.js";
import { stagger } from "../lib/motion.jsx";
import OwnerRefs from "./OwnerRefs.jsx";
import OwnerReviews from "./OwnerReviews.jsx";
import Referrals from "./Referrals.jsx";

// How someone turned their emails off (what the Worker records), in words.
const OFF_HOW = {
  "mail app button": "The Unsubscribe button in their mail app",
  "unsubscribe page": "The unsubscribe page",
  "email link": "The link at the bottom of an email",
  settings: "Settings",
  setup: "Setting up, after signing up",
  "before this was recorded": "Before this was recorded",
};

/** Labels with counts, each over a bar as long as its share of the biggest. */
function Counts({ rows, empty = null }) {
  if (!rows.length) return empty && <p>{empty}</p>;
  const most = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <ol className="owner-list owner-weeks">
      {rows.map(([label, n]) => (
        <li key={label} style={{ "--share": n / most }}>
          <span>{label}</span>
          <strong>{n}</strong>
        </li>
      ))}
    </ol>
  );
}

/** The owner's Stats tab: sign-ups, tracking, the most-tracked programmes and feedback. */
export default function OwnerStats() {
  const { call } = useApp();
  const [s, setS] = useState(null);
  const [failed, setFailed] = useState(false);
  // Bumped by "Try again", which asks for the stats afresh.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(false);
    call("GET", "/api/stats").then(setS, () => setFailed(true));
  }, [call, attempt]);
  return (
    <section id="stats-panel" role="tabpanel" aria-labelledby="tab-stats">
      <div id="owner-stats">
        {failed ? (
          <div className="empty empty-start a-fade">
            <p>
              Couldn’t load stats. The server didn’t answer, or the connection dropped.
            </p>
            <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : !s ? (
          <p className="empty">Loading…</p>
        ) : (
          <>
            <div className="owner-grid">
              {[
                [s.people.active, "people with a tracker"],
                [s.people.signups, "signed up from the site"],
                [s.people.signupsThisWeek, "signed up this week"],
                [s.people.tracking, "tracking applications"],
                [s.people.activeThisWeek, "active this week"],
                [s.people.weekly, "on weekly emails"],
                [s.following.people, "have followed a programme"],
                [s.people.followsOnly, "only get what they follow"],
                [s.people.emailsOff, "turned emails off"],
              ].map(([n, label], i) => (
                <div className="tile a-rise" key={label} style={stagger(i)}>
                  <strong>{n}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="owner-cols">
              <section>
                <h2>New people each week</h2>
                <Counts
                  rows={[...s.newByWeek]
                    .reverse()
                    .map((w, i) => [i === 0 ? "This week" : `Week of ${new Date(`${w.weekStart}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`, w.count])}
                />
              </section>
              <section>
                <h2>What year they’re in</h2>
                <p className="muted">Everyone with a tracker, as they said when setting up (or in Settings).</p>
                <Counts rows={s.years ?? []} empty="No one yet." />
              </section>
              <section>
                <h2>Applications by stage</h2>
                <Counts rows={[...PIPELINE].filter((k) => s.statuses[k]).map((k) => [STATUS_LABELS[k], s.statuses[k]])} empty="No one’s tracking anything yet." />
              </section>
            </div>
            <OwnerRefs />
            <div className="owner-cols">
              <section>
                <h2>Most-tracked programmes</h2>
                <Counts rows={s.topTracked.map((t) => [`${t.company}: ${t.title}`, t.count])} empty="Nothing yet." />
              </section>
              <section>
                <h2>Most followed</h2>
                <p className="muted">Not open yet, and waiting for an email when they are.</p>
                <Counts rows={s.following.top.map((t) => [`${t.company}: ${t.title}`, t.count])} empty="No one’s following anything yet." />
              </section>
              <section>
                <h2>How emails were turned off ({s.emailsOff.total})</h2>
                {s.emailsOff.total > 0 && (
                  <p className="muted">
                    {s.emailsOff.university} of {s.emailsOff.total} use a university address.
                  </p>
                )}
                <Counts rows={s.emailsOff.how.map(([how, n]) => [OFF_HOW[how] ?? how, n])} empty="No one has turned them off." />
                {s.emailsOff.total > 0 && <Counts rows={s.emailsOff.when.map(([when, n]) => [when[0].toUpperCase() + when.slice(1), n])} />}
              </section>
              {s.landings.length > 0 && (
                <section>
                  <h2>The page they signed up from</h2>
                  <Counts rows={s.landings} />
                </section>
              )}
            </div>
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
            <div className="owner-cols owner-forms">
              <section>
                <Referrals />
              </section>
              <section>
                <OwnerReviews />
              </section>
            </div>
            <SourceHealth health={s.health} />
          </>
        )}
      </div>
    </section>
  );
}

const HEALTH_LABELS = { ok: "Loaded", partial: "Partly loaded", empty: "Listed nothing", failed: "Failed" };

/** How each source fared on the last daily run: a dropped source shows here, not just in the run's log. */
function SourceHealth({ health }) {
  if (!health) return null;
  const bad = health.sources.filter((x) => x.status !== "ok").length;
  return (
    <>
      <h2>Sources on the last run</h2>
      <p>
        {new Date(health.at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}
        {" · "}
        {bad ? `${bad} of ${health.sources.length} need a look` : `all ${health.sources.length} loaded`}
      </p>
      <ol className="owner-list owner-health">
        {health.sources.map((x) => (
          <li key={x.name} className={`is-${x.status}`}>
            {x.name}: {HEALTH_LABELS[x.status] ?? x.status}
            {x.listed != null && ` · ${x.listed} listed`}
            {x.note && <span className="muted">{x.note}</span>}
          </li>
        ))}
      </ol>
    </>
  );
}
