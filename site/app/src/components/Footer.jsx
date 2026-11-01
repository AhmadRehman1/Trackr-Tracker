import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { post } from "../lib/api.js";
import { FAST, reveal } from "../lib/motion.js";

/** Your email setting, feedback, the disclaimer and links to the other pages. */
export default function Footer() {
  const { demo, data, call, setData, setSave, feedbackOpen, setFeedbackOpen, tokenRef } = useApp();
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
      {me && (
        <p id="emails-line">
          <span id="emails-state">{on ? `${me.frequency === "weekly" ? "Weekly" : "Daily"} emails are on.` : "Emails are off."}</span>{" "}
          <button type="button" className="link-button" id="emails-toggle" onClick={() => setEmails(!on)}>
            {on ? "Turn off" : "Turn back on"}
          </button>
        </p>
      )}
      <div className="feedback" id="feedback" ref={box}>
        <button type="button" className="feedback-toggle" aria-expanded={feedbackOpen} onClick={() => setFeedbackOpen(!feedbackOpen)}>
          <motion.span className="apply-caret" aria-hidden="true" animate={{ rotate: feedbackOpen ? 90 : 0 }} transition={{ duration: 0.25 }}>
            ▸
          </motion.span>
          Suggest something or report a problem
        </button>
        <AnimatePresence initial={false}>{feedbackOpen && <FeedbackForm key="form" token={tokenRef.current} />}</AnimatePresence>
      </div>
      <p className="disclaimer">Not affiliated with The Trackr or any employer. Listings come from public job sites and can change, so check the firm's own page before you apply.</p>
      <nav className="legal" aria-label="Site">
        <a href="/">Home</a> <a href="/opportunities">Opportunities</a> <a href="/how-it-works">How it works</a> <a href="/faq">Questions</a> <a href="/privacy">Privacy</a> <a href="/terms">Terms</a> <a href="/accessibility">Accessibility</a>
      </nav>
    </footer>
  );
}

function FeedbackForm({ token }) {
  const [note, setNote] = useState("");
  // One send at a time, so a double tap doesn't send it twice.
  const [sending, setSending] = useState(false);
  return (
    <motion.form
      id="feedback-form"
      noValidate
      {...reveal}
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
          const { ok, data } = await post("/api/feedback", { message, email: form.email.value.trim() || undefined, website: form.website.value }, token);
          setNote(ok ? data.message ?? "Thanks!" : data.error ?? "Couldn't send that. Try again later.");
          if (ok) form.message.value = "";
        } catch {
          setNote("Couldn't send that: check your connection.");
        } finally {
          setSending(false);
        }
      }}
    >
      <label className="visually-hidden" htmlFor="feedback-message">
        Your message
      </label>
      <textarea id="feedback-message" name="message" rows={3} maxLength={2000} placeholder="What would make this better? Anything broken?" />
      <label className="visually-hidden" htmlFor="feedback-email">
        Your email (optional)
      </label>
      <input id="feedback-email" name="email" type="email" autoComplete="email" placeholder="Your email, if you'd like a reply (optional)" />
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <motion.button type="submit" className="primary" disabled={sending} whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>
        Send
      </motion.button>
      <AnimatePresence mode="wait">
        {note && (
          <motion.span key={note} id="feedback-note" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }}>
            {note}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.form>
  );
}
