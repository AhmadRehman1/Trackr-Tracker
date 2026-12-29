import { LISTS } from "../site/src/lists.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { PRODUCT, RESOURCES } from "../site/app/src/lib/nav.js";
import { slugOf } from "../site/app/src/lib/firms.js";
import { FIRMS } from "../src/firm-tests.js";

// The website's pages: the static ones (site/public, rendered from
// site/app/src/pages) and the app's page (site/app/index.html, the front
// page, live list and tracker). One site menu on all of them, and no links
// to pages that don't exist.
const DIR = new URL("../site/public/", import.meta.url);
const APP = new URL("../site/app/index.html", import.meta.url);
const PAGES = readdirSync(DIR).filter((f) => f.endsWith(".html"));
const read = (f) => readFileSync(new URL(f, DIR), "utf8");
// Served by the Worker rather than a file of their own.
// Pages the Worker draws: the app's two, sign-in, and the firm pages
// (every researched firm has one, listed or not; see site/src/firms.js).
const ROUTES = new Set(["/", "/opportunities", "/signin", "/city", "/closing", "/opening", "/firms", "/reviews", ...LISTS.map((x) => `/${x.slug}`), ...FIRMS.map((f) => `/firms/${slugOf(f.name)}`)]);
const navOf = (html) => /<nav class="guest-nav"[\s\S]*?<\/nav>/.exec(html)?.[0];

test("every static page has the same site menu and loads nav.js", () => {
  const first = navOf(read(PAGES[0]));
  assert.ok(first);
  for (const page of PAGES) {
    // /signup leaves out its own Get started button; otherwise the same.
    const start = /<a href="\/signup" class="button small" data-start>Get started<\/a>/;
    if (page === "signup.html") assert.doesNotMatch(navOf(read(page)), start, "no Get started on /signup");
    assert.equal(navOf(read(page)), page === "signup.html" ? first.replace(start, "") : first, `${page}'s menu differs from ${PAGES[0]}'s`);
    assert.match(read(page), /<script src="\/nav\.js" defer><\/script>/, page);
    assert.equal((read(page).match(/<h1[\s>]/g) ?? []).length, 1, `${page}: one h1`);
  }
});

test("every page search engines should list has its own address, title and a short description", () => {
  for (const page of PAGES.filter((p) => p !== "404.html")) {
    const html = read(page);
    const url = `https://ahmadstrackr.me/${page.replace(/\.html$/, "")}`;
    assert.match(html, new RegExp(`<link rel="canonical" href="${url}">`), page);
    assert.match(html, new RegExp(`<meta property="og:url" content="${url}">`), page);
    const title = /<title>([^<]*)<\/title>/.exec(html)[1];
    assert.match(title, /Ahmad's Trackr$/, page);
    assert.ok(title.length <= 60, `${page}: title is ${title.length} characters`);
    const description = /<meta name="description" content="([^"]*)">/.exec(html)?.[1] ?? "";
    assert.ok(description.length >= 70 && description.length <= 160, `${page}: description is ${description.length} characters`);
    assert.equal(/<meta property="og:description" content="([^"]*)">/.exec(html)?.[1], description, page);
  }
  assert.match(read("404.html"), /<meta name="robots" content="noindex">/);
});

test("the app's menu has the same links as the static pages'", () => {
  const panel = (id) => [...navOf(read(PAGES[0])).split(`id="menu-${id}"`)[1].split("</ul>")[0].matchAll(/<a href="([^"]+)"[^>]*><strong>([^<]+)<\/strong><span>([^<]+)<\/span>/g)].map((m) => m.slice(1));
  assert.deepEqual(PRODUCT, panel("product"));
  assert.deepEqual(RESOURCES, panel("resources"));
});

