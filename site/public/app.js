"use strict";

// The tracker page. Everything is rendered with textContent, never
// innerHTML, since listing text comes from other websites.

const STATUS_LABELS = {
  not_started: "To do",
  applied: "Applied",
  online_test: "Online test",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  not_interested: "Not interested",
};
const STAT_LABELS = {
  applied: ["applied", "applied"],
  online_test: ["online test", "online tests"],
  interview: ["interview", "interviews"],
  offer: ["offer", "offers"],
};
const IN_PROGRESS = ["applied", "online_test", "interview"];
const FINISHED = ["offer", "rejected"];
// "My applications" order: furthest along first.
const PIPELINE = ["offer", "interview", "online_test", "applied", "rejected", "not_interested"];

const TYPES = [
  { id: "all", label: "All" },
  { id: "spring", label: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", label: "Insight", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "work", label: "Work & internships", kinds: ["Work experience", "Internship"] },
  { id: "events", label: "Events", kinds: ["Event"] },
];

const NEW_DAYS = 7;
const SOON_DAYS = 7;
// Listings shown on the front page before "Show all".
const PREVIEW_COUNT = 12;

const $ = (id) => document.getElementById(id);
const state = {
  token: null,
  // No personal link: a live demo, with progress kept on this device only.
  demo: false,
  data: null,
  view: { tab: "browse", q: "", type: "all", smaller: false, openNow: false, soon: false, fresh: false, status: "todo", sort: "date" },
};

// ---------------------------------------------------------------- start

function start() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const linkTab = hash.get("tab");
  // "Stop daily emails" links in the emails end in &stop=1.
  const stopEmails = hash.get("stop") === "1";
  state.token = readToken();
  Object.assign(state.view, loadPrefs());
  // Links from the email can open a tab directly (#t=...&tab=mine).
  if (["mine", "browse", "stats"].includes(linkTab)) state.view.tab = linkTab;
  setUpControls();
  setUpJoin();
  setUpSettings();
  setUpFeedback();
  setUpApp();
  setUpNav();
  showSkeleton(!state.token);
  if (!state.token) {
    loadDemo().then(() => {
      if (hash.has("deleted")) joinNote("Your tracker has been deleted.", "ok");
    });
    return;
  }
  load(stopEmails);
}

// --------------------------------------------------------------- header menus

/**
 * The visitor header: Product and Resources dropdowns (click, or hover with
 * a mouse), and on phones a Menu button that opens the same links as a sheet.
 * Esc closes and returns focus; clicking elsewhere closes.
 */
