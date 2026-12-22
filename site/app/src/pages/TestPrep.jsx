import Page from "../components/Page.jsx";
import Contents from "../components/Contents.jsx";
import HeadFigures from "../components/HeadFigures.jsx";
import { slugOf } from "../lib/firms.js";
import { drillsForFirm, firmSlug } from "../lib/drills.js";
import { LOGOS } from "../lib/logos.js";
import { FIRMS } from "../../../../src/firm-tests.js";
import { PROVIDERS } from "../../../../src/practice.js";

// /test-prep, built from what the tracker already knows: each firm's usual
// tests (src/firm-tests.js) and the test providers' free practice
// (src/practice.js). Change those and run `npm run pages` in site/app.

// The firms in the order they're listed, split where each kind of firm starts.
const GROUPS = [
  ["banks", "Banks and advisory firms", "Goldman Sachs"],
  ["consulting", "Consulting and accountancy", "PwC"],
  ["asset-managers", "Asset managers", "BlackRock"],
  ["trading", "Trading firms", "Jane Street"],
  ["others", "Other firms", "bp"],
];

const anchorOf = (s) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function firmsIn(group) {
  const at = (name) => FIRMS.findIndex((f) => f.name === name);
  const i = GROUPS.indexOf(group);
  const start = at(group[2]);
  const end = i + 1 < GROUPS.length ? at(GROUPS[i + 1][2]) : FIRMS.length;
  if (start < 0 || end < start) throw new Error(`test-prep page: can't find where "${group[1]}" starts`);
  return FIRMS.slice(start, end);
}

/** The site a link goes to, as people know it: "hirevue.com". */
const siteOf = (url) => new URL(url).hostname.replace(/^www\./, "");

/** Practice links: what each is, and whose site it opens. On a firm's own card its name isn't said again ("Barclays: hints and tips"). */
const Links = ({ links, firm }) => (
  <ul className="prep-links">
    {links.map((p) => {
      const own = firm && p.label.startsWith(`${firm}: `) ? p.label.slice(firm.length + 2) : p.label;
      return (
        <li key={p.url}>
          <a href={p.url} target="_blank" rel="noopener noreferrer">
            {own.charAt(0).toUpperCase() + own.slice(1)}
          </a>
          <span className="prep-site">{siteOf(p.url)}</span>
        </li>
      );
    })}
  </ul>
);

const Tests = ({ tests }) => tests.length > 0 && <span className="tests">{tests.join(" · ")}</span>;

/** What the search box (public/prep.js) matches a card on: the firm, its tests, and what's said about them. */
const searchOf = (name, tests, what) => [name, ...tests, what].join(" ").toLowerCase();

// The tests most firms here use, as one-tap searches.
const COMMON = ["HireVue", "Cappfinity", "Aon", "HackerRank", "SHL"].map((t) => [t, FIRMS.filter((f) => f.tests.includes(t)).length]);

function FirmRow({ firm }) {
  const tests = firm.tests.filter((t) => t !== "own");
  const practice = PROVIDERS.filter((p) => tests.includes(p.name) && p.url);
  const links = [...firm.prep, ...practice];
  const logo = LOGOS[firmSlug(firm.name)];
  const drills = drillsForFirm(firm).length;
  return (
    <div className="prep-card" id={anchorOf(firm.name)} data-search={searchOf(firm.name, tests, firm.what)}>
      <dt>
        <span className="prep-name">{firm.name}</span> <Tests tests={tests} />
        {logo && <img className="prep-logo" src={`/practice/logos/${logo}`} alt="" loading="lazy" decoding="async" />}
      </dt>
      <dd>
        <p className="prep-what">{firm.what}</p>
        {links.length > 0 && <Links links={links} firm={firm.name} />}
        <p className="prep-firm">
          {drills > 0 && (
            <a href={`/practice#firm-${firmSlug(firm.name)}`} aria-label={`Practise with ${drills} timed drill${drills === 1 ? "" : "s"} for ${firm.name}`}>
              Practise with {drills} timed drill{drills === 1 ? "" : "s"}
            </a>
          )}{" "}
          <a href={`/firms/${slugOf(firm.name)}`} aria-label={`${firm.name}’s programmes and closing dates`}>Programmes and closing dates</a>
        </p>
      </dd>
    </div>
  );
}

