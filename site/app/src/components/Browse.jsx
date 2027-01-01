import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_VIEW, FIRM_BATCH, PREVIEW_COUNT, TOGGLES, TYPES } from "../lib/constants.js";
import { describeWhen, OPEN_SECTIONS } from "../lib/dates.js";
import { firmPath } from "../lib/firms.js";
import { byFirm, campusOf, cityCounts, soonestOf, filtersOn, isNew, matchingListings, openingLabel, openingType, openRank, tagCounts, typeCounts } from "../lib/listings.js";
import { DEFAULT_SECTORS, inSectors, resolveSectors, SECTORS, sectorsOf } from "../lib/sectors.js";
import { TAG_GROUPS, TAGS } from "../lib/tags.js";
import { Launcher } from "./Assistant.jsx";
import { useGlide, useLinger } from "../lib/motion.jsx";
import { Floors, lightOf } from "./Skyline.jsx";
import Card, { SkeletonCard } from "./Card.jsx";
import { newIn } from "../lib/saved.js";
import { nameOf, searchOf } from "../lib/saved-query.js";
import { picked, viewFromSearch } from "../lib/viewUrl.js";
import Finder, { isWide, listLine } from "./Finder.jsx";
import StatsBar from "./StatsBar.jsx";

/**
 * The Opportunities tab. Tabs by type across the top (spring weeks,
 * internships, placements...), each with its count; under them the firms,
 * soonest closing first, each opening to its programmes as compact rows.
 * Search and the other filters are in a sticky sidebar on wide screens.
 */
