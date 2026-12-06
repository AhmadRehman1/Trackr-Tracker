import { useEffect, useState } from "react";
import { useApp } from "../App.jsx";

const pct = (rate) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);
const dayMonth = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One source: its name (and code, channel, boost under it), visits, sign-ups, rate, and paid / organic for the file's links. */
function Row({ r, sub, campaign = false, coded = true }) {
  return (
    <tr>
      <td>
        {r.label}
        {sub && <span className="muted">{sub}</span>}
      </td>
      <td className="num">{coded || r.visits ? r.visits : "–"}</td>
      <td className="num">{r.signups}</td>
      <td className="num">{coded ? pct(r.rate) : "–"}</td>
      <td className="num">{campaign ? `${r.paid} / ${r.organic}` : "–"}</td>
    </tr>
  );
}

const Group = ({ title, note }) => (
  <tr className="group">
    <th scope="rowgroup" colSpan={5}>
      {title}
      {note && <span className="muted">{note}</span>}
    </th>
  </tr>
);

/**
 * Where people come from, in the owner's Stats tab: one table of every
 * sign-up's source (site/src/refs.js). Your LinkedIn links
 * (trackr_ref_codes.json) first, with visits, rate and paid / organic, the
 * ones with nothing yet folded into one line; then friends' links,
 * everyone else by site, and codes the file doesn't know. Then week by week
 * from Monday 7 Dec 2026. The test code is left out.
 */
export default function OwnerRefs() {
  const { call } = useApp();
  const [r, setR] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [showQuiet, setShowQuiet] = useState(false);
  useEffect(() => {
    setFailed(false);
    call("GET", "/api/stats/refs").then(setR, () => setFailed(true));
  }, [call, attempt]);
  if (failed) {
    return (
      <>
        <h2>Where people come from</h2>
        <p>
          Couldn’t load where people come from.{" "}
          <button type="button" className="link-button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      </>
    );
  }
  if (!r) return null;
  const used = r.codes.filter((c) => c.signups || c.visits);
  const quiet = r.codes.filter((c) => !c.signups && !c.visits);
  const fromLinks = used.reduce((n, c) => n + c.signups, 0);
  const paid = used.reduce((n, c) => n + c.paid, 0);
  const linkVisits = used.reduce((n, c) => n + c.visits, 0);
  const codeSub = (c) => [c.code, c.channel, c.boost && `${c.boost.name}: ${dayMonth(c.boost.start)}–${dayMonth(c.boost.end)}`].filter(Boolean).join(" · ");
  return (
    <>
      <h2>Where people come from</h2>
      <p>
        {r.everyone} signed up from the site · {fromLinks} through your LinkedIn links ({paid} paid) · {linkVisits} visits to them
      </p>
      <div className="table-scroll">
        <table className="owner-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col" className="num">
                Visits
              </th>
              <th scope="col" className="num">
                Sign-ups
              </th>
              <th scope="col" className="num">
                Rate
              </th>
              <th scope="col" className="num">
                Paid / organic
              </th>
            </tr>
          </thead>
          <tbody>
            <Group title="Your LinkedIn links" />
            {used.map((c) => (
              <Row key={c.code} r={c} sub={codeSub(c)} campaign />
            ))}
            {showQuiet && quiet.map((c) => <Row key={c.code} r={c} sub={codeSub(c)} campaign />)}
            {quiet.length > 0 && (
              <tr>
                <td colSpan={5}>
                  <button type="button" className="link-button" aria-expanded={showQuiet} onClick={() => setShowQuiet((v) => !v)}>
                    {showQuiet ? "Hide the links with nothing yet" : `${quiet.length} more ${quiet.length === 1 ? "link" : "links"} with nothing yet`}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
          {r.invites.length > 0 && (
            <tbody>
              <Group title="Friends’ links" />
              {r.invites.map((c) => (
                <Row key={c.code} r={c} sub={c.code} />
              ))}
            </tbody>
          )}
          {r.other.length > 0 && (
            <tbody>
              <Group title="Everyone else" note="No code: the site that sent them, if it said." />
              {r.other.map((o) => (
                <Row key={o.label} r={o} coded={false} />
              ))}
            </tbody>
          )}
          {r.unknown.length > 0 && (
            <tbody>
              <Group title="Codes not in the file" note="Add these to trackr_ref_codes.json to give them a name." />
              {r.unknown.map((c) => (
                <Row key={c.code} r={c} sub={c.code} />
              ))}
            </tbody>
          )}
        </table>
      </div>
      <p className="muted">
        Visits are devices that arrived with a link’s code, each counted once (since 6 Dec). A sign-up counts for the first code it came with. Paid means it signed up from a boosted post’s link during the boost’s dates (UK time). The test code is left out.
      </p>
      <h2>Week by week</h2>
      {r.weeks.length ? (
        <ol className="owner-list">
          {[...r.weeks].reverse().map((w) => {
            const sources = [...w.codes, ...w.other].filter((s) => s.signups).sort((a, b) => b.signups - a.signups);
            return (
              <li key={w.start}>
                <strong>
                  {dayMonth(w.start)}–{dayMonth(w.end)}
                </strong>
                : {w.everyone} signed up · {w.fromLinks} through your LinkedIn links ({w.paid} paid) · {w.visits} visits from links
                {sources.length > 0 && <span className="muted">{sources.map((s) => `${s.label} ${s.signups}`).join(" · ")}</span>}
              </li>
            );
          })}
        </ol>
      ) : (
        <p>Starts on Monday {dayMonth(r.weeksFrom)}.</p>
      )}
    </>
  );
}
