// Makes what the Worker draws a firm's link preview from (site/src/card.js):
//   site/public/card/base.bin  the night behind it: 256 colours, then one byte a pixel
//   site/public/card/type.bin  the letters, in the site's typeface, at three sizes
// Both are ready to copy straight into a PNG, so drawing one takes the Worker
// a few milliseconds and needs no library.
//
//   node scripts/firm-card.mjs      (after scripts/skyline.mjs, whose quay.webp it uses)
//
// Needs Playwright with Chromium (CHROMIUM_PATH picks a browser already here).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { CHARS, COLOURS, H, SIZES, W } from "../site/src/card.js";

const PUBLIC = new URL("../site/public/", import.meta.url);
const { chromium } = await (async () => {
  try {
    return await import("playwright");
  } catch {
    return createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright");
  }
})();
const server = createServer(async (req, res) => {
  const file = { "/quay": ["sky/quay.webp", "image/webp"], "/icon": ["icon.svg", "image/svg+xml"], "/font": ["fonts/mona-sans.woff2", "font/woff2"] }[req.url];
  if (!file) return res.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html>");
  res.writeHead(200, { "Content-Type": file[1] }).end(await readFile(new URL(file[0], PUBLIC)));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const made = await page.evaluate(
    async ({ W, H, CHARS, SIZES, own }) => {
      const face = new FontFace("Mona", "url(/font)", { weight: "200 900", stretch: "75% 125%" });
      document.fonts.add(await face.load());
      const image = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
      const canvas = (w, h) => new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });

      // ---- the night
      const c = canvas(W, H);
      const quay = await image("/quay");
      const scale = Math.max(W / quay.width, 520 / quay.height);
      c.drawImage(quay, W - quay.width * scale, H - 34 - quay.height * scale + 34, quay.width * scale, quay.height * scale);
      const shade = (x0, y0, x1, y1, stops) => {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        for (const [at, a] of stops) g.addColorStop(at, `rgb(5 22 28 / ${a})`);
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      };
      shade(0, 0, W * 0.8, 0, [[0, 1], [0.55, 0.94], [1, 0]]);
      c.drawImage(await image("/icon"), 40, 356, 30, 30);
      c.font = '600 21px Mona';
      c.letterSpacing = "-0.5px";
      c.fillStyle = "#eaf2f2";
      c.fillText("Ahmad’s Trackr", 80, 378);
      const px = c.getImageData(0, 0, W, H).data;

      // ---- in as many colours as are left (median cut, on a sample)
      const room = 256 - own;
      let boxes = [[]];
      for (let i = 0; i < W * H; i += 3) boxes[0].push([px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]);
      const spread = (b) => [0, 1, 2].map((k) => { let lo = 255, hi = 0; for (const p of b) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } return hi - lo; });
      while (boxes.length < room) {
        let at = 0, most = -1, axis = 0;
        boxes.forEach((b, i) => { const s = spread(b), m = Math.max(...s); const w = m * Math.sqrt(b.length); if (b.length > 1 && m > 0 && w > most) [most, at, axis] = [w, i, s.indexOf(m)]; });
        if (most < 0) break;
        const b = boxes[at].sort((p, q) => p[axis] - q[axis]);
        boxes.splice(at, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
      }
      const palette = boxes.map((b) => [0, 1, 2].map((k) => Math.round(b.reduce((n, p) => n + p[k], 0) / b.length)));
      const near = new Map();
      const nearest = (r, g, b) => {
        const key = (r << 16) | (g << 8) | b;
        let hit = near.get(key);
        if (hit === undefined) {
          let best = 1e9;
          palette.forEach((p, i) => { const d = (p[0] - r) ** 2 * 2 + (p[1] - g) ** 2 * 3 + (p[2] - b) ** 2; if (d < best) [best, hit] = [d, i]; });
          near.set(key, hit);
        }
        return hit;
      };
      // An ordered dither keeps the sky from banding.
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      const cells = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, d = (bayer[(y & 3) * 4 + (x & 3)] - 7.5) * 0.35;
        cells.push(nearest(...[0, 1, 2].map((k) => Math.max(0, Math.min(255, Math.round(px[i + k] + d))))));
      }

      // ---- the letters: how much of each pixel they cover, 0 to 15
      const glyphs = [];
      const cover = [];
      for (const [size, weight] of SIZES) {
        const t = canvas(size * 2, size * 2);
        t.font = `${weight} ${size}px Mona`;
        t.fontStretch = size > 30 ? "expanded" : "normal";
        const set = {};
        for (const ch of CHARS) {
          t.clearRect(0, 0, size * 2, size * 2);
          t.fillStyle = "#fff";
          t.fillText(ch, size / 2, Math.round(size * 1.3));
          const d = t.getImageData(0, 0, size * 2, size * 2).data;
          let [x0, y0, x1, y1] = [1e9, 1e9, -1, -1];
          for (let y = 0; y < size * 2; y++) for (let x = 0; x < size * 2; x++) if (d[(y * size * 2 + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          const [w, h] = x1 < 0 ? [0, 0] : [x1 - x0 + 1, y1 - y0 + 1];
          set[ch] = [cover.length, w, h, w ? x0 - size / 2 : 0, h ? y0 - Math.round(size * 1.3) : 0, +t.measureText(ch).width.toFixed(2)];
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cover.push(Math.round(d[((y0 + y) * size * 2 + x0 + x) * 4 + 3] / 17));
        }
        glyphs.push(set);
      }
      return { palette, cells, glyphs, cover };
    },
    { W, H, CHARS, SIZES, own: COLOURS.length },
  );
  await mkdir(new URL("card/", PUBLIC), { recursive: true });
  // The card's own colours come first in the palette, then the night's.
  const own = COLOURS.length;
  const palette = new Uint8Array(768);
  COLOURS.forEach((c, i) => palette.set(c, i * 3));
  made.palette.forEach((c, i) => palette.set(c, (own + i) * 3));
  await writeFile(new URL("card/base.bin", PUBLIC), Buffer.concat([palette, Uint8Array.from(made.cells, (i) => i + own)]));
  const json = Buffer.from(JSON.stringify(made.glyphs));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(json.length);
  // Two pixels to a byte.
  const packed = new Uint8Array(Math.ceil(made.cover.length / 2));
  made.cover.forEach((v, i) => (packed[i >> 1] |= v << ((i & 1) * 4)));
  await writeFile(new URL("card/type.bin", PUBLIC), Buffer.concat([size, json, packed]));
  console.log(`card/base.bin, card/type.bin (${Math.round((4 + json.length + packed.length) / 1024)} KB)`);
} finally {
  await browser.close();
  server.close();
}
