import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { FIRMS } from "../../src/firm-tests.js";
import { drillsForFirm, firmSlug } from "./src/lib/drills.js";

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

// Builds the app's pages (index.html: the front page, /opportunities and the
// personal tracker) into ../dist, alongside a copy of ../public: the static
// pages (rendered there from src/pages by prerender.mjs, which `npm run
// build` runs first), styles, fonts and images. Cloudflare serves ../dist
// (wrangler.toml).
export default defineConfig({
  // Preact, a small library with React's API: the preset points "react" and
  // "react-dom" at it, so the components are written as ordinary React.
  plugins: [preact()],
  define: { __FIRM_DRILLS__: JSON.stringify(FIRM_DRILLS) },
  publicDir: "../public",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    // No inline scripts or styles: the site's Content-Security-Policy allows neither.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
