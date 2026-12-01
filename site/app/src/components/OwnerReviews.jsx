import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";

const STATUS = { waiting: "Waiting for you", shown: "On the site", hidden: "Hidden" };
const EMPTY = { name: "", context: "", message: "", highlight: "" };

/**
 * Reviews, in the owner's Stats tab: the ones left on /reviews wait here
 * until they're shown; a message someone sent you can be added by hand
 * (shown straight away); and a phrase in each can be underlined on the page.
 */
export default function OwnerReviews() {
  const { call } = useApp();
  const [reviews, setReviews] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  // The review whose "Delete" is waiting for a yes.
  const [deleting, setDeleting] = useState(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    setFailed(false);
    call("GET", "/api/reviews/all").then((r) => setReviews(r.reviews), () => setFailed(true));
  }, [call, attempt]);
  useEffect(() => {
    if (deleting) cancelRef.current?.focus();
  }, [deleting]);

  const oops = (err, what) => setNote({ text: err.status ? err.message : `Couldn’t ${what}: check your connection and try again.`, error: true });
  const replace = (r) => setReviews((list) => list.map((x) => (x.id === r.id ? r : x)));

  const setStatus = async (r, status) => {
    try {
      replace(await call("PUT", `/api/reviews/${r.id}`, { status }));
      setNote({ text: status === "shown" ? `${r.name}’s review is on the site.` : `${r.name}’s review is hidden.` });
    } catch (err) {
      oops(err, "change the review");
    }
  };
  const setHighlight = async (r, highlight) => {
    if (highlight === r.highlight) return;
    try {
      const saved = await call("PUT", `/api/reviews/${r.id}`, { highlight });
      replace(saved);
      setNote({ text: saved.highlight ? `Underlining “${saved.highlight}”.` : highlight ? "That phrase isn’t in the review, so nothing is underlined." : "Nothing underlined." });
    } catch (err) {
      oops(err, "save the underline");
    }
  };
  const remove = async (r) => {
    try {
      await call("DELETE", `/api/reviews/${r.id}`);
      setReviews((list) => list.filter((x) => x.id !== r.id));
      setNote({ text: `Deleted ${r.name}’s review.` });
    } catch (err) {
      oops(err, "delete the review");
    } finally {
      setDeleting(null);
    }
  };
  const add = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const r = await call("POST", "/api/reviews/add", draft);
      setReviews((list) => [r, ...list]);
      setDraft(EMPTY);
      setNote({ text: `Added ${r.name}’s review to the site.` });
    } catch (err) {
      oops(err, "add the review");
    } finally {
      setBusy(false);
    }
  };
  const field = (key) => ({ id: `rev-${key}`, value: draft[key], onChange: (e) => setDraft((d) => ({ ...d, [key]: e.target.value })) });

  return (
    <div id="reviews">
      <h2>Reviews</h2>
      <p className="muted ref-intro">
        Reviews left on <a href="/reviews">the reviews page</a> wait here until you show them. Underline the phrase that matters most, as on the page.
      </p>
      {failed ? (
        <div className="empty empty-start">
          <p>Couldn’t load reviews. The server didn’t answer, or the connection dropped.</p>
          <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : !reviews ? (
        <p className="empty">Loading…</p>
      ) : (
        <>
          {reviews.length ? (
            <ol className="owner-list ref-list">
              {reviews.map((r) => (
                <li key={r.id}>
                  <div className="ref-head">
                    <span className="ref-name">
                      {r.name}
                      {r.context && <span className="muted"> {r.context}</span>}
                    </span>
                    <span className={`rev-status rev-${r.status}`}>{STATUS[r.status]}</span>
                  </div>
                  <p className="rev-message">{r.message}</p>
                  {r.email && <span className="muted">From {r.email}</span>}
                  <div className="rev-highlight">
                    <label htmlFor={`rev-hl-${r.id}`}>Underline a phrase</label>
                    <input
                      id={`rev-hl-${r.id}`}
                      type="text"
                      defaultValue={r.highlight}
                      onBlur={(e) => setHighlight(r, e.target.value.trim())}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  </div>
                  {deleting === r.id ? (
                    <div className="ref-actions ref-confirm" role="group" aria-label={`Delete ${r.name}’s review?`}>
                      <span>Delete {r.name}’s review for good?</span>
                      <button type="button" className="link-button" ref={cancelRef} onClick={() => setDeleting(null)}>
                        Cancel
                      </button>
                      <button type="button" className="link-button danger" onClick={() => remove(r)}>
                        Delete
                      </button>
                    </div>
                  ) : (
                    <div className="ref-actions">
                      <button type="button" className="link-button danger" onClick={() => setDeleting(r.id)}>
                        Delete
                      </button>
                      {r.status === "shown" ? (
                        <button type="button" className="link-button" onClick={() => setStatus(r, "hidden")}>
                          Hide from the site
                        </button>
                      ) : (
                        <button type="button" className="link-button" onClick={() => setStatus(r, "shown")}>
                          Show on the site
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="ref-empty">No reviews yet. Add a message someone sent you below, or share the reviews page.</p>
          )}
          <form className="rev-form" onSubmit={add}>
            <h3>Add a review someone sent you</h3>
            <label htmlFor="rev-name">Their name or initials</label>
            <input {...field("name")} maxLength={40} required />
            <label htmlFor="rev-context">Under their name (optional)</label>
            <input {...field("context")} maxLength={80} placeholder="University of Bristol, via LinkedIn" />
            <label htmlFor="rev-message">What they said</label>
            <textarea {...field("message")} rows={4} maxLength={600} required />
            <label htmlFor="rev-highlight">Underline a phrase (optional)</label>
            <input {...field("highlight")} maxLength={120} />
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Adding…" : "Add to the site"}
            </button>
          </form>
        </>
      )}
      <p className={`hint ref-note${note?.error ? " error" : ""}`} role="status" aria-live="polite">
        {note?.text}
      </p>
    </div>
  );
}
