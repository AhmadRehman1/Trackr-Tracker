// Where this visit came from (?ref=, utm_source) rides along in the address
// from page to page, so it reaches whichever sign-up form is used. Nothing is
// kept on the device (no cookie, no storage). On every page, the app's too:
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
