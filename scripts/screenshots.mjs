// Takes the product screenshots on the front page (site/public/shots/): the
// tracker on a laptop and a phone, in light and dark, and the 6am email.
// Uses made-up sample progress on real-looking listings, served from a tiny
// local copy of the site, so no real person's data appears.
//
//   cd site/app && npm run build && cd ../.. && node scripts/screenshots.mjs
//
// Needs Playwright with Chromium (npm i -D playwright, or set PLAYWRIGHT_PATH;
// CHROMIUM_PATH picks a browser already on the machine).
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createRequire } from "node:module";
import { renderEmail } from "../src/email.js";
import { describeApplication } from "../src/application.js";

// The built site (cd site/app && npm run build), as Cloudflare serves it.
const ROOT = new URL("../site/dist/", import.meta.url).pathname;
const OUT = new URL("../site/public/shots/", import.meta.url).pathname;
const TOKEN = "sample-token-for-screenshots-0000000000";

const playwright = await loadPlaywright();

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
// 8am (9am in summer) today, London time: when the shots are set.
const MORNING = new Date(`${day(0)}T08:00:00Z`);
// What the watcher stores (`application`, which the email reads); the site gets
// it described (`apply`).
const app = (applyWith, then, extra = {}) => ({ basis: "trackr", materials: applyWith.map((name) => ({ name, optional: false })), stages: then, noProcess: false, rolling: null, conversion: null, acceptance: null, note: null, tests: [], ...extra });

const LISTINGS = [
  ["trackr:1", "J.P. Morgan", "2027 Spring Insights: Analyse & Trade", "Spring week", { deadline: day(5), application: app(["CV", "Written answers"], ["Online test", "Video interview"]) }],
  ["trackr:2", "Goldman Sachs", "2027 Spring Programme", "Spring week", { deadline: day(9), application: app(["CV", "Cover letter"], ["Online test", "Interview"]) }],
  ["trackr:3", "Morgan Stanley", "Spring Insight Programme 2027", "Spring week", { deadline: day(12) }],
  ["trackr:4", "BlackRock", "2027 Spring Insight Event", "Spring week", { deadline: day(18) }],
  ["firm-boards:5", "Marsh McLennan", "Insight Day, London", "Insight day", { eventDate: day(14), details: "London" }],
  ["trackr:6", "Citadel", "Discover Citadel Securities", "Insight programme", { deadline: day(30) }],
  ["trackr:7", "Lazard", "2027 Spring Insight Programme", "Spring week", { details: "Not open yet (last year it opened 3 Nov)" }],
  ["targetjobs:8", "PwC", "Meet PwC at your university", "Event", { eventDate: day(2), details: "Online", via: "TargetJobs" }],
  ["trackr:9", "Barclays", "Spring into Barclays 2027", "Spring week", { deadline: day(21) }],
  ["trackr:10", "UBS", "Tomorrow's Talent Spring Insight", "Spring week", { deadline: day(26) }],
].map(([key, company, title, kind, extra]) => ({
  key, company, title, kind, url: "https://example.com/", deadline: null, eventDate: null, details: "", notOnTrackr: false, via: null, apply: null,
  firstSeen: new Date(Date.now() - 2 * 86_400_000).toISOString(), active: true, ...extra,
  ...(extra.application && { apply: describeApplication(extra.application) }),
}));

const PROGRESS = {
  "trackr:2": { status: "applied", note: "", nextStep: null, updatedAt: day(-3) },
  "trackr:3": { status: "online_test", note: "HireVue next", nextStep: day(1), updatedAt: day(-1) },
  "trackr:4": { status: "interview", note: "", nextStep: day(6), updatedAt: day(-1) },
  "trackr:9": { status: "applied", note: "", nextStep: null, updatedAt: day(-5) },
};

