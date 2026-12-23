import { useEffect, useRef } from "react";
import { useApp } from "../App.jsx";

// What the panel says, by the emails someone gets now.
const COPY = {
  daily: "You can get one roundup on Mondays instead, or only hear when a programme you follow opens or is about to close (tap “Tell me when it opens” or “Remind me before it closes” on it), or stop them. Your tracker stays as it is.",
  weekly: "You can only hear when a programme you follow opens or is about to close, or stop the Monday roundup too. Your tracker stays as it is.",
  follows: "You only get an email when something you follow opens or is about to close, or one of your own dates is near. This stops those too. Your tracker stays as it is.",
};

/**
 * What the "Fewer emails?" link at the bottom of every email opens: a weekly
 * roundup instead, only what they follow, stopping them, or keeping them as
 * they are. Nothing changes until a button is pressed: mail systems' link
 * checkers open links in emails by themselves (some run the page too), and
 * that alone used to switch people's emails off.
 */
export default function EmailChoice() {
  const { data, setData, call, setEmailChoice, showToast } = useApp();
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), []);
  const me = data?.me;
  if (!me) return null;
  const now = me.frequency ?? "daily";
  const choose = async (body, done) => {
    try {
      const updated = await call("PUT", "/api/me/settings", { ...body, via: "email link" });
      setData((d) => ({ ...d, me: updated }));
      setEmailChoice(false);
      showToast(done);
    } catch {
      showToast("Couldn’t save: check your connection and try again.");
    }
  };
  return (
    <section className="settings settings-panel email-choice" aria-labelledby="email-choice-title">
      <div className="settings-inner">
        <h2 id="email-choice-title" tabIndex={-1} ref={heading}>
          {now === "daily" ? "Fewer emails?" : "Stop the emails?"}
        </h2>
        <p>{COPY[now] ?? COPY.daily}</p>
        <div className="choice-actions">
          {now === "daily" && (
            <button type="button" className="primary lift" onClick={() => choose({ frequency: "weekly", emailsOn: true }, "Weekly emails from now on: one roundup on Mondays.")}>
              Weekly instead
            </button>
          )}
          {now !== "follows" && (
            <button type="button" className="button quiet lift" onClick={() => choose({ frequency: "follows", emailsOn: true }, "Only when something you follow opens or is about to close, and your own dates.")}>
              Only what I follow
            </button>
          )}
          <button type="button" className={now === "follows" ? "primary lift" : "button quiet lift"} onClick={() => choose({ emailsOn: false }, "Emails off. Your tracker still works.")}>
            Stop all emails
          </button>
          <button type="button" className="secondary-plain" onClick={() => setEmailChoice(false)}>
            {now === "weekly" ? "Keep weekly" : now === "follows" ? "Keep them" : "Keep daily"}
          </button>
        </div>
      </div>
    </section>
  );
}
