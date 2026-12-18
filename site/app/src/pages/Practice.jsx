import { Fragment } from "react";
import Page from "../components/Page.jsx";
import HeadFigures from "../components/HeadFigures.jsx";
import { DRILLS, GROUPS } from "../lib/drills.js";
import { FIRMS } from "../../../../src/firm-tests.js";

// /practice: every online test drill, grouped by the kind of test, which
// firms send something like each, and your scores on this device (filled
// in by /practice/progress.js). The drills are in lib/drills.js; change
// them and run `npm run pages` in site/app.

// Which drills train each test provider's tests (names as in src/practice.js).
export const BY_PROVIDER = {
  SHL: ["numerical-reasoning", "logical-statements", "inductive-reasoning", "situational-judgement"],
  Cappfinity: ["numerical-reasoning", "situational-judgement"],
  "Watson Glaser": ["logical-statements"],
  "Arctic Shores": ["arrows", "sequence-memory", "balloons"],
  Sova: ["situational-judgement", "numerical-reasoning"],
  Saville: ["numerical-reasoning", "inductive-reasoning"],
  Criteria: ["sequences", "numerical-reasoning", "logical-statements"],
  Clevry: ["numerical-reasoning", "situational-judgement"],
  Pymetrics: ["balloons", "towers", "arrows"],
  Aon: ["data-statements", "switch", "grid-gap", "inductive-reasoning"],
  "Korn Ferry": ["numerical-reasoning", "inductive-reasoning"],
};

/** The drills for one firm: those that name it, then those for its test providers. */
export function drillsForFirm(firm) {
  const named = DRILLS.filter((d) => [...d.providers, ...(d.firms || [])].some((n) => n.toLowerCase() === firm.name.toLowerCase()));
  const viaTests = firm.tests.flatMap((t) => BY_PROVIDER[t] || []);
  const slugs = [...new Set([...named.map((d) => d.slug), ...viaTests])];
  return slugs.map((s) => DRILLS.find((d) => d.slug === s)).filter(Boolean);
}

const FIRM_ROWS = FIRMS.map((f) => [f, drillsForFirm(f)]).filter(([, d]) => d.length);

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
      description="Free timed practice for the online tests spring weeks and internships send: numerical, logical, judgement, trading maths and games."
      path="/practice"
      modules={["/practice/progress.js"]}
      closing
    >
      <div className="page-top">
        <section className="page-head" aria-labelledby="page-title">
          <p className="kicker">Online test practice</p>
          <h1 id="page-title">Sit the test before it counts.</h1>
          <p className="lede">
            Timed practice in the format each online test uses, from SHL tables and Aon statements to trading firms’ arithmetic and game-based tasks. Every question is written or generated
            for this site, every run ends with a review of your misses, and your scores stay on this device.
          </p>
          <nav className="jump" aria-label="On this page">
            {GROUPS.map(([id, title], i) => (
              <Fragment key={id}>
                {i > 0 && " "}
                <a href={`#${id}`}>{title}</a>
              </Fragment>
            ))}{" "}
            <a href="#firms">By firm</a> <a href="#progress">Your progress</a>
          </nav>
        </section>
        <HeadFigures items={[[DRILLS.length, "drills"], [GROUPS.length, "kinds of test"], [FIRM_ROWS.length, "firms matched to drills"]]} />
      </div>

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

      <section className="prep-group" id="firms" aria-labelledby="firms-title">
        <h2 className="section-title" id="firms-title">
          Which drills for my firm
        </h2>
        <p className="section-lede">
          From the tests each firm usually sends (see <a href="/test-prep">Test preparation</a> for the sources and the firms’ own advice). Firms change their tests from year to year, so check the invite.
        </p>
        <dl className="prep-list">
          {FIRM_ROWS.map(([f, drills]) => (
            <div key={f.name}>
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
                <p className="prep-links">{joinLinks(drills)}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>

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
      <p className="practice-legal">These are practice formats written for this site. They aren’t real assessment questions, and this site isn’t connected to any firm or test provider. Trade marks belong to their owners.</p>
    </Page>
  );
}
