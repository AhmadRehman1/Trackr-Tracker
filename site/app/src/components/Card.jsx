import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { NEXT_STEP_LABELS, STATUS_LABELS } from "../lib/constants.js";
import { daysUntil, describeWhen, displayTitle, isRegisterInterest, relativeDay } from "../lib/dates.js";
import { isNew, statusMatches } from "../lib/listings.js";
import { BASE, GLIDE, reveal } from "../lib/motion.js";

/**
 * One listing: firm, title (linking to the firm's page), what it is, how to
 * apply, and your status, next-step date and note. In a list it glides to
 * its new place when the list changes, and between stages in My applications.
 */
export default function Card({ listing, index = 0 }) {
  const { data, view, saveProgress, showToast } = useApp();
  const progress = data.progress[listing.key];
  const status = progress?.status ?? "not_started";
  const when = describeWhen(listing);
  const [noteOpen, setNoteOpen] = useState(!!progress?.note);
  const card = useRef(null);

  const onStatus = (e) => {
    const next = e.target.value;
    // Undo goes back to the status the card showed, even after two quick changes.
    const before = status;
    saveProgress(listing.key, { status: next });
    // A brief accent outline, so you see which card changed.
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    card.current?.animate?.([{ borderColor: accent, boxShadow: `0 0 0 2px ${accent}` }, { borderColor: accent, boxShadow: "0 0 0 0 transparent" }], { duration: 900, easing: "ease-out" });
    // If the card is about to leave this list, say where it went, with an undo.
    if (view.tab === "browse" && !statusMatches(next, view.status)) {
      showToast(`${listing.company} moved to ${STATUS_LABELS[next]}.`, () => saveProgress(listing.key, { status: before }));
    }
  };

  const link = /^https?:\/\//i.test(listing.url ?? "") ? { href: listing.url } : {};
  const classes = ["card", listing.notOnTrackr && "star-card", (status === "not_interested" || status === "rejected") && "is-done"].filter(Boolean).join(" ");

  return (
    <motion.li
      ref={card}
      layout="position"
      layoutId={`card-${listing.key}`}
      className={classes}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0, transition: { ...BASE, delay: Math.min(index, 10) * 0.05 } }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
      transition={GLIDE}
    >
      <div className="card-head">
        <div className="firm-line">
          <span className="firm">{listing.company}</span>
          {listing.notOnTrackr && <span className="badge star">Not on The Trackr</span>}
          {isRegisterInterest(listing) && <span className="badge register">Register interest</span>}
          {listing.active && isNew(listing, data.firstUpload) && <span className="badge new">New</span>}
          {!listing.active && <span className="badge closed">Closed</span>}
        </div>
        {when && <span className={`when${when.urgent ? " urgent" : when.soon ? " soon" : ""}`}>{when.label}</span>}
      </div>
      <a className="title" target="_blank" rel="noopener noreferrer" {...link}>
        {displayTitle(listing)}
        <span className="visually-hidden"> (opens in a new tab)</span>
      </a>
      <div className="meta">
        {listing.kind && <span className="kind">{listing.kind}</span>}
        {[(listing.details ?? "").replace(/^Register interest( · )?/, ""), listing.via && `via ${listing.via}`].filter(Boolean).map((part) => (
          <span key={part}>{part}</span>
        ))}
      </div>
      <Apply app={listing.apply} />
      <div className="actions">
        <label className="status">
          <span className="visually-hidden">Status</span>
          <select value={status} data-status={status} onChange={onStatus}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {!noteOpen && (
          <button
            className="note-toggle"
            type="button"
            onClick={() => {
              setNoteOpen(true);
              requestAnimationFrame(() => document.getElementById(`note-${listing.key}`)?.focus());
            }}
          >
            Add note
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {NEXT_STEP_LABELS[status] && <NextStep key="next" listing={listing} status={status} nextStep={progress?.nextStep ?? null} />}
        {["online_test", "interview"].includes(status) && listing.apply?.practice?.length > 0 && (
          <motion.div key="practice" className="practice-quick" {...reveal}>
            <span className="label">Practice </span>
            {listing.apply.practice.map((p) => (
              <PracticeItem key={p.label} p={p} />
            ))}
          </motion.div>
        )}
        {noteOpen && (
          <motion.label key="note" className="note" {...reveal}>
            <span className="visually-hidden">Notes</span>
            <textarea
              id={`note-${listing.key}`}
              rows={2}
              maxLength={2000}
              placeholder="e.g. used CV v3, HireVue done 12 Oct"
              defaultValue={progress?.note ?? ""}
              onChange={(e) => saveProgress(listing.key, { note: e.target.value }, 700)}
            />
          </motion.label>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

/** "Next step" date for listings in progress: when the test is due or the interview is. */
function NextStep({ listing, status, nextStep }) {
  const { saveProgress } = useApp();
  const [label] = NEXT_STEP_LABELS[status];
  const days = nextStep ? daysUntil(nextStep) : null;
  return (
    <motion.div className="next-row" {...reveal}>
      <label className="next">
        <span className="next-label">{label}</span>
        <input type="date" defaultValue={nextStep ?? ""} onChange={(e) => saveProgress(listing.key, { nextStep: e.target.value || null })} />
      </label>
      <AnimatePresence>
        {nextStep && (
          <motion.span key={nextStep} className={`next-badge${days <= 1 && days >= 0 ? " urgent" : ""}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            {relativeDay(nextStep)}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** How to apply: what to submit, the stages, the firm's assessments, flags and practice. Opens smoothly. */
function Apply({ app }) {
  const [open, setOpen] = useState(false);
  const summary = app?.applyWith ? `How to apply: ${app.applyWith}` : "How to apply";
  return (
    <div className="apply">
      <button type="button" className="apply-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <motion.span className="apply-caret" aria-hidden="true" animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.25 }}>
          ▸
        </motion.span>
        {summary}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="apply-wrap" {...reveal}>
            <div className="apply-body">
              {!app ? (
                <span className="hint">Requirements not listed, so check the listing.</span>
              ) : (
                <>
                  {app.applyWith && <Line label="Apply with" value={app.applyWith} />}
                  {app.then && <Line label="Then" value={app.then} />}
                  {app.assessment && (
                    <div>
                      <span className="label">Assessments </span>
                      {app.assessment}
                    </div>
                  )}
                  {app.flags?.length > 0 && (
                    <div>
                      {app.flags.map((f) => (
                        <span key={f.text} className={`flag ${f.tone ?? ""}`}>
                          {f.text}
                        </span>
                      ))}
                    </div>
                  )}
                  {app.note && <div>{app.note}</div>}
                  {app.practice?.length > 0 && (
                    <div className="practice">
                      <span className="label">{practiceHeading(app.practice)} </span>
                      {app.practice.map((p) => (
                        <PracticeItem key={p.label} p={p} />
                      ))}
                    </div>
                  )}
                  {app.inferred && <div className="hint">From the listing text, so double-check.</div>}
                  {app.credit && <div className="hint">{app.credit}</div>}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function practiceHeading(practice) {
  const named = practice.filter((p) => p.named).length;
  return named === practice.length ? "Prepare" : named === 0 ? "General practice (the firm's test provider isn't confirmed)" : "Practice";
}

function Line({ label, value }) {
  return (
    <div>
      <span className="label">{label} </span>
      <strong>{value}</strong>
    </div>
  );
}

/** A practice link, or a plain tip for providers with no official practice. */
function PracticeItem({ p }) {
  if (!p.url || !/^https:\/\//.test(p.url)) return <span className="tip">{p.label}</span>;
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer">
      {p.label}
    </a>
  );
}

export function SkeletonCard() {
  return (
    <li className="card skeleton" aria-hidden="true">
      <span className="sk" style={{ width: "38%" }} />
      <span className="sk" style={{ width: "72%" }} />
      <span className="sk" style={{ width: "26%" }} />
    </li>
  );
}
