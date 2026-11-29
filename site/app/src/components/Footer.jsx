import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { post } from "../lib/api.js";
import { Reveal } from "../lib/motion.jsx";

/** Your email setting, feedback, the disclaimer and links to the other pages. */
export default function Footer() {
  const { demo, data, call, setData, setSave, feedbackOpen, setFeedbackOpen, tokenRef, onboarding } = useApp();
  const me = !demo && data?.me;
  const on = me && me.emailsOn !== false;
  const box = useRef(null);

  useEffect(() => {
    // "Send feedback" in the menus links here ("/#feedback").
    const onHash = () => {
      if (location.hash === "#feedback") {
        setFeedbackOpen(true);
        history.replaceState(null, "", location.pathname + location.search);
      }
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, [setFeedbackOpen]);

  useEffect(() => {
    if (!feedbackOpen) return;
    requestAnimationFrame(() => {
      box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      document.getElementById("feedback-message")?.focus({ preventScroll: true });
    });
  }, [feedbackOpen]);

  const setEmails = async (value) => {
    try {
      const updated = await call("PUT", "/api/me/settings", { emailsOn: value });
      setData((d) => ({ ...d, me: updated }));
      setSave(value ? "Emails on" : "Emails off");
    } catch {
      setSave("Couldn't change that", true);
    }
  };

  return (
    <footer className="foot" id="foot">
      {/* Not while setting up, which asks how often itself. */}
      {me && !onboarding && (
        <p id="emails-line">
          <span id="emails-state">{on ? `${me.frequency === "weekly" ? "Weekly" : "Daily"} emails are on.` : "Emails are off."}</span>{" "}
          <button type="button" className="link-button" id="emails-toggle" onClick={() => setEmails(!on)}>
            {on ? "Turn off" : "Turn back on"}
          </button>
        </p>
      )}
      <div className="feedback" id="feedback" ref={box}>
        <button type="button" className="feedback-toggle" aria-expanded={feedbackOpen} onClick={() => setFeedbackOpen(!feedbackOpen)}>
          <span className="apply-caret" aria-hidden="true">
            ▸
          </span>
          Suggest something or report a problem
        </button>
        <FeedbackForm open={feedbackOpen} token={tokenRef.current} />
      </div>
      <div className="foot-main">
        <div className="foot-brand">
          <p className="wordmark">
            <a href="/" className="wordmark-link">
              Ahmad’s <span className="struck">Trackr</span>
            </a>
          </p>
          <p>Spring weeks, internships and placements for UK students, checked every morning.</p>
        </div>
        <nav className="foot-cols" aria-label="Site">
          <div className="foot-col">
            <p className="foot-title">Product</p>
            <ul>
              <li>
                <a href="/opportunities">Opportunities</a>
              </li>
              <li>
                <a href="/firms">Firms A to Z</a>
              </li>
              <li>
                <a href="/opportunities#tab=mine">Application tracker</a>
              </li>
              <li>
                <a href="/how-it-works">How it works</a>
              </li>
              <li>
                <a href="/test-prep">Test preparation</a>
              </li>
            </ul>
          </div>
          <div className="foot-col">
            <p className="foot-title">Help</p>
            <ul>
              <li>
                <a href="/faq">Questions</a>
              </li>
              <li>
                <a href="/#feedback">Send feedback</a>
              </li>
              <li>
                <a href="/signin">Sign in</a>
              </li>
            </ul>
          </div>
          <div className="foot-col">
            <p className="foot-title">Legal</p>
            <ul>
              <li>
                <a href="/privacy">Privacy</a>
              </li>
              <li>
                <a href="/terms">Terms</a>
              </li>
              <li>
                <a href="/accessibility">Accessibility</a>
              </li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="foot-base">
        <p className="disclaimer">Not affiliated with The Trackr or any employer. Listings come from public job sites and can change, so check the firm’s own page before you apply.</p>
        <p>© 2026 Ahmad’s Trackr</p>
      </div>
    </footer>
  );
}

function FeedbackForm({ open, token }) {
  const [note, setNote] = useState("");
  // One send at a time, so a double tap doesn't send it twice.
  const [sending, setSending] = useState(false);
  return (
    <Reveal
      show={open}
      as="form"
      id="feedback-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending) return;
        const form = e.currentTarget;
        const message = form.message.value.trim();
        if (!message) {
          setNote("Write a message first.");
          return;
        }
        setNote("Sending…");
        setSending(true);
        try {
          const { ok, data } = await post("/api/feedback", { message, email: form.email.value.trim() || undefined, trap: form.trap.value }, token);
          setNote(ok ? data.message ?? "Thanks!" : data.error ?? "Couldn't send that. Try again later.");
          if (ok) form.message.value = "";
        } catch {
          setNote("Couldn't send that: check your connection.");
        } finally {
          setSending(false);
        }
      }}
    >
      <label className="feedback-field">
        What would make this better? Anything broken?
        <textarea id="feedback-message" name="message" rows={3} maxLength={2000} />
      </label>
      <label className="feedback-field">
        <span>
          Your email <span className="optional">(optional, if you’d like a reply)</span>
        </span>
        <input id="feedback-email" name="email" type="email" autoComplete="email" placeholder="you@uni.ac.uk" />
      </label>
      <input className="trap" name="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <button type="submit" className="primary lift" disabled={sending}>
        Send
      </button>
      {note && (
        <span key={note} id="feedback-note" className="a-fade" role="status" aria-live="polite">
          {note}
        </span>
      )}
    </Reveal>
  );
}
