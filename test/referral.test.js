// Where a visit came from (?ref=, utm_source) carried from page to page in
// the address (site/app/src/lib/carry.js), and the real numbers the Worker
// puts in the front page and /signup (site/app/src/lib/live.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker, { withCarry } from "../site/src/worker.js";
import { carriedFrom, carryHref, carryLinks, isInternalPage } from "../site/app/src/lib/carry.js";
import { heroHtml } from "../site/src/seo.js";
import { liveNumbers, proofLine } from "../site/app/src/lib/live.js";

const PUBLIC = new URL("../site/public/", import.meta.url);
const read = (file) => readFileSync(new URL(file, PUBLIC), "utf8");

test("labels: ref and utm_source are read from the address, trimmed; nothing else is", () => {
  assert.deepEqual(carriedFrom("?ref=test&utm_source=li&x=1"), [["ref", "test"], ["utm_source", "li"]]);
  assert.deepEqual(carriedFrom("?ref=%20li-dec%20"), [["ref", "li-dec"]]);
  assert.deepEqual(carriedFrom("?l=abc&from=/"), [], "a share link's ?l= isn't carried: arrival() reads it on the page it's on");
  assert.deepEqual(carriedFrom(""), []);
});

test("only our own pages carry the label: not other sites, the API, feeds or files", () => {
  for (const href of ["/", "/opportunities", "/opportunities?q=Goldman%20Sachs", "/firms/goldman-sachs", "/#feedback", "/faq.html", "/signup?from=%2F"]) {
    assert.ok(isInternalPage(href), href);
  }
  for (const href of ["https://careers.example.com/apply", "//evil.example", "/\\evil.example", "#hero", "mailto:info@ahmadstrackr.me", "/api/demo", "/cal/abc.ics", "/styles.css", "/shots/app-phone-light.png", "/assets/index-1.js", "/og.png"]) {
    assert.ok(!isInternalPage(href), href);
  }
});

test("a link gets this page's label, keeping its own query and #; the first label wins over the link's own", () => {
  const carried = [["ref", "first"]];
  assert.equal(carryHref("/opportunities", carried), "/opportunities?ref=first");
  assert.equal(carryHref("/opportunities?q=Goldman+Sachs#find", carried), "/opportunities?q=Goldman+Sachs&ref=first#find");
  assert.equal(carryHref("/?ref=second", carried), "/?ref=first", "a later link's label doesn't replace the first");
  assert.equal(carryHref("/?utm_source=second", carried), "/?ref=first", "nor does a utm_source");
  assert.equal(carryHref("/signup?from=%2F&ref=share", carried), "/signup?from=%2F&ref=first", "nor a share link's \"share\"");
  assert.equal(carryHref("https://careers.example.com/?a=1", carried), "https://careers.example.com/?a=1");
  assert.equal(carryHref("/opportunities", []), "/opportunities", "a visit with no label changes nothing");
  // A utm_source arrival keeps its own name.
  assert.equal(carryHref("/faq", [["utm_source", "linkedin"]]), "/faq?utm_source=linkedin");
});

test("in HTML only <a href>s change: canonical links, stylesheets, other sites and text are left alone", () => {
  const html = `<link rel="canonical" href="/"><link rel="stylesheet" href="/styles.css">
<a href="/opportunities" class="x">See all</a> <a class="title" href="https://bank.example/apply?a=1&amp;b=2" target="_blank">Apply</a>
<a class="follow-toggle" href="/signup?from=%2Ffirms%2Fgs&amp;follow=trackr%3A1" rel="nofollow">Tell me</a> <a href="#letter-A">A</a>
<p>href="/faq"</p>`;
  const out = carryLinks(html, [["ref", "a&b\"c"]]);
  assert.match(out, /<link rel="canonical" href="\/">/);
  assert.match(out, /<link rel="stylesheet" href="\/styles.css">/);
  assert.match(out, /<a href="\/opportunities\?ref=a%26b%22c" class="x">/, "the label is escaped for the URL");
  assert.match(out, /href="https:\/\/bank\.example\/apply\?a=1&amp;b=2"/, "employers' links never carry it");
  assert.match(out, /href="\/signup\?from=%2Ffirms%2Fgs&amp;follow=trackr%3A1&amp;ref=a%26b%22c"/, "&amp; in a link is read and written back as HTML");
  assert.match(out, /<a href="#letter-A">/);
  assert.match(out, /<p>href="\/faq"<\/p>/);
  assert.equal(carryLinks(html, []), html);
});

