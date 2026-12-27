// Where a visitor came from, kept on the device for 30 days by
// site/public/carry.js, and the /r/<code> short link (site/src/worker.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { SHORT_LINK } from "../site/src/worker.js";

const block = readFileSync(new URL("../site/public/carry.js", import.meta.url), "utf8");
const DAY = 864e5;

/** Runs carry.js on a page at `href` with `referrer`, against `store` (a Map), or with storage blocked; returns its functions. */
function load(href, { referrer = "", store = new Map(), blocked = false, posts = [] } = {}) {
  const url = new URL(href);
  const localStorage = {
    getItem: (k) => {
      if (blocked) throw new Error("SecurityError");
      return store.get(k) ?? null;
    },
    setItem: (k, v) => {
      if (blocked) throw new Error("QuotaExceededError");
      store.set(k, String(v));
    },
    removeItem: (k) => {
      if (blocked) throw new Error("SecurityError");
      store.delete(k);
    },
  };
  // Visits it counts go to fetch: kept in `posts` as [url, body].
  const g = {
    fetch: async (u, init) => {
      posts.push([u, JSON.parse(init.body)]);
      return { ok: true };
    },
  };
  const doc = { referrer, addEventListener() {} };
  // carry.js sets globalThis.trackrSaved/trackrCapture: give it its own.
  new Function("document", "location", "localStorage", "globalThis", block)(doc, { search: url.search, hostname: url.hostname, pathname: url.pathname }, localStorage, g);
  return { saved: g.trackrSaved, capture: g.trackrCapture, store };
}

test("a valid ?ref= is saved with the time, and read back", () => {
  const { saved, store } = load("https://ahmadstrackr.me/?ref=testabc");
  assert.deepEqual(saved(), { ref: "testabc", site: "" });
  const kept = JSON.parse(store.get("trackr-arrival"));
  assert.equal(kept.ref.v, "testabc");
  assert.ok(Math.abs(kept.ref.at - Date.now()) < 1000);
});

test("utm_source counts when there's no ref; ref wins when there are both", () => {
  assert.equal(load("https://ahmadstrackr.me/?utm_source=li_post").saved().ref, "li_post");
  assert.equal(load("https://ahmadstrackr.me/?utm_source=li&ref=soc-1").saved().ref, "soc-1");
});

test("invalid codes are ignored, and don't replace a saved one", () => {
  for (const bad of ["<script>", "a".repeat(33), "has space", ".dot", "é"]) {
    const store = new Map();
    load("https://ahmadstrackr.me/?ref=good", { store });
    const { saved } = load(`https://ahmadstrackr.me/?ref=${encodeURIComponent(bad)}`, { store });
    assert.equal(saved().ref, "good", bad);
    assert.equal(load(`https://ahmadstrackr.me/?ref=${encodeURIComponent(bad)}`).store.has("trackr-arrival"), false, bad);
  }
  assert.equal(load(`https://ahmadstrackr.me/?ref=${"a".repeat(32)}`).saved().ref, "a".repeat(32));
});

test("a site's own tag with dots is kept: ChatGPT's utm_source=chatgpt.com", () => {
  assert.equal(load("https://ahmadstrackr.me/?utm_source=chatgpt.com").saved().ref, "chatgpt.com");
});

test("codes are trimmed and lowercased", () => {
  assert.equal(load(`https://ahmadstrackr.me/?ref=${encodeURIComponent("  SwXdUqK ")}`).saved().ref, "swxduqk");
  assert.equal(load("https://ahmadstrackr.me/?utm_source=LinkedIn").saved().ref, "linkedin");
});

test("the first code wins: a later one doesn't replace it; a page without one leaves it", () => {
  const store = new Map();
  load("https://ahmadstrackr.me/?ref=first", { store });
  load("https://ahmadstrackr.me/opportunities", { store });
  assert.equal(load("https://ahmadstrackr.me/", { store }).saved().ref, "first");
  load("https://ahmadstrackr.me/?ref=second", { store });
  assert.equal(load("https://ahmadstrackr.me/signup", { store }).saved().ref, "first");
  // Once the first is 30 days old, a new one is kept.
  const old = new Map([["trackr-arrival", JSON.stringify({ ref: { v: "first", at: Date.now() - 31 * DAY } })]]);
  load("https://ahmadstrackr.me/?ref=second", { store: old });
  assert.equal(load("https://ahmadstrackr.me/", { store: old }).saved().ref, "second");
});

test("each code is counted as a visit once per device: the code and the page, nothing else", () => {
  const store = new Map();
  const posts = [];
  load("https://ahmadstrackr.me/?ref=SWXDUQK", { store, posts });
  load("https://ahmadstrackr.me/opportunities?ref=swxduqk", { store, posts });
  load("https://ahmadstrackr.me/signup?ref=swxduqk", { store, posts });
  load("https://ahmadstrackr.me/faq", { store, posts });
  load("https://ahmadstrackr.me/?ref=htgnnhw", { store, posts });
  assert.deepEqual(posts, [
    ["/api/ref-visit", { code: "swxduqk", page: "/" }],
    ["/api/ref-visit", { code: "htgnnhw", page: "/" }],
  ]);
  // Bad codes aren't sent; past 30 days the same code counts again.
  load("https://ahmadstrackr.me/?ref=%3Cscript%3E", { store, posts });
  assert.equal(posts.length, 2);
  const old = new Map([["trackr-visits", JSON.stringify({ swxduqk: Date.now() - 31 * DAY })]]);
  const again = [];
  load("https://ahmadstrackr.me/?ref=swxduqk", { store: old, posts: again });
  assert.equal(again.length, 1);
});

