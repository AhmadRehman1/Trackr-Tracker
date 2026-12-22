import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NEXT_STEP_LABELS, STATUS_LABELS } from "../lib/constants.js";
import { isWholeDate } from "../lib/board.js";
import { daysUntil, displayTitle } from "../lib/dates.js";
import { noteFor, readInvite } from "../lib/invite.js";
import { reducedMotion } from "../lib/motion.jsx";

// "Paste an invite email": the email goes in the box, lib/invite.js reads it
// here on the device (it's never sent), and what it found is laid out to
// check: which application, the stage, the date and a line for the notes,
// with the words it came from. Nothing changes until it's saved, and that
// can be undone. Its code is fetched on its own, when My applications opens
// (Pipeline.jsx), so the list doesn't carry it.

const STAGES = ["online_test", "interview", "offer", "rejected"];
const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const inFull = (date) => LONG.format(new Date(`${date}T00:00:00Z`));
/** "today", "tomorrow", "in 17 days", "3 days ago". */
const fromNow = (date) => {
  const n = daysUntil(date);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? `in ${n} days` : n === -1 ? "yesterday" : `${-n} days ago`;
};
const CLOSE_MS = 240; // styles.css: the exit

const EMPTY = { key: "", stage: "", date: "", note: "" };

/** What the form starts as: everything the email said, and nothing it didn't. */
function startFrom(found, progress) {
  if (!found) return EMPTY;
  const key = found.listings[0]?.key ?? "";
  const now = progress[key]?.status;
  // With no stage in it, the one it's at: a date for a test you're already down for.
  const stage = found.stage?.id ?? (STAGES.includes(now) ? now : "");
  const date = found.dates[0];
  return { key, stage, date: date?.date ?? "", note: noteFor(found, stage, date) };
}

