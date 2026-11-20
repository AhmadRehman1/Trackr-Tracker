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
