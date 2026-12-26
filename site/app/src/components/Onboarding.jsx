import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_TYPES, EMAIL_TYPES, FREQUENCY_OPTIONS, YEARS, pickType, typePicked } from "../lib/constants.js";
import { describeWhen, displayTitle, isOpenNow, notOpenYet } from "../lib/dates.js";
import { inSectors, SECTORS } from "../lib/sectors.js";
import { campusOf, kindsFor, SORTS } from "../lib/listings.js";

// Setting up, the first time someone opens their link. Signing up only asks
// for an email; once they're in, four short questions, one at a time: which
// lists they want (UK Finance, UK Law...), the year they're in, what to email
// them about (ticked for that year), and how often. Then their tracker. Asked until they finish or skip it, which
// saves what to email them about (`chosen` in /api/me).

const STEPS = [
  { title: "What are you looking for?", next: "Choose your year" },
  { title: "What year are you in?", next: "Choose topics" },
  { title: "What do you want emails about?", next: "Choose how often" },
  { title: "How often should we email you?", next: "Open my tracker" },
];

// The toast once they're set up, by how often they'll hear from us.
const DONE = {
  daily: "You’re all set. We’ll email you at 6am when something opens or is about to close.",
  weekly: "You’re all set. Your roundup comes on Mondays.",
  follows: "You’re all set. Tap “Tell me when it opens” or “Remind me before it closes” on a programme.",
  off: "You’re all set. Turn emails on any time in Settings.",
};

// Under the example email: when one comes, by how often they'll hear from us.
const WHEN = {
  daily: "Every morning at 6am",
  weekly: "Once a week, on Mondays",
  follows: "Only when something you follow opens or closes soon",
  off: "No emails. It’s all in your tracker",
};

/** The email these answers bring, from today's list, over the City. Wide screens only, and only a picture of the answers, so screen readers skip it. */
function Morning({ listings, name, types, sectors, frequency }) {
  const kinds = kindsFor(types);
  const mine = listings.filter((l) => l.active && kinds.has(l.kind) && inSectors(l, sectors) && !campusOf(l)).sort(SORTS.open);
  const open = mine.filter(isOpenNow);
  const follows = frequency === "follows";
  // One programme a firm, so one busy firm doesn't fill it.
  const rows = follows ? mine.filter(notOpenYet).slice(0, 1) : open.filter((l, i) => open.findIndex((o) => o.company === l.company) === i).slice(0, 4);
  return (
    <aside className="onb-morning night" aria-hidden="true">
      <div className={`onb-mail${frequency === "off" ? " is-off" : ""}`}>
        <p className="onb-from">
          <b>Ahmad’s Trackr</b> 6:00am
        </p>
        <p className="onb-hi">Good morning{name && `, ${name}`}.</p>
        <p className="onb-sum">{follows ? "One you follow has just opened." : `${open.length} open now in what you picked.`}</p>
        <ul>
          {rows.map((l) => {
            const when = !follows && describeWhen(l);
            return (
              <li key={l.key} className="a-rise">
                <b>{l.company}</b>
                <span>{displayTitle(l)}</span>
                <em className={when?.urgent ? "is-soon" : undefined}>{when ? when.label : "Open now"}</em>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="onb-when">{WHEN[frequency]}</p>
    </aside>
  );
}

export default function Onboarding({ onDone }) {
  const { data, setData, call, updateView, showToast } = useApp();
  const me = data.me;
  const [step, setStep] = useState(0);
  // Which way the last move went, so the next question slides in from that side.
  const [back, setBack] = useState(false);
  // Which lists: nothing's ticked for them, so nobody's put on one by accident.
  const [sectors, setSectors] = useState([]);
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
  // Law and engineering firms hardly run spring weeks: whatever the year, their internships and vacation schemes are ticked too.
  const usual = chosenYear?.types ?? DEFAULT_TYPES;
  const types = picked ?? (sectors.some((s) => ["law", "engineering"].includes(s)) ? pickType(usual, { id: "internships" }, true) : usual);

  const go = (to) => {
    setError(null);
    setBack(to < step);
    setStep(to);
    scrollTo({ top: 0 });
  };

  /** Saves the answers (all of them, or as far as they got when skipping) and opens the tracker. */
  const finish = async (skipped) => {
    const body = { name: name.trim(), types, ...(sectors.length ? { sectors } : {}), ...(year ? { year } : {}) };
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
    if (step === 0 && sectors.length === 0) return setError("Pick at least one list.");
    if (step === 1 && !year) return setError("Pick the year you’re in.");
    if (step === 2 && types.length === 0) return setError("Pick at least one.");
    if (step < STEPS.length - 1) return go(step + 1);
    finish(false);
  };

  const toggle = (t, on) => {
    setError(null);
    setPicked(pickType(types, t, on));
  };

  return (
    <section className="onboarding" aria-labelledby="onb-title">
      <div className="onb-ask">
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
            <p className="onb-lede">Pick as many as you like. Your tracker and your emails only cover these.</p>
            <div className="onb-options two" role="group" aria-labelledby="onb-title">
              {SECTORS.map((s) => (
                <label className="onb-option" key={s.id}>
                  <input
                    type="checkbox"
                    name="sectors"
                    value={s.id}
                    checked={sectors.includes(s.id)}
                    onChange={(e) => {
                      const on = e.currentTarget.checked;
                      setSectors((now) => SECTORS.map((x) => x.id).filter((id) => (id === s.id ? on : now.includes(id))));
                      setError(null);
                    }}
                  />
                  <span className="onb-text">
                    <strong>{s.label}</strong>
                    <span>{s.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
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

        {step === 2 && (
          <>
            <p className="onb-lede">
              {chosenYear ? `We’ve ticked what ${chosenYear.who} usually apply for. ` : ""}
              Change anything you like: your list opens on these too.
            </p>
            <div className="onb-options two" role="group" aria-labelledby="onb-title">
              {EMAIL_TYPES.map((t) => (
                <label className="onb-option" key={t.id}>
                  <input type="checkbox" name="types" value={t.id} checked={typePicked(t, types)} onChange={(e) => toggle(t, e.currentTarget.checked)} />
                  <span className="onb-text">
                    <strong>{t.label}</strong>
                    <span>{t.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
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
      </div>
      <Morning listings={data.listings} name={name.trim()} types={types} sectors={sectors.length ? sectors : null} frequency={frequency} />
    </section>
  );
}
