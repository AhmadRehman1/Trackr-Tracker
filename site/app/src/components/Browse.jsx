import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { PREVIEW_COUNT, TOGGLES, TYPES } from "../lib/constants.js";
import { campusOf, filtersOn, matchingListings, openRank } from "../lib/listings.js";
import UniversitySelect from "./UniversitySelect.jsx";
import { useGlide, useLinger } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";
import StatsBar from "./StatsBar.jsx";

/**
 * The Opportunities tab: search, type and filter chips (a sticky sidebar on
 * wide screens), and the list. Sorted "Open first", the list is split into
 * what's taking applications now and what opens later.
 */
export default function Browse() {
  const { data, view, updateView, demo, setUniversity, saveProgress, showToast } = useApp();
  const [showAll, setShowAll] = useState(false);
  // A long list is drawn a batch at a time, the next as you scroll towards its end.
  const [limit, setLimit] = useState(BATCH);
  const narrowing = [view.q, view.type, view.status, view.sort, view.smaller, view.openNow, view.soon, view.fresh, view.allCampuses, view.myCampus].join("|");
  useEffect(() => setLimit(BATCH), [narrowing]);
  // On phones the filters fold away behind one button, so listings start near the top.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const matches = useMemo(() => (data ? matchingListings(data, view) : null), [data, view]);
  const filtered = filtersOn(view);
  // Blame the search when it's the reason nothing shows (the filters alone would show something).
  const q = view.q.trim();
  const searchIsWhy = useMemo(() => !!(q && data && matches?.length === 0 && matchingListings(data, { ...view, q: "" }).length > 0), [q, data, view, matches]);
  const emptyText = searchIsWhy ? `Nothing matches "${q}".` : filtered ? "Nothing matches these filters." : "Nothing here yet.";
  const filterCount = [view.type !== "all", !!view.allCampuses, !!view.myCampus, view.smaller, view.openNow, view.soon, view.fresh, view.status !== "todo"].filter(Boolean).length;
  const smallerShown = data?.listings.some((l) => l.active && l.notOnTrackr);
  const campusCount = useMemo(() => (data ? data.listings.filter((l) => l.active && campusOf(l)).length : 0), [data]);
  const clear = () => updateView({ q: "", type: "all", allCampuses: false, myCampus: false, smaller: false, openNow: false, soon: false, fresh: false, status: "todo" });
  // On the live list for visitors, a taste first, so the rest of the page is reachable.
  const shown = matches?.slice(0, demo && !showAll ? PREVIEW_COUNT : limit) ?? null;
  const grouped = view.sort === "open" && shown && matches;
  const groupCount = grouped ? [0, 1, 2].map((r) => matches.filter((l) => openRank(l) === r).length) : null;
  // A card that has just left (marked applied, say) fades out where it was.
  const rows = useLinger(shown, (l) => l.key)?.map((r) => (r.item ? r : { item: r, leaving: false }));
  const list = useRef(null);
  useGlide(list);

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
          {TOGGLES.filter((t) => (t.id !== "smaller" || smallerShown) && (t.id !== "myCampus" || data?.me?.university)).map((t) => (
            <Chip key={t.id} pressed={!!view[t.id]} onClick={() => updateView({ [t.id]: !view[t.id] })} data-toggle={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        <div className="uni-row">
          <label className="uni-label" htmlFor="uni-filter">
            Your university
          </label>
          <UniversitySelect id="uni-filter" value={data?.me?.university ?? ""} onChange={setUniversity} />
          <span className="hint">
            {data?.me?.university ? "Campus events at other universities are hidden." : "Choose yours to see the events on your campus."}
          </span>
          {campusCount > 0 && (
            <label className="check">
              <input type="checkbox" id="all-campuses" checked={!!view.allCampuses} onChange={(e) => updateView({ allCampuses: e.target.checked })} /> Show every university&apos;s events ({campusCount})
            </label>
          )}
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
        {filtered && (
          <button type="button" className="link-button a-fade" id="clear-filters" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
      <ol className="cards" id="cards" ref={list}>
        {!shown ? (
          Array.from({ length: 5 }, (_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            {rows.length === 0 ? (
              <li key="empty" className="empty a-fade">
                {emptyText}
              </li>
            ) : (
              rows.map(({ item: l, leaving }, i) => {
                const heading = grouped && !leaving && (i === 0 || openRank(rows[i - 1].item) !== openRank(l) || (rows[i - 1].leaving && !rows.slice(0, i).some((r) => !r.leaving && openRank(r.item) === openRank(l))));
                const rank = openRank(l);
                return [
                  heading && (
                    <li key={`group-${rank}`} data-flip={`group-${rank}`} className="group-head a-fade">
                      <h2>{["Taking applications", "Opening later", "Closed"][rank]}</h2>
                      <span>{groupCount[rank]}</span>
                    </li>
                  ),
                  <Card key={l.key} listing={l} progress={data.progress[l.key]} firstUpload={data.firstUpload} listStatus={view.status} saveProgress={saveProgress} showToast={showToast} index={i % BATCH} leaving={leaving} />,
                ];
              })
            )}
            {shown.length < matches.length &&
              (demo && !showAll ? (
                <li key="show-all" data-flip="show-all" className="show-all">
                  <button type="button" className="button press" onClick={() => setShowAll(true)}>
                    Show all {matches.length}
                  </button>
                </li>
              ) : (
                <More key="more" left={matches.length - shown.length} onMore={() => setLimit((n) => n + BATCH)} />
              ))}
          </>
        )}
      </ol>
      </div>
    </section>
  );
}

// How many listings are drawn at a time.
const BATCH = 60;

/** The end of a batch: draws the next one as it comes near the screen, or when pressed. */
function More({ left, onMore }) {
  const ref = useRef(null);
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onMore(), { rootMargin: "800px" });
    io.observe(ref.current);
    return () => io.disconnect();
  });
  return (
    <li ref={ref} className="show-all">
      <button type="button" className="button press" onClick={onMore}>
        Show {Math.min(left, BATCH)} more
      </button>
    </li>
  );
}

/** A filter chip whose pressed state fades in. */
function Chip({ pressed, onClick, children, ...rest }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}