function ProviderRow({ provider: p }) {
  // Providers with no official practice have a tip instead: "Pymetrics games: there's no..."
  const tip = p.url ? null : p.label.split(": ").slice(1).join(": ");
  return (
    <div className="prep-card" data-search={searchOf(p.name, [p.stage], "")}>
      <dt>
        {p.name} <span className="tests">{p.stage}</span>
      </dt>
      <dd>{p.url ? <Links links={[p]} /> : <p className="prep-what">{`${tip.charAt(0).toUpperCase()}${tip.slice(1)}.`}</p>}</dd>
    </div>
  );
}

// Every distinct practice link on the page: the firms' own advice and the providers' practice.
const PRACTICE_LINKS = new Set([...FIRMS.flatMap((f) => f.prep.map((p) => p.url)), ...PROVIDERS.filter((p) => p.url).map((p) => p.url)]).size;

export default function TestPrep() {
  const groups = GROUPS.map((g) => [g, firmsIn(g)]);
  return (
    <Page
      title="Test preparation"
      description="What each firm's spring week and insight programme usually asks you to sit, and free official practice for every test."
      path="/test-prep"
      modules={["/prep.js", "/toc.js"]}
      closing
    >
      <div className="page-top night">
      <section className="page-head" aria-labelledby="page-title">
        <p className="kicker">Test preparation</p>
        <h1 id="page-title">Know the test before the invite arrives.</h1>
        <p className="lede">
          What {FIRMS.length} firms usually ask spring week and insight applicants to sit, with their own advice and free official practice. Firms change their tests from year to year, so the invite always wins. Your
          tracker shows the same thing on each application.
        </p>
        <p className="button-row">
          <a href="#prep-q" className="button">
            Find your firm’s test
          </a>{" "}
          <a href="/practice" className="button quiet">
            Practise with timed drills
          </a>
        </p>
      </section>
      <HeadFigures items={[[FIRMS.length, "firms’ tests"], [PROVIDERS.length, "test providers"], [PRACTICE_LINKS, "free official practice links"]]} />
      </div>
      <Contents items={[...groups.map(([[id, title]]) => [id, title]), ["providers", "Practice by test"]]}>
      <div className="prep-tools" id="prep-tools">
        <div className="prep-find" id="prep-find" role="search" hidden>
          <label className="visually-hidden" htmlFor="prep-q">
            Find a firm or a test
          </label>
          <input id="prep-q" className="firm-find-input" type="search" placeholder="Find a firm or a test" autoComplete="off" aria-describedby="prep-count" />
        </div>
      </div>
      <div className="prep-common" id="prep-common" hidden>
        <span>Which firms use</span>
        {COMMON.map(([t, n]) => (
          <button type="button" className="chip" data-q={t} aria-pressed="false" key={t}>
            {t} <span className="count">{n}</span>
          </button>
        ))}
      </div>
      <p className="prep-count" id="prep-count" aria-live="polite"></p>
      <div className="empty-note" id="prep-empty" hidden>
        <p>
          Nothing here matches “<span id="prep-empty-q"></span>”.
        </p>
        <p>
          We only list firms whose tests we could confirm. The <a href="/practice">timed drills</a> cover the kinds of test most firms send.
        </p>
        <p>
          <button type="button" className="button quiet" id="prep-clear">
            Clear the search
          </button>
        </p>
      </div>
      {groups.map(([[id, title], firms]) => (
        <section className="prep-group" id={id} aria-labelledby={`${id}-title`} key={id}>
          <h2 className="section-title" id={`${id}-title`}>
            {title} <span className="count">{firms.length}</span>
          </h2>
          <dl className="prep-list">
            {firms.map((firm) => (
              <FirmRow firm={firm} key={firm.name} />
            ))}
          </dl>
        </section>
      ))}
      <section className="prep-group" id="providers" aria-labelledby="providers-title">
        <h2 className="section-title" id="providers-title">
          Practice by test <span className="count">{PROVIDERS.length}</span>
        </h2>
        <p className="section-lede">When you know which company runs the test, practise on its own site. When you don’t, SHL and Cappfinity are the most common for spring weeks.</p>
        <dl className="prep-list">
          {PROVIDERS.map((p) => (
            <ProviderRow provider={p} key={p.name} />
          ))}
        </dl>
      </section>
      </Contents>
    </Page>
  );
}