test("carry.js, on every page, follows the same rules as the Worker", () => {
  const block = read("carry.js");
  const hooks = {};
  const listeners = [];
  globalThis.__carryTest = hooks;
  try {
    new Function("document", "location", block)({ addEventListener: (type) => listeners.push(type) }, { search: "" });
  } finally {
    delete globalThis.__carryTest;
  }
  assert.deepEqual(listeners.sort(), ["auxclick", "click", "contextmenu"]);
  const cases = [
    ["/opportunities", [["ref", "test"]]],
    ["/?ref=second#x", [["ref", "first"]]],
    ["/signup?from=%2F&ref=share", [["utm_source", "li"]]],
    ["https://bank.example/", [["ref", "x"]]],
    ["/styles.css", [["ref", "x"]]],
    ["/api/demo", [["ref", "x"]]],
    ["/faq", []],
  ];
  for (const [href, carried] of cases) assert.equal(hooks.carryHref(href, carried), carryHref(href, carried), href);
});

// ------------------------------------------------------------- the Worker

const LISTINGS = [
  { key: "trackr:gs", company: "Goldman Sachs", title: "Spring Insight Week", kind: "Spring week", deadline: "2099-10-20", url: "https://www.goldmansachs.com/careers/spring" },
  { key: "trackr:bx", company: "Blackstone", title: "Spring Insight", kind: "Spring week", deadline: "2099-11-01", url: "https://www.blackstone.com/careers" },
  { key: "higherin:d", company: "Dare", title: "Insight Day", kind: "Insight day", details: "Not open yet" },
];

/** The Worker with the site's real pages as its files, the way wrangler serves them. */
async function liveSite({ seenAt = new Date().toISOString() } = {}) {
  const FILES = { "/": "../app/index.html", "/signup": "signup.html", "/signin": "signin.html", "/faq": "faq.html", "/404.html": "404.html", "/how-it-works": "how-it-works.html" };
  const ASSETS = {
    fetch: async (req) => {
      const path = new URL(req.url ?? req).pathname;
      const file = FILES[path];
      if (!file) return new Response("Not found", { status: 404 });
      return new Response(read(file), { headers: { "Content-Type": "text/html; charset=utf-8", ETag: '"abc"' } });
    },
  };
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", ASSETS };
  const get = (path) => worker.fetch(new Request(`https://ahmadstrackr.me${path}`), env);
  await worker.fetch(new Request("https://ahmadstrackr.me/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin-secret" }, body: JSON.stringify({ listings: LISTINGS, seenAt }) }), env);
  return { env, get };
}

