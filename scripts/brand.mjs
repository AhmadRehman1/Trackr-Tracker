// Draws the brand images from the site's own wordmark CSS and fonts, so they
// always match the header: the email logo (brand.png, and brand-dark.png for
// mail apps in dark mode), the tab and app icons, and the
// link preview (og.png, over the picture of the City from skyline.mjs).
//
//   node scripts/skyline.mjs && node scripts/brand.mjs
//
// Needs Playwright with Chromium (npm i -D playwright, or set PLAYWRIGHT_PATH).
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const PUBLIC = new URL("../site/public/", import.meta.url);
const OUT = PUBLIC.pathname;
const playwright = await loadPlaywright();

// The mark: a T built like a tower, floor on floor, with one floor lit.
const mark = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="#0d3441"/><path fill="#eaf2f2" d="M10 12h44v8H10zM24 23h16v7H24zM24 43h16v7H24z"/><path fill="#ffc061" d="M24 33h16v7H24z"/></svg>`;
const ICON_SVG = `${mark(8)}\n`;
// The browser tab's own cut of the mark, on a 16 by 16 grid so every floor
// lands on whole pixels at 16 and 32px. A new picture needs a new file name
// (or ?v=): browsers keep a tab icon for weeks by its address.
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#0d3441"/><path fill="#eaf2f2" d="M2 2h12v3H2zM6 6h4v2H6zM6 12h4v2H6z"/><path fill="#ffc061" d="M6 9h4v2H6z"/></svg>\n`;

const page = (body, css = "") => `<!doctype html><html><head><meta charset="utf-8"><base href="${PUBLIC.href}">
<link rel="stylesheet" href="styles.css"><style>html,body{margin:0;background:transparent!important}${css}</style></head><body>${body}</body></html>`;

// Home-screen icons are cut to the phone's own shape, so there the mark sits further in.
const icon = (size, pad) => page(
  `<div class="icon">${mark(pad ? 0 : 8)}</div>`,
  `.icon{width:${size}px;height:${size}px;background:#0d3441;overflow:hidden}${pad ? "" : ".icon{background:none}"}.icon svg{display:block;width:100%;height:100%;${pad ? "scale:0.78" : ""}}`,
);

const browser = await playwright.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
// Pages load from a file, so they can use the site's stylesheet and fonts.
const dir = await mkdtemp(join(tmpdir(), "brand-"));
try {
  const shoot = async (html, { width, height, scale = 1, transparent = false, file, clipTo, scheme = "light", light = false }) => {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme });
    await writeFile(join(dir, "page.html"), html);
    await p.goto(`file://${join(dir, "page.html")}`, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    const clip = clipTo ? await p.locator(clipTo).boundingBox() : undefined;
    const png = await p.screenshot({ omitBackground: transparent, clip });
    await writeFile(OUT + file, light ? await lighten(p, png) : png);
    await p.close();
    console.log(file);
  };

  await writeFile(OUT + "icon.svg", ICON_SVG);
  await writeFile(OUT + "favicon.svg", FAVICON_SVG);
  console.log("icon.svg, favicon.svg");
  // favicon.ico, for search engines and apps that only ask for that address.
  const sizes = [];
  for (const size of [16, 32, 48]) {
    await shoot(page(FAVICON_SVG, `svg{display:block;width:${size}px;height:${size}px}`), { width: size, height: size, transparent: true, file: "favicon.ico" });
    sizes.push([size, await readFile(OUT + "favicon.ico")]);
  }
  await writeFile(OUT + "favicon.ico", ico(sizes));
  await shoot(icon(512, false), { width: 512, height: 512, transparent: true, file: "icon-512.png" });
  await shoot(icon(192, false), { width: 192, height: 192, transparent: true, file: "icon-192.png" });
  // Home-screen icons get their corners from the phone, and maskable ones need a safe margin.
  await shoot(icon(180, true), { width: 180, height: 180, file: "apple-touch-icon.png" });
  await shoot(icon(512, true), { width: 512, height: 512, file: "icon-maskable-512.png" });

  // Email logo: shown at 173x34, drawn at 4x for sharp screens.
  for (const scheme of ["light", "dark"]) {
    await shoot(page(`<p class="wordmark" id="w">Ahmad’s Trackr</p>`, `#w{width:173px;height:34px;font-size:17.5px}#w::before{background-image:url("icon.svg")}`), {
      width: 400, height: 80, scale: 4, transparent: true, file: scheme === "light" ? "brand.png" : "brand-dark.png", clipTo: "#w", scheme,
    });
  }

  // Link preview: the name and the promise, over the City.
  await shoot(page(`<div class="og night"><p class="wordmark">Ahmad’s Trackr</p>
      <p class="big">Spring weeks, internships and placements, <span>in&nbsp;one&nbsp;place.</span></p>
      <p class="sub">Free for UK students</p></div>`,
    `.og{width:1200px;height:630px;box-sizing:border-box;padding:64px 72px;display:flex;flex-direction:column;background:linear-gradient(90deg,rgb(5 22 28/.86),transparent 62%),url("sky/city.webp") 100% 100%/cover}
     .og .wordmark{font-size:32px;line-height:44px}.og .wordmark::before{width:44px;height:44px;margin-right:16px;background-image:url("icon.svg")}
     .big{margin:auto 0 0;max-width:640px;font-family:var(--display);font-stretch:112%;font-size:72px;line-height:1;letter-spacing:-.04em;font-weight:600}.big span{color:var(--lit)}
     .sub{margin:28px 0 0;font-size:26px;color:#c0d2d6}`), {
    width: 1200, height: 630, file: "og.png", light: true,
  });
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}

/** The same picture in 64 steps a channel, about half the bytes: some chat apps skip a preview over 600 KB. */
async function lighten(p, png) {
  const data = await p.evaluate(async (src) => {
    const img = await createImageBitmap(await (await fetch(src)).blob());
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const c = canvas.getContext("2d");
    c.drawImage(img, 0, 0);
    const px = c.getImageData(0, 0, img.width, img.height);
    for (let i = 0; i < px.data.length; i++) if (i % 4 < 3) px.data[i] = Math.min(255, px.data[i] + 2) & 0xfc;
    c.putImageData(px, 0, 0);
    return canvas.toDataURL("image/png");
  }, `data:image/png;base64,${png.toString("base64")}`);
  return Buffer.from(data.split(",")[1], "base64");
}

/** An .ico file holding PNGs: [[size, png], ...]. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(([size, png], i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size, e);
    head.writeUInt8(size, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8);
    head.writeUInt32LE(at, e + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map(([, png]) => png)]);
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const path = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright";
    return createRequire(import.meta.url)(path);
  }
}
