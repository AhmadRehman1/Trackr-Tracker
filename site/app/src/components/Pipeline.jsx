import { useRef } from "react";
import { useApp } from "../App.jsx";
import { PIPELINE, STATUS_LABELS } from "../lib/constants.js";
import { SORTS } from "../lib/listings.js";
import { useGlide } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

/** My applications: everything you're tracking, grouped by stage, furthest along first. Cards glide between stages. */
export default function Pipeline() {
  const { data, updateView, saveProgress, showToast, demo } = useApp();
  const board = useRef(null);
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
  const sections = PIPELINE.map((status) => [status, tracked.filter((l) => statusOf(l.key) === status).sort(byNextStep)]).filter(([, items]) => items.length);
  return (
    <section id="mine" role="tabpanel" aria-labelledby="tab-mine">
      <StatsBar />
      <div id="pipeline" ref={board}>
        {tracked.length === 0 ? (
          <div className="empty empty-start a-fade">
            <p>Nothing here yet. Set a listing’s status to Applied (or anything else) and it shows up here, grouped by stage.</p>
            <button type="button" className="button" onClick={() => updateView({ tab: "browse" })}>
              Browse opportunities
            </button>
          </div>
        ) : (
          sections.map(([status, items]) => (
            <section key={status} data-flip={`stage-${status}`} className={`stage stage-${status} a-fade`}>
              <h2>
                {STATUS_LABELS[status]}
                <span key={items.length} className="count a-tick">
                  {" "}
                  {items.length}
                </span>
              </h2>
              <ol className="cards">
                {items.map((l, i) => (
                  <Card key={l.key} listing={l} progress={data.progress[l.key]} firstUpload={data.firstUpload} saveProgress={saveProgress} showToast={showToast} index={i} demo={demo} />
                ))}
              </ol>
            </section>
          ))
        )}
      </div>
    </section>
  );
}
