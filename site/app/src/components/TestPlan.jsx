import { useEffect, useState } from "react";
import { daysUntil, displayTitle } from "../lib/dates.js";
import { allRuns, drillsForTest } from "../lib/plan-drills.js";
import { dayName, minutesOf, testPlan } from "../lib/test-plan.js";
import { flash, reducedMotion } from "../lib/motion.jsx";

// The plan for your next online test, over the board: what to practise
// today, and each day until it's due (lib/test-plan.js). It's drawn from the
// date on the application and the scores on this device. With more than one
// test coming, the soonest shows and the others are a tap away.

const WHY = {
  note: (p) => `Built for the ${p.test} test your notes name.`,
  firm: (p) => `Built from the tests ${p.firm} usually sends. If your invite names another, add it to the application’s notes and this changes to match.`,
  usual: (_, l) => `We don’t know which test ${l.company} sends, so this covers the usual ones. If your invite names it, add it to the application’s notes.`,
};

export default function TestPlan({ data, demo, openCalendar }) {
  const [picked, setPicked] = useState(null);
  // Back from a drill: its score is on the device now.
  const [, redraw] = useState(0);
  useEffect(() => {
    const again = () => !document.hidden && redraw((n) => n + 1);
    addEventListener("pageshow", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      removeEventListener("pageshow", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  const tests = data.listings
    .filter((l) => data.progress[l.key]?.status === "online_test" && data.progress[l.key].nextStep && daysUntil(data.progress[l.key].nextStep) >= 0)
    .map((l) => ({ l, days: daysUntil(data.progress[l.key].nextStep), found: drillsForTest(l.company, data.progress[l.key].note) }))
    .filter((t) => t.found)
    .sort((a, b) => a.days - b.days);
  const test = tests.find((t) => t.l.key === picked) ?? tests[0];
  if (!test) return null;

  const { l, days, found } = test;
  const plan = testPlan({ days, drills: found.drills, runs: allRuns() });
  const [today, ...later] = plan;
  const finished = today.drills.every((d) => d.done);
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  const toCard = () => {
    const card = document.getElementById(`card-${l.key}`);
    card?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    flash(card);
  };
  return (
    <section className="plan night a-fade" aria-labelledby="plan-title">
      <div className="plan-head">
        <h2 id="plan-title">
          {l.company} test {when}
        </h2>
        <button type="button" className="link-button" onClick={toCard}>
          See the application<span className="visually-hidden">: {displayTitle(l)}</span>
        </button>
      </div>
      <div className="plan-body">
        <div className="plan-today">
          <h3>{days === 0 ? "Warm up, then take it" : finished ? "Today’s practice is done" : `Today, about ${minutesOf(today)} minutes`}</h3>
          <ul>
            {today.drills.map((d) => (
              <li key={d.slug} className={d.done ? "is-done" : undefined}>
                <a href={`/practice/${d.slug}`}>{d.name}</a>
                <span>{d.done ? `Done today, ${d.done}` : d.full ? `The whole test, ${d.mins} minutes` : `${d.mins} minutes`}</span>
              </li>
            ))}
          </ul>
          {finished && later[0] && <p className="plan-next">Tomorrow: {later[0].drills.map((d) => d.name).join(", then ")}.</p>}
        </div>
        {days > 0 && (
          <ol className="plan-days" aria-label="Until the test">
            {plan.map((day) => (
              <li key={day.in} className={day.in === 0 ? (finished ? "is-today is-done" : "is-today") : undefined}>
                <strong>{day.in === 0 ? "Today" : dayName(day.in)}</strong>
                <span>{day.drills.map((d) => d.name).join(", ")}</span>
              </li>
            ))}
            {/* Further off than a week: the plan goes on, only the next days are laid out. */}
            <li className="is-test">
              <strong>{days > plan.length ? dayName(days, new Date(), true) : dayName(days)}</strong>
              <span>The test</span>
            </li>
          </ol>
        )}
      </div>
      <p className="plan-why">{WHY[found.by](found, l)}</p>
      {!demo && (
        <p className="plan-cal">
          <button type="button" className="link-button" onClick={openCalendar}>
            Add your dates to your calendar
          </button>
        </p>
      )}
      {tests.length > 1 && (
        <p className="plan-others">
          Also coming up:{" "}
          {tests
            .filter((t) => t !== test)
            .slice(0, 4)
            .map((t) => (
              <button key={t.l.key} type="button" className="link-button" onClick={() => setPicked(t.l.key)}>
                {t.l.company}, {t.days === 0 ? "today" : t.days === 1 ? "tomorrow" : `in ${t.days} days`}
              </button>
            ))}
        </p>
      )}
    </section>
  );
}
