import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { keepTyped } from "./components/Landing.jsx";
import { PAGE } from "./lib/constants.js";
import "./lib/install.js";
import { store } from "./lib/storage.js";

/**
 * What the address asks for, read before anything renders: the personal
 * link's token (#t=..., saved for next time and removed from the address
 * bar), a tab (#tab=mine), the "stop emails" link (&stop=1), the one to add
 * lists (&lists=1: Settings opens at them), a programme to
 * follow (&follow=<key>, from signing up with "Tell me when it opens"), and links from
 * other pages (#feedback, #deleted). Returns null when the page is moving on.
 */
function boot() {
  // Old links to the sign-up box ("/#join", "/#signin") go to its own page now.
  const old = { "#join": "/signup", "#signin": "/signin" }[location.hash];
  if (old) {
    location.replace(`${old}${location.search}`);
    return null;
  }
  // The City is shown as a visitor sees it: a tracker on this device is left alone (Landing.jsx reads it).
  if (PAGE === "city") return { token: null, tab: null };
  const hash = new URLSearchParams(location.hash.slice(1));
  let token = hash.get("t");
  if (token) {
    // Kept in case the link is an old one (from an older email): the saved one may be newer, and still work.
    const saved = store("tracker-token");
    if (saved && saved !== token) store("tracker-token-before", saved);
    store("tracker-token", token);
  } else {
    token = store("tracker-token");
  }
  const tab = ["mine", "browse", "stats"].includes(hash.get("tab")) ? hash.get("tab") : null;
  // Your tracker lives at "/" (keeping "#tab=mine" and the like).
  if (token && PAGE === "opportunities") {
    location.replace(`/${tab ? `#tab=${tab}` : hash.has("find") ? "#find" : hash.has("search") ? "#search" : ""}`);
    return null;
  }
  const flags = {
    stopEmails: hash.get("stop") === "1",
    lists: hash.get("lists") === "1",
    // Only with a personal link: a bare "#follow=..." from some other page doesn't follow anything.
    follow: (hash.get("t") && hash.get("follow")) || null,
    feedback: hash.has("feedback"),
    deleted: hash.has("deleted"),
    // "Find programmes for you" in the site menu: open its panel (Assistant.jsx).
    find: hash.has("find"),
  };
  // The header's search button (/opportunities#search): Browse.jsx focuses the search once it's drawn.
  if (hash.has("search")) document.documentElement.dataset.focusSearch = "";
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  // Your tracker's tab needs only the name: the longer one is for search results.
  if (PAGE === "opportunities") document.title = "Opportunities: Ahmad's Trackr";
  else if (token) document.title = "Ahmad's Trackr";
  return { token, tab, ...flags };
}

const state = boot();
if (!state?.token && !(PAGE === "city" && store("tracker-token"))) keepTyped(); // with a tracker, that form was never on the screen
if (state) {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <App boot={state} />
    </StrictMode>,
  );
}

// The header gets its hairline once the page has scrolled under it.
{
  const mark = () => document.documentElement.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", mark, { passive: true });
  mark();
}

// Works offline and installs to the home screen. Not on a page that's
// moving on (state is null): Safari reports the cancelled registration as an error.
if (state && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
