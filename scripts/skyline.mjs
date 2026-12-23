// Takes the still pictures of the City (site/public/sky/), drawn by the same
// code as the live one (site/public/skyline.js) from the listings the site
// serves today. They show before the live one is ready, where there's no
// WebGL, and along the mastheads and the closing band of every page.
//
//   node scripts/skyline.mjs [the site's address, https://ahmadstrackr.me by default] [one picture's name] [--winter]
//
// --winter takes the snowy ones (site/public/sky/winter/), shown from 1
// December to 6 January (src/season.js), of the same places at the same sizes.
//
// Needs Playwright with Chromium (or set PLAYWRIGHT_PATH; CHROMIUM_PATH picks a browser).
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { daysUntil, isOpenNow } from "../site/app/src/lib/dates.js";
import { unpack } from "../site/app/src/lib/pack.js";

const winter = process.argv.includes("--winter");
const [site = "https://ahmadstrackr.me", only] = process.argv.slice(2).filter((a) => a !== "--winter");
const folder = winter ? "sky/winter/" : "sky/";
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
  // Behind a firm's own tower on its page (site/src/tower.js): the same dawn,
  // with only the low roofs, so the one tower standing is that firm's. The
  // river is deeper, for the tower's reflection.
  ["quay", 2400, 1000, { shore: 880, top: 764, core: 0.8, quiet: 1 }, 0.8],
  // Under the masthead of the emails: a JPEG, as Outlook shows no WebP, out of
  // the masthead's own night at the top and into its river at the foot.
  ["email", 1280, 480, { shore: 452, top: 10, core: 0.54, quiet: 0 }, 0.84],
].filter(([name]) => !only || name === only);

const page = `<!doctype html><style>html,body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>`;
const server = createServer(async (req, res) => {
  const js = req.url === "/skyline.js";
  res.writeHead(200, { "Content-Type": js ? "text/javascript" : "text/html" });
  res.end(js ? await readFile(new URL("skyline.js", PUBLIC)) : page);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const playwright = await loadPlaywright();
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
await mkdir(new URL(folder, PUBLIC), { recursive: true });
try {
  for (const [name, width, height, frame, quality] of PICTURES) {
    const p = await browser.newPage({ viewport: { width, height } });
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const data = await p.evaluate(
      async ([firms, frame, quality, name, winter]) => {
        const canvas = document.querySelector("canvas");
        const { skyline } = await import("/skyline.js");
        const shot = await new Promise((done) => {
          const s = skyline(canvas, firms, { frame: () => frame, still: true, winter, onReady: () => done(createImageBitmap(canvas)) });
          if (!s) throw new Error("No WebGL 2 in this browser");
        });
        const out = Object.assign(document.createElement("canvas"), { width: shot.width, height: shot.height });
        const c = out.getContext("2d");
        c.drawImage(shot, 0, 0);
        const night = (x, y, stops) => {
          const g = c.createLinearGradient(...x, ...y);
          for (const [at, a] of stops) g.addColorStop(at, `rgb(5 22 28 / ${a})`);
          c.fillStyle = g;
          c.fillRect(0, 0, shot.width, shot.height);
        };
        const { width: w, height: h } = shot;
        if (name === "horizon" || name === "quay") {
          // Into the page's own night at the top and on the left.
          night([0, 0], [0, h * 0.62], [[0, 1], [0.35, 0.9], [1, 0]]);
          night([0, 0], [w * 0.62, 0], [[0, 0.94], [0.45, 0.72], [1, 0]]);
        }
        if (name === "email") {
          night([0, 0], [0, h * 0.5], [[0, 1], [0.1, 0.94], [1, 0]]);
          night([0, h], [0, h * 0.93], [[0, 1], [1, 0]]);
        }
        return out.toDataURL(name === "email" ? "image/jpeg" : "image/webp", quality);
      },
      [name === "quay" ? city.filter((f) => f.floors.length < 3) : city, frame, winter ? quality - 0.1 : quality, name, winter], // snow has more to it than dark roofs: squeezed a little harder, so it weighs about the same
    );
    const bytes = Buffer.from(data.split(",")[1], "base64");
    const file = `${folder}${name}.${name === "email" ? "jpg" : "webp"}`;
    await writeFile(new URL(file, PUBLIC), bytes);
    console.log(`${file} ${Math.round(bytes.length / 1024)} KB`);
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
