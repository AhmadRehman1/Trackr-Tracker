import { Fragment } from "react";
import Page from "../components/Page.jsx";
import HeadFigures from "../components/HeadFigures.jsx";
import { DRILLS, GROUPS } from "../lib/drills.js";
import { LOGOS } from "../lib/logos.js";
import { FIRMS } from "../../../../src/firm-tests.js";

// /practice: every online test drill, grouped by the kind of test, which
// firms send something like each, and your scores on this device (filled
// in by /practice/progress.js). The drills are in lib/drills.js; change
// them and run `npm run pages` in site/app.

// Which drills train each test provider's tests (names as in src/practice.js).
export const BY_PROVIDER = {
  SHL: ["shl-verify", "numerical-reasoning", "shl-verbal", "shl-deductive", "inductive-reasoning", "figure-series", "situational-judgement"],
  Cappfinity: ["capp-style", "numerical-reasoning", "situational-judgement", "shl-verbal"],
  "Watson Glaser": ["watson-glaser", "logical-statements"],
  "Arctic Shores": ["arctic-shores-style", "arrows", "sequence-memory", "balloons"],
  Sova: ["situational-judgement", "numerical-reasoning", "shl-verbal"],
  Saville: ["numerical-reasoning", "shl-verbal", "figure-series", "inductive-reasoning"],
  Criteria: ["wonderlic", "sequences", "numerical-reasoning", "logical-statements"],
  Clevry: ["numerical-reasoning", "situational-judgement"],
  Pymetrics: ["pymetrics-style", "balloons", "towers", "arrows"],
  Aon: ["data-statements", "verbal-statements", "switch", "grid-gap", "operators", "inductive-reasoning"],
  "Korn Ferry": ["numerical-reasoning", "figure-series", "inductive-reasoning"],
};

/** The drills for one firm: those that name it, then those for its test providers. */
export function drillsForFirm(firm) {
  const named = DRILLS.filter((d) => [...d.providers, ...(d.firms || [])].some((n) => n.toLowerCase() === firm.name.toLowerCase()));
  const viaTests = firm.tests.flatMap((t) => BY_PROVIDER[t] || []);
  const slugs = [...new Set([...named.map((d) => d.slug), ...viaTests])];
  return slugs.map((s) => DRILLS.find((d) => d.slug === s)).filter(Boolean);
}

const FIRM_ROWS = FIRMS.map((f) => [f, drillsForFirm(f)]);
export const firmSlug = (name) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Everything a search for a firm should match: its name, its tests' providers and its drills.
const searchText = (f, drills) => [f.name, ...f.tests.filter((t) => t !== "own"), ...drills.map((d) => d.name)].join(" ").toLowerCase();
const PROVIDER_COUNT = new Set([...Object.keys(BY_PROVIDER), ...FIRM_ROWS.flatMap(([f]) => f.tests.filter((t) => t !== "own"))]).size;
const WALL = FIRM_ROWS.filter(([f]) => LOGOS[firmSlug(f.name)]);
const MATCHED = FIRM_ROWS.filter(([, d]) => d.length).length;
// What to say for a firm with nothing to practise here.
function noDrills(f) {
  const t = f.tests.filter((x) => x !== "own");
  if (t.includes("HireVue")) return `Usually a HireVue video interview first${t.some((x) => /HackerRank|Codility/.test(x)) ? " (and a coding test for technology roles)" : ""}: there’s no aptitude test to practise.`;
  if (t.some((x) => /HackerRank|Codility/.test(x))) return "Usually a coding test, which these drills don’t cover.";
  return "We haven’t found which online test it sends. The numerical and situational judgement drills are the safest start.";
}

const joinLinks = (drills) =>
  drills.map((d, i) => (
    <Fragment key={d.slug}>
      {i > 0 && ", "}
      <a href={`/practice/${d.slug}`}>{d.name}</a>
    </Fragment>
  ));

