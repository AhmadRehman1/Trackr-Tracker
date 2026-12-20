// Draws the brand images from the site's own wordmark CSS and fonts, so they
// always match the header: the email logo (brand.png, and brand-dark.png for
// mail apps in dark mode), the app icons, and the
// link preview (og.png, which uses the laptop screenshot from screenshots.mjs).
//
//   node scripts/screenshots.mjs && node scripts/brand.mjs
//
// Needs Playwright with Chromium (npm i -D playwright, or set PLAYWRIGHT_PATH).
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const PUBLIC = new URL("../site/public/", import.meta.url);
const OUT = PUBLIC.pathname;
const playwright = await loadPlaywright();

// The favicon: the struck italic T on the accent. Browsers draw it with their own serif.
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#1e3a8a"/><text x="31" y="48" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-weight="600" font-size="46" fill="#fafaf8">T</text><rect x="13" y="32" width="38" height="3.5" fill="#fafaf8"/></svg>\n`;

const page = (body, css = "") => `<!doctype html><html><head><meta charset="utf-8"><base href="${PUBLIC.href}">
<link rel="stylesheet" href="styles.css"><style>html,body{margin:0;background:transparent!important}${css}</style></head><body>${body}</body></html>`;

// The icon as the site draws it, with the site's own italic.
const icon = (size, pad) => page(
  `<div class="icon"><span class="struck">T</span></div>`,
  `.icon{width:${size}px;height:${size}px;display:grid;place-items:center;background:#1e3a8a;${pad ? "" : `border-radius:${size * 0.16}px;`}}
   .icon .struck{font-family:var(--serif);font-weight:600;font-size:${size * (pad ? 0.52 : 0.72)}px;line-height:1;color:#fafaf8;padding-right:0.04em}`,
);

const browser = await playwright.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
// Pages load from a file, so they can use the site's stylesheet and fonts.
// Their background stays clear, without the site's paper grain (in dark mode
// the grain's own rule would otherwise win and tint the logo's box).
const dir = await mkdtemp(join(tmpdir(), "brand-"));
try {
  const shoot = async (html, { width, height, scale = 1, transparent = false, file, clipTo, scheme = "light" }) => {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme });
    await writeFile(join(dir, "page.html"), html);
    await p.goto(`file://${join(dir, "page.html")}`, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    const clip = clipTo ? await p.locator(clipTo).boundingBox() : undefined;
    await p.screenshot({ path: OUT + file, omitBackground: transparent, clip });
    await p.close();
    console.log(file);
  };

  await writeFile(OUT + "icon.svg", ICON_SVG);
  console.log("icon.svg");
  await shoot(icon(512, false), { width: 512, height: 512, transparent: true, file: "icon-512.png" });
  await shoot(icon(192, false), { width: 192, height: 192, transparent: true, file: "icon-192.png" });
  // Home-screen icons get their corners from the phone, and maskable ones need a safe margin.
  await shoot(icon(180, true), { width: 180, height: 180, file: "apple-touch-icon.png" });
  await shoot(icon(512, true), { width: 512, height: 512, file: "icon-maskable-512.png" });

  // Email logo: shown at 176x30, drawn at 4x for sharp screens.
  for (const scheme of ["light", "dark"]) {
    await shoot(page(`<p class="wordmark" id="w">Ahmad's <span class="struck">Trackr</span></p>`, `#w{display:inline-block;font-size:25px;padding:2px 2px 2px 0}`), {
      width: 400, height: 80, scale: 4, transparent: true, file: scheme === "light" ? "brand.png" : "brand-dark.png", clipTo: "#w", scheme,
    });
  }

  // Link preview: the wordmark, the promise, and the laptop screenshot.
  await shoot(page(`<div class="og">
      <div class="copy"><p class="wordmark">Ahmad's <span class="struck">Trackr</span></p>
      <p class="kicker">For UK university students. Free.</p>
      <p class="big">Spring weeks, internships and placements, in one place.</p></div>
      <img src="shots/app-desktop-light.png" alt=""></div>`,
    `.og{width:1200px;height:630px;background:var(--bg);display:flex;align-items:center;gap:56px;padding-left:80px;box-sizing:border-box;overflow:hidden;font-family:var(--display)}
     .copy{width:480px;flex:none}.og .wordmark{font-size:40px}
     .kicker{margin:40px 0 0;font-size:17px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
     .big{margin:20px 0 0;font-size:60px;line-height:1.05;letter-spacing:-.03em;font-weight:600;color:var(--text)}
     .og img{width:720px;border:1px solid var(--border);border-radius:6px;align-self:center}`), {
    width: 1200, height: 630, file: "og.png",
  });
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const path = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright";
    return createRequire(import.meta.url)(path);
  }
}