function setUpNav() {
  const triggers = [...document.querySelectorAll(".nav-trigger")];
  const panelOf = (t) => $(t.getAttribute("aria-controls"));
  const close = (t, focus = false) => {
    t.setAttribute("aria-expanded", "false");
    panelOf(t).hidden = true;
    if (focus) t.focus();
  };
  const open = (t) => {
    for (const other of triggers) if (other !== t) close(other);
    t.setAttribute("aria-expanded", "true");
    panelOf(t).hidden = false;
  };
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  for (const t of triggers) {
    const group = t.closest(".menu-group");
    let timer = null;
    let hoveredOpenAt = 0;
    t.addEventListener("click", () => {
      // A click straight after the mouse opened it keeps it open, rather than closing it again.
      if (t.getAttribute("aria-expanded") === "true" && Date.now() - hoveredOpenAt > 400) close(t);
      else open(t);
    });
    group.addEventListener("mouseenter", () => {
      if (!hover.matches) return;
      clearTimeout(timer);
      if (t.getAttribute("aria-expanded") !== "true") hoveredOpenAt = Date.now();
      open(t);
    });
    group.addEventListener("mouseleave", () => {
      if (!hover.matches) return;
      timer = setTimeout(() => close(t), 120);
    });
    group.addEventListener("focusout", (e) => {
      // Focus going nowhere (a click on the panel's padding) isn't leaving.
      if (e.relatedTarget && !group.contains(e.relatedTarget)) close(t);
    });
  }

  // Phones: the same links, built from the panels, so there's one list to keep.
  const sheet = $("mobile-menu");
  for (const [title, id] of [["Product", "menu-product"], ["Resources", "menu-resources"]]) {
    const section = el("div", "sheet-group");
    section.append(el("p", "sheet-title", title), $(id).querySelector("ul").cloneNode(true));
    sheet.append(section);
  }
  const start = el("a", "button sheet-start", "Get started");
  start.href = "#join";
  start.setAttribute("data-start", "");
  sheet.append(start);
  const menuButton = $("menu-button");
  const setSheet = (openIt) => {
    menuButton.setAttribute("aria-expanded", String(openIt));
    menuButton.textContent = openIt ? "Close" : "Menu";
    sheet.hidden = !openIt;
    document.body.classList.toggle("menu-open", openIt);
  };
  menuButton.addEventListener("click", () => setSheet(sheet.hidden));

  // Links in any menu: close it, and some do a little more.
  for (const a of document.querySelectorAll(".nav-panel a, .mobile-menu a")) {
    a.addEventListener("click", (e) => {
      for (const t of triggers) close(t);
      setSheet(false);
      if (a.dataset.tab === "mine") update({ tab: "mine" });
      if (a.hasAttribute("data-feedback")) $("feedback").open = true;
      if (a.hasAttribute("data-start")) {
        e.preventDefault();
        goToJoin();
      }
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const openTrigger = triggers.find((t) => t.getAttribute("aria-expanded") === "true");
    if (openTrigger) close(openTrigger, true);
    if (!sheet.hidden) {
      setSheet(false);
      menuButton.focus();
    }
  });
  document.addEventListener("click", (e) => {
    for (const t of triggers) if (!t.closest(".menu-group").contains(e.target)) close(t);
  });
}

/**
 * Grey placeholders in the shape of what's loading, shown until the
 * listings arrive (the front page for visitors, the list for everyone).
 */
function showSkeleton(guest) {
  document.body.classList.toggle("guest", guest);
  $("landing").hidden = !guest;
  $("landing-end").hidden = !guest;
  $("tracker").hidden = !guest;
  if (guest) $("tracker-tabs").append($("tabs"));
  $("browse").hidden = false;
  const bar = (width) => {
    const b = el("span", "sk");
    b.style.width = width;
    return b;
  };
  const card = () => {
    const li = el("li", "card skeleton");
    li.setAttribute("aria-hidden", "true");
    li.append(bar("38%"), bar("72%"), bar("26%"));
    return li;
  };
  $("cards").replaceChildren(...Array.from({ length: 5 }, card));
  $("summary").textContent = "Loading listings";
  if (guest) {
    $("preview-list").replaceChildren(
      ...Array.from({ length: 5 }, () => {
        const li = el("li", "skeleton");
        li.append(bar("45%"), bar("80%"));
        return li;
      }),
    );
    $("firm-list").replaceChildren(...Array.from({ length: 8 }, () => el("li", "sk sk-word")));
  }
}

/** The token from the link (#t=...), saved for next time and removed from the address bar. */
function readToken() {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get("t");
  if (fromLink) {
    // Kept in case the link is an old one (from an older email): the saved
    // one may be newer, and still work.
    const saved = store("tracker-token");
    if (saved && saved !== fromLink) store("tracker-token-before", saved);
    store("tracker-token", fromLink);
    history.replaceState(null, "", location.pathname + location.search);
    return fromLink;
  }
  return store("tracker-token");
}

async function load(stopEmails = false) {
  try {
    const res = await api("GET", "/api/me");
    state.data = res;
    store("tracker-token-before", null);
    keepCopy();
    setSave("");
    personalManifest();
    render();
    if (stopEmails && res.me.emailsOn) await setEmails(false);
  } catch (err) {
    setSave("");
    const copy = readCopy();
    if (!err.status && copy) {
      // Offline (no response at all): show the last copy; changes queue up and save later.
      state.data = copy;
      personalManifest();
      render();
      setSave("Offline: showing your last copy", true);
      return;
    }
    const before = store("tracker-token-before");
    if (err.status === 401 && before && before !== state.token) {
      // An old link from an email, on a device that has the newer one: use that.
      store("tracker-token-before", null);
      state.token = before;
      store("tracker-token", before);
      return load(stopEmails);
    }
    if (err.status === 401) {
      // An old link (e.g. replaced by a newer one): show the demo, and the
      // box to email yourself your current link.
      store("tracker-token", null);
      state.token = null;
      await loadDemo();
      joinNote("That link doesn't work any more. Enter your email and we'll send you your current one.", "error");
    } else {
      showMessage("Couldn't load your tracker", "Check your connection and refresh the page.");
    }
  }
}

/** A copy for when there's no signal (this device only), kept up to date as you make changes. */
function keepCopy() {
  if (!state.demo && state.data) store("tracker-copy", JSON.stringify({ token: state.token, data: state.data }));
}

function readCopy() {
  try {
    const copy = JSON.parse(store("tracker-copy") ?? "null");
    return copy?.token === state.token ? copy.data : null;
  } catch {
    return null;
  }
}

/** The demo: today's listings, with progress saved only in this browser. */
async function loadDemo() {
  state.demo = true;
  try {
    const res = await fetch("/api/demo").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    let progress = {};
    try {
      progress = JSON.parse(store("demo-progress") ?? "{}") ?? {};
    } catch {
      // ignore a corrupt or blocked store
    }
    state.data = { me: { name: null }, statuses: res.statuses, firstUpload: res.firstUpload, listings: res.listings, progress };
    setSave("");
    render();
  } catch {
    setSave("");
    showMessage("Couldn't load the tracker", "Check your connection and refresh the page.");
  }
}

// ------------------------------------------------------------- join box

function setUpJoin() {
  $("join-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("join-email").value.trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      joinNote(email ? "That email address doesn't look right. Check it and try again." : "Enter your email address.", "error");
      $("join-email").focus();
      return;
    }
    const button = $("join-button");
    button.disabled = true;
    joinNote("Sending…");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: $("join-name").value.trim() || undefined, website: $("join-website").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) joinNote(`${data.message ?? "Check your inbox."} It can take a minute; check spam too.`, "ok");
      else joinNote(data.error ?? "Couldn't send that. Try again in a minute.", "error");
    } catch {
      joinNote("Couldn't send that: check your connection and try again.", "error");
    } finally {
      button.disabled = false;
    }
  });
  $("emails-toggle").addEventListener("click", () => setEmails(!state.data.me.emailsOn));
  // "Get started" buttons go to the sign-up box, ready to type.
  for (const a of document.querySelectorAll("[data-start]")) {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      goToJoin();
    });
  }
  $("sign-in").addEventListener("click", () => {
    goToJoin();
    $("join-button").textContent = "Email me my link";
    joinNote("Signed up before? Enter your email and we'll send your private link again.");
  });
}

function goToJoin() {
  $("join").scrollIntoView({ behavior: "smooth", block: "start" });
  $("join-email").focus({ preventScroll: true });
}

function joinNote(text, tone = "") {
  const note = $("join-note");
  note.textContent = text;
  note.className = `join-note ${tone}`.trim();
}

async function setEmails(on) {
  try {
    const res = await api("PUT", "/api/me/settings", { emailsOn: on });
    state.data.me = res;
    renderFoot();
    fillSettings();
    setSave(on ? "Emails on" : "Emails off");
  } catch {
    setSave("Couldn't change that", true);
  }
}

function renderFoot() {
  const line = $("emails-line");
  line.hidden = state.demo || !state.data;
  if (line.hidden) return;
  const me = state.data.me;
  const on = me.emailsOn !== false;
  $("emails-state").textContent = on ? `${me.frequency === "weekly" ? "Weekly" : "Daily"} emails are on.` : "Emails are off.";
  $("emails-toggle").textContent = on ? "Turn off" : "Turn back on";
}

