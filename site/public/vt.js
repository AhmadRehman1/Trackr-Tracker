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
  // (/city is the visitors' page for everyone, but not its sign-up form for someone with a tracker.)
  if (localStorage.getItem("tracker-token") || /(^#|&)t=/.test(location.hash)) document.documentElement.classList.add("has-tracker");
} catch {
  // storage blocked: a visitor
}

// Winter: 1 December to 6 January, by the date in London. The class puts snow
// on the City's still pictures (styles.css) and tells the live one to
// (Skyline.jsx). Pages can be kept for a day, so it's worked out here rather
// than by the Worker. The function is src/season.js's own, word for word
// (test/season.test.js checks): change it there first.
{
  function isWinter(date) {
    const month = date.getUTCMonth();
    return month === 11 || (month === 0 && date.getUTCDate() <= 6);
  }
  if (isWinter(new Date())) document.documentElement.classList.add("is-winter");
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

// A sign-up form is on the screen before the script that sends it (marked
// data-waits, naming the note under it; the script takes the mark off).
// Pressed in between, the browser would try to send it itself: the site's
// security policy blocks that, and the browser gives up loading the script
// too, so the form was dead until a reload. The press is held instead, and
// the script sends it. Changing the address lets go of it, so a half-typed
// one is never sent. Any error here leaves the form as it would have been.
{
  let late = false; // every script has run, or failed to arrive
  const say = (form, text, tone = "") => {
    const note = document.getElementById(form.dataset.waits);
    if (!note) return;
    note.dataset.was ??= note.textContent;
    note.style.minHeight ||= `${note.getBoundingClientRect().height}px`; // shorter words don't move what's under it
    note.className = `join-note ${tone}`.trim();
    note.textContent = text ?? note.dataset.was;
  };
  const failed = (form) => say(form, "This page didn’t load fully, so the form can’t send. Check your connection, then reload the page.", "error");
  addEventListener("submit", (e) => {
    const form = e.target;
    if (!form.dataset?.waits) return;
    e.preventDefault();
    if (late) return failed(form);
    form.dataset.pressed = "";
    say(form, "Still loading. We’ll send it as soon as the page is ready. If nothing happens, reload the page.");
  }, true);
  addEventListener("input", (e) => {
    const form = e.target.form;
    if (late || !form?.dataset.waits || !("pressed" in form.dataset)) return;
    delete form.dataset.pressed;
    say(form);
  }, true);
  addEventListener("DOMContentLoaded", () => {
    late = true;
    document.querySelectorAll("form[data-waits]").forEach(failed);
  });
}
