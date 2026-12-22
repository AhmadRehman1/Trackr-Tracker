import { Fragment } from "react";
import Page from "../components/Page.jsx";
import HeadFigures from "../components/HeadFigures.jsx";
import { slugOf } from "../lib/firms.js";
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

/** Things side by side with a space between, as words in a sentence. */
const spaced = (items) =>
  items.map((item, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      {item}
    </Fragment>
  ));

/** The site a link goes to, as people know it: "hirevue.com". */
const siteOf = (url) => new URL(url).hostname.replace(/^www\./, "");

/** Practice links as rows: what it is, and whose site it's on. */
const Links = ({ links }) => (
  <ul className="prep-links">
    {links.map((p) => (
      <li key={p.url}>
        <a href={p.url} target="_blank" rel="noopener noreferrer">
          {p.label}
        </a>
        <span className="prep-site">{siteOf(p.url)}</span>
      </li>
    ))}
  </ul>
);

const Tests = ({ tests }) => tests.length > 0 && <span className="tests">{tests.join(" · ")}</span>;

function FirmRow({ firm }) {
  const tests = firm.tests.filter((t) => t !== "own");
  const practice = PROVIDERS.filter((p) => tests.includes(p.name) && p.url);
  const links = [...firm.prep, ...practice];
  return (
    <div className="prep-card" id={anchorOf(firm.name)}>
      <dt>
        {firm.name} <Tests tests={tests} />
      </dt>
      <dd>
        <p className="prep-what">{firm.what}</p>
        {links.length > 0 && <Links links={links} />}
        <p className="prep-firm">
          <a href={`/firms/${slugOf(firm.name)}`}>{firm.name}’s programmes and closing dates</a>
        </p>
      </dd>
    </div>
  );
}

function ProviderRow({ provider: p }) {
  // Providers with no official practice have a tip instead: "Pymetrics games: there's no..."
  const tip = p.url ? null : p.label.split(": ").slice(1).join(": ");
  return (
    <div className="prep-card">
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
      closing
    >
      <div className="page-top night">
      <section className="page-head" aria-labelledby="page-title">
        <p className="kicker">Test preparation</p>
        <h1 id="page-title">Know the test before the invite arrives.</h1>
        <p className="lede">
          What {FIRMS.length} firms usually ask spring week and insight applicants to sit, with their own advice and free official practice. Firms change their tests from year to year, so the invite always wins. Your
          tracker shows the same thing on each application. To practise the formats themselves, try the <a href="/practice">timed online test drills</a>.
        </p>
      </section>
      <HeadFigures items={[[FIRMS.length, "firms’ tests"], [PROVIDERS.length, "test providers"], [PRACTICE_LINKS, "free official practice links"]]} />
      </div>
      <div className="prep-body">
      <nav className="prep-jump" aria-label="On this page">
        {spaced([
          ...groups.map(([[id, title]]) => (
            <a href={`#${id}`} key={id}>
              {title}
            </a>
          )),
          <a href="#providers">Practice by test</a>,
        ])}
      </nav>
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
        <p className="section-lede">When you know which company runs the test, practise on its own site. When you don't, SHL and Cappfinity are the most common for spring weeks.</p>
        <dl className="prep-list">
          {PROVIDERS.map((p) => (
            <ProviderRow provider={p} key={p.name} />
          ))}
        </dl>
      </section>
      </div>
    </Page>
  );
}
