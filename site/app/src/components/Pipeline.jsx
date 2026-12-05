import { useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { PIPELINE, STATUS_LABELS } from "../lib/constants.js";
import { SORTS } from "../lib/listings.js";
import { Reveal, useGlide } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

// The stages still in play. Rejected and Not interested are out of the way,
// behind one quiet button under the board.
const CLOSED = ["rejected", "not_interested"];
// Furthest along first on phones; read left to right on wide screens (styles.css orders them).
const ACTIVE = PIPELINE.filter((s) => !CLOSED.includes(s));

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
    <section key={status} data-flip={`stage-${status}`} className={`stage stage-${status}${items.length ? "" : " is-empty"} a-fade`}>
      <h2>
        {STATUS_LABELS[status]}
        <span key={items.length} className="count a-tick">
          {" "}
          {items.length}
        </span>
      </h2>
      {items.length ? (
        <ol className="cards">
          {items.map((l, i) => (
            <Card key={l.key} listing={l} progress={data.progress[l.key]} firstUpload={data.firstUpload} saveProgress={saveProgress} showToast={showToast} index={i} demo={demo} board />
          ))}
        </ol>
      ) : (
        <p className="stage-empty">None yet.</p>
      )}
    </section>
  );
  return (
    <section id="mine" role="tabpanel" aria-labelledby="tab-mine">
      <StatsBar />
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