export default function Browse() {
  const { data, view, updateView, demo, guest, saveProgress, showToast } = useApp();
  const [showAll, setShowAll] = useState(false);
  const counts = useMemo(() => (data ? typeCounts(data, view) : null), [data, view]);
  const type = openingType(view, data?.me, counts);
  const shownView = useMemo(() => ({ ...view, type }), [view, type]);
  // A long list is drawn a batch of firms at a time, the next as you scroll towards its end.
  const [limit, setLimit] = useState(FIRM_BATCH);
  const narrowing = [view.q, view.sector, type, view.status, view.sort, view.firstYears, view.area, view.firm, view.group, view.city, view.early, view.opening, view.openNow, view.soon, view.fresh, view.allCampuses, view.myCampus].join("|");
  // On phones the filters fold away behind one button, so listings start near the top.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The bar that stays with you further down (Finder.jsx) opens them where you are.
  const [panel, setPanel] = useState(null);
  const matches = useMemo(() => (data ? matchingListings(data, shownView) : null), [data, shownView]);
  const filtered = filtersOn(view);
  // Blame the search when it's the reason nothing shows (the filters alone would show something).
  const q = view.q.trim();
  const searchIsWhy = useMemo(() => !!(q && data && matches?.length === 0 && matchingListings(data, { ...shownView, q: "" }).length > 0), [q, data, shownView, matches]);
  const elsewhere = counts && matches?.length === 0 ? TYPES.filter((t) => t.kinds && t.tab !== false && counts[t.id] > 0) : [];
  // Nothing in this list, but another of the four has some.
  const otherLists = useMemo(
    () => (data && matches?.length === 0 && resolveSectors(view, data.me) ? matchingListings(data, { ...view, sector: "all", type: "all" }).length : 0),
    [data, matches, view],
  );
  const filterCount = [!!view.allCampuses, !!view.myCampus, view.firstYears, ...[view.area, view.firm, view.group, view.city].flatMap(picked), view.early, view.opening, view.openNow, view.soon, view.fresh, view.status !== "todo"].filter(Boolean).length;
  // The tags on today's list, with how many listings have each, for the Area and Firm type menus.
  const here = useMemo(() => {
    const sectors = resolveSectors(view, data?.me);
    return data ? data.listings.filter((l) => l.active && inSectors(l, sectors)) : [];
  }, [data, view.sector]);
  const tags = useMemo(() => tagCounts(here), [here]);
  const tagsOf = (group) => TAG_GROUPS.find((g) => g.id === group).tags.map((t) => [t.tag, tags.get(t.tag) ?? 0]);
  // A tag on a card narrows the list to it.
  const onTag = useCallback(
    (tag) => {
      const group = TAGS.find((t) => t.tag === tag)?.group;
      updateView(group === "firm" ? { firm: tag } : group === "group" ? { group: tag } : { area: tag });
    },
    [updateView],
  );
  const campusCount = useMemo(() => here.filter((l) => campusOf(l)).length, [here]);
  const places = useMemo(() => cityCounts(here), [here]);
  const clear = () => updateView({ q: "", allCampuses: false, myCampus: false, firstYears: false, area: "", firm: "", group: "", city: "", early: false, opening: false, openNow: false, soon: false, fresh: false, status: "todo" });
  // A listing that has just left (marked applied, say) fades out where it was.
  const lingering = useLinger(matches, (l) => l.key);
  const rows = useMemo(() => lingering?.map((r) => (r.item ? r : { item: r, leaving: false })) ?? null, [lingering]);
  const firms = useMemo(() => (rows ? byFirm(rows) : null), [rows]);
  // On the live list for visitors, a taste first, so the rest of the page is reachable.
  const shown = firms?.slice(0, demo && !showAll ? PREVIEW_COUNT : limit) ?? null;
  // Sorted "Open first", firms taking applications come before ones that open later.
  const sectioned = view.sort === "open";
  const rankOf = (firm) => Math.min(...firm.rows.map((r) => openRank(r.item)));
  // What each section says: how many programmes are at that stage, at how many firms.
  const sections = useMemo(() => {
    const counts = OPEN_SECTIONS.map(() => [0, 0]);
    if (sectioned) {
      for (const f of firms ?? []) {
        const ranks = f.rows.map((r) => openRank(r.item));
        const rank = Math.min(...ranks);
        counts[rank][0] += ranks.filter((r) => r === rank).length;
        counts[rank][1]++;
      }
    }
    return counts;
  }, [sectioned, firms]);
  // A short list, or a search, opens every firm; otherwise you open the ones you want.
  const openAll = !!q || (firms?.length ?? 0) <= OPEN_ALL_UP_TO;
  const [toggled, setToggled] = useState({});
  const isOpen = (company) => toggled[company] ?? openAll;
  const list = useRef(null);
  useGlide(list);

  // ---- Keeping your place
  const root = useRef(null);
  const at = useRef(0);
  // What the list was narrowed to, and which firms open themselves, at the last render with the list in.
  const was = useRef(null);
  const opener = `${type}|${openAll}`;
  // After the next draw: a firm to go to, or something to keep where it is on the screen.
  const go = useRef(null);
  const hold = useRef(null);
  // Rows drawn to be jumped or come back to are just there: only a change you made plays an entrance.
  const still = useRef(false);

  // Come back to this page (Back, Forward, a reload): the same firms drawn and open, and the same place.
  useLayoutEffect(() => {
    if (!data || was.current) return;
    was.current = { narrowing, opener };
    const kept = history.state?.list;
    if (kept?.narrowing !== narrowing) return;
    still.current = true;
    setShowAll(kept.showAll);
    setLimit(kept.limit);
    setToggled(kept.toggled);
    go.current = kept;
    // In place of the browser's own, which would be too soon: the rows aren't drawn yet.
    history.scrollRestoration = "manual";
    setTimeout(() => (history.scrollRestoration = "auto"), 1500);
  }, [!data]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = useRef(null);
  now.current = { narrowing, showAll, limit, toggled };
  useEffect(() => {
    let timer;
    const keep = () => {
      const li = list.current?.querySelectorAll(":scope > .firm-group")[at.current];
      if (!was.current || !li) return;
      const top = li.getBoundingClientRect().top;
      history.replaceState({ ...history.state, list: { ...now.current, firm: at.current, name: li.querySelector(".firm").textContent, top, y: scrollY } }, "");
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(keep, 250);
    };
    addEventListener("scroll", soon, { passive: true });
    addEventListener("click", keep, true);
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", soon);
      removeEventListener("click", keep, true);
      // Off to another tab: coming back to this one starts at its top.
      if (history.state?.list) history.replaceState({ ...history.state, list: undefined }, "");
    };
  }, []);

  // A new search, filter or type starts the list again from its top: if you were
  // further down, that's where you go, with what you're using still in reach.
  useLayoutEffect(() => {
    if (!was.current) return;
    if (was.current.opener !== opener) setToggled({});
    if (was.current.narrowing !== narrowing) {
      setLimit(FIRM_BATCH);
      go.current = null;
      const edge = isWide() ? 88 : listLine();
      const top = (isWide() ? root : list).current.getBoundingClientRect().top;
      if (top < edge) scrollBy({ top: top - edge, behavior: "instant" });
    }
    was.current = { narrowing, opener };
  }, [narrowing, opener]);

  useLayoutEffect(() => {
    if (go.current && shown) {
      const { firm, name, top, y } = go.current;
      const groups = [...list.current.querySelectorAll(":scope > .firm-group")];
      // The firm may have moved since you left (a new listing, one that closed).
      const li = name ? groups.find((g) => g.querySelector(".firm").textContent === name) : groups[firm];
      if (!li && groups.length <= firm && groups.length < firms.length) return; // not drawn yet
      go.current = null;
      if (!li) return scrollTo({ top: y, behavior: "instant" });
      if (name) return scrollTo({ top: y < list.current.getBoundingClientRect().top + scrollY - listLine() ? y : li.getBoundingClientRect().top + scrollY - top, behavior: "instant" });
      // A jump: under the header and its section's heading, which holds there on wide screens.
      const head = li.previousElementSibling?.matches(".group-head") && !isWide() ? li.previousElementSibling : li;
      scrollBy({ top: head.getBoundingClientRect().top - listLine() - (isWide() ? 56 : 8), behavior: "instant" });
      li.querySelector("button").focus({ preventScroll: true });
    }
    if (hold.current) {
      const { el, top } = hold.current;
      hold.current = null;
      const moved = el.getBoundingClientRect().top - top;
      if (el.isConnected && Math.abs(moved) > 1) scrollBy({ top: moved, behavior: "instant" });
    }
  });
  const keepStill = (el) => el && (hold.current = { el, top: el.getBoundingClientRect().top });
  const onJump = (firm) => {
    still.current = true;
    go.current = { firm };
    setPanel(null);
    setShowAll(true);
    setLimit((n) => Math.max(n, firm + FIRM_BATCH));
  };
  const onPanel = useCallback((next) => {
    // The filters, open at the top of the page, move into the bar's panel: the list stays where it is.
    if (next === "filters") setFiltersOpen((open) => (open && keepStill(list.current?.querySelectorAll(":scope > .firm-group")[at.current]), false));
    setPanel(next);
  }, []);

  // A row you've just changed the status of leaves the list: the keyboard carries on
  // from the next one (or its firm), rather than from the top of the page.
  const focused = useRef(null);
  const onFocus = (e) => {
    const card = e.target.closest(".card");
    focused.current = card && { card, next: card.nextElementSibling ?? card.previousElementSibling, firm: card.closest(".firm-group"), after: card.closest(".firm-group").nextElementSibling };
  };
  useLayoutEffect(() => {
    const f = focused.current;
    if (!f || f.card.isConnected) return;
    focused.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const to = [f.next?.isConnected && f.next.querySelector("a[href], select"), f.firm.isConnected && f.firm.querySelector("button"), f.after?.isConnected && f.after.querySelector("button")].find(Boolean);
    to?.focus({ preventScroll: true });
  });

  // The header's height, for what sticks under it (styles.css).
  useLayoutEffect(() => {
    const el = document.documentElement;
    const size = () => el.style.setProperty("--head", `${document.querySelector(".top")?.offsetHeight ?? 72}px`);
    size();
    el.classList.add("on-list");
    addEventListener("resize", size);
    return () => {
      removeEventListener("resize", size);
      el.classList.remove("on-list");
    };
  }, []);
  // "/" anywhere on the list (not while typing) jumps to the search, as on most sites.
  const search = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable], dialog")) return;
      e.preventDefault();
      // Further down on a narrow screen, the bar's, so you stay where you are.
      (isWide() ? search.current : document.querySelector(".list-bar.is-on input") ?? search.current)?.focus();
    };
    addEventListener("keydown", onKey);
    // Arrived from the header's search button (/opportunities#search, see main.jsx).
    if ("focusSearch" in document.documentElement.dataset) {
      delete document.documentElement.dataset.focusSearch;
      search.current?.focus();
    }
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <section id="browse" className="browse" role="tabpanel" aria-labelledby="tab-browse" ref={root}>
      <aside className={`controls${filtersOpen ? " open" : ""}${panel === "filters" ? " from-bar" : ""}`} aria-label="Filters">
        <div className="search">
          <label className="search-label" htmlFor="q">
            Search
          </label>
          <div className={`search-box${q ? " has-text" : ""}`}>
            <svg className="search-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.75" />
              <path d="m13 13 4.25 4.25" />
            </svg>
            <input
              id="q"
              ref={search}
              type="search"
              placeholder="Firm or programme"
              autoComplete="off"
              enterKeyHint="search"
              value={view.q}
              onChange={(e) => updateView({ q: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape" && view.q) {
                  e.preventDefault();
                  updateView({ q: "" });
                }
              }}
            />
            {q ? (
              <button
                type="button"
                className="search-clear a-fade"
                onClick={() => {
                  updateView({ q: "" });
                  search.current?.focus();
                }}
              >
                Clear<span className="visually-hidden"> search</span>
              </button>
            ) : (
              <kbd className="search-key" aria-hidden="true" title="Press / to search">
                /
              </kbd>
            )}
          </div>
          <p className="search-count" aria-live="polite">
            {q && matches ? (
              <span key={matches.length} className="a-swap">
                {matches.length === 0 ? "No matches" : `${matches.length} ${matches.length === 1 ? "match" : "matches"}`}
                {matches.respelt ? ` for “${matches.respelt}”` : ""}
              </span>
            ) : null}
          </p>
          <Launcher />
          <Saved />
        </div>
        <button type="button" className="filters-toggle" aria-expanded={filtersOpen} aria-controls="filter-body" onClick={() => setFiltersOpen(!filtersOpen)}>
          {filtersOpen ? "Hide filters" : filterCount ? `Filters (${filterCount})` : "Filters and sort"}
        </button>
        <div className="filter-body" id="filter-body">
        <div className="filter-section">
        <p className="side-label" aria-hidden="true">Show only</p>
        <div className="chips checklist" role="group" aria-label="Show only">
          {TOGGLES.filter((t) => (t.id !== "myCampus" || data?.me?.university)).map((t) => (
            <Chip key={t.id} pressed={!!view[t.id]} onClick={() => updateView({ [t.id]: !view[t.id] })} data-toggle={t.id}>
              {t.label}
            </Chip>
          ))}
        </div>
        </div>
        <div className="filter-section">
        <p className="side-label" aria-hidden="true">Narrow down</p>
        {/* Your university is set in Settings; with it set, other campuses' events can still be shown. */}
        {campusCount > 0 && (
          <label className="check">
            <input type="checkbox" id="all-campuses" checked={!!view.allCampuses} onChange={(e) => updateView({ allCampuses: e.target.checked })} /> Show every university&apos;s events ({campusCount})
          </label>
        )}
        <div className="row">
          <Pick id="area-filter" label="Area" any="Any area" options={tagsOf("area")} value={view.area} onChange={(area) => updateView({ area })} />
          <Pick id="firm-filter" label="Firm type" any="Any kind of firm" options={tagsOf("firm")} value={view.firm} onChange={(firm) => updateView({ firm })} />
          {/* Programmes for women, Black heritage, social mobility and more: many first-year spring weeks are. */}
          <Pick id="group-filter" label="Programmes for" any="Everyone" options={tagsOf("group")} value={view.group} onChange={(group) => updateView({ group })} />
          <Pick id="city-filter" label="Location" any="Anywhere" options={[...places]} value={view.city} onChange={(city) => updateView({ city })} />
        </div>
        </div>
        <div className="filter-section">
        <p className="side-label" aria-hidden="true">Order</p>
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
        {panel === "filters" && matches && (
          <div className="panel-foot">
            {filterCount > 0 && (
              <button type="button" className="link-button" onClick={clear}>
                Clear filters
              </button>
            )}
            <button type="button" className="button press" onClick={() => setPanel(null)}>
              {matches.length ? `Show ${total(matches.length, "listing")}` : "Nothing matches: close"}
            </button>
          </div>
        )}
        </div>
      </aside>
      <Finder
        list={list}
        firms={firms}
        drawn={shown?.length}
        sort={view.sort}
        view={view}
        type={type}
        counts={counts}
        total={matches?.length.toLocaleString("en-GB")}
        narrowing={narrowing}
        updateView={updateView}
        filterCount={filterCount}
        panel={panel}
        setPanel={onPanel}
        onJump={onJump}
        at={at}
      >
      <div className="browse-main">
      <SectorTabs />
      <AddList />
      <div className="type-tabs" id="type-chips" role="group" aria-label="Type">
        {TYPES.filter((t) => t.tab !== false).filter((t) => t.id === type || t.id === "all" || !counts || counts[t.id] > 0).map((t) => (
          <button key={t.id} type="button" className="type-tab press" aria-pressed={type === t.id} data-type={t.id} onClick={() => updateView({ type: t.id })}>
            {t.label}
            {counts && <span className="count"> {counts[t.id].toLocaleString("en-GB")}</span>}
          </button>
        ))}
      </div>
      {/* Signed in, your figures are at the top of the tracker (Welcome.jsx). */}
      {guest && <StatsBar />}
      <div className="summary-row">
        <p className="summary" id="summary">
          {matches ? `${total(matches.length, "listing")}${firms.length > 1 ? ` at ${total(firms.length, "firm")}` : ""}` : "Loading listings"}
        </p>
        {firms?.length > OPEN_ALL_UP_TO && !q && (
          <button type="button" className="link-button" id="open-all" onClick={() => setToggled(Object.fromEntries(firms.map((f) => [f.company, !firms.every((x) => isOpen(x.company))])))}>
            {firms.every((f) => isOpen(f.company)) ? "Close all" : "Open all"}
          </button>
        )}
        {filtered && matches?.length > 0 && (
          <button type="button" className="link-button a-fade" id="clear-filters" onClick={clear}>
            Clear filters
          </button>
        )}
        <SaveSearch view={{ ...view, type }} />
      </div>
      <ol className={`cards firms-list${sectioned ? " has-sections" : ""}`} id="cards" ref={list} onFocusCapture={onFocus}>
        {!shown ? (
          Array.from({ length: 5 }, (_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            {shown.length === 0 ? (
              <li key="empty" className="empty a-fade">
                <Empty q={searchIsWhy && q} view={view} type={type} filtered={filtered} updateView={updateView} clear={clear} />
                {elsewhere.length > 0 && !searchIsWhy && (
                  <span className="empty-more">
                    {" "}
                    There {elsewhere.reduce((n, t) => n + counts[t.id], 0) === 1 ? "is" : "are"}{" "}
                    {elsewhere.map((t, i) => (
                      <span key={t.id}>
                        {i > 0 && ", "}
                        <button type="button" className="link-button" onClick={() => updateView({ type: t.id })}>
                          {counts[t.id]} under {t.label}
                        </button>
                      </span>
                    ))}
                    .
                  </span>
                )}
                {otherLists > 0 && (
                  <span className="empty-more">
                    {" "}
                    <button type="button" className="link-button" onClick={() => updateView({ sector: "all", type: "all" })}>
                      Look in all four lists ({otherLists.toLocaleString("en-GB")})
                    </button>
                  </span>
                )}
              </li>
            ) : (
              // One flat list, so a firm keeps its row (and what's focused in it) when one above it goes.
              shown.flatMap((firm, i) => {
                const rank = rankOf(firm);
                const heading = sectioned && (i === 0 || rankOf(shown[i - 1]) !== rank);
                return [
                  heading && (
                    // Not gliding (no data-flip): it holds under the header, so where it was isn't where it goes.
                    <li key={`group-${rank}`} className="group-head a-fade">
                      <h2>{OPEN_SECTIONS[rank]}</h2>
                      <span>
                        {sections[rank][0].toLocaleString("en-GB")}
                        <span className="visually-hidden"> {sections[rank][0] === 1 ? "programme" : "programmes"}</span> at {total(sections[rank][1], "firm")}
                      </span>
                    </li>
                  ),
                  <Firm
                    key={firm.company}
                    firm={firm}
                    open={isOpen(firm.company)}
                    onToggle={(e) => {
                      // Closed from further down (its name holds under the header): the firm stays under your finger.
                      keepStill(e.currentTarget);
                      setToggled((t) => ({ ...t, [firm.company]: !isOpen(firm.company) }));
                    }}
                    // Under Spring weeks only the insight days and programmes say what they are.
                    showKind={type === "all" || (type === "spring" ? "notSpring" : TYPES.find((t) => t.id === type)?.kinds?.length > 1)}
                    data={data}
                    listStatus={view.status}
                    saveProgress={saveProgress}
                    showToast={showToast}
                    index={still.current || i >= FIRM_BATCH ? null : i}
                    demo={demo}
                    onTag={onTag}
                  />,
                ];
              })
            )}
            {shown.length < firms.length &&
              (demo && !showAll ? (
                <li key="show-all" data-flip="show-all" className="show-all">
                  <button type="button" className="button press" onClick={() => setShowAll(true)}>
                    Show all {total(firms.length, "firm")}
                  </button>
                </li>
              ) : (
                <More key="more" left={firms.length - shown.length} onMore={() => setLimit((n) => n + FIRM_BATCH)} />
              ))}
            {shown.length === firms.length && firms.length > FIRM_BATCH / 2 && (
              <li key="end" className="show-all list-end">
                That’s all {total(firms.length, "firm")}.{" "}
                <button type="button" className="link-button" onClick={() => scrollTo(0, 0)}>
                  Back to top
                </button>
              </li>
            )}
          </>
        )}
      </ol>
      </div>
      </Finder>
    </section>
  );
}

