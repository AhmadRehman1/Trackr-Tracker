// Takes the still pictures of the City (site/public/sky/), drawn by the same
// code as the live one (site/public/skyline.js) from the listings the site
// serves today. They show before the live one is ready, where there's no
// WebGL, and along the mastheads and the closing band of every page.
//
//   node scripts/skyline.mjs [the site's address, https://ahmadstrackr.me by default]
//
// Needs Playwright with Chromium (or set PLAYWRIGHT_PATH; CHROMIUM_PATH picks a browser).
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { daysUntil, isOpenNow } from "../site/app/src/lib/dates.js";
import { unpack } from "../site/app/src/lib/pack.js";

const site = process.argv[2] ?? "https://ahmadstrackr.me";
const PUBLIC = new URL("../site/public/", import.meta.url);

const answer = await (await fetch(`${site}/api/demo`)).json();
const { listings } = Array.isArray(answer.listings) && !Array.isArray(answer.listings[0]) ? answer : unpack(answer);
const firms = new Map();
for (const l of listings) {
  if (!l.active || (l.deadline && daysUntil(l.deadline) < 0)) continue;
  if (!firms.has(l.company)) firms.set(l.company, []);
  firms.get(l.company).push({ state: !isOpenNow(l) ? 0 : l.deadline && daysUntil(l.deadline) <= 7 ? 2 : 1 });
}
const city = [...firms].map(([name, floors]) => ({ name, floors: floors.sort((a, b) => b.state - a.state) }));

const PICTURES = [
  ["city", 1920, 1080, { shore: 890, top: 160, core: 0.71, quiet: 1 }, 0.8],
  ["city-phone", 860, 1720, { shore: 1430, top: 900, core: 0.56, quiet: 0 }, 0.78],
  // The strip along mastheads: the river's edge on its foot, dark on the left for the words.
  ["horizon", 2400, 1000, { shore: 965, top: 330, core: 0.76, quiet: 1 }, 0.8],
];

const page = `<!doctype html><style>html,body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>`;
const server = createServer(async (req, res) => {
  const js = req.url === "/skyline.js";
  res.writeHead(200, { "Content-Type": js ? "text/javascript" : "text/html" });
  res.end(js ? await readFile(new URL("skyline.js", PUBLIC)) : page);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const playwright = await loadPlaywright();
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
await mkdir(new URL("sky/", PUBLIC), { recursive: true });
try {
  for (const [name, width, height, frame, quality] of PICTURES) {
    const p = await browser.newPage({ viewport: { width, height } });
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const data = await p.evaluate(
      async ([firms, frame, quality, strip]) => {
        const canvas = document.querySelector("canvas");
        const { skyline } = await import("/skyline.js");
        const shot = await new Promise((done) => {
          const s = skyline(canvas, firms, { frame: () => frame, still: true, onReady: () => done(createImageBitmap(canvas)) });
          if (!s) throw new Error("No WebGL 2 in this browser");
        });
        const out = Object.assign(document.createElement("canvas"), { width: shot.width, height: shot.height });
        const c = out.getContext("2d");
        c.drawImage(shot, 0, 0);
        if (strip) {
          // Into the page's own night at the top and on the left.
          for (const [x, y, stops] of [[0, shot.height * 0.62, [[0, 1], [0.35, 0.9], [1, 0]]], [shot.width * 0.62, 0, [[0, 0.94], [0.45, 0.72], [1, 0]]]]) {
            const g = c.createLinearGradient(0, 0, x, y);
            for (const [at, a] of stops) g.addColorStop(at, `rgb(5 22 28 / ${a})`);
            c.fillStyle = g;
            c.fillRect(0, 0, shot.width, shot.height);
          }
        }
        return out.toDataURL("image/webp", quality);
      },
      [city, frame, quality, name === "horizon"],
    );
    const bytes = Buffer.from(data.split(",")[1], "base64");
    await writeFile(new URL(`sky/${name}.webp`, PUBLIC), bytes);
    console.log(`sky/${name}.webp ${Math.round(bytes.length / 1024)} KB`);
    await p.close();
  }
} finally {
  await browser.close();
  server.close();
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const path = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright";
    return createRequire(import.meta.url)(path);
  }
}