// ------------------------------------------------------------- settings

function setUpSettings() {
  const gear = $("gear");
  gear.addEventListener("click", () => {
    const open = $("settings").hidden;
    $("settings").hidden = !open;
    gear.setAttribute("aria-expanded", String(open));
    if (open) {
      fillSettings();
      $("settings").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  $("delete-button").addEventListener("click", deleteTracker);
  $("rotate-button").addEventListener("click", newLink);
  $("cal-all").addEventListener("change", showCalendarLinks);
  for (const id of ["cal-apple", "cal-google"]) {
    $(id).addEventListener("click", (e) => {
      if (!state.calendar) e.preventDefault();
    });
  }
  $("cal-copy").addEventListener("click", async () => {
    const link = calendarUrl();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      $("cal-note").textContent = "Copied. Anyone with this link can see these dates, so keep it to yourself.";
    } catch {
      prompt("Copy your calendar link:", link);
    }
  });
  $("settings-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const frequency = form.querySelector('input[name="frequency"]:checked')?.value ?? "daily";
    const types = [...form.querySelectorAll('input[name="types"]:checked')].map((c) => c.value);
    if (types.length === 0) {
      settingsNote("Pick at least one type.", true);
      return;
    }
    const body = { name: $("set-name").value.trim(), types, emailsOn: frequency !== "off" };
    if (frequency !== "off") body.frequency = frequency;
    try {
      state.data.me = await api("PUT", "/api/me/settings", body);
      settingsNote("Saved");
      render();
    } catch (err) {
      settingsNote(err.status === 400 ? "Check the name (40 characters max) and pick at least one type." : "Couldn't save: check your connection.", true);
    }
  });
}

async function newLink() {
  if (!confirm("Make a new link? Your current link will stop working, including on your other devices.")) return;
  try {
    const { token } = await api("POST", "/api/me/rotate");
    state.token = token;
    store("tracker-token", token);
    store("tracker-token-before", null);
    personalManifest();
    showNewLink(`${location.origin}/#t=${token}`);
    // Reload with the new link, which also refreshes the offline copy, and
    // show the calendar feed's new link (the old one has stopped).
    await load();
    loadCalendarLink();
  } catch (err) {
    $("rotate-note").textContent = err.message || "Couldn't make a new link: check your connection.";
  }
}

/** The new link, to bookmark or copy, since the old one has stopped working. */
function showNewLink(link) {
  const note = $("rotate-note");
  const anchor = el("a", null, "your new link");
  anchor.href = link;
  const copy = el("button", "link-button", "copy it");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link);
      copy.textContent = "Copied";
    } catch {
      prompt("Copy your new link:", link);
    }
  });
  note.replaceChildren("Done. Bookmark ", anchor, " (or ", copy, "); your emails will use it too. Calendar subscriptions need adding again.");
}

async function deleteTracker() {
  if (!confirm("Delete your tracker? Everything you've marked and your notes will be gone, and the emails stop.")) return;
  const note = $("delete-note");
  try {
    await api("DELETE", "/api/me");
    store("tracker-token", null);
    store("tracker-copy", null);
    location.replace("/#deleted");
    location.reload();
  } catch (err) {
    note.textContent = err.message || "Couldn't delete it: check your connection.";
  }
}

function fillSettings() {
  const me = state.data?.me;
  if (!me || state.demo) return;
  $("set-name").value = me.name ?? "";
  const frequency = me.emailsOn === false ? "off" : me.frequency;
  for (const r of document.querySelectorAll('input[name="frequency"]')) r.checked = r.value === frequency;
  for (const c of document.querySelectorAll('input[name="types"]')) c.checked = (me.types ?? []).includes(c.value);
  settingsNote("");
  loadCalendarLink();
}

// ---------------------------------------------------------------- calendar

/** The feed's address (made by the server the first time), for the calendar buttons. */
async function loadCalendarLink() {
  if (state.calendar?.token === state.token) return showCalendarLinks();
  for (const id of ["cal-apple", "cal-google"]) $(id).setAttribute("aria-disabled", "true");
  try {
    const { url } = await api("POST", "/api/me/calendar");
    state.calendar = { token: state.token, url };
    showCalendarLinks();
  } catch {
    $("cal-note").textContent = "Couldn't get your calendar link: check your connection.";
  }
}

function calendarUrl() {
  if (!state.calendar) return null;
  return state.calendar.url + ($("cal-all").checked ? "?all=1" : "");
}

function showCalendarLinks() {
  const link = calendarUrl();
  const open = state.data?.listings.filter((l) => l.active && l.deadline && daysUntil(l.deadline) >= 0).length ?? 0;
  $("cal-count").textContent = open ? `(${open} now)` : "";
  if (!link) return;
  const webcal = link.replace(/^https?:/, "webcal:");
  $("cal-apple").href = webcal;
  $("cal-google").href = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  for (const id of ["cal-apple", "cal-google"]) $(id).removeAttribute("aria-disabled");
}

function settingsNote(text, error = false) {
  const n = $("settings-note");
  n.textContent = text;
  n.style.color = error ? "var(--alert)" : "";
}

// ------------------------------------------------------------- feedback

function setUpFeedback() {
  $("feedback-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = $("feedback-message").value.trim();
    const note = $("feedback-note");
    if (!message) {
      note.textContent = "Write a message first.";
      return;
    }
    note.textContent = "Sending…";
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) },
        body: JSON.stringify({ message, email: $("feedback-email").value.trim() || undefined, website: $("feedback-website").value }),
      });
      const data = await res.json().catch(() => ({}));
      note.textContent = res.ok ? data.message ?? "Thanks!" : data.error ?? "Couldn't send that. Try again later.";
      if (res.ok) $("feedback-message").value = "";
    } catch {
      note.textContent = "Couldn't send that: check your connection.";
    }
  });
}

// ------------------------------------------------------------- the app

let installPrompt = null;