// Up to this many firms, each one's programmes are shown without a click.
const OPEN_ALL_UP_TO = 8;

/** "1,137 listings", "1 firm". */
const total = (n, one) => `${n.toLocaleString("en-GB")} ${one}${n === 1 ? "" : "s"}`;

/**
 * UK Finance, UK Tech, UK Law, UK Engineering, above the types: whose list
 * this is. It opens on yours (all four for a visitor); picking another only
 * looks at it, and Settings changes what's yours.
 */
function SectorTabs() {
  const { data, view, updateView, guest } = useApp();
  // Until the daily run has read more than one list, there's nothing to choose between.
  const some = useMemo(() => new Set(data?.listings.filter((l) => l.active).flatMap(sectorsOf)), [data?.listings]);
  if (some.size < 2) return null;
  const mine = guest ? [] : data.me?.sectors ?? [];
  const own = mine.length === 1 ? mine[0] : "";
  const now = view.sector || own;
  const tabs = [...(own ? [] : [{ id: "", label: guest ? "Every list" : "Your lists" }]), ...SECTORS.filter((s) => some.has(s.id))];
  const pick = (id) => updateView({ sector: id === own ? "" : id, type: "auto" });
  return (
    <div className="sector-tabs" id="sector-tabs" role="group" aria-label="List">
      {tabs.map((s) => (
        <button key={s.id} type="button" className="sector-tab" aria-pressed={now === s.id || (!s.id && now === "all")} data-sector={s.id || "mine"} onClick={() => pick(s.id)}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** Looking at a list you're not on: it isn't in your emails either, and one tap changes that. A visitor has no lists. */
function AddList() {
  const { data, view, call, setData, showToast } = useApp();
  const me = data?.me;
  const mine = me?.sectors ?? DEFAULT_SECTORS;
  const list = SECTORS.find((s) => s.id === view.sector);
  if (!me || !list || mine.includes(list.id)) return null;
  // A second tap asks for the same lists again, which changes nothing.
  const add = async () => {
    try {
      const saved = await call("PUT", "/api/me/settings", { sectors: [...mine, list.id] });
      setData((d) => ({ ...d, me: saved }));
      showToast(`Added ${list.label} to your lists.`);
    } catch (err) {
      showToast(err.status ? err.message : "Couldn’t save that. Check your connection and try again.");
    }
  };
  return (
    <p className="list-add" id="list-add">
      {/* Emails off, or only about what they follow: no list is in their emails. */}
      {list.label} isn’t one of your lists{me.emailsOn && me.frequency !== "follows" && ", so it’s not in your emails"}.{" "}
      <button type="button" className="link-button" onClick={add}>
        Add {list.label}
      </button>
    </p>
  );
}

/** Nothing to show: what's empty, one line on what to do about it, and the button that does it. */
/** "Save this search": kept with your tracker, and in your morning email when something new matches. */
function SaveSearch({ view }) {
  const { data, demo, setData, call, showToast } = useApp();
  const [busy, setBusy] = useState(false);
  const query = searchOf(view);
  // A type on its own is what your emails cover already.
  if (demo || !data?.searches || !filtersOn({ ...view, status: "todo" })) return null;
  const kept = data.searches.find((s) => s.query === query);
  if (kept) return <span className="search-kept">Search saved</span>;
  const save = async () => {
    setBusy(true);
    try {
      const { searches } = await call("POST", "/api/me/searches", { query });
      setData((d) => ({ ...d, searches }));
      showToast(data.me.emailsOn ? "Saved. We’ll email you when something new matches." : "Saved. Your emails are off, so look here for what’s new.");
    } catch (err) {
      showToast(err.status ? err.message : "Couldn’t save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="link-button" id="save-search" disabled={busy} onClick={save}>
      Save this search
    </button>
  );
}

/** Your saved searches, under the list's search: what each is called, how many are new this week, and a way to remove it. */
function Saved() {
  const { data, setData, call, updateView, showToast } = useApp();
  const searches = data?.searches ?? [];
  const news = useMemo(() => new Map(searches.map((s) => [s.id, newIn(s.query, data)])), [searches, data?.listings]);
  if (!searches.length) return null;
  const remove = async (s) => {
    try {
      const { searches } = await call("DELETE", `/api/me/searches/${s.id}`);
      setData((d) => ({ ...d, searches }));
      showToast(`Removed ${nameOf(s.query)}.`, async () => {
        const back = await call("POST", "/api/me/searches", { query: s.query }).catch(() => null);
        if (back) setData((d) => ({ ...d, searches: back.searches }));
      });
    } catch {
      showToast("Couldn’t remove that. Check your connection and try again.");
    }
  };
  return (
    <section className="saved" aria-labelledby="saved-h">
      <h2 id="saved-h">Saved searches</h2>
      <ul>
        {searches.map((s) => (
          <li key={s.id}>
            <button type="button" className="saved-go" onClick={() => updateView({ ...DEFAULT_VIEW, tab: "browse", type: "all", ...viewFromSearch(s.query) })}>
              {nameOf(s.query)}
              {news.get(s.id) > 0 && <span className="saved-new">{news.get(s.id)} new</span>}
            </button>
            <button type="button" className="saved-off" onClick={() => remove(s)}>
              Remove<span className="visually-hidden"> {nameOf(s.query)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({ q, view, type, filtered, updateView, clear }) {
  const [title, hint, label, act] = q
    ? [`Nothing matches “${q}”.`, "Check the spelling, or try just the firm’s name.", "Clear search", () => updateView({ q: "" })]
    : { active: 1, finished: 1, not_interested: 1 }[view.status]
      ? [
          { active: "Nothing in progress here.", finished: "No offers or rejections here.", not_interested: "Nothing marked not interested here." }[view.status],
          "Set a programme’s status and it’s kept under Show.",
          "Show programmes to do",
          () => updateView({ status: "todo" }),
        ]
      : filtered
        ? ["Nothing matches these filters.", "Take one off, or clear them all.", "Clear filters", clear]
        : ["Nothing here yet.", "New programmes are added every morning.", type === "all" ? "Reload the list" : "Show every type", () => (type === "all" ? location.reload() : updateView({ type: "all" }))];
  return (
    <>
      <strong className="empty-title">{title}</strong>
      <span className="empty-hint">{hint}</span>
      <button type="button" className="button press" onClick={act}>
        {label}
      </button>
    </>
  );
}

/**
 * One firm: its name, how many programmes and the soonest date, opening to
 * the programmes themselves as compact rows.
 */
function Firm({ firm, open, onToggle, showKind, data, listStatus, saveProgress, showToast, index, demo, onTag }) {
  const live = firm.rows.filter((r) => !r.leaving);
  const n = live.length;
  // The soonest date among them (whatever order the list is sorted in).
  const soonest = soonestOf(live.map((r) => r.item));
  const when = (soonest && describeWhen(soonest)) ?? live.map((r) => describeWhen(r.item)).find(Boolean) ?? openingLabel(soonest);
  const fresh = live.some((r) => r.item.active && isNew(r.item, data.firstUpload));
  const id = `firm-${firm.rows[0].item.key.replace(/[^A-Za-z0-9]/g, "_")}`;
  return (
    <li className={`firm-group${index === null ? "" : " a-card"}${open ? " open" : ""}`} data-flip={`firm:${firm.company}`} style={index === null ? undefined : { "--i": Math.min(index, 10) }}>
      <h3 className="firm-head">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className="apply-caret" aria-hidden="true"></span>
          <Floors states={firm.rows.map(({ item }) => lightOf(item))} />
          <span className="firm-info">
            <span className="firm">{firm.company}</span>
            {fresh && <span className="badge new">New</span>}
            <span className="firm-count">
              {n} {n === 1 ? "programme" : "programmes"}
            </span>
          </span>
          {/* Folded, the firm shows its soonest date; open, each programme shows its own. */}
          {when && !open && (
            <span className={`when${when.urgent ? " urgent" : when.soon ? " soon" : ""}`}>
              {n > 1 && <span className="visually-hidden">soonest: </span>}
              {when.label}
            </span>
          )}
        </button>
      </h3>
      {open && (
        <ol className="rows" id={id}>
          {firm.rows.map(({ item: l, leaving }, i) => (
            <Card key={l.key} compact showKind={showKind === "notSpring" ? l.kind !== "Spring week" : showKind} listing={l} progress={data.progress[l.key]} firstUpload={data.firstUpload} listStatus={listStatus} saveProgress={saveProgress} showToast={showToast} index={i} leaving={leaving} demo={demo} emailsOff={data.me?.emailsOn === false} onTag={onTag} />
          ))}
        </ol>
      )}
      {open && firmPath(firm.company) && (
        <p className="firm-page-link">
          <a href={firmPath(firm.company)}>{firm.company}: tests, dates and every programme</a>
        </p>
      )}
    </li>
  );
}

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
        Show {Math.min(left, FIRM_BATCH)} more firms
      </button>
    </li>
  );
}

/**
 * A menu you can pick several from: each one picked goes under it, to take
 * off again. `options`: [[name, how many]], in the order they're kept in.
 */
function Pick({ id, label, any, options, value, onChange }) {
  const menu = useRef(null);
  const on = picked(value);
  const offered = options.filter(([name, n]) => n > 0 || on.includes(name));
  if (!offered.length) return null;
  const set = (names) => onChange([...options.map(([name]) => name), ...on].filter((name, i, all) => names.includes(name) && all.indexOf(name) === i).join(","));
  return (
    <div className="pick">
      <label htmlFor={id}>
        {label}{" "}
        <select
          id={id}
          ref={menu}
          value=""
          onChange={(e) => {
            set([...on, e.target.value]);
            e.target.value = "";
          }}
        >
          <option value="">{on.length ? "Add another" : any}</option>
          {offered
            .filter(([name]) => !on.includes(name))
            .map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
        </select>
      </label>
      {on.length > 0 && (
        <ul className="picked" aria-label={`${label}: picked`}>
          {on.map((name) => (
            <li key={name}>
              <button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => {
                  set(on.filter((other) => other !== name));
                  menu.current?.focus();
                }}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
