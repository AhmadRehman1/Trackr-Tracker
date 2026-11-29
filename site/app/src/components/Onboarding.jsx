import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_TYPES, EMAIL_TYPES, FREQUENCY_OPTIONS, YEARS } from "../lib/constants.js";

// Setting up, the first time someone opens their link. Signing up only asks
// for an email; once they're in, three short questions, one at a time: the
// year they're in, what to email them about (ticked for that year), and how
// often. Then their tracker. Asked until they finish or skip it, which
// saves what to email them about (`chosen` in /api/me).

const STEPS = [
  { title: "What year are you in?", next: "Choose topics" },
  { title: "What do you want emails about?", next: "Choose how often" },
  { title: "How often should we email you?", next: "Open my tracker" },
];

// The toast once they're set up, by how often they'll hear from us.
const DONE = {
  daily: "You’re all set. We’ll email you at 6am when something opens or is about to close.",
  weekly: "You’re all set. Your roundup comes on Mondays.",
  follows: "You’re all set. Tap “Tell me when it opens” on anything not open yet.",
  off: "You’re all set. Turn emails on any time in Settings.",
};

export default function Onboarding({ onDone }) {
  const { data, setData, call, updateView, showToast } = useApp();
  const me = data.me;
  const [step, setStep] = useState(0);
  // Which way the last move went, so the next question slides in from that side.
  const [back, setBack] = useState(false);
  const [year, setYear] = useState(me.year ?? "");
  const [name, setName] = useState(me.name ?? "");
  // What to email them about: ticked for their year until they change it.
  const [picked, setPicked] = useState(null);
  const [frequency, setFrequency] = useState(me.emailsOn === false ? "off" : (me.frequency ?? "daily"));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);

  // Each question's heading takes the focus, so a screen reader starts there.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [step]);

  const chosenYear = YEARS.find((y) => y.id === year);
  const types = picked ?? chosenYear?.types ?? DEFAULT_TYPES;

  const go = (to) => {
    setError(null);
    setBack(to < step);
    setStep(to);
    scrollTo({ top: 0 });
  };

  /** Saves the answers (all of them, or as far as they got when skipping) and opens the tracker. */
  const finish = async (skipped) => {
    const body = { name: name.trim(), types, ...(year ? { year } : {}) };
    if (!skipped) {
      body.emailsOn = frequency !== "off";
      if (frequency !== "off") body.frequency = frequency;
      body.via = "setup";
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await call("PUT", "/api/me/settings", body);
      setData((d) => ({ ...d, me: saved }));
      // The list opens on what they chose.
      updateView({ type: "auto", tab: "browse" });
      onDone();
      scrollTo({ top: 0 });
      showToast(skipped ? "Set up your emails any time in Settings." : DONE[frequency]);
    } catch {
      setError("Couldn’t save that: check your connection and try again.");
      setBusy(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (step === 0 && !year) return setError("Pick the year you’re in.");
    if (step === 1 && types.length === 0) return setError("Pick at least one.");
    if (step < STEPS.length - 1) return go(step + 1);
    finish(false);
  };

  const toggle = (id, on) => {
    setError(null);
    setPicked(on ? EMAIL_TYPES.map((t) => t.id).filter((t) => t === id || types.includes(t)) : types.filter((t) => t !== id));
  };

  return (
    <section className="onboarding" aria-labelledby="onb-title">
      <p className="onb-count" aria-hidden="true">
        Step {step + 1} of {STEPS.length}
      </p>
      <ol className="onb-rail" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i <= step ? "is-on" : undefined}>
            <span />
          </li>
        ))}
      </ol>
      <form key={step} className={`onb-step ${back ? "a-slide-back" : "a-slide"}`} noValidate onSubmit={onSubmit}>
        <h2 id="onb-title" ref={heading} tabIndex={-1}>
          <span className="visually-hidden">
            Step {step + 1} of {STEPS.length}:{" "}
          </span>
          {STEPS[step].title}
        </h2>

        {step === 0 && (
          <>
            <p className="onb-lede">We’ll start you on what people in your year apply for.</p>
            <div className="onb-options two" role="radiogroup" aria-labelledby="onb-title">
              {YEARS.map((y) => (
                <label className="onb-option" key={y.id}>
                  <input
                    type="radio"
                    name="year"
                    value={y.id}
                    checked={year === y.id}
                    onChange={() => {
                      setYear(y.id);
                      setError(null);
                    }}
                  />
                  <span className="onb-text">
                    <strong>{y.label}</strong>
                  </span>
                </label>
              ))}
            </div>
            <div className="onb-name">
              <label htmlFor="onb-name">
                First name <span className="optional">(optional)</span>
              </label>
              <input id="onb-name" type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.currentTarget.value)} />
              <p className="hint">So your emails can say hello.</p>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <p className="onb-lede">
              {chosenYear ? `We’ve ticked what ${chosenYear.who} usually apply for. ` : ""}
              Change anything you like: your list opens on these too.
            </p>
            <div className="onb-options two" role="group" aria-labelledby="onb-title">
              {EMAIL_TYPES.map((t) => (
                <label className="onb-option" key={t.id}>
                  <input type="checkbox" name="types" value={t.id} checked={types.includes(t.id)} onChange={(e) => toggle(t.id, e.currentTarget.checked)} />
                  <span className="onb-text">
                    <strong>{t.label}</strong>
                    <span>{t.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <p className="onb-lede">You can change this any time in Settings.</p>
            <div className="onb-options" role="radiogroup" aria-labelledby="onb-title">
              {FREQUENCY_OPTIONS.map((o) => (
                <label className="onb-option" key={o.id}>
                  <input type="radio" name="frequency" value={o.id} checked={frequency === o.id} onChange={() => setFrequency(o.id)} />
                  <span className="onb-text">
                    <strong>{o.label}</strong>
                    <span>{o.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}

        {error && (
          <p className="onb-error" role="alert">
            {error}
          </p>
        )}
        <div className="onb-actions">
          <button type="submit" className="primary lift" disabled={busy}>
            {busy ? "Saving…" : STEPS[step].next}
          </button>
          {step > 0 && (
            <button type="button" className="secondary-plain press" disabled={busy} onClick={() => go(step - 1)}>
              Go back
            </button>
          )}
          <button type="button" className="link-button onb-skip" disabled={busy} onClick={() => finish(true)}>
            Skip for now
          </button>
        </div>
      </form>
    </section>
  );
}