const STATUSES = ["not_started", "applied", "online_test", "interview", "offer", "rejected", "not_interested"];
const ME = { me: { name: "Sam", emailsOn: true, frequency: "daily", types: ["spring", "insight", "work", "events"], owner: false }, statuses: STATUSES, firstUpload: day(-30), listings: LISTINGS, progress: PROGRESS };

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const send = (status, type, body) => {
    res.writeHead(status, { "Content-Type": type });
    res.end(body);
  };
  if (path === "/api/me") return send(200, "application/json", JSON.stringify(ME));
  if (path === "/api/demo") return send(200, "application/json", JSON.stringify({ statuses: STATUSES, firstUpload: ME.firstUpload, listings: LISTINGS }));
  if (path.startsWith("/api/")) return send(200, "application/json", "{}");
  try {
    const file = join(ROOT, path === "/" ? "index.html" : path);
    send(200, TYPES[extname(file)] ?? "application/octet-stream", await readFile(file));
  } catch {
    send(404, "text/plain", "");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

await mkdir(OUT, { recursive: true });
const browser = await playwright.chromium.launch({ args: ["--lang=en-GB"], executablePath: process.env.CHROMIUM_PATH });
try {
  for (const scheme of ["light", "dark"]) {
    for (const [name, width, height] of [["desktop", 1040, 768], ["phone", 390, 780]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: "reduce", locale: "en-GB", timezoneId: "Europe/London" });
      // Morning, whenever this runs: the tracker as it looks after the 6am
      // email ("Good morning, Sam."), not "Good evening" from a late run.
      await page.clock.setFixedTime(MORNING);
      // "My applications": the applications grouped by stage.
      await page.addInitScript(() => {
        localStorage.clear();
        localStorage.setItem("tracker-view", JSON.stringify({ tab: "mine", type: "all", status: "todo", sort: "open", v: 2 }));
      });
      await page.goto(`${base}/#t=${TOKEN}`, { waitUntil: "networkidle" });
      await page.waitForSelector("#pipeline .card");
      // These stay up all year: no snow on them, whenever this runs.
      await page.evaluate(() => document.documentElement.classList.remove("is-winter"));
      await page.evaluate(() => document.fonts.ready);
      // Headless Chromium shows date fields in US order whatever the locale;
      // show them as UK students see them on their own devices.
      await page.evaluate(() => {
        for (const input of document.querySelectorAll('input[type="date"]')) {
          const [y, m, d] = input.value.split("-");
          if (!d) {
            Object.assign(input.style, { width: `${input.offsetWidth}px`, boxSizing: "border-box", maxWidth: "100%" });
            input.type = "text";
            input.placeholder = "dd/mm/yyyy";
            continue;
          }
          Object.assign(input.style, { width: `${input.offsetWidth}px`, boxSizing: "border-box", maxWidth: "100%" });
          input.type = "text";
          input.value = `${d}/${m}/${y}`;
        }
      });
      // Show the whole board on desktop. On phones end at a card’s edge, or a
      // row of "This week" (the top of the tracker fills a phone's first screen).
      const clip = await page.evaluate((desktop) => {
        if (desktop) return { x: 0, y: 0, width: innerWidth, height: Math.ceil(document.querySelector("#pipeline").getBoundingClientRect().bottom + 12) };
        const bottoms = [...document.querySelectorAll("#pipeline .card, .this-week li")].map((c) => c.getBoundingClientRect().bottom).filter((b) => b <= innerHeight - 8);
        return { x: 0, y: 0, width: innerWidth, height: Math.round(Math.max(...bottoms, innerHeight * 0.6) + 16) };
      }, name === "desktop");
      await save(page, `app-${name}-${scheme}`, await page.screenshot({ fullPage: name === "desktop", clip }));
      await page.close();
    }
  }

  // The morning email, as it arrives, down to the first new spring week and what
  // it asks for (its height and description are in HowItWorks.jsx).
  const sections = [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: LISTINGS.slice(0, 3) }];
  const email = renderEmail({
    sections,
    outstanding: LISTINGS.slice(3, 6),
    trackerUrl: `https://ahmadstrackr.me/#t=${TOKEN}`,
    trackerKind: "site",
    brandImage: `${base}/brand.png`,
    // Not today's one-off note, if there is one: the shot stays up for months.
    notes: [],
    applications: {
      counts: { applied: 2, online_test: 1, interview: 1 },
      reminders: [{ ...LISTINGS[2], status: "online_test", nextStep: day(1), days: 1 }],
    },
  });
  const page = await browser.newPage({ viewport: { width: 640, height: 1130 }, deviceScaleFactor: 2 });
  await page.route(`${base}/email`, (route) => route.fulfill({ contentType: "text/html", body: email.html.replace("/sky/winter/", "/sky/") }));
  await page.goto(`${base}/email`, { waitUntil: "networkidle" });
  await save(page, "email", await page.screenshot());
} finally {
  await browser.close();
  server.close();
}

/** Keeps a screenshot as WebP: a fifth of the PNG's size with the City in it. */
async function save(page, name, png) {
  const data = await page.evaluate(async (src) => {
    const img = Object.assign(new Image(), { src });
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    canvas.getContext("2d").drawImage(img, 0, 0);
    return canvas.toDataURL("image/webp", 0.9);
  }, `data:image/png;base64,${png.toString("base64")}`);
  await writeFile(join(OUT, `${name}.webp`), Buffer.from(data.split(",")[1], "base64"));
  console.log(`shots/${name}.webp`);
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const path = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright";
    return createRequire(import.meta.url)(path);
  }
}
