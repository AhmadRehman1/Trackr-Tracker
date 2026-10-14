import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Builds the React pages (index.html: the front page, /opportunities and the
// personal tracker) into ../dist, alongside a copy of ../public: the static
// pages, styles, fonts and images. Cloudflare serves ../dist (wrangler.toml).
export default defineConfig({
  plugins: [react()],
  publicDir: "../public",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    // No inline scripts or styles: the site's Content-Security-Policy allows neither.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