test("links between pages all go somewhere", () => {
  const app = readFileSync(APP, "utf8");
  const sources = [...PAGES.map((p) => [p, read(p)]), ["site/app/index.html", app]];
  const nav = [...PRODUCT, ...RESOURCES].map(([href]) => `href="${href}"`).join(" ");
  sources.push(["site/app/src/lib/nav.js", nav]);
  for (const [page, html] of sources) {
    for (const [, href] of html.matchAll(/href="(\/[^"#?]*)/g)) {
      const ok = ROUTES.has(href) || existsSync(new URL(`.${href}`, DIR)) || existsSync(new URL(`.${href}.html`, DIR));
      assert.ok(ok, `${page} links to ${href}, which doesn't exist`);
    }
  }
});

test("no page shows a personal email address: contact is info@ the site's domain", () => {
  for (const page of [...PAGES, "../app/index.html"]) {
    const html = readFileSync(new URL(page, DIR), "utf8");
    assert.doesNotMatch(html, /@(icloud|me|mac|gmail|googlemail|outlook|hotmail|live|yahoo)\.(com|co\.uk)\b/i, `${page} shows a personal address`);
    for (const [, address] of html.matchAll(/mailto:([^"?]+)/g)) assert.match(address, /@ahmadstrackr\.me$/, `${page} links to ${address}`);
  }
  assert.match(read("privacy.html"), /mailto:info@ahmadstrackr\.me/);
});

// The static pages are written in JSX (site/app/src/pages), the test
// preparation page from the firms' tests (src/firm-tests.js), and rendered
// into site/public by `npm run pages` in site/app. This needs site/app's
// packages; CI's build-site job checks the same with `npm run pages -- --check`.
const appPackages = existsSync(new URL("../site/app/node_modules/preact-render-to-string/", import.meta.url));
test("every static page is up to date with its JSX", { skip: !appPackages && "site/app's packages aren't installed (npm ci in site/app)" }, async () => {
  const { renderPages } = await import("../site/app/prerender.mjs");
  const pages = await renderPages();
  const DRILLS = readdirSync(new URL("practice/", DIR)).filter((f) => f.endsWith(".html")).map((f) => `practice/${f}`);
  assert.deepEqual(Object.keys(pages).sort(), [...PAGES, ...DRILLS].sort(), "every page in site/public (and site/public/practice) is in site/app/src/pages/index.js, and the other way round");
  for (const [file, html] of Object.entries(pages)) assert.equal(read(file), html, `${file} is out of date: run npm run pages in site/app`);
});

test("robots.txt lets Google crawl the per-firm copies of the sign-up and list pages, so it sees their canonical link", () => {
  const robots = read("robots.txt");
  const disallowed = [...robots.matchAll(/^Disallow: (.+)$/gm)].map((m) => m[1].trim());
  // Google treats each rule as a prefix of the path and query.
  const blocked = (path) => disallowed.some((rule) => path.startsWith(rule));
  for (const page of ["/", "/?ref=linkedin", "/signup", "/signup?from=%2Ffirms%2Fripple&follow=trackr%3Ax", "/signin?follow=trackr%3Ax", "/opportunities", "/opportunities?q=7IM", "/firms/lloyds-banking-group", "/firms/goldman-sachs?l=trackr%3A1"]) assert.ok(!blocked(page), page);
  for (const hidden of ["/api/me", "/cal/abcdefghijklmnopqrstuvwxyz.ics"]) assert.ok(blocked(hidden), hidden);
});

test("every drill has its own picture, and the ones that count questions count the real number", () => {
  const html = readFileSync(new URL("practice.html", DIR), "utf8");
  const cards = [...html.matchAll(/<li class="drill-card">(.*?)<\/li>/gs)].map((m) => m[1]);
  const pictures = new Map(cards.map((c) => [c.match(/href="\/practice\/([^"]+)"/)[1], c.match(/<svg class="drill-picture"[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/s)?.[1]]));
  assert.ok(pictures.size > 50);
  for (const [slug, svg] of pictures) assert.ok(svg, `${slug} has a picture`);
  assert.equal(new Set(pictures.values()).size, pictures.size, "no two are the same");
  // A window or a floor is a small closed box in a path: "M10 20h8v6h-8z".
  const windows = (slug) => (pictures.get(slug).match(/M[\d.]+ [\d.]+h[\d.]+v[\d.]+h-[\d.]+z/g) || []).length;
  const REAL = { "sequences-test": 26, "sig-style-quant": 17, "gsa-style": 10 + 8 + 7, "maven-style": 50 + 30 + 18 + 1, "watson-glaser": 5 * 8, wonderlic: 50 };
  assert.deepEqual(Object.fromEntries(Object.keys(REAL).map((k) => [k, windows(k)])), REAL);
});
