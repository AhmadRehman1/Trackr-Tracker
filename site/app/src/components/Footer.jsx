import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { post } from "../lib/api.js";
import { Reveal } from "../lib/motion.jsx";
import { FootBase, FootMain, revealReviewsLink } from "./FooterLinks.jsx";

/** Your email setting and feedback, then the footer every page has (FooterLinks.jsx). */
export default function Footer() {
  const { demo, data, call, setData, setSave, feedbackOpen, setFeedbackOpen, tokenRef, onboarding } = useApp();
  const me = !demo && data?.me;
  const on = me && me.emailsOn !== false;
  const box = useRef(null);

  useEffect(() => {
    revealReviewsLink();
  }, []);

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

  // "Report a problem" on a listing: the form opens with the listing named.
  const [draft, setDraft] = useState("");
  useEffect(() => {
    const onReport = (e) => {
      const { key, company, title } = e.detail ?? {};
      setDraft(`Problem with ${company}: ${title} [${key}]\nWhat's wrong: `);
      setFeedbackOpen(true);
      requestAnimationFrame(() => {
        box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        const field = document.getElementById("feedback-message");
        field?.focus({ preventScroll: true });
        field?.setSelectionRange(field.value.length, field.value.length);
      });
    };
    addEventListener("trackr:report", onReport);
    return () => removeEventListener("trackr:report", onReport);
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
      <div className="foot-night night">
      {/* Your emails and feedback on one ruled row above the site's footer. */}
      <div className="foot-tools">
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
          <span className="apply-caret" aria-hidden="true"></span>
          Suggest something or report a problem
        </button>
        <FeedbackForm open={feedbackOpen} token={tokenRef.current} draft={draft} />
      </div>
      </div>
        <FootMain />
        <FootBase />
      </div>
    </footer>
  );
}

function FeedbackForm({ open, token, draft = "" }) {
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
        <textarea key={draft} id="feedback-message" name="message" rows={3} maxLength={2000} defaultValue={draft} />
      </label>
      <label className="feedback-field">
        <span>
          Your email <span className="optional">(optional, if you’d like a reply)</span>
        </span>
        <input id="feedback-email" name="email" type="email" autoComplete="email" placeholder="name@example.com" />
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
