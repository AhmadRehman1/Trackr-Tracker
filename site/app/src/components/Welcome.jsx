import { useApp } from "../App.jsx";
import { DEFAULT_VIEW } from "../lib/constants.js";
import { byFirm, stepsDue, stepWords } from "../lib/board.js";
import { daysUntil, displayTitle, dueLabel, relativeDay } from "../lib/dates.js";
import { firmDrills } from "../lib/firm-drills.js";
import { matchingListings, resolveType } from "../lib/listings.js";
import { liveNumbers } from "../lib/live.js";
import { inSectors, resolveSectors } from "../lib/sectors.js";
import { flash, reducedMotion, stagger } from "../lib/motion.jsx";
import { isWide } from "./Finder.jsx";
import StatsBar from "./StatsBar.jsx";

// Today in London, where the listings are checked: "Thursday 17 December".
const TODAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" });
// What a next step is called in a sentence: "your Morgan Stanley interview".
const STEP_WORD = { applied: "next step", online_test: "test", interview: "interview" };
// "This week" holds this many rows: your own dates first (up to STEPS_SHOWN), then what's closing.
const ROWS = 4;
const STEPS_SHOWN = 4;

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
  const { data, updateView } = useApp();
  const name = data.me?.name?.trim();
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const stepOf = (key) => data.progress[key]?.nextStep ?? null;

  // Next steps you've dated: what's coming, soonest first, then any date that has passed.
  const steps = stepsDue(data.listings, data.progress);
  // Still to do and closing within a week, as the "Closing within 7 days" filter has them (whatever the list is
  // searching for just now: this is your week, not the list's); a firm's programmes closing the same day are one row.
  const closing = matchingListings(data, { ...DEFAULT_VIEW, type: resolveType(DEFAULT_VIEW, data.me), soon: true })
    .filter((l) => l.deadline)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const sectors = resolveSectors(DEFAULT_VIEW, data.me);
  const { fresh } = liveNumbers(data.listings.filter((l) => inSectors(l, sectors)), data.firstUpload);

  const mine = steps.slice(0, STEPS_SHOWN);
  const firms = byFirm(closing).slice(0, Math.max(1, ROWS - mine.length));
  const rows = [
    ...mine.map((l) => ({ l, ...stepWords(statusOf(l.key), stepOf(l.key)), title: displayTitle(l), tab: "mine", test: statusOf(l.key) === "online_test" })),
    ...firms.map(({ l, day, n }) => ({ l, when: dueLabel(day), what: "Closes", urgent: daysUntil(day) <= 1, title: n > 1 ? `${n} programmes` : displayTitle(l), tab: "browse" })),
  ];
  // What doesn't fit is counted, never left out in silence.
  const moreSteps = steps.length - mine.length;
  const moreClosing = closing.length - firms.reduce((sum, f) => sum + f.n, 0);

  // One sentence: the next step, then what closes, then what's new.
  const parts = [];
  const first = steps[0];
  if (first) {
    const day = stepOf(first.key);
    const same = steps.filter((l) => stepOf(l.key) === day);
    const step = `${first.company} ${STEP_WORD[statusOf(first.key)]}`;
    if (daysUntil(day) < 0) parts.push(`the date for your ${step} has passed`);
    else if (same.length > 1) parts.push(`your ${step} and ${same.length - 1} other ${same.length === 2 ? "date" : "dates"} are ${relativeDay(day)}`);
    else parts.push(`your ${step} is ${relativeDay(day)}`);
  }
  if (closing.length) parts.push(`${closing.length} ${closing.length === 1 ? "programme you haven’t applied to closes" : "programmes you haven’t applied to close"} this week`);
  if (parts.length < 2 && fresh) parts.push(`${fresh.toLocaleString("en-GB")} ${fresh === 1 ? "programme" : "programmes"} opened in the last 7 days`);
  const line = parts.length ? `${parts.join(", and ")}.` : "Nothing’s due this week. New programmes arrive in your email at 6am.";
  const lede = line.charAt(0).toUpperCase() + line.slice(1);

  const show = (el, block = "center") => el.scrollIntoView({ block, behavior: reducedMotion() ? "auto" : "smooth" });
  /** Once the other tab has drawn it: the board's own code can still be on its way (App.jsx, Part). */
  const whenDrawn = (id, then, tries = 50) =>
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) then(el);
      else if (tries) whenDrawn(id, then, tries - 1);
    }, 120);
  /** To what the list now holds. Beside its search on wide screens; on phones the list is a screen below that, so to the list itself, its search held in the bar above. */
  const showList = () => (isWide() ? whenDrawn("q", (el) => show(el)) : whenDrawn("cards", (el) => show(el, "start")));
  /** To a card on the board, or to the firm's programmes in the list (a search for it, which Clear undoes), switching tab first if it's on the other one. */
  const go = (row) => {
    if (row.tab === "browse") {
      updateView({ ...DEFAULT_VIEW, tab: "browse", q: row.l.company });
      return showList();
    }
    if (tab !== "mine") updateView({ tab: "mine" });
    whenDrawn(`card-${row.l.key}`, (el) => {
      show(el);
      flash(el);
    });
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
            {rows.map((row) => (
              <li key={row.l.key}>
                <span className={`due${row.urgent ? " urgent" : ""}`}>{row.when}</span>
                <span className="what">{row.what}</span>
                <button type="button" className="this-week-go" onClick={() => go(row)}>
                  <span className="this-week-firm">{row.l.company}</span>
                  <span className="this-week-title">{row.title}</span>
                </button>
                {/* A test coming up: the drills for that firm's test, or all of them, one tap away. */}
                {row.test && (
                  <a className="this-week-practise" href={`/practice${firmDrills(row.l.company) ? `#firm-${firmDrills(row.l.company).slug}` : ""}`}>
                    Practise<span className="visually-hidden"> for {row.l.company}</span>
                  </a>
                )}
              </li>
            ))}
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
        {moreSteps + moreClosing > 0 && (
          <p className="this-week-more">
            {moreSteps > 0 && (
              <button type="button" className="link-button" onClick={() => updateView({ tab: "mine" })}>
                {moreSteps} more of your dates
              </button>
            )}
            {moreClosing > 0 && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  updateView({ ...DEFAULT_VIEW, tab: "browse", soon: true });
                  showList();
                }}
              >
                {moreClosing} more closing this week
              </button>
            )}
          </p>
        )}
      </section>
      <div className="welcome-figures a-rise" style={stagger(4)}>
        <StatsBar band full />
      </div>
    </section>
  );
}