test("with storage blocked, a visit is still counted (once per page) and nothing throws", () => {
  const posts = [];
  const { capture } = load("https://ahmadstrackr.me/?ref=testabc", { blocked: true, posts });
  capture("testabc");
  assert.deepEqual(posts.map(([, b]) => b.code), ["testabc"]);
});

test("the referrer is saved only when it's another site, without www.", () => {
  assert.equal(load("https://ahmadstrackr.me/", { referrer: "https://www.linkedin.com/feed/" }).saved().site, "linkedin.com");
  assert.equal(load("https://ahmadstrackr.me/", { referrer: "https://ahmadstrackr.me/firms" }).store.has("trackr-arrival"), false);
  const store = new Map();
  load("https://ahmadstrackr.me/", { referrer: "https://www.google.com/", store });
  // A later page of ours (or no referrer) doesn't wipe it.
  load("https://ahmadstrackr.me/signup", { referrer: "https://ahmadstrackr.me/", store });
  assert.equal(load("https://ahmadstrackr.me/signup", { store }).saved().site, "google.com");
});

test("after 30 days it's not used, and is deleted", () => {
  const store = new Map([["trackr-arrival", JSON.stringify({ ref: { v: "old", at: Date.now() - 31 * DAY }, site: { v: "x.com", at: Date.now() - 31 * DAY } })]]);
  const { saved } = load("https://ahmadstrackr.me/", { store });
  assert.deepEqual(saved(), { ref: "", site: "" });
  assert.equal(store.has("trackr-arrival"), false);
  const recent = new Map([["trackr-arrival", JSON.stringify({ ref: { v: "new", at: Date.now() - 29 * DAY } })]]);
  assert.equal(load("https://ahmadstrackr.me/", { store: recent }).saved().ref, "new");
});

test("blocked storage (private browsing) throws nowhere and saves nothing", () => {
  const { saved, capture } = load("https://ahmadstrackr.me/?ref=testabc", { blocked: true, referrer: "https://linkedin.com/" });
  assert.deepEqual(saved(), { ref: "", site: "" });
  assert.equal(capture("hpuyabm"), false);
});

test("trackrCapture(code), as /r/ uses it, saves that code and says so", () => {
  const { capture, saved } = load("https://ahmadstrackr.me/r/hpuyabm");
  assert.equal(capture("hpuyabm"), true);
  assert.equal(saved().ref, "hpuyabm");
  assert.equal(capture("<bad>"), false);
  assert.equal(saved().ref, "hpuyabm");
  // Another short link later: the device still has a code (the first), so /r/ needn't add it to the address.
  assert.equal(capture("swxduqk"), true);
  assert.equal(saved().ref, "hpuyabm");
});

const HOME = `<!doctype html><html><head><title>t</title>
<meta property="og:type" content="website">
<meta property="og:title" content="Ahmad's Trackr: spring weeks">
<meta property="og:description" content="Free tracker.">
<meta property="og:image" content="https://ahmadstrackr.me/og.png">
<meta name="twitter:card" content="summary_large_image">
</head><body></body></html>`;
const env = {
  ASSETS: {
    fetch: async (req) => {
      const path = new URL(typeof req === "string" ? req : req.url).pathname;
      if (path === "/") return new Response(HOME, { headers: { "Content-Type": "text/html", "Content-Security-Policy": "default-src 'self'" } });
      if (path === "/404.html") return new Response("<p>404</p>", { headers: { "Content-Type": "text/html" } });
      return new Response("nope", { status: 404 });
    },
  },
};

test("/r/<code> is a 200 page whose canonical and og:url are itself, with the front page's preview", async () => {
  const res = await worker.fetch(new Request("https://ahmadstrackr.me/r/hpuyabm"), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Location"), null);
  assert.match(res.headers.get("Content-Type"), /text\/html/);
  assert.equal(res.headers.get("Content-Security-Policy"), "default-src 'self'", "keeps the security headers");
  const html = await res.text();
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr\.me\/r\/hpuyabm">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/ahmadstrackr\.me\/r\/hpuyabm">/);
  assert.match(html, /<meta property="og:title" content="Ahmad's Trackr: spring weeks">/);
  assert.match(html, /<meta property="og:description" content="Free tracker\.">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ahmadstrackr\.me\/og\.png">/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<script src="\/carry\.js" defer><\/script>\s*<script src="\/r\.js" defer data-code="hpuyabm"><\/script>/);
  assert.match(html, /<noscript><p><a href="\/\?ref=hpuyabm">/);
  assert.doesNotMatch(html, /<script>|http-equiv="refresh"/i, "no inline script (CSP) and no meta refresh");
});

test("/r/<code> for a post about another page goes there, with the words the file gives its preview", async () => {
  const html = await (await worker.fetch(new Request("https://ahmadstrackr.me/r/bkrunvg"), env)).text();
  assert.match(html, /<meta property="og:title" content="UK science and research placements, with closing dates">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ahmadstrackr\.me\/og\.png">/);
  assert.match(html, /data-code="bkrunvg" data-to="\/opportunities\?sector=engineering&amp;area=Science\+and\+research">/);
  assert.match(html, /<a href="\/opportunities\?sector=engineering&amp;area=Science\+and\+research&amp;ref=bkrunvg">/);
});

test("/r/ takes only valid codes; anything else is the 404 page", async () => {
  assert.ok(SHORT_LINK.test("/r/a") && SHORT_LINK.test("/r/hpuyabm/") && SHORT_LINK.test(`/r/${"a".repeat(32)}`));
  for (const path of ["/r/", "/r/HPUYABM", `/r/${"a".repeat(33)}`, "/r/%3Cscript%3E", "/r/a.b", "/r/a/b"]) {
    const res = await worker.fetch(new Request(`https://ahmadstrackr.me${path}`), env);
    assert.equal(res.status, 404, path);
  }
});