/** Works offline and installs to the home screen. */
function setUpApp() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  // Android/desktop Chrome: our own "Install app" button.
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    $("install-button").hidden = false;
  });
  $("install-button").addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    $("install-button").hidden = true;
  });
  // Opened from the home screen without a link (e.g. installed from the
  // demo): offer to paste the link from the email.
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  $("paste-form").hidden = !standalone;
  $("paste-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = /#(?:.*&)?t=([A-Za-z0-9_-]{20,})/.exec($("paste-link").value)?.[1];
    if (!t) {
      joinNote("That doesn't look like a tracker link. Copy the whole link from the email.", "error");
      return;
    }
    location.hash = `t=${t}`;
  });
  if (standalone) document.documentElement.classList.add("standalone");
}

/** With a personal link, installing opens straight into your own tracker. */
function personalManifest() {
  if (state.token) $("manifest").href = `/app.webmanifest?t=${encodeURIComponent(state.token)}`;
}

// ------------------------------------------------------------- stats (owner)

async function renderOwnerStats() {
  const root = $("owner-stats");
  root.replaceChildren(el("p", "empty", "Loading…"));
  try {
    const s = await api("GET", "/api/stats");
    const tiles = el("div", "owner-grid");
    for (const [n, label] of [
      [s.people.active, "people with a tracker"],
      [s.people.signups, "signed up from the site"],
      [s.people.signupsThisWeek, "signed up this week"],
      [s.people.tracking, "tracking applications"],
      [s.people.weekly, "on weekly emails"],
      [s.people.emailsOff, "turned emails off"],
    ]) {
      const t = el("div", "tile");
      t.append(el("strong", null, String(n)), el("span", null, label));
      tiles.append(t);
    }
    const stages = Object.entries(s.statuses)
      .map(([k, n]) => `${n} ${STATUS_LABELS[k]?.toLowerCase() ?? k}`)
      .join(" · ");
    const top = el("ol", "owner-list");
    for (const t of s.topTracked) {
      const li = el("li", null, `${t.company}: ${t.title}`);
      li.append(el("span", "muted", `${t.count} tracking`));
      top.append(li);
    }
    const fb = el("ul", "owner-list");
    for (const f of s.feedback) {
      const li = el("li", null, f.message);
      li.append(el("span", "muted", `${f.email ?? "no reply address"} · ${new Date(f.at).toLocaleString("en-GB")}`));
      fb.append(li);
    }
    root.replaceChildren(
      tiles,
      el("h2", null, "Applications by stage"),
      el("p", null, stages || "No one's tracking anything yet."),
      el("h2", null, "Most-tracked programmes"),
      s.topTracked.length ? top : el("p", null, "Nothing yet."),
      el("h2", null, `Feedback (${s.feedback.length})`),
      s.feedback.length ? fb : el("p", null, "No messages yet."),
    );
  } catch {
    root.replaceChildren(el("p", "empty", "Couldn't load stats."));
  }
}

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${state.token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error ?? `HTTP ${res.status}`), { status: res.status });
  }
  return res.json();
}

// ------------------------------------------------------------- controls

function setUpControls() {
  const chips = $("type-chips");
  for (const type of TYPES) {
    const b = el("button", "chip", type.label);
    b.dataset.type = type.id;
    b.addEventListener("click", () => update({ type: type.id }));
    chips.append(b);
  }
  for (const b of document.querySelectorAll("[data-toggle]")) {
    b.addEventListener("click", () => update({ [b.dataset.toggle]: !state.view[b.dataset.toggle] }));
  }
  const q = $("q");
  q.value = state.view.q;
  q.addEventListener("input", () => update({ q: q.value }, { keepFocus: true }));
  $("status-filter").addEventListener("change", (e) => update({ status: e.target.value }));
  $("sort").addEventListener("change", (e) => update({ sort: e.target.value }));
  $("tab-browse").addEventListener("click", () => update({ tab: "browse" }));
  $("tab-mine").addEventListener("click", () => update({ tab: "mine" }));
  $("tab-stats").addEventListener("click", () => update({ tab: "stats" }));
  $("tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...document.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden);
    const at = tabs.indexOf(document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].click();
    tabs[next].focus();
  });
  $("clear-filters").addEventListener("click", clearFilters);
  $("toast-undo").addEventListener("click", () => state.undo?.());
}

function update(changes) {
  Object.assign(state.view, changes);
  // Only the tab, type, list and sort are remembered; filter chips start
  // off each visit, so nobody comes back to an empty, filtered list.
  const { tab, type, status, sort } = state.view;
  store("tracker-view", JSON.stringify({ tab, type, status, sort }));
  render();
}

function loadPrefs() {
  try {
    const { tab, type, status, sort } = JSON.parse(store("tracker-view") ?? "{}") ?? {};
    return Object.fromEntries(Object.entries({ tab, type, status, sort }).filter(([, v]) => typeof v === "string"));
  } catch {
    return {};
  }
}

// --------------------------------------------------------------- render

