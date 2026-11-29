import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

// Builds the app's pages (index.html: the front page, /opportunities and the
// personal tracker) into ../dist, alongside a copy of ../public: the static
// pages (rendered there from src/pages by prerender.mjs, which `npm run
// build` runs first), styles, fonts and images. Cloudflare serves ../dist
// (wrangler.toml).
export default defineConfig({
  // Preact, a small library with React's API: the preset points "react" and
  // "react-dom" at it, so the components are written as ordinary React.
  plugins: [preact()],
  publicDir: "../public",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    // No inline scripts or styles: the site's Content-Security-Policy allows neither.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