export default function Invite({ data, initial = "", onSave, onClose }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState(null);
  const dialog = useRef(null);
  const box = useRef(null);
  const heading = useRef(null);
  // What the tracker had when it opened: a save elsewhere meanwhile doesn't redo the form under you.
  const [{ listings, progress }] = useState(data);
  const found = useMemo(() => (text.trim() ? readInvite(text, { listings, progress }) : null), [text, listings, progress]);
  const [form, setForm] = useState(() => startFrom(found, progress));
  const read = text.trim().length > 40;

  useLayoutEffect(() => {
    const d = dialog.current;
    d.showModal();
    document.documentElement.classList.add("assistant-locked");
    // Straight to the box to paste in; with an email already in it, to what was found.
    if (initial) heading.current?.focus();
    else if (matchMedia("(pointer: fine)").matches) box.current?.focus();
    else d.querySelector(".invite-paste")?.focus();
    return () => document.documentElement.classList.remove("assistant-locked");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const leaving = useRef(null);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const close = (then) => {
    if (leaving.current) return;
    const done = () => {
      dialog.current?.close();
      onClose();
      then?.();
    };
    if (reducedMotion()) return done();
    dialog.current.classList.add("is-closing");
    leaving.current = setTimeout(done, CLOSE_MS);
  };

  const take = (value, andLook = false) => {
    setText(value);
    setError(null);
    setForm(startFrom(value.trim() ? readInvite(value, { listings, progress }) : null, progress));
    // Pasted: on to what it says. Typed: the box keeps the focus.
    if (andLook) requestAnimationFrame(() => heading.current?.focus());
  };
  const fromClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText();
      if (value.trim()) take(value, true);
      else setError("There’s no text on your clipboard. Copy the email first.");
    } catch {
      setError("Your browser didn’t allow that. Press and hold in the box below, then choose Paste.");
      box.current?.focus();
    }
  };

  const change = (part) => {
    setError(null);
    setForm((f) => {
      const next = { ...f, ...part };
      // The note follows the stage and the date until it's been written in.
      const said = (x) => noteFor(found, x.stage, found.dates.find((d) => d.date === x.date));
      if (!("note" in part) && f.note === said(f)) next.note = said(next);
      return next;
    });
  };

  const chosen = listings.find((l) => l.key === form.key);
  const at = progress[form.key]?.status ?? "not_started";
  const dated = !!NEXT_STEP_LABELS[form.stage];
  const picked = found?.dates.find((d) => d.date === form.date);
  const others = found?.dates.filter((d) => d.date !== form.date) ?? [];
  // The firm's programmes first, then what else you're in for.
  const theirs = found?.listings ?? [];
  const rest = listings.filter((l) => ["applied", "online_test", "interview"].includes(progress[l.key]?.status) && !theirs.includes(l));
  const named = (l) => `${l.company}: ${displayTitle(l)}${STATUS_LABELS[progress[l.key]?.status] && progress[l.key].status !== "not_started" ? ` (${STATUS_LABELS[progress[l.key].status]})` : ""}`;

  const save = (e) => {
    e.preventDefault();
    if (!chosen) return setError("Choose which application it’s about.");
    if (!form.stage) return setError("Choose the stage it’s at.");
    if (dated && form.date && !isWholeDate(form.date)) return setError("That date isn’t finished. Check the year.");
    close(() => onSave({ listing: chosen, status: form.stage, nextStep: dated && form.date ? form.date : undefined, note: dated ? form.note.trim() : "" }));
  };

  return (
    <dialog
      ref={dialog}
      className="invite"
      aria-labelledby="invite-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      // A tap on the dimmed page around it closes it, unless there's an email in it to lose.
      onClick={(e) => e.target === e.currentTarget && !text && close()}
    >
      <div className="invite-bar">
        <h2 id="invite-title">Paste an invite email</h2>
        <button type="button" className="assistant-close" onClick={() => close()}>
          Close<span className="visually-hidden"> Paste an invite email</span>
        </button>
      </div>
      <form className="invite-body" noValidate onSubmit={save}>
        {!read && (
          <>
            <p className="invite-intro">Copy the whole email from the firm, with its subject. We’ll find the application, the stage and the date for you to check.</p>
            {typeof navigator.clipboard?.readText === "function" && (
              <button type="button" className="button invite-paste press" onClick={fromClipboard}>
                Paste from clipboard
              </button>
            )}
          </>
        )}
        <label className={`invite-email${read ? " is-read" : ""}`}>
          <span>The email</span>
          <textarea
            ref={box}
            rows={read ? 2 : 7}
            value={text}
            spellCheck={false}
            autoComplete="off"
            aria-describedby="invite-private"
            onPaste={(e) => {
              // All of it at once: read it straight away, whatever was in the box.
              const value = e.clipboardData?.getData("text/plain") ?? "";
              if (value.trim().length < 40) return;
              e.preventDefault();
              take(value, true);
            }}
            onInput={(e) => take(e.currentTarget.value)}
          />
        </label>
        <p className="hint" id="invite-private">
          It’s read on this device and never sent to us. Only what you save goes in your tracker.
        </p>

        {read && !found && (
          <div className="invite-none a-fade" role="status">
            <h3 ref={heading} tabIndex={-1}>
              Nothing to go on in that
            </h3>
            <p>It doesn’t name a firm on the list, a stage or a date. Check it’s the whole email, with its subject.</p>
            <button
              type="button"
              className="button quiet"
              onClick={() => {
                take("");
                box.current?.focus();
              }}
            >
              Clear and paste again
            </button>
          </div>
        )}

        {read && found && (
          <div className="invite-found a-rise">
            <h3 ref={heading} tabIndex={-1}>
              Check what it says
            </h3>
            <label className="invite-row">
              <span>Application</span>
              <select value={form.key} onChange={(e) => change({ key: e.target.value })} aria-invalid={error && !chosen ? "true" : undefined}>
                {!form.key && <option value="">Choose the application</option>}
                {theirs.length > 0 && (
                  <optgroup label={found.company}>
                    {theirs.map((l) => (
                      <option key={l.key} value={l.key}>
                        {named(l)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {rest.length > 0 && (
                  <optgroup label={theirs.length ? "Your other applications" : "Your applications"}>
                    {rest.map((l) => (
                      <option key={l.key} value={l.key}>
                        {named(l)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {!theirs.length && <span className="hint">{rest.length ? "It doesn’t name a firm on the list, so pick the one it’s about." : "It doesn’t name a firm on the list. Set the programme to Applied in Opportunities first, then paste this again."}</span>}
            </label>

            <fieldset className="invite-row">
              <legend>Stage</legend>
              <div className="invite-stages">
                {(form.stage === "applied" ? ["applied", ...STAGES] : STAGES).map((s) => (
                  <label key={s}>
                    <input type="radio" name="invite-stage" value={s} checked={form.stage === s} onChange={() => change({ stage: s })} />
                    <span>{STATUS_LABELS[s]}</span>
                  </label>
                ))}
              </div>
              {found.stage && found.stage.id === form.stage && <q className="invite-said">{found.stage.said}</q>}
              {!found.stage && <span className="hint">The email doesn’t say, so check this one.</span>}
            </fieldset>

            {dated && (
              <div className="invite-row a-fade">
                <label htmlFor="invite-date">{NEXT_STEP_LABELS[form.stage][0]}</label>
                <div className="invite-date">
                  <input id="invite-date" type="date" max="2099-12-31" value={form.date} onChange={(e) => change({ date: e.target.value })} />
                  {isWholeDate(form.date) && (
                    <span className="invite-full">
                      {inFull(form.date)}, {fromNow(form.date)}
                    </span>
                  )}
                </div>
                {picked && picked.said !== found.stage?.said && <q className="invite-said">{picked.said}</q>}
                {picked?.counted && <span className="hint">{found.from === "email" ? "Counted from the day the email was sent." : "Counted from today. If the email came earlier, take those days off."}</span>}
                {!found.dates.length && <span className="hint">There’s no date in it that looks like yours. Add one if you have it.</span>}
                {others.length > 0 && (
                  <p className="invite-others">
                    Also in the email:{" "}
                    {others.map((d) => (
                      <button key={d.date} type="button" className="link-button" onClick={() => change({ date: d.date })}>
                        {inFull(d.date)}
                      </button>
                    ))}
                  </p>
                )}
              </div>
            )}

            {dated && (
              <label className="invite-row">
                <span>
                  Add to its notes <span className="invite-optional">(optional)</span>
                </span>
                <input type="text" maxLength={200} value={form.note} onInput={(e) => change({ note: e.currentTarget.value })} />
              </label>
            )}
          </div>
        )}
        <p className="invite-error" role="alert">
          {error}
        </p>
        {read && found && (
          <div className="invite-actions">
            <button type="submit" className="button press">
              {!form.stage || at === form.stage ? "Save to my tracker" : `Move to ${STATUS_LABELS[form.stage]}`}
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                take("");
                box.current?.focus();
              }}
            >
              Paste a different email
            </button>
          </div>
        )}
      </form>
    </dialog>
  );
}
