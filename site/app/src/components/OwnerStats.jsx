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

const shortDay = (day, options = { day: "numeric", month: "short" }) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const percent = (n, of) => (of ? Math.round((n / of) * 100) : 0);

/** A headline number, and under it what it's worth: `up` is true, false, or null for neither. */
function Figure({ n, label, note, up = null, i }) {
  return (
    <div className="tile a-rise" style={stagger(i)}>
      <span className="tile-label">{label}</span>
      <strong>{n}</strong>
      <span className={`tile-note${up === null ? "" : up ? " is-up" : " is-down"}`}>{note}</span>
    </div>
  );
}

const PERIODS = { days: "Days", weeks: "Weeks" };
const MOST_FLOORS = 16;

/** New people as towers: a floor for each person (or for several, when there are many), and the busiest day or week lit. */
function NewPeople({ days, weeks }) {
  const [period, setPeriod] = useState("days");
  const towers =
    period === "days"
      ? days.map((d) => ({ id: d.day, n: d.count, name: shortDay(d.day, { weekday: "long", day: "numeric", month: "long" }), label: [shortDay(d.day, { weekday: "short" }), shortDay(d.day, { day: "numeric" })] }))
      : weeks.map((w, i) => ({ id: w.weekStart, n: w.count, name: i === weeks.length - 1 ? "this week so far" : `the week of ${shortDay(w.weekStart)}`, label: shortDay(w.weekStart).split(" ") }));
  const most = Math.max(...towers.map((t) => t.n));
  const best = most > 0 ? towers.findLast((t) => t.n === most) : null;
  const each = Math.max(1, Math.ceil(most / MOST_FLOORS));
  const total = towers.reduce((n, t) => n + t.n, 0);
  return (
    <section className="owner-panel owner-new">
      <div className="owner-panel-head">
        <h2>New people</h2>
        <div className="owner-switch" role="group" aria-label="Show new people by">
          {Object.entries(PERIODS).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        {best ? `${total} in ${period === "days" ? "14 days" : "8 weeks"}. Busiest was ${best.name}, with ${best.n}.` : `No one new in ${period === "days" ? "14 days" : "8 weeks"}.`}
        {each > 1 && ` Each floor is ${each} people.`}
      </p>
      <ol className="owner-towers" key={period}>
        {towers.map((t, i) => (
          <li key={t.id} className={t === best ? "is-best" : undefined} style={stagger(i)}>
            <strong>{t.n}</strong>
            <i style={{ "--floors": t.n ? Math.max(1, Math.round(t.n / each)) : 0 }} />
            <span>
              {t.label[0][0]}
              <span className="rest">{t.label[0].slice(1)}</span> <b>{t.label[1]}</b>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What share each year is, as a ring; the list beside it has the numbers. */
function Years({ rows }) {
  const total = rows.reduce((n, [, count]) => n + count, 0);
  // "Not said yet" is grey, and the years go from the strongest colour to the palest.
  const said = rows.filter(([label]) => label !== "Not said yet");
  const colour = (label) => {
    const i = said.findIndex(([l]) => l === label);
    return i < 0 ? "var(--ring-none)" : `color-mix(in oklab, var(--accent) ${Math.round(100 - (i * 62) / Math.max(1, said.length - 1))}%, var(--surface))`;
  };
  let from = 0;
  return (
    <section className="owner-panel owner-years">
      <h2>What year they’re in</h2>
      <p className="muted">As they said when setting up, or in Settings.</p>
      {total === 0 ? (
        <p>No one yet.</p>
      ) : (
        <div className="owner-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            {rows.map(([label, n]) => {
              const share = (n / total) * 100;
              const start = from;
              from += share;
              const gap = rows.length > 1 ? Math.min(0.8, share / 2) : 0;
              return <circle key={label} cx="60" cy="60" r="46" pathLength="100" style={{ stroke: colour(label) }} strokeDasharray={`${share - gap} 100`} strokeDashoffset={-start} />;
            })}
          </svg>
          <ol>
            {rows.map(([label, n]) => (
              <li key={label}>
                <i style={{ background: colour(label) }} />
                <span>{label}</span>
                <strong>{n}</strong>
                <span className="num">{percent(n, total)}%</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

const WINDOWS = 20;

/** How many of everyone do something, as a row of windows lit to that share. */
function Share({ n, of, label }) {
  const lit = n ? Math.max(1, Math.round((n / of) * WINDOWS)) : 0;
  return (
    <div className="owner-panel owner-share">
      <span>{label}</span>
      <p>
        <strong>{percent(n, of)}%</strong> {n} of {of}
      </p>
      <div className="owner-windows" aria-hidden="true">
        {Array.from({ length: WINDOWS }, (_, i) => (
          <i key={i} className={i < lit ? "is-lit" : undefined} />
        ))}
      </div>
    </div>
  );
}

/** How this week's sign-ups compare with last week's by the same moment. */
function sinceLastWeek(now, then) {
  if (now === then) return `Same as by now last week`;
  return `${Math.abs(now - then)} ${now > then ? "more" : "fewer"} than by now last week (${then})`;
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
              <Figure i={0} n={s.people.active} label="People with a tracker" note={`${s.newByWeek.at(-1).count} joined this week`} />
              <Figure
                i={1}
                n={s.people.signupsThisWeek}
                label="Signed up this week"
                note={sinceLastWeek(s.people.signupsThisWeek, s.people.signupsLastWeekByNow)}
                up={s.people.signupsThisWeek === s.people.signupsLastWeekByNow ? null : s.people.signupsThisWeek > s.people.signupsLastWeekByNow}
              />
              <Figure i={2} n={s.people.activeThisWeek} label="Updated their tracker this week" note={`${percent(s.people.activeThisWeek, s.people.active)}% of everyone`} />
              <Figure i={3} n={s.people.active - s.people.emailsOff} label="Have emails on" note={`${s.people.emailsOff} turned them off (${percent(s.people.emailsOff, s.people.active)}%)`} />
            </div>
            <div className="owner-pair">
              <NewPeople days={s.newByDay} weeks={s.newByWeek} />
              <Years rows={s.years ?? []} />
            </div>
            <div className="owner-shares">
              <Share n={s.people.tracking} of={s.people.active} label="Tracking applications" />
              <Share n={s.following.people} of={s.people.active} label="Have followed a programme" />
              <Share n={s.people.weekly} of={s.people.active} label="On weekly emails" />
              <Share n={s.people.followsOnly} of={s.people.active} label="Only get what they follow" />
            </div>
            <div className="owner-cols">
              <section className="owner-panel">
                <h2>Applications by stage</h2>
                <Counts rows={[...PIPELINE].filter((k) => s.statuses[k]).map((k) => [STATUS_LABELS[k], s.statuses[k]])} empty="No one’s tracking anything yet." />
              </section>
              <section className="owner-panel">
                <h2>Most-tracked programmes</h2>
                <Counts rows={s.topTracked.map((t) => [`${t.company}: ${t.title}`, t.count])} empty="Nothing yet." />
              </section>
              <section className="owner-panel">
                <h2>Most followed</h2>
                <p className="muted">Not open yet, and waiting for an email when they are.</p>
                <Counts rows={s.following.top.map((t) => [`${t.company}: ${t.title}`, t.count])} empty="No one’s following anything yet." />
              </section>
            </div>
            <section className="owner-panel">
              <OwnerRefs />
            </section>
            <div className="owner-cols">
              {s.landings.length > 0 && (
                <section className="owner-panel">
                  <h2>The page they signed up from</h2>
                  <Counts rows={s.landings} />
                </section>
              )}
              <section className="owner-panel">
                <h2>How emails were turned off ({s.emailsOff.total})</h2>
                {s.emailsOff.total > 0 && (
                  <p className="muted">
                    {s.emailsOff.university} of {s.emailsOff.total} use a university address.
                  </p>
                )}
                <Counts rows={s.emailsOff.how.map(([how, n]) => [OFF_HOW[how] ?? how, n])} empty="No one has turned them off." />
                {s.emailsOff.total > 0 && <Counts rows={s.emailsOff.when.map(([when, n]) => [when[0].toUpperCase() + when.slice(1), n])} />}
              </section>
              <section className="owner-panel">
                <h2>Feedback ({s.feedback.length})</h2>
                {s.feedback.length ? (
                  <ul className="owner-list owner-feedback">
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
              </section>
            </div>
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
    <section className="owner-panel">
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
    </section>
  );
}
