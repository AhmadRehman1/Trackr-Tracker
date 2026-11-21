import { useEffect, useRef } from "react";
import { useApp } from "../App.jsx";

/**
 * What the "Fewer emails?" link at the bottom of every email opens: a weekly
 * roundup instead, stopping them, or keeping them as they are. Nothing
 * changes until a button is pressed: mail systems' link checkers open links
 * in emails by themselves (some run the page too), and that alone used to
 * switch people's emails off.
 */
export default function EmailChoice() {
  const { data, setData, call, setEmailChoice, showToast } = useApp();
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), []);
  const me = data?.me;
  if (!me) return null;
  const weekly = me.frequency === "weekly";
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
          {weekly ? "Stop the weekly emails?" : "Fewer emails?"}
        </h2>
        <p>
          {weekly
            ? "This stops the Monday roundup. Your tracker stays as it is."
            : "You can get one roundup on Mondays instead of an email every day, or stop them altogether. Your tracker stays as it is either way."}
        </p>
        <div className="choice-actions">
          {!weekly && (
            <button type="button" className="primary lift" onClick={() => choose({ frequency: "weekly", emailsOn: true }, "Weekly emails from now on: one roundup on Mondays.")}>
              Weekly instead
            </button>
          )}
          <button type="button" className={weekly ? "primary lift" : "button quiet lift"} onClick={() => choose({ emailsOn: false }, "Emails off. Your tracker still works.")}>
            Stop all emails
          </button>
          <button type="button" className="secondary-plain" onClick={() => setEmailChoice(false)}>
            {weekly ? "Keep weekly" : "Keep daily"}
          </button>
        </div>
      </div>
    </section>
  );
}
