import { Fragment } from "react";
import Page from "../components/Page.jsx";
import HeadFigures from "../components/HeadFigures.jsx";
import { DRILLS, GROUPS } from "../lib/drills.js";
import { LOGOS } from "../lib/logos.js";
import { FIRMS } from "../../../../src/firm-tests.js";
import { slugOf } from "../lib/firms.js";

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
// The test preparation page's anchor for a firm (as TestPrep.jsx makes it).
const prepAnchor = (name) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const testsOf = (f) => f.tests.filter((t) => t !== "own");
const MATCHED = FIRM_ROWS.filter(([, d]) => d.length).length;
// What to say for a firm with nothing to practise here.
function noDrills(f) {
  const t = f.tests.filter((x) => x !== "own");
  if (t.includes("HireVue")) return `Usually a HireVue video interview first${t.some((x) => /HackerRank|Codility/.test(x)) ? " (and a coding test for technology roles)" : ""}: there’s no aptitude test to practise.`;
  if (t.some((x) => /HackerRank|Codility/.test(x))) return "Usually a coding test, which these drills don’t cover.";
  return "We haven’t found which online test it sends. The numerical and situational judgement drills are the safest start.";
}

/** A firm's tile: its logo where we have one, else its name. Opens its details below its row (hub.js). */
function FirmTile({ f, drills }) {
  const logo = LOGOS[firmSlug(f.name)];
  return (
    <li data-search={searchText(f, drills)}>
      <button type="button" className={logo ? "firm-tile has-logo" : "firm-tile"} aria-expanded="false" aria-controls={`firm-${firmSlug(f.name)}`} title={f.name}>
        {logo ? <img src={`/practice/logos/${logo}`} alt={f.name} loading="lazy" decoding="async" /> : <span>{f.name}</span>}
      </button>
    </li>
  );
}

/** One firm, opened from its tile as a dropdown in the grid: what it sends, and the drills that train it. */
function FirmPanel({ f, drills }) {
  const id = `firm-${firmSlug(f.name)}`;
  const tests = testsOf(f);
  return (
    <li className="firm-panel" id={id} role="region" aria-labelledby={`${id}-name`} hidden>
      <div className="firm-panel-head">
        <div>
          <h3 id={`${id}-name`}>{f.name}</h3>
          {tests.length > 0 && <p className="tests">{tests.join(" · ")}</p>}
        </div>
        <button type="button" className="firm-panel-close">
          Close
        </button>
      </div>
      <p className="firm-panel-what">{f.what}</p>
      {drills.length > 0 ? (
        <>
          <p className="firm-panel-label">Drills that train it</p>
          <ul className="firm-panel-drills">
            {drills.map((d) => (
              <li key={d.slug}>
                <a href={`/practice/${d.slug}`}>
                  <strong>{d.name}</strong>
                  <span>{d.short}</span>
                </a>
                <span className="drill-card-best" data-best={d.slug}></span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="firm-panel-none">{noDrills(f)}</p>
      )}
      <p className="firm-panel-more">
        <a href={`/firms/${slugOf(f.name)}`}>Programmes and closing dates</a> <a href={`/test-prep#${prepAnchor(f.name)}`}>Its own advice</a>
      </p>
    </li>
  );
}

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
          <p className="lede">Pick your firm to see which test it sends and the drills that train it. Every question is written or generated for this site, and your scores stay on this device.</p>
        </section>
        <HeadFigures items={[[DRILLS.length, "drills"], [FIRM_ROWS.length, "firms"], [PROVIDER_COUNT, "test providers"]]} />
        <div className="firm-find" role="search">
          <label className="firm-find-label" htmlFor="firm-q">
            Find your firm or test
          </label>
          <div className="firm-find-row">
            <input id="firm-q" className="firm-find-input" type="search" placeholder="Barclays, SHL, Pymetrics, Motion…" autoComplete="off" aria-describedby="firm-count" />
          </div>
          <p className="firm-count" id="firm-count" aria-live="polite"></p>
        </div>
      </div>

      <section className="practice-firms" id="firms" aria-label="Firms">
        <ul className="firm-grid">
          {FIRM_ROWS.map(([f, drills]) => (
            <FirmTile f={f} drills={drills} key={f.name} />
          ))}
          {FIRM_ROWS.map(([f, drills]) => (
            <FirmPanel f={f} drills={drills} key={`${f.name}-panel`} />
          ))}
        </ul>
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
        <p className="firm-grid-note">
          {MATCHED} of {FIRM_ROWS.length} firms send a test we have drills for, going by the tests each firm usually sends. Firms change their tests from year to year, so check the invite.
        </p>
      </section>
      <section className="practice-kinds" aria-labelledby="kinds-title">
        <h2 className="practice-kinds-title" id="kinds-title">
          Or practise by kind of test
        </h2>
      <nav className="prep-jump practice-jump" aria-label="On this page">
        {GROUPS.map(([id, title], i) => (
          <Fragment key={id}>
            {i > 0 && " "}
            <a href={`#${id}`}>{title}</a>
          </Fragment>
        ))}{" "}
        <a href="#progress">Your progress</a>
      </nav>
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
