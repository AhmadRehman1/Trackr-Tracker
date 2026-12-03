// Where a visitor came from, sent with their sign-up for the owner's stats:
// a ?ref= or utm_source on the link (a share link's ?l= counts as "share"),
// the site that linked here, and the page of ours they signed up from. When
// the address has no code or outside site, what /carry.js saved on the device
// from an earlier visit (within 30 days) is used instead. Our pages send no referrer
// (Referrer-Policy: no-referrer), so links to /signup carry it along
// instead: /signup?from=<page>&site=<site>&ref=<ref>. site/public/nav.js
// does the same for the static pages, and signup.js reads it.

/** { ref, site, page } for this page. */
export function arrival() {
  const q = new URLSearchParams(location.search);
  let site = q.get("site") || "";
  try {
    const r = new URL(document.referrer);
    if (r.hostname !== location.hostname) site = r.hostname.replace(/^www\./, "");
  } catch {
    // No referrer: typed in, a bookmark, or an app that doesn't pass one on.
  }
  return { ref: q.get("ref") || q.get("utm_source") || (q.has("l") ? "share" : ""), site, page: q.get("from") || location.pathname };
}

/** arrival(), with what /carry.js saved from an earlier page filling in a missing code or site: for a sign-up. */
export function arrivalForSignup() {
  const here = arrival();
  let saved = { ref: "", site: "" };
  try {
    saved = globalThis.trackrSaved?.() ?? saved;
  } catch {
    // storage blocked: only the address counts
  }
  return { ...here, ref: here.ref || saved.ref, site: here.site || saved.site };
}

/** The sign-up page's address, carrying where this visit came from. */
export function signupHref() {
  const { ref, site, page } = arrival();
  const params = new URLSearchParams({ from: page });
  if (site) params.set("site", site);
  if (ref) params.set("ref", ref);
  return `/signup?${params}`;
}
