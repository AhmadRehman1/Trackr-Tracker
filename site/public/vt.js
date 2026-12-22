// The crossfade between pages (styles.css, @view-transition). When one is
// cut short, say by a page that sends you straight on to another before it
// has drawn, the browser rejects the transition's promises; this handles
// them so that isn't reported as an error. Loaded before the page first
// draws, so it's listening in time.
const quiet = (t) => {
  for (const p of [t?.ready, t?.finished, t?.updateCallbackDone]) p?.catch(() => {});
};
addEventListener("pageswap", (e) => quiet(e.viewTransition));
addEventListener("pagereveal", (e) => quiet(e.viewTransition));

// Someone with a tracker on this device, or opening their personal link
// (#t=...): the front page the Worker sends is the visitors' one, so it's
// kept out of sight until the app draws their tracker (styles.css: has-tracker).
try {
  if (localStorage.getItem("tracker-token") || /(^#|&)t=/.test(location.hash)) document.documentElement.classList.add("has-tracker");
} catch {
  // storage blocked: a visitor
}

// How many drills this device has scores for (up to three): /practice leaves
// room at its top for "Where you left off", so nothing moves when it's filled.
try {
  if (/^\/practice(\.html|\/)?$/.test(location.pathname)) {
    const tried = Object.values(JSON.parse(localStorage.getItem("trackr-practice")) || {}).filter((runs) => runs?.some?.((r) => r.l !== "Stopped")).length;
    if (tried) document.documentElement.classList.add("has-practised", `has-tried-${Math.min(tried, 3)}`);
  }
} catch {
  // no scores, or storage blocked
}
