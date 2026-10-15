import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { PIPELINE, STATUS_LABELS } from "../lib/constants.js";
import { SORTS } from "../lib/listings.js";
import { BASE, GLIDE } from "../lib/motion.js";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

/** My applications: everything you're tracking, grouped by stage, furthest along first. Cards glide between stages. */
export default function Pipeline() {
  const { data, updateView } = useApp();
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
      <div id="pipeline">
        {tracked.length === 0 ? (
          <motion.div className="empty empty-start" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: BASE }}>
            <p>Nothing here yet. Set a listing's status to Applied (or anything else) and it shows up here, grouped by stage.</p>
            <button type="button" className="button" onClick={() => updateView({ tab: "browse" })}>
              Browse opportunities
            </button>
          </motion.div>
        ) : (
          <AnimatePresence initial={false}>
            {sections.map(([status, items]) => (
              <motion.section key={status} className={`stage stage-${status}`} layout="position" transition={GLIDE} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
                <h2>
                  {STATUS_LABELS[status]}
                  <motion.span key={items.length} className="count" initial={{ opacity: 0, y: -8, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
                    {" "}
                    {items.length}
                  </motion.span>
                </h2>
                <ol className="cards">
                  <AnimatePresence initial={false}>
                    {items.map((l, i) => (
                      <Card key={l.key} listing={l} index={i} />
                    ))}
                  </AnimatePresence>
                </ol>
              </motion.section>
            ))}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
