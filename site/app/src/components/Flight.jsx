import { describeWhen, displayTitle } from "../lib/dates.js";
import { firmPath } from "../lib/firms.js";
import { SOON_DAYS } from "../lib/constants.js";

// The front page's "how it works", told by the City itself. The picture
// behind the hero stays where it is and the scroll flies the camera on
// through it (Skyline.jsx, public/skyline.js): only what closes this week,
// up one firm's tower, only the floors you're going for, then dawn and the
// morning email, as the page turns to day. The words are ordinary sections
// that scroll over it and hold for a moment; everything named is a real
// programme from today's list. With reduced motion the picture changes from
// one still to the next and nothing flies.

const When = ({ l }) => {
  const when = describeWhen(l);
  return <span className={`leg-when${when?.urgent ? " is-hot" : ""}`}>{when?.label ?? "Open now"}</span>;
};

/** One programme on a line: its title (or firm) and when it closes, going to that firm's page. */
const Row = ({ l, firm }) => (
  <li>
    <a href={firmPath(l.company) ?? `/opportunities?q=${encodeURIComponent(l.company)}`}>
      <span className="leg-row">
        {firm && <strong>{l.company}</strong>}
        <span>{displayTitle(l)}</span>
      </span>
      <When l={l} />
    </a>
  </li>
);

function Leg({ id, title, children }) {
  return (
    <section className={`leg leg-${id}`} data-leg={id} aria-labelledby={`leg-${id}`}>
      <div className="leg-copy">
        <h2 id={`leg-${id}`}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

export default function Flight({ plan }) {
  const { week, firm, mine, stops, yours } = plan;
  const has = (id) => stops.includes(id);
  const n = (value) => value.toLocaleString("en-GB");
  // The email's example: what's closing first, then the rest.
  const mail = [...week.soonest, ...mine.map((m) => m.l)].filter((l, i, all) => all.findIndex((o) => o.key === l.key) === i).slice(0, 4);
  return (
    <div className="flight">
      {has("week") && (
        <Leg id="week" title={week.count === 1 ? "One closes within a week." : `${n(week.count)} close within a week.`}>
          <p>The red floors are in their last {SOON_DAYS} days, so they come first in your list and in your email.</p>
          <ul className="leg-list">
            {week.soonest.map((l) => (
              <Row key={l.key} l={l} firm />
            ))}
          </ul>
          <a className="leg-more" href="/opportunities?type=all&soon=1">
            See all {n(week.count)}
          </a>
        </Leg>
      )}
      {has("firm") && (
        <Leg id="firm" title="Every floor is a programme.">
          <p>
            {firm.name} has {n(firm.listed)} listed and {n(firm.taking)} taking applications. Each shows when it closes, what it asks for, and the firm’s own page to apply on.
          </p>
          <ul className="leg-list is-floors">
            {firm.floors.map(({ l }) => (
              <Row key={l.key} l={l} />
            ))}
          </ul>
          <a className="leg-more" href={firmPath(firm.name) ?? `/opportunities?q=${encodeURIComponent(firm.name)}`}>
            See all of {firm.name}
          </a>
        </Leg>
      )}
      {has("mine") && (
        <Leg id="mine" title={yours ? "These lights are yours." : "Then keep only your lights on."}>
          {yours ? (
            <>
              <p>{yours === 1 ? "The programme you’ve applied to that’s still listed" : `The ${n(yours)} programmes you’ve applied to that are still listed`}, each on its own firm’s tower. The rest of the City goes quiet.</p>
              <a className="leg-more" href="/#tab=mine">
                See your applications
              </a>
            </>
          ) : (
            <>
              <p>Mark what you apply to and it moves to your board, with its stage, your notes and what’s due next. The rest of the City goes quiet.</p>
              <p className="leg-note">An example, using programmes open today.</p>
            </>
          )}
        </Leg>
      )}
      {has("dawn") && (
        <Leg id="dawn" title="At 6am, one email.">
          <p>What’s new and what’s closing soon, in the kinds of programme you pick. No email on a day with nothing for you.</p>
          <div className="onb-mail leg-mail" aria-hidden="true">
            <p className="onb-from">
              <b>Ahmad’s Trackr</b> 6:00am
            </p>
            <ul>
              {mail.map((l) => {
                const when = describeWhen(l);
                return (
                  <li key={l.key}>
                    <b>{l.company}</b>
                    <span>{displayTitle(l)}</span>
                    <em className={when?.urgent ? "is-soon" : undefined}>{when?.label ?? "Open now"}</em>
                  </li>
                );
              })}
            </ul>
          </div>
        </Leg>
      )}
    </div>
  );
}
