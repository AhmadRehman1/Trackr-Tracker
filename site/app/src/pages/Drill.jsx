import Page from "../components/Page.jsx";
import DrillPicture from "../components/DrillPicture.jsx";
import { DRILLS, GROUPS } from "../lib/drills.js";

// /practice/<slug>: one drill's page. The drill runs in #drill, from
// site/public/practice/drills/<slug>.js; the rest is from lib/drills.js
// and is there without JavaScript.

function DrillPage({ drill: d }) {
  const group = GROUPS.find(([id]) => id === d.group);
  const others = DRILLS.filter((x) => x.group === d.group && x.slug !== d.slug);
  return (
    <Page title={`${d.name} practice`} description={d.short} path={`/practice/${d.slug}`} modules={["/practice/run.js"]} bodyClass="drill-page">
      <div className="page-top drill-top night">
      <section className="page-head drill-head" aria-labelledby="page-title">
        <p className="kicker">
          <a href="/practice">Online test practice</a> · {group[1]}
        </p>
        <h1 id="page-title">{d.name}</h1>
        <p className="lede">{d.short}</p>
      </section>
      <DrillPicture slug={d.slug} />
      </div>
      <div id="drill" className="drill" data-drill={d.slug}>
        <p className="drill-loading">The drill needs JavaScript to run. If it doesn’t appear, reload the page.</p>
      </div>
      <div className="drill-info">
        <section aria-labelledby="scored-title">
          <h2 id="scored-title">How it’s scored</h2>
          <p>{d.scoring}</p>
        </section>
        <section aria-labelledby="tests-title">
          <h2 id="tests-title">What it tests</h2>
          <p>{d.tests}</p>
        </section>
        <section aria-labelledby="where-title">
          <h2 id="where-title">Where you’ll meet it</h2>
          <p>{d.where}</p>
          <p className="drill-who">{[...d.providers, ...(d.firms || [])].join(" · ")}</p>
        </section>
        <section aria-labelledby="improve-title">
          <h2 id="improve-title">How to get better</h2>
          <p>{d.improve}</p>
        </section>
      </div>
      {others.length > 0 && (
        <section className="drill-more" aria-labelledby="more-title">
          <h2 id="more-title">More {group[1].toLowerCase()}</h2>
          <ul className="drill-more-list">
            {others.map((x) => (
              <li key={x.slug}>
                <DrillPicture slug={x.slug} />
                <a href={`/practice/${x.slug}`}>{x.name}</a>
                <span>{x.short}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="practice-legal">These are practice formats written for this site. They aren’t real assessment questions, and this site isn’t connected to any firm or test provider. Trade marks belong to their owners.</p>
    </Page>
  );
}

/** { "practice/<slug>.html": Component } for every drill. */
export const DRILL_PAGES = Object.fromEntries(
  DRILLS.map((d) => {
    const C = () => <DrillPage drill={d} />;
    Object.defineProperty(C, "name", { value: "Drill" });
    return [`practice/${d.slug}.html`, C];
  }),
);
