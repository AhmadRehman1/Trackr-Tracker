import { useEffect, useState } from "react";
import { useApp } from "../App.jsx";

const pct = (rate) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);
const dayMonth = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One table of codes: label and code, channel, visits, sign-ups, rate, and paid / organic sign-ups. */
function RefTable({ rows, channel = true }) {
  return (
    <div className="table-scroll">
      <table className="owner-table">
        <thead>
          <tr>
            <th scope="col">Link</th>
            {channel && (
              <th scope="col" className="channel">
                Channel
              </th>
            )}
            <th scope="col" className="num">Visits</th>
            <th scope="col" className="num">Sign-ups</th>
            <th scope="col" className="num">Rate</th>
            <th scope="col" className="num">Paid / organic</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <td>
                {r.label}
                <span className="muted">
                  {r.code}
                  {channel && <span className="channel-inline"> · {r.channel}</span>}
                  {r.boost ? ` · ${r.boost.name}: ${dayMonth(r.boost.start)}–${dayMonth(r.boost.end)}` : ""}
                </span>
              </td>
              {channel && <td className="channel">{r.channel}</td>}
              <td className="num">{r.visits}</td>
              <td className="num">{r.signups}</td>
              <td className="num">{pct(r.rate)}</td>
              <td className="num">
                {r.paid} / {r.organic}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Campaign links (trackr_ref_codes.json), in the owner's Stats tab: per
 * code, then week by week from Monday 7 Dec 2026, with friends' invite
 * codes and codes the file doesn't know at the bottom. The test code is
 * left out (see site/src/refs.js).
 */
export default function OwnerRefs() {
  const { call } = useApp();
  const [r, setR] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(false);
    call("GET", "/api/stats/refs").then(setR, () => setFailed(true));
  }, [call, attempt]);
  if (failed) {
    return (
      <>
        <h2>Campaign links</h2>
        <p>
          Couldn’t load the campaign links.{" "}
          <button type="button" className="link-button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      </>
    );
  }
  if (!r) return null;
  const t = r.total;
  return (
    <>
      <h2>Campaign links</h2>
      <p className="muted">
        Visits are devices that arrived with the link’s code (each counted once). A sign-up counts for the first code it came with. Paid means it signed up from a boosted post’s link during the boost’s dates (UK time); everything else is organic. The test code is left out.
      </p>
      <p>
        {t.visits} visits · {t.signups} sign-ups ({pct(t.rate)}) · {t.paid} paid · {t.organic} organic
      </p>
      <RefTable rows={r.codes} />
      <h2>Week by week</h2>
      {r.weeks.length ? (
        <ol className="owner-list">
          {[...r.weeks].reverse().map((w) => (
            <li key={w.start}>
              <strong>
                {dayMonth(w.start)}–{dayMonth(w.end)}
              </strong>
              : {w.visits} visits · {w.signups} sign-ups ({pct(w.rate)}) · {w.paid} paid · {w.organic} organic
              {w.codes.length > 0 && <span className="muted">{w.codes.map((c) => `${c.label} (${c.code}): ${c.visits} visits, ${c.signups} sign-ups${c.paid ? `, ${c.paid} paid` : ""}`).join(" · ")}</span>}
            </li>
          ))}
        </ol>
      ) : (
        <p>Starts on Monday {dayMonth(r.weeksFrom)}.</p>
      )}
      {r.invites.length > 0 && (
        <>
          <h2>Friends’ invite links</h2>
          <RefTable rows={r.invites} channel={false} />
        </>
      )}
      <h2>Codes not in the file ({r.unknown.length})</h2>
      {r.unknown.length ? (
        <>
          <p className="muted">Add these to trackr_ref_codes.json to give them a label and channel.</p>
          <RefTable rows={r.unknown} channel={false} />
        </>
      ) : (
        <p>None: every code seen is in trackr_ref_codes.json.</p>
      )}
    </>
  );
}
