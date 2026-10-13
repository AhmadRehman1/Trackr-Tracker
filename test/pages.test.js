import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// The website's pages (site/public): one header on all of them, and no links
// to pages that don't exist.
const DIR = new URL("../site/public/", import.meta.url);
const PAGES = readdirSync(DIR).filter((f) => f.endsWith(".html"));
const read = (f) => readFileSync(new URL(f, DIR), "utf8");
// Served by the Worker rather than a file of their own.
const ROUTES = new Set(["/", "/opportunities", "/signin"]);

test("every page has the same site menu and loads nav.js", () => {
  const navOf = (html) => /<nav class="guest-nav"[\s\S]*?<\/nav>/.exec(html)?.[0];
  const home = navOf(read("index.html"));
  assert.ok(home);
  for (const page of PAGES) {
    assert.equal(navOf(read(page)), home, `${page}'s menu differs from the front page's`);
    assert.match(read(page), /<script src="\/nav\.js" defer><\/script>/, page);
    assert.equal((read(page).match(/<h1[\s>]/g) ?? []).length, page === "index.html" ? 3 : 1, `${page}: one h1 (the front page has one per view)`);
  }
});

test("links between pages all go somewhere", () => {
  for (const page of PAGES) {
    for (const [, href] of read(page).matchAll(/href="(\/[^"#?]*)/g)) {
      const ok = ROUTES.has(href) || existsSync(new URL(`.${href}`, DIR)) || existsSync(new URL(`.${href}.html`, DIR));
      assert.ok(ok, `${page} links to ${href}, which doesn't exist`);
    }
  }
});