const links = (html) => [...html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const internal = (html) => links(html).filter(isInternalPage);

test("the Worker adds ?ref= to every internal link in the HTML: the front page, /signup, static pages, firm pages and 404", async () => {
  const { get } = await liveSite();
  for (const path of ["/?ref=test", "/opportunities?ref=test", "/signup?ref=test&from=%2F", "/signin?ref=test", "/faq?ref=test", "/how-it-works?ref=test", "/firms/goldman-sachs?ref=test", "/firms?ref=test", "/no-such-page?ref=test"]) {
    const res = await get(path);
    const html = await res.text();
    const mine = internal(html);
    assert.ok(mine.length > 5, `${path} has internal links`);
    for (const href of mine) assert.match(href, /[?&]ref=test(&|#|$)/, `${path}: ${href}`);
    assert.equal(res.headers.get("ETag"), null, `${path}: a changed page doesn't keep the file's ETag`);
    for (const href of links(html).filter((h) => /^https?:/.test(h))) assert.doesNotMatch(href, /ref=test/, `${path}: ${href} is another site`);
    assert.doesNotMatch(html, /<link rel="canonical" href="[^"]*ref=/, `${path}: the canonical link stays clean`);
  }
  // The firm page's employer links are there, and untouched.
  const firm = await (await get("/firms/goldman-sachs?ref=test")).text();
  assert.ok(links(firm).includes("https://www.goldmansachs.com/careers/spring"));
});

test("a utm_source is carried under its own name, and a page without a label is sent as it is", async () => {
  const { get } = await liveSite();
  const faq = await (await get("/faq?utm_source=linkedin")).text();
  for (const href of internal(faq)) assert.match(href, /utm_source=linkedin/);
  const plain = await get("/faq");
  assert.equal(plain.headers.get("ETag"), '"abc"', "passed straight through");
  assert.equal(await plain.text(), read("faq.html"));
});

test("the first label wins: a link on the page with its own ?ref= gets this page's", async () => {
  const res = await withCarry(new Response('<a href="/signup?ref=second">Join</a> <a href="/?ref=share&l=k">Shared</a>', { headers: { "Content-Type": "text/html" } }), [["ref", "first"]]);
  assert.deepEqual(links(await res.text()), ["/signup?ref=first", "/?l=k&ref=first"]);
  // Not HTML: left as it is.
  const json = await withCarry(new Response('{"a":"<a href=\\"/x\\">"}', { headers: { "Content-Type": "application/json" } }), [["ref", "first"]]);
  assert.equal(await json.text(), '{"a":"<a href=\\"/x\\">"}');
});

test("the front page's HTML has the real hero: numbers, the sign-up form and the proof under its button", async () => {
  const seenAt = new Date().toISOString();
  const { get } = await liveSite({ seenAt });
  const html = await (await get("/")).text();
  assert.match(html, /<dl id="hero-stats" class="hero-stats"><div class="hero-stat"><dt>listed<\/dt><dd>3<\/dd><\/div><div class="hero-stat"><dt>taking applications<\/dt><dd>2<\/dd><\/div><div class="hero-stat"><dt>firms<\/dt><dd>3<\/dd><\/div><\/dl>/);
  assert.doesNotMatch(html, /<dd>0<\/dd>/);
  assert.match(html, /<label for="join-email">Email address<\/label><p class="hint" id="join-email-hint">Any email address works<\/p><input id="join-email"[^>]*placeholder="name@example.com" aria-describedby="join-email-hint"/);
  assert.match(html, /<p class="join-proof" id="join-proof">3 listed programmes, checked at \d{1,2}(:\d\d)?[ap]m today<\/p>/);
  assert.doesNotMatch(html, /class="boot"|a-rise|words-in|a-hero-shot/, "no skeleton, and nothing in the hero waits to fade in");
  // They're all new this week (first seen just now, after an earlier upload), so the live line says so.
  assert.match(html, /<span class="live-new">\d+ new this week<\/span>|<span>Free for UK students<\/span><\/p>/);
  const boot = JSON.parse(/<script type="application\/json" id="boot-data">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(boot.lastChecked, seenAt, "the app gets when they were checked too");
});

test("/signup's HTML has the proof under its button, the same for every label, and empty if the listings can't be read", async () => {
  const { get, env } = await liveSite();
  const html = await (await get("/signup?ref=li-dec&from=%2F")).text();
  assert.match(html, /<p class="join-proof" id="signup-proof">3 listed programmes, checked at \d{1,2}(:\d\d)?[ap]m today<\/p>/);
  assert.match(html, /placeholder="name@example.com" aria-describedby="signup-email-hint"/);
  assert.match(html, /from noreply@ahmadstrackr\.me\. Check your spam folder if it’s not there in a minute\./);
  assert.match(await (await get("/signin")).text(), /id="signup-proof">3 listed programmes/);

  env.DB = { prepare: () => { throw new Error("D1 down"); }, batch: () => { throw new Error("D1 down"); } };
  const down = await get("/signup");
  assert.equal(down.status, 200);
  assert.match(await down.text(), /<p class="join-proof" id="signup-proof"><\/p>/, "nothing made up");
});

test("the proof never says today when the last update wasn't today (in London)", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  assert.equal(proofLine(1433, "2026-12-05T05:52:30Z", now), "1,433 listed programmes, checked at 5:52am today");
  assert.equal(proofLine(1433, "2026-12-04T06:00:00Z", now), "1,433 listed programmes, checked yesterday at 6am");
  assert.equal(proofLine(1433, "2026-12-01T06:05:00Z", now), "1,433 listed programmes, checked on 1 Dec at 6:05am");
  // Summer time: 05:00 UTC is 6am in London; 23:30 UTC is already tomorrow there.
  assert.equal(proofLine(2, "2026-07-01T05:00:00Z", new Date("2026-07-01T09:00:00Z")), "2 listed programmes, checked at 6am today");
  assert.equal(proofLine(2, "2026-07-01T05:00:00Z", new Date("2026-07-01T23:30:00Z")), "2 listed programmes, checked yesterday at 6am");
  assert.equal(proofLine(1, null, now), "1 listed programme");
  assert.equal(proofLine(0, "2026-12-05T05:52:30Z", now), null, "no count, no line");
});

test("the server's hero and the app use the same numbers", () => {
  const listings = LISTINGS.map((l) => ({ ...l, active: true, firstSeen: "2026-01-01T00:00:00Z" }));
  const n = liveNumbers(listings, "2025-01-01T00:00:00Z");
  assert.deepEqual(n, { fresh: 0, listed: 3, taking: 2, firms: 3 });
  const html = heroHtml({ listings, firstUpload: "2025-01-01T00:00:00Z", lastChecked: null });
  assert.match(html, /<dd>3<\/dd>.*<dd>2<\/dd>.*<dd>3<\/dd>/s);
  assert.doesNotMatch(html, /new this week/, "no live line count when nothing is new");
  assert.doesNotMatch(html, /\sstyle=/, "nothing the CSP would block");
});
