// Where this visit came from (?ref=, utm_source) rides along in the address
// from page to page, so it reaches whichever sign-up form is used (and is
// kept on the device too: see the second block). On every page, the app's too:
// the Worker has already added it to the links in the page's HTML, and this
// adds it to a link drawn by script just before it's followed (a click, a
// middle-click, or "copy link" from its menu). The rules are those of
// site/app/src/lib/carry.js, which the Worker uses (test/referral.test.js
// checks they agree).
{
  const CARRIED = ["ref", "utm_source"];
  const carried = () => {
    const q = new URLSearchParams(location.search);
    return CARRIED.map((n) => [n, (q.get(n) ?? "").trim().slice(0, 80)]).filter(([, v]) => v);
  };
  const internal = (href) => {
    if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\")) return false;
    const path = href.split(/[?#]/)[0];
    if (/^\/(api|cal|assets|fonts|shots)\//.test(path)) return false;
    return !/\.(?!html?$)[a-z0-9]+$/i.test(path.slice(path.lastIndexOf("/") + 1));
  };
  const carryHref = (href, labels) => {
    if (!labels.length || !internal(href)) return href;
    const url = new URL(href, "https://x.invalid");
    for (const n of CARRIED) url.searchParams.delete(n);
    for (const [n, v] of labels) url.searchParams.set(n, v);
    return `${url.pathname}${url.search}${url.hash}`;
  };
  const fix = (e) => {
    const a = e.target?.closest?.("a[href]");
    if (!a) return;
    const href = a.getAttribute("href");
    const next = carryHref(href, carried());
    if (next !== href) a.setAttribute("href", next);
  };
  for (const type of ["click", "auxclick", "contextmenu"]) document.addEventListener(type, fix, true);
  // For the test that this copy matches the app's.
  if (typeof globalThis.__carryTest === "object") globalThis.__carryTest.carryHref = carryHref;
}

// It's also kept on the device for 30 days (localStorage, see the privacy
// policy's section 6), so a sign-up made after closing the tab, or after a
// link without it, still says where the visitor first came from: the code
// (?ref=, else utm_source; trimmed and lowercased, then 1 to 32 of a-z 0-9 _ -
// and dots, not starting with a dot, as in utm_source=chatgpt.com; else
// ignored) and the site that linked here, if it was another site. The
// first code wins: a later link with another code doesn't replace it. The
// sign-up forms (signup.js, the app's arrival.js) send the saved code, and the
// address's own if nothing is saved, through trackrSaved(). /r/<code> (the
// Worker's short link) saves its code the same way.
//
// Each code in an address is also counted once per device as a visit (POST
// /api/ref-visit: the code and the page, nothing about who), for the owner's
// campaign report; a device that has already counted it in the last 30 days
// doesn't again. Storage can be blocked (private browsing), so every read and
// write is allowed to fail.
{
  const KEY = "trackr-arrival";
  const DAYS = 30;
  const CODE = /^[a-z0-9_-][a-z0-9._-]{0,31}$/;
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return saved && typeof saved === "object" ? saved : {};
    } catch {
      return {};
    }
  };
  const norm = (v) => String(v ?? "").trim().toLowerCase();
  const fresh = (entry) => entry && typeof entry.v === "string" && typeof entry.at === "number" && Date.now() - entry.at < DAYS * 864e5 && Date.now() >= entry.at - 6e4;
  /** Saves this page's code (or `code`, for /r/) and outside referrer; true if a code was saved. */
  const capture = (code) => {
    const q = new URLSearchParams(location.search);
    const ref = norm(code ?? (q.get("ref") || q.get("utm_source") || ""));
    countVisit(ref);
    let site = "";
    try {
      const r = new URL(document.referrer);
      if (/^https?:$/.test(r.protocol) && r.hostname !== location.hostname) site = r.hostname.replace(/^www\./, "");
    } catch {
      // No referrer: typed in, a bookmark, or an app that doesn't pass one on.
    }
    const next = Object.fromEntries(Object.entries(read()).filter(([, entry]) => fresh(entry)));
    const at = Date.now();
    const keepRef = CODE.test(ref);
    // The first code wins: one already saved (within 30 days) stays.
    const newRef = keepRef && !next.ref;
    if (newRef) next.ref = { v: ref, at };
    if (site) next.site = { v: site.slice(0, 80), at };
    if (!newRef && !site) return keepRef && CODE.test(next.ref?.v ?? "");
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return keepRef;
    } catch {
      return false;
    }
  };
  // The codes this device has counted as a visit, with when (kept 30 days).
  const VISITS = "trackr-visits";
  const counted = new Set();
  const countVisit = (code) => {
    if (!CODE.test(code) || counted.has(code)) return;
    counted.add(code);
    let seen = {};
    try {
      const kept = JSON.parse(localStorage.getItem(VISITS) ?? "null");
      if (kept && typeof kept === "object") seen = kept;
    } catch {
      // storage blocked: counted once per page instead
    }
    const now = Date.now();
    for (const [c, at] of Object.entries(seen)) if (typeof at !== "number" || now - at >= DAYS * 864e5 || now < at - 6e4) delete seen[c];
    if (seen[code]) return;
    seen[code] = now;
    try {
      localStorage.setItem(VISITS, JSON.stringify(seen));
    } catch {
      // storage blocked
    }
    try {
      globalThis.fetch?.("/api/ref-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, page: location.pathname }),
        keepalive: true,
        credentials: "omit",
      })?.catch?.(() => {});
    } catch {
      // offline, or fetch refused: the visit just isn't counted
    }
  };
  /** { ref, site } saved within the last 30 days ("" for either if none). */
  globalThis.trackrSaved = () => {
    const saved = read();
    return { ref: fresh(saved.ref) && CODE.test(saved.ref.v) ? saved.ref.v : "", site: fresh(saved.site) ? saved.site.v : "" };
  };
  globalThis.trackrCapture = capture;
  // Past 30 days, it's deleted rather than just ignored.
  try {
    const saved = read();
    if ((saved.ref || saved.site) && !fresh(saved.ref) && !fresh(saved.site)) localStorage.removeItem(KEY);
  } catch {
    // storage blocked
  }
  capture();
}
