import { useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { NEXT_STEP_LABELS, PIPELINE, SOON_DAYS, STATUS_LABELS } from "../lib/constants.js";
import { daysUntil, displayTitle, dueLabel } from "../lib/dates.js";
import { SORTS } from "../lib/listings.js";
import { flash, Reveal, reducedMotion, useGlide } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

// The stages still in play. Rejected and Not interested are out of the way,
// behind one quiet button under the board.
const CLOSED = ["rejected", "not_interested"];
// Furthest along first on phones; read left to right on wide screens (styles.css orders them).
const ACTIVE = PIPELINE.filter((s) => !CLOSED.includes(s));
// Said once under a stage's heading, not on every card in it.
const STAGE_NOTES = { online_test: "Tests usually expire 2–7 days after the invite." };
// What an empty stage is for (wide screens show every stage, so the board keeps its shape).
const STAGE_EMPTY = {
  applied: "Nothing applied for yet. Set a listing to Applied and it lands here.",
  online_test: "No tests yet. Move a card here when the invite arrives.",
  interview: "No interviews yet. Move a card here when you’re invited.",
  offer: "No offers yet. This is where they land.",
};

/** My applications: what you're still in for, one column per stage. Cards glide between stages. */
export default function Pipeline() {
  const { data, updateView, saveProgress, showToast, demo } = useApp();
  const board = useRef(null);
  const [showClosed, setShowClosed] = useState(false);
  useGlide(board);
  if (!data) {
    return (
      <section id="mine" role="tabpanel" aria-labelledby="tab-mine">
        <ol className="cards">{Array.from({ length: 3 }, (_, i) => <SkeletonCard key={i} />)}</ol>
      </section>
    );
  }
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const nextStepOf = (key) => data.progress[key]?.nextStep ?? null;
  const tracked = data.listings.filter((l) => statusOf(l.key) !== "not_started");
  const byNextStep = (a, b) => (nextStepOf(a.key) ?? "9999").localeCompare(nextStepOf(b.key) ?? "9999") || SORTS.date(a, b);
  const inStage = (status) => tracked.filter((l) => statusOf(l.key) === status).sort(byNextStep);
  const active = tracked.filter((l) => !CLOSED.includes(statusOf(l.key)));
  const closed = tracked.filter((l) => CLOSED.includes(statusOf(l.key)));
  const stage = (status, items) => (
    <section key={status} id={`stage-${status}`} data-flip={`stage-${status}`} className={`stage stage-${status}${items.length ? "" : " is-empty"} a-fade`}>
      <h2>
        {STATUS_LABELS[status]}
        <span key={items.length} className="count a-tick">
          {" "}
          {items.length}
        </span>
      </h2>
      {STAGE_NOTES[status] && items.length > 0 && <p className="stage-note">{STAGE_NOTES[status]}</p>}
      {items.length ? (
        <ol className="cards">
          {items.map((l, i) => (
            <Card key={l.key} listing={l} progress={data.progress[l.key]} firstUpload={data.firstUpload} saveProgress={saveProgress} showToast={showToast} index={i} demo={demo} board />
          ))}
        </ol>
      ) : (
        <p className="stage-empty">{STAGE_EMPTY[status] ?? "Nothing here yet."}</p>
      )}
    </section>
  );
  return (
    <section id="mine" role="tabpanel" aria-labelledby="tab-mine">
      <StatsBar band />
      {active.length > 0 && <UpNext items={active.filter((l) => nextStepOf(l.key) && daysUntil(nextStepOf(l.key)) <= SOON_DAYS).sort(byNextStep)} statusOf={statusOf} nextStepOf={nextStepOf} />}
      {active.length > 0 && (
        // Phones stack the stages, so a long Applied list would bury Interview and Offer: jump to each.
        <nav className="stage-jump" aria-label="Stages">
          {ACTIVE.map((status) => {
            const n = inStage(status).length;
            return (
              n > 0 && (
                <button key={status} type="button" onClick={() => go(`stage-${status}`)}>
                  {STATUS_LABELS[status]} <span className="count">{n}</span>
                </button>
              )
            );
          })}
        </nav>
      )}
      <div id="pipeline" ref={board}>
        {active.length === 0 ? (
          // Nothing tracked yet, or everything tracked is rejected or not interested: one empty state, two wordings.
          <div className="empty empty-start a-fade">
            <p>{closed.length ? "Nothing in progress. Find the next one to apply for." : "Nothing here yet. Set a listing’s status to Applied (or anything else) and it shows up here, grouped by stage."}</p>
            <button type="button" className="button" onClick={() => updateView({ tab: "browse" })}>
              Browse opportunities
            </button>
          </div>
        ) : (
          ACTIVE.map((status) => stage(status, inStage(status)))
        )}
      </div>
      {closed.length > 0 && (
        <div className="closed-stages">
          <button type="button" className="closed-toggle" aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)}>
            <span className="apply-caret" aria-hidden="true">
              ▸
            </span>
            Rejected and not interested <span className="count">{closed.length}</span>
          </button>
          <Reveal show={showClosed} className="closed-wrap">
            <div className="closed-board">{CLOSED.map((status) => inStage(status).length > 0 && stage(status, inStage(status)))}</div>
          </Reveal>
        </div>
      )}
    </section>
  );
}


/** Scrolls to a stage or card (the address's # holds the tracker's link, so no anchors) and outlines a card. */
function go(id) {
  const el = document.getElementById(id);
  el?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
  if (id.startsWith("card-")) flash(el);
}

/** "Up next": tests, interviews and other next steps that are overdue or due in the next week, soonest first. */
function UpNext({ items, statusOf, nextStepOf }) {
  if (!items.length) return null;
  return (
    <section className="up-next a-fade" aria-labelledby="up-next-h">
      <h2 id="up-next-h">Up next</h2>
      <ol>
        {items.map((l) => {
          const day = nextStepOf(l.key);
          return (
            <li key={l.key}>
              <span className={`due${daysUntil(day) <= 1 ? " urgent" : ""}`}>{dueLabel(day)}</span>
              <span className="what">{NEXT_STEP_LABELS[statusOf(l.key)][1]}</span>
              <button type="button" className="up-next-go" onClick={() => go(`card-${l.key}`)}>
                {l.company}
                <span className="visually-hidden">: {displayTitle(l)}</span>
              </button>
              <span className="up-next-title">{displayTitle(l)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
