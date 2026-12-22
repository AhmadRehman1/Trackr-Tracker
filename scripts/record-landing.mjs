// Records the signed-out front page (hero, then the scroll-driven "How it
// works" flight) as sharp MP4s for social posts: a phone (390x844) and a
// desktop (1440x900) version, both at 2x pixel density.
//
//   node scripts/record-landing.mjs            # both
//   node scripts/record-landing.mjs mobile     # just one
//   URL=http://localhost:5173 node scripts/record-landing.mjs
//
// Writes recordings/trackr-landing-{mobile,desktop}.mp4. Needs Playwright with
// Chromium and ffmpeg on the PATH.
//
// How: a fresh browser context (no cookies or storage, so you're signed out),
// reduced motion off. Rather than Playwright's recordVideo (soft, low
// bitrate), it scrolls in small steps and takes a screenshot per frame at
// 30fps, piped straight into ffmpeg. Screenshots take longer than 1/30s, so
// time is virtual: the page's clock (timers, requestAnimationFrame) is paused
// and moved on exactly one frame per screenshot, and any time-based CSS or
// Web Animation is stepped the same way, so nothing plays sped up. The
// scroll-driven parts follow the scroll position, so they're exact anyway.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

const URL_ = process.env.URL ?? "https://ahmadstrackr.me/";
const OUT = new URL("../recordings/", import.meta.url).pathname;
const FPS = Number(process.env.FPS ?? 30);
const HOLD_START = 1.5; // seconds on the hero before scrolling
const HOLD_END = 1.5; // seconds on the final frame
const SCROLL_SECONDS = Number(process.env.SECONDS ?? 20); // the scroll itself
const EASE_SECONDS = 0.8; // speeding up at the start, slowing at the end
// Time per pixel above the flight, relative to the flight itself: the run-up
// moves along faster, the flight plays slowly and evenly.
const APPROACH_WEIGHT = 0.4;

const SCALE = Number(process.env.SCALE ?? 2);

const VERSIONS = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SCALE },
};

const { chromium } = await loadPlaywright();
const which = process.argv.slice(2).filter((a) => a in VERSIONS);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--hide-scrollbars"] });
try {
  for (const name of which.length ? which : Object.keys(VERSIONS)) await record(name, VERSIONS[name]);
} finally {
  await browser.close();
}