function render() {
  // Typing in a card (a note, a date): redraw once you've finished, so the
  // cursor isn't lost mid-word.
  const active = document.activeElement;
  if (active?.matches?.("textarea, input") && active.closest(".card")) {
    if (!state.renderLater) {
      state.renderLater = true;
      active.addEventListener("blur", () => {
        state.renderLater = false;
        // After the click that moved focus has done its work.
        setTimeout(render, 0);
      }, { once: true });
    }
    return;
  }
  const v = state.view;
  for (const b of document.querySelectorAll("[data-type]")) b.setAttribute("aria-pressed", String(b.dataset.type === v.type));
  for (const b of document.querySelectorAll("[data-toggle]")) b.setAttribute("aria-pressed", String(!!v[b.dataset.toggle]));
  $("status-filter").value = v.status;
  $("sort").value = v.sort;
  $("tab-browse").setAttribute("aria-selected", String(v.tab === "browse"));
  $("tab-mine").setAttribute("aria-selected", String(v.tab === "mine"));
  // One tab stop for the tab list; arrow keys move between tabs.
  for (const t of document.querySelectorAll('[role="tab"]')) t.tabIndex = t.getAttribute("aria-selected") === "true" ? 0 : -1;
  if (!state.data) return;

  // Stats are for the owner only; anyone else on that tab goes back to the list.
  const owner = !state.demo && state.data.me.owner === true;
  $("tab-stats").hidden = !owner;
  // The "not on The Trackr" filter only when some listings have that label.
  document.querySelector('[data-toggle="smaller"]').hidden = !state.data.listings.some((l) => l.active && l.notOnTrackr);
  $("skip").href = state.demo ? "#tracker" : "#browse";
  if (v.tab === "stats" && !owner) v.tab = "browse";
  $("tab-stats").setAttribute("aria-selected", String(v.tab === "stats"));
  $("gear").hidden = state.demo;
  if (state.demo) $("settings").hidden = true;

  $("message").hidden = true;
  $("browse").hidden = v.tab !== "browse";
  $("mine").hidden = v.tab !== "mine";
  $("stats-panel").hidden = v.tab !== "stats";
  $("stats").hidden = v.tab === "stats";
  $("hello").textContent = state.demo
    ? "Every spring week, tracked"
    : state.data.me.name
      ? `Hi ${state.data.me.name}`
      : "Your spring weeks, insights and events";
  // Visitors get the front page around the live tracker; a personal link is just the app.
  const guest = state.demo;
  document.body.classList.toggle("guest", guest);
  $("landing").hidden = !guest;
  $("landing-end").hidden = !guest;
  $("tracker").hidden = !guest;
  const tabsHome = guest ? $("tracker-tabs") : document.querySelector(".top .wrap");
  if ($("tabs").parentElement !== tabsHome) tabsHome.append($("tabs"));
  renderLanding();
  renderFoot();
  renderStats();
  if (v.tab === "browse") renderBrowse();
  else if (v.tab === "stats") renderOwnerStats();
  else renderPipeline();
}

/**
 * Listings that aren't taking applications yet say so first in their
 * details ("Not open yet ...", "Opens 3 Nov"); they link to the firm's
 * careers page.
 */
function isOpenNow(listing) {
  if (listing.deadline && daysUntil(listing.deadline) < 0) return false;
  return !/^(Not open yet|Opens \d)/.test(listing.details ?? "");
}

/** The listing's next date still ahead (closing date, else event date), or null. */
function nextDateOf(l) {
  return [l.deadline, l.eventDate].find((d) => d && daysUntil(d) >= 0) ?? null;
}

