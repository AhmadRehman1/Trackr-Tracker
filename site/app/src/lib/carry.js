// Where a visit came from, carried in the address from page to page: the
// ?ref= (a society's label, a friend's referral code, an ad's tag) and
// utm_source that arrival.js reads when someone signs up. The Worker adds it to the internal links in
// the HTML it serves (site/src/worker.js, with these rules), and
// site/public/carry.js, on every page, adds it to a link drawn by script
// just before it's followed (the same rules, as a plain script).
//
// The first label wins: on a page that has one, an internal link's own
// ?ref= or utm_source is replaced by this page's, and a link without one
// gets it. A share link's "share" (?l=) never replaces it, since arrival()
// reads ref first. External links (employers' sites) are never touched.
// Someone who leaves and comes back later from a bookmark has lost it from
// the address, but site/public/carry.js also keeps a valid code on the
// device for 30 days (no cookie), which the sign-up forms fall back on.

export const CARRIED = ["ref", "utm_source"];
const MAX = 80;

/** The labels this address carries, as [name, value] pairs (empty if none). */
export function carriedFrom(search) {
  const q = new URLSearchParams(search);
  return CARRIED.map((name) => [name, (q.get(name) ?? "").trim().slice(0, MAX)]).filter(([, value]) => value);
}

/** Whether `href` is a link to one of our pages (not an API, a feed, a file or another site). */
export function isInternalPage(href) {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\")) return false;
  const path = href.split(/[?#]/)[0];
  if (/^\/(api|cal|assets|fonts|shots)\//.test(path)) return false;
  // A file (/styles.css, /og.png, /x.ics) rather than a page; /faq.html is still a page.
  const last = path.slice(path.lastIndexOf("/") + 1);
  return !/\.(?!html?$)[a-z0-9]+$/i.test(last);
}

/** `href` with this visit's labels in its query (replacing any of its own), if it's one of our pages. */
export function carryHref(href, carried) {
  if (!carried.length || !isInternalPage(href)) return href;
  const url = new URL(href, "https://x.invalid");
  for (const name of CARRIED) url.searchParams.delete(name);
  for (const [name, value] of carried) url.searchParams.set(name, value);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** HTML with this visit's labels added to every internal <a href>: canonical links, stylesheets and other sites left alone. */
export function carryLinks(html, carried) {
  if (!carried.length) return html;
  return html.replace(/<a\s[^>]*>/gi, (tag) =>
    tag.replace(/(\shref=")([^"]*)(")/i, (m, before, value, after) => {
      const href = value.replace(/&amp;/g, "&");
      const next = carryHref(href, carried);
      return next === href ? m : `${before}${next.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}${after}`;
    }),
  );
}
