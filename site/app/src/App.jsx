import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_VIEW, PAGE } from "./lib/constants.js";
import { api } from "./lib/api.js";
import { closeExpired } from "./lib/listings.js";
import { unpack } from "./lib/pack.js";
import { liveNumbers } from "./lib/live.js";
import { searchWithView, viewFromSearch } from "./lib/viewUrl.js";
import { store, storeJson } from "./lib/storage.js";
import { createSaver, mergeOutbox } from "./lib/saver.js";
import { dateAfterMove } from "./lib/board.js";
import { InView, Reveal, Words } from "./lib/motion.jsx";
import { followKind, followSaid } from "./lib/follow.js";
import { signupHref } from "./lib/arrival.js";
import Header from "./components/Header.jsx";
import Welcome from "./components/Welcome.jsx";
import HeadFigures from "./components/HeadFigures.jsx";
import Landing from "./components/Landing.jsx";
import Tabs from "./components/Tabs.jsx";
import Browse from "./components/Browse.jsx";
import { SkeletonCard } from "./components/Card.jsx";
import EmailChoice from "./components/EmailChoice.jsx";
import Footer from "./components/Footer.jsx";
import Toast from "./components/Toast.jsx";
import Assistant from "./components/Assistant.jsx";

// The front page, the live list (/opportunities) and everyone's own tracker
// (a personal link, /#t=...). Listing text comes from other websites, so it
// is only ever rendered as text, never as HTML.

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/**
 * The listings the Worker put in the page (src/seo.js), read once as the app
 * starts, so its first render already has the real numbers the page was
 * sent with. Later loads fetch fresh ones.
 */
function readBootData() {
  const el = typeof document === "undefined" ? null : document.getElementById("boot-data");
  if (!el) return null;
  el.remove();
  try {
    return unpack(JSON.parse(el.textContent));
  } catch {
    return null;
  }
}
let booted = readBootData();
const bootData = () => {
  const data = booted;
  booted = null;
  return data;
};

/** A visitor's data from the public listings (/api/demo, or what the page was sent with): what they marked on this device laid over them. */
function demoData(res) {
  const progress = storeJson("demo-progress", {});
  // Listings you marked that have since closed aren't in the live list:
  // keep showing them from the copy saved when you marked them.
  const live = new Set(res.listings.map((l) => l.key));
  const kept = Object.values(storeJson("demo-listings", {})).filter((l) => progress[l.key] && !live.has(l.key));
  return {
    me: { name: null, university: store("my-university") || null },
    statuses: res.statuses,
    firstUpload: res.firstUpload,
    lastChecked: res.lastChecked ?? null,
    listings: closeExpired([...res.listings, ...kept.map((l) => ({ ...l, active: false }))]),
    progress,
  };
}

/** Remembered between visits: the tab, type, list and sort (not the filters). */
function loadPrefs() {
  const { tab, type, status, sort, v } = storeJson("tracker-view", {});
  // Saved before "Open first" became the default (v2): keep the rest, not the sort.
  // Saved before the list had tabs by type (v3): not the type either.
  const prefs = { tab, status, ...(v >= 2 ? { sort } : {}), ...(v === 3 ? { type } : {}) };
  return Object.fromEntries(Object.entries(prefs).filter(([, val]) => typeof val === "string"));
}

/**
 * What you marked on this device before signing up, sent to your new
 * tracker (unless the tracker already has its own progress for a listing).
 * Returns how many were added; the device's guest copy is then cleared.
 */
function carryGuestProgress(res, saver) {
  const guest = storeJson("demo-progress", null);
  if (!guest) return 0;
  const listed = new Set(res.listings.map((l) => l.key));
  let added = 0;
  for (const [key, p] of Object.entries(guest)) {
    const marked = p.status !== "not_started" || p.note || p.nextStep;
    const theirs = res.progress[key];
    if (!marked || !listed.has(key) || (theirs && (theirs.status !== "not_started" || theirs.note))) continue;
    saver.queue(key, { status: p.status ?? "not_started", note: p.note ?? "", nextStep: p.nextStep ?? null });
    added++;
  }
  store("demo-progress", null);
  store("demo-listings", null);
  return added;
}

/**
 * `data` with any changes not yet saved (kept on this device in case the app
 * was closed before they reached the server) laid over it; they're sent
 * again once the app is running (`resend`).
 */