async function record(name, device) {
  const file = `${OUT}trackr-landing-${name}.mp4`;
  console.log(`\n${name}: ${device.viewport.width}x${device.viewport.height} @${device.deviceScaleFactor}x`);
  const context = await browser.newContext({ ...device, reducedMotion: "no-preference", colorScheme: "light", serviceWorkers: "block" });
  const page = await context.newPage();
  await page.clock.install();
  // Without a graphics chip the City shows one still per part (skyline.js):
  // right for a visitor's slow laptop, but time is virtual here, so it can fly.
  await page.route("**/skyline.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(/still = true;/, ";").replace("slow > 40", "false") });
  });
  await page.goto(URL_, { waitUntil: "networkidle" });
  await page.waitForSelector("#landing .flight");
  // The listings (firm names, closing dates) have arrived, not skeletons.
  await page.waitForSelector("#firm-list li a", { timeout: 20_000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    // The product shot is well down the page and only loads near it: ask for it now.
    for (const img of document.images) img.loading = "eager";
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  });
  // Let the hero's entrance (words rising, numbers counting) finish first.
  await page.waitForTimeout(2500);
  await page.waitForFunction(
    () => !document.getAnimations().some((a) => a.timeline === document.timeline && a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)),
    null,
    { timeout: 10_000 },
  ).catch(() => console.log("  (some animations still running; carrying on)"));

  // The flight: from the foot of the hero to the page after it.
  const m = await page.evaluate(() => {
    const box = document.querySelector(".flight").getBoundingClientRect();
    const start = box.top + scrollY - innerHeight * 0.5;
    const span = box.height + innerHeight * 0.4;
    return { start, end: start + span, max: document.documentElement.scrollHeight - innerHeight };
  });
  const end = Math.round(Math.min(m.end, m.max));
  console.log(`  flight starts at ${Math.round(m.start)}px, finishes at ${end}px`);
  const positions = scrollPlan(m.start, end);

  // From here on, time moves only when a frame is taken.
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  await page.evaluate(() => {
    // Time-based CSS and Web Animations: paused and stepped by hand. The
    // flight's own (paused, set by script) and scroll-driven ones are left alone.
    window.__step = (ms) => {
      for (const a of document.getAnimations()) {
        if (a.timeline !== document.timeline) continue;
        if (a.playState === "running") {
          a.pause();
          a.__stepped = true;
        }
        if (a.__stepped && a.playState === "paused") a.currentTime = (a.currentTime ?? 0) + ms;
      }
    };
  });

  const frames = [
    ...Array(Math.round(HOLD_START * FPS)).fill(0),
    ...positions,
    ...Array(Math.round(HOLD_END * FPS)).fill(end),
  ];
  const ffmpeg = spawn("ffmpeg", [
    "-y", "-loglevel", "error",
    "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(FPS), "-crf", "20", "-preset", "veryfast",
    "-movflags", "+faststart", "-an", file,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((resolve, reject) => ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));

  const frameMs = 1000 / FPS;
  for (const [i, y] of frames.entries()) {
    await page.evaluate((top) => {
      window.scrollTo({ top, behavior: "instant" });
      // The flight listens for scroll; tell it now rather than on the next real frame.
      window.dispatchEvent(new Event("scroll"));
    }, y);
    await page.clock.runFor(frameMs);
    await page.evaluate((ms) => window.__step(ms), frameMs);
    const png = await page.screenshot({ type: "png" });
    if (!ffmpeg.stdin.write(png)) await new Promise((r) => ffmpeg.stdin.once("drain", r));
    if (i % 60 === 0) process.stdout.write(`  frame ${i}/${frames.length}\r`);
  }
  ffmpeg.stdin.end();
  await done;
  await context.close();
  console.log(`  ${frames.length} frames (${(frames.length / FPS).toFixed(1)}s) -> ${file}`);
}

/**
 * Scroll position for each frame, top to `end`: the run-up above the flight
 * goes faster, the flight at an even speed, with a gentle start and stop.
 */
function scrollPlan(flightStart, end) {
  // Time to cross each pixel, blending into the flight's speed over 300px.
  const blend = 300;
  const weight = (y) => {
    const t = Math.min(1, Math.max(0, (y - (flightStart - blend)) / blend));
    return APPROACH_WEIGHT + (1 - APPROACH_WEIGHT) * t * t * (3 - 2 * t);
  };
  const cum = [0];
  for (let y = 0; y < end; y++) cum.push(cum[y] + weight(y + 0.5));
  const total = cum[end];

  // Progress through that time, with eased ends (the speed ramps up and down).
  const n = Math.round(SCROLL_SECONDS * FPS);
  const a = Math.min(0.45, EASE_SECONDS / SCROLL_SECONDS);
  const speed = (u) => Math.min(1, u / a, (1 - u) / a);
  const steps = 2000;
  const area = [0];
  for (let k = 0; k < steps; k++) area.push(area[k] + speed((k + 0.5) / steps) / steps);
  const eased = (u) => {
    const x = u * steps;
    const k = Math.min(steps - 1, Math.floor(x));
    return (area[k] + (area[k + 1] - area[k]) * (x - k)) / area[steps];
  };

  const out = [];
  let y = 0;
  for (let f = 1; f <= n; f++) {
    const want = eased(f / n) * total;
    while (y < end && cum[y + 1] < want) y++;
    const frac = y < end ? (want - cum[y]) / (cum[y + 1] - cum[y]) : 0;
    out.push(Math.min(end, y + frac));
  }
  return out;
}

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const path = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright";
    return createRequire(import.meta.url)(path);
  }
}
