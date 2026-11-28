import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";

/** Copies text, or shows it to copy by hand where the browser won't. */
async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    prompt(`Copy ${what}:`, text);
    return false;
  }
}

/**
 * Referral links, in the owner's Stats tab: one link per friend with a
 * random code (nothing in it says whose it is), and how many people each
 * has brought in towards the goal. Only people who opened the link we
 * emailed them count, so made-up addresses don't.
 */
export default function Referrals() {
  const { call } = useApp();
  const [s, setS] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  // What just happened ("Sam’s link is ready"), with the link when it's a new one.
  const [note, setNote] = useState(null);
  // The code whose "Remove" is waiting for a yes.
  const [removing, setRemoving] = useState(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    setFailed(false);
    call("GET", "/api/referrals").then(setS, () => setFailed(true));
  }, [call, attempt]);
  useEffect(() => {
    if (removing) cancelRef.current?.focus();
  }, [removing]);

  const make = async (e) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const link = await call("POST", "/api/referrals", { name });
      setS((prev) => ({ ...prev, links: [...prev.links.filter((l) => l.joined + l.waiting > 0), link, ...prev.links.filter((l) => l.joined + l.waiting === 0)] }));
      setName("");
      setNote({ text: `${link.name}’s link is ready. Send it to them:`, link });
    } catch (err) {
      setNote({ text: err.status ? err.message : "Couldn’t make the link: check your connection and try again.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (l) => {
    try {
      await call("DELETE", `/api/referrals/${l.code}`);
      setS((prev) => ({ ...prev, links: prev.links.filter((x) => x.code !== l.code) }));
      setNote({ text: `Removed ${l.name}’s link. It no longer counts anyone new.` });
    } catch (err) {
      setNote({ text: err.status ? err.message : "Couldn’t remove the link: check your connection and try again.", error: true });
    } finally {
      setRemoving(null);
    }
  };

  const copyLink = async (l) => {
    if (await copy(l.link, `${l.name}’s link`)) setNote({ text: `Copied ${l.name}’s link.` });
  };

  return (
    <div id="referrals">
      <h2>Referral links</h2>
      <p className="muted ref-intro">
        One link per friend. The code in it is random, so it doesn’t show their name. Someone counts once they’ve opened the link we email them{s ? `, towards a goal of ${s.goal}` : ""}.
      </p>
      {failed ? (
        <div className="empty empty-start">
          <p>Couldn’t load referral links. The server didn’t answer, or the connection dropped.</p>
          <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : !s ? (
        <p className="empty">Loading…</p>
      ) : (
        <>
          {s.links.length ? (
            <ol className="owner-list ref-list">
              {s.links.map((l) => {
                const done = l.joined >= s.goal;
                return (
                  <li key={l.code} className={done ? "ref-done" : undefined}>
                    <div className="ref-head">
                      <span className="ref-name">{l.name}</span>
                      <span className="ref-count">
                        <strong>{l.joined}</strong> of {s.goal}
                        {done ? " · goal reached" : ""}
                      </span>
                    </div>
                    <div className="ref-meter" role="progressbar" aria-label={`${l.name}: ${l.joined} of ${s.goal}`} aria-valuemin={0} aria-valuemax={s.goal} aria-valuenow={Math.min(l.joined, s.goal)}>
                      <span style={{ width: `${Math.min(100, (l.joined / s.goal) * 100)}%` }} />
                    </div>
                    {l.waiting > 0 && (
                      <span className="muted">
                        {l.waiting} more signed up but {l.waiting === 1 ? "hasn’t" : "haven’t"} opened their email yet
                      </span>
                    )}
                    <code className="ref-link">{l.link}</code>
                    {removing === l.code ? (
                      <div className="ref-actions ref-confirm" role="group" aria-label={`Remove ${l.name}’s link?`}>
                        <span>Remove {l.name}’s link? People it brought in keep their trackers.</span>
                        <button type="button" className="link-button" ref={cancelRef} onClick={() => setRemoving(null)}>
                          Cancel
                        </button>
                        <button type="button" className="link-button danger" onClick={() => remove(l)}>
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="ref-actions">
                        <button type="button" className="link-button danger" onClick={() => setRemoving(l.code)}>
                          Remove
                        </button>
                        <button type="button" className="link-button" onClick={() => copyLink(l)}>
                          Copy link
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="ref-empty">No referral links yet. Type a friend’s name below to make their first one.</p>
          )}
          <form className="ref-form" onSubmit={make}>
            <label htmlFor="ref-name">Friend’s name</label>
            <div className="paste-row">
              <input id="ref-name" type="text" autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
              <button type="submit" disabled={busy}>
                {busy ? "Making…" : "Make a link"}
              </button>
            </div>
          </form>
        </>
      )}
      <p className={`hint ref-note${note?.error ? " error" : ""}`} role="status" aria-live="polite">
        {note?.text}
        {note?.link && (
          <>
            {" "}
            <code className="ref-link">{note.link.link}</code>{" "}
            <button type="button" className="link-button" onClick={() => copyLink(note.link)}>
              Copy link
            </button>
          </>
        )}
      </p>
    </div>
  );
}
