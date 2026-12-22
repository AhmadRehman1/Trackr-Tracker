import { memo, useEffect, useRef, useState } from "react";
import { ADD_DATE_LABELS, NEXT_STAGE, NEXT_STEP_LABELS, STATUS_LABELS } from "../lib/constants.js";
import { describeWhen, deadlineStatus, displayTitle, notOpenYet } from "../lib/dates.js";
import { isWholeDate, stepWords } from "../lib/board.js";
import { firmPath } from "../lib/firms.js";
import { bestRun, firmDrills } from "../lib/firm-drills.js";
import { Reveal, stagger } from "../lib/motion.jsx";

// Which cards are open, kept outside them: a card that moves to another
// stage is drawn again there, and opens as you left it.
export const openCards = new Set();
// How long after the last key a stage picked with the keyboard is taken.
const KEYS_MS = 600;

/**
 * One application on the board: the firm, the programme, what's next and
 * when, and its stage. Everything else (the date, practice, notes, the
 * closing date) is behind "Details", so a stage reads at a glance.
 * `onMove(listing, stage)` is the one way it changes stage, whether from the
 * menu, the button or a drag.
 */
function BoardCard({ listing, progress, onMove, saveProgress, showToast, index = 0, demo = false }) {
  const { status = "not_started", nextStep = null, note = "", follow = false } = progress ?? {};
  const [open, setOpenState] = useState(() => openCards.has(listing.key));
  const setOpen = (next) => {
    if (next) openCards.add(listing.key);
    else openCards.delete(listing.key);
    setOpenState(next);
  };
  const title = displayTitle(listing);
  const named = <span className="visually-hidden">: {title}</span>;
  const dated = NEXT_STEP_LABELS[status];
  const step = dated && nextStep ? stepWords(status, nextStep) : null;
  const next = NEXT_STAGE[status];
  const page = firmPath(listing.company);
  const link = /^https?:\/\//i.test(listing.url ?? "") ? { href: listing.url } : {};
  // Applied already, so the closing date is only background: with the details.
  const when = describeWhen(listing)?.label ?? (listing.active ? deadlineStatus(listing).label : null);
  const drills = status === "online_test" ? firmDrills(listing.company) : null;
  const practice = ["online_test", "interview"].includes(status) ? (listing.apply?.practice ?? []) : [];

  // On a keyboard a closed menu changes at each arrow or letter: wait until
  // the keys stop, so Applied to Interview doesn't stop at Online test on the
  // way, and typing "Interview" isn't cut short at the I.
  const keyed = useRef({ at: 0, timer: null, to: null });
  const settle = () => {
    const { timer, to } = keyed.current;
    clearTimeout(timer);
    keyed.current = { at: 0, timer: null, to: null };
    if (to) onMove(listing, to);
  };
  const settleNow = useRef(settle);
  settleNow.current = settle;
  useEffect(() => () => settleNow.current(), []);
  const onStage = (e) => {
    const to = e.target.value;
    clearTimeout(keyed.current.timer);
    if (Date.now() - keyed.current.at > KEYS_MS) return onMove(listing, to);
    keyed.current.to = to;
    keyed.current.timer = setTimeout(settle, KEYS_MS);
  };

  // Changed from outside its own box (a pasted invite, Undo, another tab): the boxes say so too, unless you're in one.
  const boxes = useRef(null);
  useEffect(() => {
    for (const [sel, value] of [["textarea", note], ['input[type="date"]', nextStep ?? ""]]) {
      const el = boxes.current?.querySelector(sel);
      if (el && el !== document.activeElement && el.value !== value) el.value = value;
    }
  }, [note, nextStep, open]);

  const onDate = (e) => {
    const value = e.target.value;
    if (value && !isWholeDate(value)) return;
    if ((value || null) !== nextStep) saveProgress(listing.key, { nextStep: value || null }, 500);
  };
  const onFollow = () => {
    saveProgress(listing.key, { follow: !follow });
    showToast(follow ? `No email when ${listing.company} opens, then.` : `We’ll email you the morning ${listing.company} opens.`);
  };

  return (
    <li ref={boxes} id={`card-${listing.key}`} data-card={listing.key} data-flip={listing.key} className={`card a-card board-card${open ? " is-open" : ""}`} style={stagger(index, 10)}>
      <div className="bc-head">
        {page ? (
          <a className="firm" href={page}>
            {listing.company}
          </a>
        ) : (
          <span className="firm">{listing.company}</span>
        )}
        <button type="button" className="bc-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Less" : "Details"}
          <span className="visually-hidden"> about {title}</span>
        </button>
      </div>
      <a className="title" target="_blank" rel="noopener noreferrer" {...link}>
        {title}
        <span className="visually-hidden"> (opens in a new tab)</span>
      </a>
      {step && (
        <p key={nextStep} className={`bc-step a-fade${step.urgent ? " urgent" : ""}`}>
          <strong>{step.when}</strong> {step.what}
        </p>
      )}
      {dated && !step && !open && (
        <button
          type="button"
          className="note-toggle bc-add"
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => document.getElementById(`next-${listing.key}`)?.focus());
          }}
        >
          {ADD_DATE_LABELS[status]}
          {named}
        </button>
      )}
      {note && !open && <p className="bc-note">{note}</p>}
      <div className="board-actions">
        {next && (
          <button type="button" className="move-toggle" onClick={() => onMove(listing, next)}>
            Move to {STATUS_LABELS[next]}
            {named}
          </button>
        )}
        <label className="status">
          <span className="visually-hidden">Status</span>
          <select value={status} title="Move to another stage" data-status={status} onChange={onStage} onKeyDown={(e) => (keyed.current.at = e.key === "Enter" ? 0 : Date.now())} onBlur={settle}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Reveal show={open} className="bc-details">
        {dated && (
          <label className="next" htmlFor={`next-${listing.key}`}>
            <span className="next-label">{dated[0]}</span>
            <input id={`next-${listing.key}`} type="date" max="2099-12-31" defaultValue={nextStep ?? ""} onChange={onDate} />
          </label>
        )}
        {(drills || practice.length > 0) && (
          <div className="practice-quick">
            {drills && (
              <span className="practice-line practice-ours">
                <span className="label">Practise here </span>
                {drills.drills.slice(0, 3).map((d) => {
                  // Done before on this device: your best so far beside it.
                  const best = bestRun(d.slug);
                  return (
                    <a key={d.slug} href={`/practice/${d.slug}`}>
                      {d.name}
                      {best && <span className="practice-best"> · best {best}</span>}
                    </a>
                  );
                })}
                <a href={`/practice#firm-${drills.slug}`}>{drills.drills.length > 3 ? `All ${drills.drills.length} for ${drills.name}` : `More on ${drills.name}’s test`}</a>
              </span>
            )}
            {practice.length > 0 && (
              <span className="practice-line">
                <span className="label">{drills ? "From the test provider " : "Practice "}</span>
                {practice.map((p) =>
                  /^https:\/\//.test(p.url ?? "") ? (
                    <a key={p.label} href={p.url} target="_blank" rel="noopener noreferrer">
                      {p.label}
                    </a>
                  ) : (
                    <span key={p.label} className="tip">
                      {p.label}
                    </span>
                  ),
                )}
              </span>
            )}
          </div>
        )}
        <label className="note">
          <span className="note-label">Notes</span>
          <textarea rows={3} maxLength={2000} placeholder="e.g. used CV v3, HireVue done 12 Oct" defaultValue={note} onChange={(e) => saveProgress(listing.key, { note: e.target.value }, 700)} />
        </label>
        {when && <p className="bc-when">{when}</p>}
        {!demo && listing.active && notOpenYet(listing) && !["rejected", "not_interested"].includes(status) && (
          <button type="button" className="follow-toggle" aria-pressed={follow} onClick={onFollow}>
            {follow ? "We’ll email you when it opens" : "Tell me when it opens"}
            {named}
          </button>
        )}
      </Reveal>
    </li>
  );
}

// Only the card that changed is drawn again; `index` only staggers its entrance.
export default memo(BoardCard, (a, b) => a.listing === b.listing && a.progress === b.progress && a.onMove === b.onMove && a.saveProgress === b.saveProgress && a.showToast === b.showToast && a.demo === b.demo);