function withOutbox(fetched, token) {
  const data = { ...fetched, listings: closeExpired(fetched.listings ?? []) };
  const saved = storeJson("tracker-outbox", null);
  if (!saved || saved.token !== token) return data;
  const progress = { ...data.progress };
  for (const [key, change] of Object.entries(saved.outbox)) {
    progress[key] = { status: "not_started", note: "", nextStep: null, ...progress[key], ...change };
  }
  return { ...data, progress };
}

// Parts of the app fetched on their own, so the list doesn't wait for them:
// My applications (fetched quietly once the list is up, so it's there on the
// first tap, and offline), and the Stats tab, which is only the owner's.
const PARTS = {
  mine: { load: () => import("./components/Pipeline.jsx"), what: "your applications" },
  stats: { load: () => import("./components/OwnerStats.jsx"), what: "the stats" },
};
// What only someone with a tracker uses (Settings, and setting up): one file,
// asked for beside their listings, so it's there when they are.
let own = {};
const fetchOwn = () => import("./components/Own.jsx").then((m) => (own = m));

const loaded = {};
const fetchPart = (id) => PARTS[id].load().then((m) => (loaded[id] = m.default));

function Part({ id }) {
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState(false);
  const get = () => {
    setFailed(false);
    fetchPart(id).then(() => redraw((n) => n + 1), () => setFailed(true));
  };
  useEffect(() => {
    if (!loaded[id]) get();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const Panel = loaded[id];
  if (Panel) return <Panel />;
  if (failed)
    return (
      <div className="message">
        <h2>Couldn’t load {PARTS[id].what}</h2>
        <p>Check your connection, then try again.</p>
        <button type="button" className="button" onClick={get}>
          Try again
        </button>
      </div>
    );
  return id === "mine" ? (
    <section id="mine" role="tabpanel" aria-labelledby="tab-mine">
      <ol className="cards">{Array.from({ length: 3 }, (_, i) => <SkeletonCard key={i} />)}</ol>
    </section>
  ) : null;
}

// Back on a page left open this long (overnight, usually): fetch today's list.
const STALE_MS = 5 * 60_000;

export default function App({ boot }) {
  const [token, setTokenState] = useState(boot.token);
  const tokenRef = useRef(boot.token);
  // True while a new link is being made, so saves sent with the old one wait for it.
  const changingLink = useRef(false);
  const setToken = useCallback((t) => {
    tokenRef.current = t;
    setTokenState(t);
    store("tracker-token", t);
  }, []);
  const [demo, setDemo] = useState(!boot.token);
  // A visitor's first render has the listings the page was sent with (no flash of empty numbers).
  const [data, setData] = useState(() => {
    if (boot.token) return null;
    const res = bootData();
    return res ? demoData(res) : null;
  });
  const [view, setView] = useState(() => {
    // A filtered list's address (/opportunities?q=Goldman Sachs, the weekly
    // email's ?opening=1, a shared ?for=Women&type=spring, or this list
    // again after Back): those filters on. Filters with no tab say look
    // through every tab.
    const { q, type, ...linked } = viewFromSearch(location.search);
    const filters = Object.keys(linked).some((k) => k !== "status" && k !== "sort");
    const fromAddress = q || type || Object.keys(linked).length ? { ...linked, ...(q ? { q } : {}), ...(type ? { type } : filters ? { type: "all" } : {}), tab: "browse" } : {};
    // Visitors always start on the list ("See all", the menu); the tab is remembered only with a tracker.
    const { tab, ...prefs } = loadPrefs();
    return { ...DEFAULT_VIEW, ...prefs, ...(boot.token && tab ? { tab } : {}), ...(boot.tab ? { tab: boot.tab } : {}), ...fromAddress };
  });
  const [save, setSaveState] = useState({ text: "", error: false });
  const [message, setMessage] = useState(null);
  const [joinNote, setJoinNote] = useState(boot.deleted ? { text: "Your tracker has been deleted.", tone: "ok" } : null);
  const [settingsOpen, setOpen] = useState(false);
  // "Fewer emails?" (the link at the bottom of every email): asked, never done on opening.
  const [emailChoice, setEmailChoice] = useState(false);
  // Setting up (their year, what to email them about, how often): asked the
  // first time someone opens their link, until they finish or skip it.
  const [onboarding, setOnboarding] = useState(false);
  // "Find programmes for you" (Assistant.jsx): the panel's state, for the button under the search.
  const [assistant, setAssistant] = useState({ open: false, closing: false, busy: false, count: null, ready: false });
  const assistantApi = useRef(null);
  // Arrived from the menu's "Find programmes for you" (/opportunities#find): opened once the list is in.
  const findOnLoad = useRef(boot.find);
  // Signed up from "Tell me when it opens": followed once their tracker has loaded.
  const pendingFollow = useRef(boot.follow);
  const [toast, setToast] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(boot.feedback);

  const guest = !token;
  const home = guest && PAGE !== "opportunities";
  const setSave = useCallback((text, error = false) => setSaveState({ text, error }), []);

  // This page's own keys in the device's list of unsaved changes, which every open tab shares.
  const ownUnsaved = useRef([]);
  const saver = useMemo(
    () =>
      createSaver({
        getToken: () => tokenRef.current,
        linkChanging: () => changingLink.current,
        persist: (mine) => {
          const saved = storeJson("tracker-outbox", null);
          const outbox = mergeOutbox(saved?.token === tokenRef.current ? saved.outbox : {}, ownUnsaved.current, mine);
          ownUnsaved.current = Object.keys(mine);
          store("tracker-outbox", Object.keys(outbox).length ? JSON.stringify({ token: tokenRef.current, outbox }) : null);
        },
        onStatus: setSave,
        onUnauthorized: () =>
          setMessage({
            title: "This link doesn’t work any more",
            text: "Open your newest link (from your latest email), or sign in at ahmadstrackr.me/signin and we’ll send it.",
          }),
      }),
    [setSave],
  );

  // ------------------------------------------------------------ loading

  const loadDemo = useCallback(async () => {
    setDemo(true);
    try {
      const res =
        bootData() ??
        (await fetch("/api/demo").then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        }));
      setData(demoData(res));
      setSave("");
    } catch {
      setSave("");
      setMessage({ title: "Couldn’t load the tracker", text: "Check your connection and refresh the page." });
    }
  }, [setSave]);

  // Changes kept on this device from before the app was last closed: send them again.
  const resend = useCallback(
    (tok) => {
      const saved = storeJson("tracker-outbox", null);
      if (saved?.token !== tok) return;
      for (const [key, change] of Object.entries(saved.outbox)) saver.queue(key, change);
    },
    [saver],
  );

  /** Opens or closes Settings. If its file hasn't come (no signal), it says so rather than opening nothing. */
  const setSettingsOpen = useCallback((open) => {
    if (!open || own.Settings) return setOpen(open);
    fetchOwn().then(
      () => setOpen(true),
      () => setToast({ id: Date.now(), text: "Couldn’t open Settings. Check your connection and try again." }),
    );
  }, []);

  /** Settings, open at "Your lists": where the morning email's "Choose your lists" leads. */
  const showLists = useCallback(() => {
    setSettingsOpen(true);
    // Once the panel has opened (300ms): until then there's nowhere to scroll to.
    setTimeout(() => {
      const lists = document.getElementById("set-sectors");
      lists?.scrollIntoView();
      lists?.querySelector("input").focus({ preventScroll: true });
    }, 340);
  }, [setSettingsOpen]);

  const loadedAt = useRef(0);
  const load = useCallback(
    // Both are only for the link that opened the page: loading again later asks for neither.
    async (stopEmails = false, lists = false) => {
      const tok = tokenRef.current;
      const mine = fetchOwn().catch(() => {});
      try {
        const res = await api(tok, "GET", "/api/me");
        // Someone new starts with setting up, not with the list and then that.
        if (res.me.chosen === false) await mine;
        loadedAt.current = Date.now();
        setDemo(false);
        const carried = carryGuestProgress(res, saver);
        // A university picked before signing up goes to the new tracker too.
        const guestUni = store("my-university");
        if (guestUni && !res.me.university) {
          res.me = await api(tok, "PUT", "/api/me/settings", { university: guestUni }).catch(() => res.me);
        }
        store("my-university", null);
        setData(withOutbox(res, tok));
        resend(tok);
        setMessage(null);
        store("tracker-token-before", null);
        setSave("");
        if (carried) setToast({ id: Date.now(), text: `Added ${carried} ${carried === 1 ? "application" : "applications"} you marked before signing up` });
        if (stopEmails && res.me.emailsOn) setEmailChoice(true);
        // Not set up yet. Not when they came to stop the emails: that's what they asked for.
        setOnboarding(!!own.Onboarding && res.me.chosen === false && !stopEmails);
        // Setting up asks which lists anyway.
        if (lists && res.me.chosen !== false) mine.then(showLists);
      } catch (err) {
        setSave("");
        const copy = storeJson("tracker-copy", null);
        const down = err.status >= 500;
        if ((!err.status || down) && copy?.token === tok) {
          // Offline (no response at all), or the site can't read its database: show the last copy; changes queue up and save later.
          setDemo(false);
          setData(withOutbox(copy.data, tok));
          resend(tok);
          setSave(down ? "The site is having trouble: showing your last copy" : "Offline: showing your last copy", true);
          return;
        }
        const before = store("tracker-token-before");
        if (err.status === 401 && before && before !== tok) {
          // An old link from an email, on a device that has the newer one: use that.
          store("tracker-token-before", null);
          setToken(before);
          return load(stopEmails, lists);
        }
        if (err.status === 401) {
          // An old link (e.g. replaced by a newer one): back to the front page,
          // with the box to email yourself your current link. Nothing of
          // that tracker stays on this device.
          store("tracker-copy", null);
          store("tracker-outbox", null);
          setToken(null);
          await loadDemo();
          setJoinNote({ text: "That link doesn’t work any more. Enter your email and we’ll send you your current one.", tone: "error" });
        } else {
          setMessage({ title: "Couldn’t load your tracker", text: down ? "The site is having trouble. Your applications are safe, so try again later." : "Check your connection and refresh the page." });
        }
      }
    },
    [loadDemo, resend, saver, setSave, setToken, showLists],
  );

  useEffect(() => {
    if (boot.token) load(boot.stopEmails, boot.lists);
    // A visitor with the listings the page was sent with already has them.
    else if (!data) loadDemo();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A tracker is left open for days, and in more than one tab. Coming back to
  // it, back online, or after another tab saves something, it fetches what's
  // there now: this morning's list, and nothing the other tab would undo.
  useEffect(() => {
    if (!token) return;
    let changedElsewhere = false;
    let fetching = false;
    const refresh = async () => {
      if (document.hidden || fetching || saver.busy() || !loadedAt.current) return;
      if (!changedElsewhere && Date.now() - loadedAt.current < STALE_MS) return;
      fetching = true;
      changedElsewhere = false;
      try {
        const res = await api(token, "GET", "/api/me");
        // Something changed here while it was on its way: this page's version is newer.
        if (saver.busy() || tokenRef.current !== token) return void (changedElsewhere = true);
        loadedAt.current = Date.now();
        setData(withOutbox(res, token));
        setSave("");
      } catch {
        // Still offline, say: what's on the page stays, and the next return tries again.
        changedElsewhere = true;
      } finally {
        fetching = false;
      }
    };
    const onBack = () => {
      saver.retry();
      refresh();
    };
    const onOnline = () => {
      // Opened with no signal, or away while it was gone: catch up.
      changedElsewhere = true;
      if (!loadedAt.current) return load();
      onBack();
    };
    const onStorage = (e) => {
      // Another tab's changes reached the server.
      if (e.key !== "tracker-outbox" || e.newValue) return;
      changedElsewhere = true;
      refresh();
    };
    document.addEventListener("visibilitychange", onBack);
    addEventListener("focus", onBack);
    addEventListener("online", onOnline);
    addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", onBack);
      removeEventListener("focus", onBack);
      removeEventListener("online", onOnline);
      removeEventListener("storage", onStorage);
    };
  }, [token, saver, load, setSave]);

  // Progress is kept on this device too: the demo's only copy, or the tracker's offline copy.
  useEffect(() => {
    if (!data) return;
    if (demo) {
      store("demo-progress", JSON.stringify(data.progress));
      // A copy of each listing you've marked, in case it closes before you sign up.
      const byKey = new Map(data.listings.map((l) => [l.key, l]));
      const copies = Object.fromEntries(Object.keys(data.progress).filter((k) => byKey.has(k)).map((k) => [k, byKey.get(k)]));
      store("demo-listings", Object.keys(copies).length ? JSON.stringify(copies) : null);
    }
    else if (tokenRef.current) store("tracker-copy", JSON.stringify({ token: tokenRef.current, data }));
  }, [data, demo]);

  // With a personal link, installing to the home screen opens straight into your tracker.
  useEffect(() => {
    const link = document.getElementById("manifest");
    if (link) link.href = token ? `/app.webmanifest?t=${encodeURIComponent(token)}` : "/manifest.webmanifest";
  }, [token]);

  // Before the first paint: index.html starts as a visitor's page (body.guest), which a tracker isn't.
  useLayoutEffect(() => {
    document.body.classList.toggle("guest", guest);
    document.body.classList.toggle("list-page", guest && !home);
  }, [guest, home]);

  const updateView = useCallback((changes) => {
    setView((v) => {
      const next = { ...v, ...changes };
      const { tab, type, status, sort } = next;
      store("tracker-view", JSON.stringify({ tab, type, status, sort, v: 3 }));
      return next;
    });
  }, []);

  // Opened on a tab by a link (an email's "See them"): it's the tab you're on now, so Back from a firm's page or a reload returns to it.
  useEffect(() => {
    if (boot.token && boot.tab) updateView({ tab: boot.tab });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The list's filters in the address as they change, so the list can be
  // bookmarked or shared and Back returns to it as it was (lib/viewUrl.js).
  // Not on the front page, which only shows a taste of the list.
  useEffect(() => {
    if (PAGE !== "opportunities" && !token) return;
    const search = searchWithView(location.search, view.tab === "browse" ? view : DEFAULT_VIEW);
    if (search !== location.search) history.replaceState(history.state, "", location.pathname + search + location.hash);
  }, [view, token]);

  useEffect(() => {
    // A personal link opened while the page is already open (same tab): start over with it.
    const onHash = () => {
      const hash = new URLSearchParams(location.hash.slice(1));
      if (hash.has("t")) return location.reload();
      // The header's search button while already on the list.
      if (hash.has("search")) {
        history.replaceState(null, "", location.pathname + location.search);
        updateView({ tab: "browse" });
        return requestAnimationFrame(() => document.getElementById("q")?.focus());
      }
      // The menu's "Application tracker" (/opportunities#tab=mine) while already here.
      const tab = hash.get("tab");
      if (["browse", "mine", "stats"].includes(tab)) {
        updateView({ tab });
        history.replaceState(null, "", location.pathname + location.search);
        scrollTo({ top: 0 });
      }
    };
    const onLeave = (e) => {
      if (saver.busy()) e.preventDefault();
    };
    addEventListener("hashchange", onHash);
    addEventListener("beforeunload", onLeave);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("beforeunload", onLeave);
    };
  }, [saver, updateView]);

  // My applications, before it's asked for.
  useEffect(() => {
    if (!data || home || loaded.mine) return;
    const t = setTimeout(() => fetchPart("mine").catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [!data]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ actions

  // Dates taken off by a move to another stage, by listing: moving it back (Undo, on the list or the board) puts its date back.
  const datesOff = useRef({});
  const dataNow = useRef(data);
  dataNow.current = data;

  /** Changes one listing's progress (status, note, next step) and saves it. */
  const saveProgress = useCallback(
    (key, asked, delay = 0) => {
      let change = asked;
      const { status: from = "not_started", nextStep: date = null } = dataNow.current?.progress[key] ?? {};
      if (asked.status && asked.status !== from && asked.nextStep === undefined) {
        const off = datesOff.current[key];
        delete datesOff.current[key];
        if (dateAfterMove(from, asked.status, date) !== date) {
          datesOff.current[key] = { status: from, date };
          change = { ...asked, nextStep: null };
        } else if (off?.status === asked.status && !date) change = { ...asked, nextStep: off.date };
      }
      setData((d) => ({
        ...d,
        progress: { ...d.progress, [key]: { status: "not_started", note: "", nextStep: null, ...d.progress[key], ...change, updatedAt: new Date().toISOString() } },
      }));
      if (demo) setSave("Saved on this device");
      else saver.queue(key, change, delay);
    },
    [demo, saver, setSave],
  );

  const call = useCallback((method, path, body) => api(tokenRef.current, method, path, body), []);

  useEffect(() => {
    const key = pendingFollow.current;
    if (!key || demo || !data?.me) return;
    pendingFollow.current = null;
    const listing = data.listings.find((l) => l.key === key);
    if (!listing) return;
    if (!data.progress[key]?.follow) saveProgress(key, { follow: true });
    setToast({ id: Date.now(), text: followSaid(listing, followKind(listing, data.progress[key]), true, data.me.emailsOn === false) });
  }, [data, demo, saveProgress]);

  const showToast = useCallback((text, undo) => setToast({ id: Date.now(), text, undo }), []);
  const hideToast = useCallback(() => setToast(null), []);

  const ctx = {
    token,
    tokenRef,
    setToken,
    changingLink,
    demo,
    guest,
    home,
    data,
    setData,
    view,
    updateView,
    saveProgress,
    save,
    setSave,
    call,
    load,
    joinNote,
    setJoinNote,
    settingsOpen,
    setSettingsOpen,
    setEmailChoice,
    onboarding,
    assistant,
    setAssistant,
    assistantApi,
    findOnLoad,
    showToast,
    feedbackOpen,
    setFeedbackOpen,
  };

  const owner = !demo && data?.me?.owner === true;
  const tab = view.tab === "stats" && !owner ? "browse" : view.tab;
  // The panel slides in when you switch tabs, not when the page first loads.
  const firstTab = useRef(tab);
  if (firstTab.current !== tab) firstTab.current = null;
  const switched = firstTab.current === null;
  // The same listings the list shows before any filter: campus events at other
  // universities are hidden, so they're not counted either.
  // The same count as the front page's ("1,264 listed programmes"): open listings, closed since the morning left out.
  const totals = data ? liveNumbers(data.listings, data.firstUpload) : null;
  // Your tracker's own top: a greeting, this week, your figures. Not while setting up.
  const showWelcome = !guest && !!data && !message && !onboarding && tab !== "stats";

  return (
    <AppContext.Provider value={ctx}>
      <a className="skip" id="skip" href={home ? "#hero" : guest ? "#tracker" : "#panel"}>
        Skip to {home ? "sign-up" : onboarding && !guest ? "setting up" : "listings"}
      </a>
      <Header />
      <main className="wrap">
        {!guest && !showWelcome && (
          <h1 className="visually-hidden" id="app-title">
            Your tracker
          </h1>
        )}
        {home && <Landing />}

        <Reveal show={emailChoice && !guest}>
          <EmailChoice />
        </Reveal>

        <Reveal show={settingsOpen && !guest}>
          {own.Settings && <own.Settings />}
        </Reveal>

        {showWelcome && <Welcome tab={tab} />}
        {/* Signed in, the tabs sit right above what they switch, under the greeting. */}
        {!guest && !onboarding && !message && (
          <div className="tracker-tabs app-tabs">
            <Tabs tab={tab} owner={owner} />
          </div>
        )}

        {message ? (
          <div className="message a-fade" id="message">
            <h2>{message.title}</h2>
            <p>{message.text}</p>
          </div>
        ) : onboarding && !guest ? (
          <div id="panel">
            <own.Onboarding onDone={() => setOnboarding(false)} />
          </div>
        ) : (
          !home && (
            <>
              {guest && (
                <div className="tracker-head" id="tracker">
                  <div className="list-top night">
                  <div className="list-intro">
                  <h1 className="section-title a-rise">
                    {tab === "mine" ? "Your applications, saved on this device" : totals ? `${totals.listed.toLocaleString("en-GB")} listed opportunities` : "Opportunities"}
                  </h1>
                  <p>
                    {tab === "mine" ? (
                      <>
                        Only this browser has them. <a href={signupHref()}>Sign up free</a> to keep them on every device, with an email before anything closes.
                      </>
                    ) : (
                      <>
                        Every spring week, internship and placement we can find, checked through the day. Track on this device or <a href={signupHref()}>sign up free</a> to sync across devices.
                      </>
                    )}
                  </p>
                  </div>
                  {/* The live numbers beside the title on computers, as on the front page. */}
                  {tab === "browse" && totals && <HeadFigures items={[[totals.taking, "taking applications"], [totals.firms, "firms"], [totals.fresh, "new this week"]]} />}
                  </div>
                  <div className="tracker-tabs">
                    <Tabs tab={tab} owner={false} />
                  </div>
                </div>
              )}
              <div key={tab} id="panel" className={switched ? "a-slide" : undefined}>
                {tab === "browse" && <Browse />}
                {tab === "mine" && <Part key="mine" id="mine" />}
                {tab === "stats" && <Part key="stats" id="stats" />}
              </div>
            </>
          )
        )}

        {guest && (
          <div className="landing-end">
            <InView as="section" className="cta night a-view" aria-labelledby="cta-title">
              <h2 id="cta-title" className="words-scroll">
                <Words text="New programmes open most weeks between September and March." />
              </h2>
              <a href={signupHref()} rel="nofollow" className="button lift" data-start="">
                Get my tracker
              </a>
              <p className="cta-more">
                <a href="/how-it-works">How it works</a> <a href="/faq">Questions</a>
              </p>
            </InView>
          </div>
        )}
        <Footer />
      </main>
      <Toast toast={toast} onDone={hideToast} />
      {/* "Find programmes for you": the button in the bottom corner, on every page of the app. */}
      {/* The list's, not the front page's; not while setting up: it opens on what they pick there. */}
      {!message && !home && !(onboarding && !guest) && <Assistant />}
    </AppContext.Provider>
  );
}
