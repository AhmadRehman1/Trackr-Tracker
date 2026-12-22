import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { FIRMS } from "../../src/firm-tests.js";
import { BY_PROVIDER, drillBySlug, drillsForFirm, firmSlug } from "./src/lib/drills.js";

// Each firm with drills here, for the tracker's "Practise for this test"
// (src/lib/firm-drills.js): how its name is matched, its id on /practice, and
// its drills. Built in, so the app doesn't carry every drill and firm.
// Each drill is written once and each firm names its drills by number, to keep the app small.
const firmRows = FIRMS.map((f) => [f, drillsForFirm(f)]).filter(([, d]) => d.length);
const drillList = [...new Map(firmRows.flatMap(([, d]) => d.map((x) => [x.slug, x.name]))).entries()];
const FIRM_DRILLS = {
  drills: drillList,
  firms: firmRows.map(([f, d]) => [f.match.source, f.match.flags, firmSlug(f.name), f.name, d.map((x) => drillList.findIndex(([slug]) => slug === x.slug))]),
};

// The same for the test plan (src/lib/plan-drills.js), which is fetched on its
// own: how long each drill takes, by its own clock, whether it's a whole
// test, and the drills for each test provider.
const planned = [...new Map([...firmRows.flatMap(([, d]) => d), ...Object.values(BY_PROVIDER).flat().map(drillBySlug)].map((d) => [d.slug, d])).values()];
const minutes = async (slug) => {
  const f = (await import(new URL(`../public/practice/drills/${slug}.js`, import.meta.url))).default.formats[0];
  const secs = f.time ?? (f.sections ? f.sections.reduce((n, s) => n + (s.time ?? 300), 0) : 300);
  return Math.max(2, Math.round(secs / 60));
};
const numbers = (slugs) => slugs.map((slug) => planned.findIndex((d) => d.slug === slug));
const PLAN_DRILLS = {
  drills: await Promise.all(planned.map(async (d) => [d.slug, d.name, await minutes(d.slug), d.group === "assessments" ? 1 : 0])),
  firms: Object.fromEntries(firmRows.map(([f, d]) => [firmSlug(f.name), numbers(d.map((x) => x.slug))])),
  providers: Object.fromEntries(Object.entries(BY_PROVIDER).map(([name, slugs]) => [name, numbers(slugs)])),
};

// Builds the app's pages (index.html: the front page, /opportunities and the
// personal tracker) into ../dist, alongside a copy of ../public: the static
// pages (rendered there from src/pages by prerender.mjs, which `npm run
// build` runs first), styles, fonts and images. Cloudflare serves ../dist
// (wrangler.toml).
export default defineConfig({
  // Preact, a small library with React's API: the preset points "react" and
  // "react-dom" at it, so the components are written as ordinary React.
  plugins: [preact()],
  define: { __FIRM_DRILLS__: JSON.stringify(FIRM_DRILLS), __PLAN_DRILLS__: JSON.stringify(PLAN_DRILLS) },
  publicDir: "../public",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    // No inline scripts or styles: the site's Content-Security-Policy allows neither.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