/** The front page's numbers, "closing soon" preview and firm names, from today's listings. */
function renderLanding() {
  if (!state.demo) return;
  const open = state.data.listings.filter((l) => l.active);
  const firms = new Set(open.map((l) => l.company));
  $("hero-stats").replaceChildren(
    ...[
      [open.length, "listed"],
      [open.filter(isOpenNow).length, "taking applications"],
      [firms.size, "firms"],
    ].flatMap(([n, label]) => {
      const box = el("div", "hero-stat");
      box.append(el("dt", null, label), el("dd", null, String(n)));
      return [box];
    }),
  );
  $("tracker-title").textContent = `All ${open.length} opportunities, live`;

  // Closing soonest first (events by date when nothing closes soon).
  const upcoming = open
    .filter((l) => nextDateOf(l))
    .sort((a, b) => nextDateOf(a).localeCompare(nextDateOf(b)))
    .slice(0, 5);
  $("preview-list").replaceChildren(
    ...upcoming.map((l) => {
      const li = el("li");
      const a = el("a");
      if (/^https?:\/\//i.test(l.url ?? "")) {
        a.href = l.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      const text = el("span", "preview-text");
      text.append(el("strong", null, l.company), el("span", null, l.title));
      const when = describeWhen(l);
      const badge = el("span", `preview-when${when?.urgent ? " urgent" : when?.soon ? " soon" : ""}`, when?.label ?? "");
      a.append(text, badge);
      li.append(a);
      return li;
    }),
  );
  $("preview-more").textContent = `See all ${open.length}`;

  // Best-known names first, then the rest, as a sample.
  const names = [...firms].sort((a, b) => fame(b) - fame(a) || a.localeCompare(b)).slice(0, 12);
  const rest = firms.size - names.length;
  $("firm-list").replaceChildren(...names.map((n) => el("li", null, n)), ...(rest > 0 ? [el("li", "more", `and ${rest} more`)] : []));
}

const FAMOUS = /goldman|j\.?p\.? ?morgan|morgan stanley|barclays|citi\b|hsbc|ubs|deutsche|bank of america|blackrock|nomura|jane street|citadel|lazard|rothschild|evercore|bnp|mckinsey|bcg|pwc|deloitte|ey\b|kpmg|man group|point72|millennium|optiver|blackstone|macquarie|santander|natwest|lloyds|marsh/i;
function fame(name) {
  return FAMOUS.test(name) ? 1 : 0;
}

function renderStats() {
  const counts = {};
  for (const l of state.data.listings) {
    const s = statusOf(l.key);
    if (s === "not_started" && !l.active) continue;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  const soon = state.data.listings.filter((l) => l.active && statusOf(l.key) === "not_started" && closesWithin(l, SOON_DAYS)).length;
  const stats = $("stats");
  stats.replaceChildren(
    stat(counts.not_started ?? 0, "to do"),
    ...(soon ? [stat(soon, "closing this week", "alert")] : []),
    ...Object.entries(STAT_LABELS).filter(([s]) => counts[s]).map(([s, [one, many]]) => stat(counts[s], counts[s] === 1 ? one : many)),
  );
  // Only listings still here (the demo keeps progress on ones that have gone).
  const tracked = state.data.listings.filter((l) => statusOf(l.key) !== "not_started").length;
  $("mine-count").textContent = tracked ? String(tracked) : "";
}

function stat(n, label, tone) {
  const s = el("span", tone ? `stat ${tone}` : "stat");
  s.append(el("strong", null, String(n)), ` ${label}`);
  return s;
}

function renderBrowse() {
  const v = state.view;
  const type = TYPES.find((t) => t.id === v.type) ?? TYPES[0];
  const words = searchWords(v.q);
  const matches = state.data.listings.filter((l) => {
    if (!l.active && statusOf(l.key) === "not_started") return false;
    if (type.kinds && !type.kinds.includes(l.kind)) return false;
    if (v.smaller && !l.notOnTrackr) return false;
    if (v.openNow && !isOpenNow(l)) return false;
    if (v.soon && !closesWithin(l, SOON_DAYS)) return false;
    if (v.fresh && !isNew(l)) return false;
    if (!statusMatches(statusOf(l.key), v.status)) return false;
    if (words.length) {
      const hay = normalise([l.company, l.title, l.kind, l.details, l.via, noteOf(l.key)].join(" "));
      const squashed = hay.replace(/ /g, "");
      if (!words.every((w) => hay.includes(w) || squashed.includes(w.replace(/ /g, "")))) return false;
    }
    return true;
  });
  matches.sort(SORTS[v.sort] ?? SORTS.date);

  $("summary").textContent = `${matches.length} ${matches.length === 1 ? "listing" : "listings"}`;
  const filtered = filtersOn();
  $("clear-filters").hidden = !filtered;
  const list = $("cards");
  if (matches.length === 0) {
    const empty = el("li", "empty", filtered ? "Nothing matches these filters. " : "Nothing here yet.");
    if (filtered) {
      const clear = el("button", "link-button", "Clear filters");
      clear.type = "button";
      clear.addEventListener("click", clearFilters);
      empty.append(clear);
    }
    list.replaceChildren(empty);
    return;
  }
  // On the front page, a taste first, so the rest of the page is reachable.
  const shown = state.demo && !state.showAll ? matches.slice(0, PREVIEW_COUNT) : matches;
  const cards = shown.map(card);
  // The first time the list appears, the top cards fade in, one after another.
  if (!state.cardsShown) {
    state.cardsShown = true;
    cards.slice(0, 8).forEach((c, i) => {
      c.classList.add("enter");
      c.style.setProperty("--i", i);
    });
  }
  list.replaceChildren(...cards);
  if (shown.length < matches.length) {
    const more = el("li", "show-all");
    const button = el("button", "button", `Show all ${matches.length}`);
    button.type = "button";
    button.addEventListener("click", () => {
      state.showAll = true;
      renderBrowse();
    });
    more.append(button);
    list.append(more);
  }
}

/** True when anything narrows the list beyond the defaults (all types, to do). */
function filtersOn() {
  const v = state.view;
  return !!(v.q.trim() || v.type !== "all" || v.smaller || v.openNow || v.soon || v.fresh || v.status !== "todo");
}

function clearFilters() {
  $("q").value = "";
  update({ q: "", type: "all", smaller: false, openNow: false, soon: false, fresh: false, status: "todo" });
}

// Short names people search for.
const ALIASES = {
  jpm: "jp morgan",
  jpmc: "jp morgan",
  jpmorgan: "jp morgan",
  gs: "goldman",
  ms: "morgan stanley",
  boa: "bank of america",
  bofa: "bank of america",
  baml: "bank of america",
  db: "deutsche",
  sig: "susquehanna",
  hrt: "hudson river",
};

/** Lower case, without the dots and apostrophes in names like "J.P. Morgan". */
function normalise(text) {
  return text.toLowerCase().replace(/[.'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

function searchWords(query) {
  return normalise(query)
    .split(" ")
    .filter(Boolean)
    .map((w) => ALIASES[w] ?? w);
}

function statusMatches(status, filter) {
  if (filter === "all") return true;
  if (filter === "todo") return status === "not_started";
  if (filter === "active") return IN_PROGRESS.includes(status);
  if (filter === "finished") return FINISHED.includes(status);
  return status === filter;
}

const SORTS = {
  date: (a, b) => (dateOf(a) ?? "9999") .localeCompare(dateOf(b) ?? "9999") || a.company.localeCompare(b.company),
  new: (a, b) => (b.firstSeen ?? "").localeCompare(a.firstSeen ?? "") || SORTS.date(a, b),
  firm: (a, b) => a.company.localeCompare(b.company, "en", { sensitivity: "base" }) || SORTS.date(a, b),
};

function renderPipeline() {
  const root = $("pipeline");
  const tracked = state.data.listings.filter((l) => statusOf(l.key) !== "not_started");
  if (tracked.length === 0) {
    root.replaceChildren(
      el("p", "empty", "Nothing here yet. Set a listing's status to Applied (or anything else) and it shows up here, grouped by stage."),
    );
    return;
  }
  const sections = PIPELINE.map((status) => {
    const byNextStep = (a, b) => (nextStepOf(a.key) ?? "9999").localeCompare(nextStepOf(b.key) ?? "9999") || SORTS.date(a, b);
    const items = tracked.filter((l) => statusOf(l.key) === status).sort(byNextStep);
    if (items.length === 0) return null;
    const section = el("section", "stage");
    const h = el("h2", null, STATUS_LABELS[status]);
    h.append(el("span", "count", String(items.length)));
    const list = el("ol", "cards");
    list.append(...items.map(card));
    section.append(h, list);
    return section;
  }).filter(Boolean);
  root.replaceChildren(...sections);
}

// ------------------------------------------------------------------ card

function card(listing) {
  const node = $("card").content.firstElementChild.cloneNode(true);
  const status = statusOf(listing.key);
  node.classList.toggle("star-card", !!listing.notOnTrackr);
  node.classList.toggle("is-done", status === "not_interested" || status === "rejected");

  node.querySelector(".firm").textContent = listing.company;
  node.querySelector(".star").hidden = !listing.notOnTrackr;
  node.querySelector(".new").hidden = !isNew(listing) || !listing.active;
  node.querySelector(".closed").hidden = listing.active;

  const when = describeWhen(listing);
  const whenEl = node.querySelector(".when");
  if (when) {
    whenEl.textContent = when.label;
    if (when.urgent) whenEl.classList.add("urgent");
    else if (when.soon) whenEl.classList.add("soon");
  } else {
    whenEl.remove();
  }

  const title = node.querySelector(".title");
  title.textContent = listing.title;
  title.append(el("span", "visually-hidden", " (opens in a new tab)"));
  if (/^https?:\/\//i.test(listing.url ?? "")) title.href = listing.url;

  const meta = node.querySelector(".meta");
  if (listing.kind) meta.append(el("span", "kind", listing.kind));
  for (const part of [listing.details, listing.via && `via ${listing.via}`]) if (part) meta.append(el("span", null, part));

  renderApply(node.querySelector(".apply"), listing.apply);
  wireStatus(node, listing);
  wireNote(node, listing);
  wireNextStep(node, listing);
  showQuickPractice(node, listing);
  return node;
}

function renderApply(details, app) {
  const body = details.querySelector(".apply-body");
  if (!app) {
    body.append(el("span", "hint", "Requirements not listed, so check the listing."));
    return;
  }
  const line = (label, value) => {
    const div = el("div");
    div.append(el("span", "label", `${label} `), el("strong", null, value));
    return div;
  };
  if (app.applyWith) body.append(line("Apply with", app.applyWith));
  if (app.then) body.append(line("Then", app.then));
  if (app.flags?.length) {
    const flags = el("div");
    for (const f of app.flags) flags.append(el("span", `flag ${f.tone ?? ""}`, f.text));
    body.append(flags);
  }
  if (app.note) body.append(el("div", null, app.note));
  if (app.practice?.length) {
    const named = app.practice.filter((p) => p.named).length;
    const heading = named === app.practice.length ? "Practice for the tests it uses" : named === 0 ? "General practice (the firm's test provider isn't confirmed)" : "Practice";
    const div = el("div", "practice");
    div.append(el("span", "label", `${heading} `));
    for (const p of app.practice) div.append(practiceItem(p));
    body.append(div);
  }
  if (app.inferred) body.append(el("div", "hint", "From the listing text, so double-check."));
  if (app.credit) body.append(el("div", "hint", app.credit));
  // Show the summary on the card when it's short.
  if (app.applyWith) details.querySelector("summary").textContent = `How to apply: ${app.applyWith}`;
}

/** A practice link, or a plain tip for providers with no official practice. */
function practiceItem(p) {
  if (!p.url || !/^https:\/\//.test(p.url)) return el("span", "tip", p.label);
  const a = el("a", null, p.label);
  a.href = p.url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function wireStatus(node, listing) {
  const select = node.querySelector(".status select");
  for (const [value, label] of Object.entries(STATUS_LABELS)) {
    const option = el("option", null, label);
    option.value = value;
    select.append(option);
  }
  select.value = statusOf(listing.key);
  select.dataset.status = select.value;
  // Undo goes back to the status the card showed, even after two quick changes.
  const before = statusOf(listing.key);
  select.addEventListener("change", () => {
    select.dataset.status = select.value;
    save(listing.key, { status: select.value });
    // If the card is about to leave this list, say where it went, with an undo.
    if (state.view.tab === "browse" && !statusMatches(select.value, state.view.status)) {
      showToast(`${listing.company} moved to ${STATUS_LABELS[select.value]}.`, () => {
        save(listing.key, { status: before });
        render();
      });
    }
    // Re-render after a moment, so the change is visible before the card moves.
    setTimeout(render, 450);
  });
}

let toastTimer = null;
function showToast(text, undo) {
  $("toast-text").textContent = text;
  state.undo = () => {
    $("toast").hidden = true;
    undo();
  };
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("toast").hidden = true;
    state.undo = null;
  }, 6000);
}

// "Next step" date for listings in progress: when the test is due or the
// interview is. It shows as a badge, and as a reminder in that day's email.
const NEXT_STEP_LABELS = {
  applied: ["Next step on", "Next step"],
  online_test: ["Test due", "Test due"],
  interview: ["Interview on", "Interview"],
};

function wireNextStep(node, listing) {
  const status = statusOf(listing.key);
  const labels = NEXT_STEP_LABELS[status];
  if (!labels) return;
  const row = node.querySelector(".next-row");
  const input = row.querySelector("input");
  const badge = row.querySelector(".next-badge");
  row.hidden = false;
  row.querySelector(".next-label").textContent = labels[0];
  input.value = nextStepOf(listing.key) ?? "";
  const showBadge = () => {
    const when = input.value ? relativeDay(input.value) : null;
    badge.hidden = !when;
    badge.textContent = when ?? "";
    badge.classList.toggle("urgent", !!input.value && daysUntil(input.value) <= 1 && daysUntil(input.value) >= 0);
  };
  showBadge();
  input.addEventListener("change", () => {
    save(listing.key, { nextStep: input.value || null });
    showBadge();
  });
}

/** Practice links on the card itself, while you're at the test or interview stage. */
function showQuickPractice(node, listing) {
  const practice = listing.apply?.practice ?? [];
  if (!["online_test", "interview"].includes(statusOf(listing.key)) || practice.length === 0) return;
  const box = node.querySelector(".practice-quick");
  box.hidden = false;
  box.append(el("span", "label", "Practice "));
  for (const p of practice) box.append(practiceItem(p));
}

/** "today", "tomorrow", "in 3 days", "17 Oct", or "was 12 Oct". */
function relativeDay(iso) {
  const days = daysUntil(iso);
  if (days < 0) return `was ${formatDate(iso)}`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= SOON_DAYS) return `in ${days} days`;
  return formatDate(iso);
}

function wireNote(node, listing) {
  const wrap = node.querySelector(".note");
  const area = wrap.querySelector("textarea");
  const toggle = node.querySelector(".note-toggle");
  area.value = noteOf(listing.key);
  const showing = () => {
    wrap.hidden = false;
    toggle.hidden = true;
  };
  if (area.value) showing();
  toggle.addEventListener("click", () => {
    showing();
    area.focus();
  });
  area.addEventListener("input", () => save(listing.key, { note: area.value }, 700));
}

// ------------------------------------------------------------------ saving

// One pending save per listing; notes wait until typing pauses. Only one
// request per listing is in flight at a time, so saves can't arrive out of
// order (tap Applied, then Online test, on bad signal). Failed saves are
// retried, and the latest value always wins.
const pending = new Map();
const sending = new Set();
let inFlight = 0;

function save(key, change, delay = 0) {
  const progress = (state.data.progress[key] ??= { status: "not_started", note: "", nextStep: null });
  Object.assign(progress, change);
  if (state.demo) {
    // The demo never touches the server.
    store("demo-progress", JSON.stringify(state.data.progress));
    setSave("Saved on this device");
    renderStats();
    return;
  }
  keepCopy();
  const entry = pending.get(key) ?? { change: {}, timer: null, attempt: 0 };
  Object.assign(entry.change, change);
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => flush(key), delay);
  pending.set(key, entry);
  setSave("Saving…");
  renderStats();
}

async function flush(key) {
  // Still sending an earlier change: this one goes as soon as that finishes.
  if (sending.has(key)) return;
  const entry = pending.get(key);
  if (!entry) return;
  pending.delete(key);
  sending.add(key);
  inFlight++;
  let retryIn = null;
  let saved = false;
  const token = state.token;
  try {
    await api("PUT", `/api/progress/${encodeURIComponent(key)}`, entry.change);
    saved = true;
  } catch (err) {
    if (err.status === 401 && state.token !== token) {
      // Sent just before you made a new link: send it again with the new one.
      const newer = pending.get(key);
      clearTimeout(newer?.timer);
      pending.set(key, { change: { ...entry.change, ...newer?.change }, attempt: entry.attempt, timer: null });
      retryIn = 0;
    } else if (err.status === 401) {
      showMessage("This link doesn't work any more", "Open your newest link (from your latest email), or enter your email on the home page and we'll send it.");
    } else if (err.status >= 400 && err.status < 500) {
      setSave("Couldn't save that", true);
    } else {
      // Offline or a server blip: try again, merged with anything newer.
      const newer = pending.get(key);
      clearTimeout(newer?.timer);
      pending.set(key, { change: { ...entry.change, ...newer?.change }, attempt: entry.attempt + 1, timer: null });
      retryIn = Math.min(30_000, 1000 * 2 ** (entry.attempt + 1));
      setSave("Offline, will retry…", true);
    }
  } finally {
    inFlight--;
    sending.delete(key);
  }
  if (retryIn !== null) {
    pending.get(key).timer = setTimeout(() => flush(key), retryIn);
  } else if (pending.has(key)) {
    // A newer change came in while this one was sending.
    clearTimeout(pending.get(key).timer);
    flush(key);
  } else if (saved && pending.size === 0 && inFlight === 0) {
    setSave("Saved");
  }
}

addEventListener("beforeunload", (e) => {
  if (pending.size > 0 || inFlight > 0) e.preventDefault();
});

function setSave(text, error = false) {
  const s = $("save");
  s.textContent = text;
  s.classList.toggle("error", error);
}

// ------------------------------------------------------------------ helpers

function statusOf(key) {
  return state.data.progress[key]?.status ?? "not_started";
}

function nextStepOf(key) {
  return state.data.progress[key]?.nextStep ?? null;
}

function noteOf(key) {
  return state.data.progress[key]?.note ?? "";
}

function dateOf(l) {
  return l.deadline ?? l.eventDate ?? null;
}

function daysUntil(iso) {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

function closesWithin(l, days) {
  return !!l.deadline && daysUntil(l.deadline) <= days && daysUntil(l.deadline) >= 0;
}

/** Listed in the last week, and not part of the very first upload (when everything was "first seen"). */
function isNew(l) {
  if (!l.firstSeen || l.firstSeen === state.data.firstUpload) return false;
  return Date.now() - Date.parse(l.firstSeen) < NEW_DAYS * 86_400_000;
}

function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const opts = { day: "numeric", month: "short", timeZone: "UTC" };
  if (y !== new Date().getFullYear()) opts.year = "numeric";
  return date.toLocaleDateString("en-GB", opts);
}

/** "Closes in 3 days", "Closes 1 Nov", "Tomorrow", "6 Nov", "Rolling". */
function describeWhen(l) {
  if (l.deadline) {
    const days = daysUntil(l.deadline);
    if (days < 0) return { label: `Closed ${formatDate(l.deadline)}` };
    const label = days === 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : days <= SOON_DAYS ? `Closes in ${days} days` : `Closes ${formatDate(l.deadline)}`;
    return { label, urgent: days <= SOON_DAYS };
  }
  if (l.eventDate) {
    const days = daysUntil(l.eventDate);
    if (days < 0) return { label: `Was ${formatDate(l.eventDate)}` };
    const label = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days <= SOON_DAYS ? `In ${days} days` : formatDate(l.eventDate);
    return { label: l.kind === "Event" ? label : `Starts ${label.toLowerCase().startsWith("in ") ? label.toLowerCase() : label}`, soon: days <= SOON_DAYS };
  }
  return null;
}

function showMessage(title, text) {
  const box = $("message");
  box.replaceChildren(el("h2", null, title), el("p", null, text));
  box.hidden = false;
  $("browse").hidden = true;
  $("mine").hidden = true;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** localStorage, which can be unavailable (private mode, blocked storage). */
function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return null;
  }
  return null;
}

// A personal link opened while the page is already open (same tab): start over with it.
addEventListener("hashchange", () => {
  if (new URLSearchParams(location.hash.slice(1)).has("t")) location.reload();
});

start();
