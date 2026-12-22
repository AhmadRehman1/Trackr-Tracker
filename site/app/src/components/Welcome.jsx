import { useApp } from "../App.jsx";
import { NEXT_STEP_LABELS, SOON_DAYS } from "../lib/constants.js";
import { daysUntil, displayTitle, dueLabel, relativeDay } from "../lib/dates.js";
import { matchingListings, resolveType } from "../lib/listings.js";
import { liveNumbers } from "../lib/live.js";
import { flash, reducedMotion, stagger } from "../lib/motion.jsx";
import StatsBar from "./StatsBar.jsx";

// Today in London, where the listings are checked: "Thursday 17 December".
const TODAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" });
// What a next step is called in a sentence: "your Morgan Stanley interview".
const STEP_WORD = { applied: "next step", online_test: "test", interview: "interview" };
const CLOSED = ["rejected", "not_interested"];

function greeting(now = new Date()) {
  const hour = Number(HOUR.format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/**
 * The top of your tracker, on both tabs: today's date, a greeting, one line
 * on what matters this week, this week's dates beside it on wide screens,
 * and your figures under a 2px rule.
 */
export default function Welcome({ tab }) {
  const { data, view, updateView } = useApp();
  const name = data.me?.name?.trim();
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const stepOf = (key) => data.progress[key]?.nextStep ?? null;

  // Next steps you've dated, overdue or in the next week, soonest first.
  const steps = data.listings
    .filter((l) => !["not_started", ...CLOSED].includes(statusOf(l.key)) && stepOf(l.key) && daysUntil(stepOf(l.key)) <= SOON_DAYS)
    .sort((a, b) => stepOf(a.key).localeCompare(stepOf(b.key)));
  // Still to do and closing within a week, as the "Closing within 7 days" filter has them.
  const closing = matchingListings(data, { ...view, type: resolveType(view, data.me), soon: true, status: "todo" });
  const { fresh } = liveNumbers(data.listings, data.firstUpload);

  const rows = [
    ...steps.map((l) => ({ l, day: stepOf(l.key), what: NEXT_STEP_LABELS[statusOf(l.key)][1], tab: "mine", test: statusOf(l.key) === "online_test" })),
    ...closing.filter((l) => l.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline)).map((l) => ({ l, day: l.deadline, what: "Closes", tab: "browse" })),
  ].slice(0, 4);

  // One sentence: the next step, then what closes, then what's new.
  const parts = [];
  const first = steps[0];
  if (first) {
    const days = daysUntil(stepOf(first.key));
    const step = `${first.company} ${STEP_WORD[statusOf(first.key)]}`;
    parts.push(days < 0 ? `the date for your ${step} has passed` : `your ${step} is ${relativeDay(stepOf(first.key))}`);
  }
  if (closing.length) parts.push(`${closing.length} ${closing.length === 1 ? "programme you haven’t applied to closes" : "programmes you haven’t applied to close"} this week`);
  if (parts.length < 2 && fresh) parts.push(`${fresh.toLocaleString("en-GB")} ${fresh === 1 ? "programme" : "programmes"} opened in the last 7 days`);
  const line = parts.length ? `${parts.join(", and ")}.` : "Nothing’s due this week. New programmes arrive in your email at 6am.";
  const lede = line.charAt(0).toUpperCase() + line.slice(1);

  /** To a card on the board or in the list, switching tab first if it's on the other one. */
  const go = (row) => {
    const find = () => {
      const el = document.getElementById(`card-${row.l.key}`);
      el?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
      if (el) flash(el);
    };
    if (tab === row.tab) return find();
    updateView({ tab: row.tab });
    setTimeout(find, 120);
  };

  return (
    <section className="welcome night" aria-labelledby="app-title">
      <div className="welcome-head">
        <p className="kicker a-rise" style={stagger(0)}>
          {TODAY.format(new Date())}
        </p>
        <h1 id="app-title" className="welcome-title a-rise" style={stagger(1)}>
          <span id="hello">{name ? `${greeting()}, ${name}.` : `${greeting()}.`}</span>
          <span className="visually-hidden"> Your tracker</span>
        </h1>
        <p className="welcome-lede a-rise" style={stagger(2)}>
          {lede}
        </p>
      </div>
      <section className="this-week a-rise" style={stagger(3)} aria-labelledby="this-week-h">
        <h2 id="this-week-h">This week</h2>
        {rows.length ? (
          <ol>
            {rows.map((row) => {
              const days = daysUntil(row.day);
              return (
                <li key={row.l.key}>
                  <span className={`due${days <= 1 ? " urgent" : ""}`}>{dueLabel(row.day)}</span>
                  <span className="what">{row.what}</span>
                  <button type="button" className="this-week-go" onClick={() => go(row)}>
                    <span className="this-week-firm">{row.l.company}</span>
                    <span className="this-week-title">{displayTitle(row.l)}</span>
                  </button>
                  {/* A test coming up: the timed drills are one tap away. */}
                  {row.test && (
                    <a className="this-week-practise" href="/practice">
                      Practise
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="this-week-empty">
            <p>
              <strong>Nothing due in the next 7 days.</strong> Add a test or interview date to an application and it shows up here.
            </p>
            <button type="button" className="button quiet press" onClick={() => updateView({ tab: tab === "mine" ? "browse" : "mine" })}>
              {tab === "mine" ? "Browse opportunities" : "Open my applications"}
            </button>
          </div>
        )}
      </section>
      <div className="welcome-figures a-rise" style={stagger(4)}>
        <StatsBar band full />
      </div>
    </section>
  );
}
