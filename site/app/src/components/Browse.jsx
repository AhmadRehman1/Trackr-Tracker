import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { PREVIEW_COUNT, TOGGLES, TYPES } from "../lib/constants.js";
import { filtersOn, matchingListings } from "../lib/listings.js";
import { FAST, GLIDE } from "../lib/motion.js";
import Card, { SkeletonCard } from "./Card.jsx";

/** The Opportunities tab: search, type and filter chips, the list. */
export default function Browse() {
  const { data, view, updateView, demo } = useApp();
  const [showAll, setShowAll] = useState(false);
  const matches = useMemo(() => (data ? matchingListings(data, view) : null), [data, view]);
  const filtered = filtersOn(view);
  const smallerShown = data?.listings.some((l) => l.active && l.notOnTrackr);
  const clear = () => updateView({ q: "", type: "all", smaller: false, openNow: false, soon: false, fresh: false, status: "todo" });
  // On the live list for visitors, a taste first, so the rest of the page is reachable.
  const shown = matches && demo && !showAll ? matches.slice(0, PREVIEW_COUNT) : matches;

  return (
    <section id="browse" role="tabpanel" aria-labelledby="tab-browse">
      <div className="controls">
        <label className="search">
          <span className="visually-hidden">Search</span>
          <input id="q" type="search" placeholder="Search firms, programmes, details…" autoComplete="off" value={view.q} onChange={(e) => updateView({ q: e.target.value })} />
        </label>
        <div className="chips" id="type-chips" role="group" aria-label="Type">
          {TYPES.map((t) => (
            <Chip key={t.id} pressed={view.type === t.id} onClick={() => updateView({ type: t.id })} group="type" data-type={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Show only">
          {TOGGLES.filter((t) => t.id !== "smaller" || smallerShown).map((t) => (
            <Chip key={t.id} pressed={!!view[t.id]} onClick={() => updateView({ [t.id]: !view[t.id] })} data-toggle={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        <div className="row">
          <label>
            Show{" "}
            <select id="status-filter" value={view.status} onChange={(e) => updateView({ status: e.target.value })}>
              <option value="todo">To do</option>
              <option value="active">In progress</option>
              <option value="finished">Offers &amp; rejections</option>
              <option value="not_interested">Not interested</option>
              <option value="all">Everything</option>
            </select>
          </label>
          <label>
            Sort{" "}
            <select id="sort" value={view.sort} onChange={(e) => updateView({ sort: e.target.value })}>
              <option value="date">Soonest first</option>
              <option value="new">Newest first</option>
              <option value="firm">Firm A–Z</option>
            </select>
          </label>
        </div>
      </div>
      <div className="summary-row">
        <p className="summary" id="summary">
          {matches ? `${matches.length} ${matches.length === 1 ? "listing" : "listings"}` : "Loading listings"}
        </p>
        <AnimatePresence>
          {filtered && (
            <motion.button type="button" className="link-button" id="clear-filters" onClick={clear} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
              Clear filters
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <ol className="cards" id="cards">
        {!shown ? (
          Array.from({ length: 5 }, (_, i) => <SkeletonCard key={i} />)
        ) : (
          <AnimatePresence initial={false}>
            {shown.length === 0 ? (
              <motion.li key="empty" className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }} exit={{ opacity: 0 }}>
                {filtered ? "Nothing matches these filters. " : "Nothing here yet."}
                {filtered && (
                  <button type="button" className="link-button" onClick={clear}>
                    Clear filters
                  </button>
                )}
              </motion.li>
            ) : (
              shown.map((l, i) => <Card key={l.key} listing={l} index={i} />)
            )}
            {shown.length < matches.length && (
              <motion.li key="show-all" layout="position" className="show-all" transition={GLIDE}>
                <motion.button type="button" className="button" whileTap={{ scale: 0.96 }} onClick={() => setShowAll(true)}>
                  Show all {matches.length}
                </motion.button>
              </motion.li>
            )}
          </AnimatePresence>
        )}
      </ol>
    </section>
  );
}

/** A filter chip whose pressed state fades in. */
function Chip({ pressed, onClick, children, ...rest }) {
  return (
    <motion.button type="button" className="chip" aria-pressed={pressed} onClick={onClick} whileHover={{ y: -1 }} whileTap={{ scale: 0.92 }} transition={{ duration: 0.15 }} {...rest}>
      {children}
    </motion.button>
  );
}