export default function Practice() {
  return (
    <Page
      title="Online test practice"
      description="Find the online test your firm sends and practise it free: numerical, verbal, logical, judgement, trading maths, games and full assessments."
      path="/practice"
      modules={["/practice/progress.js", "/practice/hub.js"]}
      closing
    >
      <div className="page-top practice-top">
        <section className="page-head practice-head" aria-labelledby="page-title">
          <p className="kicker">Online test practice</p>
          <h1 id="page-title">Which online assessment does your firm send?</h1>
          <p className="lede">Pick the firm, see who builds its test, and start the drills that train it. Every question is written or generated for this site, and your scores stay on this device.</p>
        </section>
        <HeadFigures items={[[DRILLS.length, "drills"], [FIRM_ROWS.length, "firms"], [PROVIDER_COUNT, "test providers"]]} />
        <div className="firm-find" role="search">
          <label className="firm-find-label" htmlFor="firm-q">
            Find your firm or test
          </label>
          <div className="firm-find-row">
            <input id="firm-q" className="firm-find-input" type="search" placeholder="Barclays, SHL, Pymetrics, Motion…" autoComplete="off" aria-describedby="firm-count" />
            <a className="firm-find-all" href="#firms">
              See all {FIRM_ROWS.length} firms
            </a>
          </div>
          <p className="firm-count" id="firm-count" aria-live="polite"></p>
        </div>
        <ul className="logo-wall" aria-label="Firms">
          {WALL.map(([f, drills]) => (
            <li key={f.name} data-search={searchText(f, drills)}>
              <a href={`#firm-${firmSlug(f.name)}`} title={f.name}>
                <img src={`/practice/logos/${LOGOS[firmSlug(f.name)]}`} alt={f.name} loading="lazy" decoding="async" />
              </a>
            </li>
          ))}
        </ul>
        <nav className="jump" aria-label="On this page">
          {GROUPS.map(([id, title], i) => (
            <Fragment key={id}>
              {i > 0 && " "}
              <a href={`#${id}`}>{title}</a>
            </Fragment>
          ))}{" "}
          <a href="#firms">By firm</a> <a href="#progress">Your progress</a>
        </nav>
      </div>

      <section className="prep-group" id="firms" aria-labelledby="firms-title">
        <h2 className="section-title" id="firms-title">
          Firms and the drills for them
        </h2>
        <p className="section-lede">
          {MATCHED} of {FIRM_ROWS.length} firms send a test we have drills for. This is from the tests each firm usually sends (see <a href="/test-prep">Test preparation</a> for the sources and the firms’ own advice). Firms change their tests from year to year, so check the invite.
        </p>
        <dl className="prep-list firm-rows-list">
          {FIRM_ROWS.map(([f, drills]) => (
            <div key={f.name} id={`firm-${firmSlug(f.name)}`} data-search={searchText(f, drills)}>
              <dt>
                {f.name}
                {f.tests.filter((t) => t !== "own").length > 0 && (
                  <>
                    {" "}
                    <span className="tests">{f.tests.filter((t) => t !== "own").join(" · ")}</span>
                  </>
                )}
              </dt>
              <dd>
                <p className={drills.length ? "prep-links" : "prep-links is-none"}>{drills.length ? joinLinks(drills) : noDrills(f)}</p>
              </dd>
            </div>
          ))}
        </dl>
        <div className="empty-note firm-empty" id="firm-empty" hidden>
          <p>
            No firm matches “<span id="firm-empty-q"></span>”.
          </p>
          <p>Try the test provider named in your invite, such as SHL or Cappfinity, or the kind of test.</p>
          <p>
            <button type="button" className="button quiet" id="firm-clear">
              Clear the search
            </button>
          </p>
        </div>
      </section>

      {GROUPS.map(([id, title, text]) => (
        <section className="prep-group drill-group" id={id} aria-labelledby={`${id}-title`} key={id}>
          <h2 className="section-title" id={`${id}-title`}>
            {title}
          </h2>
          <p className="section-lede">{text}</p>
          <ul className="drill-cards">
            {DRILLS.filter((d) => d.group === id).map((d) => (
              <li className="drill-card" key={d.slug}>
                <h3 className="drill-card-title">
                  <a href={`/practice/${d.slug}`}>{d.name}</a>
                </h3>
                <p className="drill-card-text">{d.short}</p>
                <p className="drill-card-who">{[...d.providers, ...(d.firms || [])].slice(0, 5).join(" · ")}</p>
                <p className="drill-card-best" data-best={d.slug}></p>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="prep-group" id="progress" aria-labelledby="progress-title">
        <h2 className="section-title" id="progress-title">
          Your progress
        </h2>
        <p className="section-lede">Your best and latest score on each drill you’ve tried, and the question types you get wrong most. Kept on this device only.</p>
        <div id="progress-board" className="progress-board">
          <p className="empty-note">Nothing here yet. Your scores appear here after your first run.</p>
          <p>
            <a className="button" href="/practice/numerical-reasoning">
              Start with numerical reasoning
            </a>
          </p>
        </div>
      </section>
      <p className="practice-legal">These are practice formats written for this site. They aren’t real assessment questions, and this site isn’t connected to any firm or test provider. Firm logos and other trade marks belong to their owners and are shown only to identify the firms.</p>
    </Page>
  );
}
