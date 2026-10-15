import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { PREVIEW_COUNT, TOGGLES, TYPES } from "../lib/constants.js";
import { campuses, filtersOn, matchingListings, openRank } from "../lib/listings.js";
import { FAST, GLIDE } from "../lib/motion.js";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

/**
 * The Opportunities tab: search, type and filter chips (a sticky sidebar on
 * wide screens), and the list. Sorted "Open first", the list is split into
 * what's taking applications now and what opens later.
 */
export default function Browse() {
  const { data, view, updateView, demo } = useApp();
  const [showAll, setShowAll] = useState(false);
  // On phones the filters fold away behind one button, so listings start near the top.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const matches = useMemo(() => (data ? matchingListings(data, view) : null), [data, view]);
  const filtered = filtersOn(view);
  const filterCount = [view.type !== "all", !!view.uni, view.smaller, view.openNow, view.soon, view.fresh, view.status !== "todo"].filter(Boolean).length;
  const smallerShown = data?.listings.some((l) => l.active && l.notOnTrackr);
  const unis = useMemo(() => (data ? campuses(data.listings.filter((l) => l.active)) : []), [data]);
  const clear = () => updateView({ q: "", type: "all", uni: "", smaller: false, openNow: false, soon: false, fresh: false, status: "todo" });
  // On the live list for visitors, a taste first, so the rest of the page is reachable.
  const shown = matches && demo && !showAll ? matches.slice(0, PREVIEW_COUNT) : matches;
  const grouped = view.sort === "open" && shown && matches;
  const groupCount = grouped ? [0, 1, 2].map((r) => matches.filter((l) => openRank(l) === r).length) : null;

  return (
    <section id="browse" className="browse" role="tabpanel" aria-labelledby="tab-browse">
      <aside className={`controls${filtersOpen ? " open" : ""}`} aria-label="Filters">
        <label className="search">
          <span className="visually-hidden">Search</span>
          <input id="q" type="search" placeholder="Search listings" autoComplete="off" value={view.q} onChange={(e) => updateView({ q: e.target.value })} />
        </label>
        <button type="button" className="filters-toggle" aria-expanded={filtersOpen} aria-controls="filter-body" onClick={() => setFiltersOpen(!filtersOpen)}>
          {filtersOpen ? "Hide filters" : filterCount ? `Filters (${filterCount})` : "Filters and sort"}
        </button>
        <div className="filter-body" id="filter-body">
        <p className="side-label" aria-hidden="true">Type</p>
        <div className="chips" id="type-chips" role="group" aria-label="Type">
          {TYPES.map((t) => (
            <Chip key={t.id} pressed={view.type === t.id} onClick={() => updateView({ type: t.id })} group="type" data-type={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        <p className="side-label" aria-hidden="true">Show only</p>
        <div className="chips" role="group" aria-label="Show only">
          {TOGGLES.filter((t) => t.id !== "smaller" || smallerShown).map((t) => (
            <Chip key={t.id} pressed={!!view[t.id]} onClick={() => updateView({ [t.id]: !view[t.id] })} data-toggle={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        {unis.length > 0 && (
          <label className="uni-row">
            <span className="uni-label">University</span>
            <select id="uni-filter" value={unis.includes(view.uni) ? view.uni : ""} onChange={(e) => updateView({ uni: e.target.value })}>
              <option value="">Any university</option>
              {unis.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            {unis.includes(view.uni) && <span className="hint">Showing only events on this campus.</span>}
          </label>
        )}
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
              <option value="open">Open first</option>
              <option value="date">Soonest first</option>
              <option value="new">Newest first</option>
              <option value="firm">Firm A–Z</option>
            </select>
          </label>
        </div>
        </div>
      </aside>
      <div className="browse-main">
      <StatsBar />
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
                {filtered ? "Nothing matches these filters." : "Nothing here yet."}
              </motion.li>
            ) : (
              shown.map((l, i) => {
                const heading = grouped && (i === 0 || openRank(shown[i - 1]) !== openRank(l));
                const rank = openRank(l);
                return [
                  heading && (
                    <motion.li key={`group-${rank}`} layout="position" className="group-head" transition={GLIDE} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
                      <h2>{["Taking applications", "Opening later", "Closed"][rank]}</h2>
                      <span>{groupCount[rank]}</span>
                    </motion.li>
                  ),
                  <Card key={l.key} listing={l} index={i} />,
                ];
              })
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
      </div>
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
