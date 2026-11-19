// Draws site/public/halftone.svg: the brand mark (the italic T, struck
// through) printed as a halftone, for the closing ink band on every page.
// Each dot's size follows how much of the mark is under it, with a soft
// edge, the way a newspaper prints a photo. The band uses it as a mask in
// its own colour (styles.css, "Halftone"), so it works in light and dark.
//
//   node scripts/halftone.mjs
//
// test/pages.test.js fails if the file is out of date with this script.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const W = 720;
const H = 560;
const STEP = 14; // distance between dot centres
const MAX_R = STEP * 0.5; // full ink: dots just touch, never merge
const HALO = 42; // how far the soft edge reaches past the mark

// The mark as thick line segments: [x1, y1, x2, y2, half-width].
const SLANT = 0.22; // italic lean
const MARK = [
  [170, 130, 620, 130, 30], // the T's bar
  [420, 130, 420 - SLANT * 390, 520, 34], // its stem, leaning
  [70, 410, 700, 250, 11], // the line striking it through
];

function distToSegment(px, py, [x1, y1, x2, y2, hw]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) - hw;
}

const smooth = (x) => x * x * (3 - 2 * x);

export function renderHalftone() {
  const dots = [];
  for (let row = 0, y = STEP / 2; y < H; row++, y += STEP * 0.866) {
    // Every other row shifted by half a step: the classic 60° screen.
    for (let x = (row % 2 ? STEP : STEP / 2); x < W; x += STEP) {
      const d = Math.min(...MARK.map((s) => distToSegment(x, y, s)));
      // Lit from the top left, like a photographed object: lighter there, deeper bottom right.
      const shade = 0.45 + 0.55 * smooth(Math.min(1, (x / W) * 0.6 + (y / H) * 0.6));
      const ink = d <= 0 ? shade : d >= HALO ? 0 : smooth(1 - d / HALO) * shade * 0.6;
      // Area follows ink, so the radius follows its square root.
      const r = MAX_R * Math.sqrt(ink);
      if (r >= 0.7) dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g fill="#000">${dots.join("")}</g></svg>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("../site/public/halftone.svg", import.meta.url), renderHalftone());
  console.log("Wrote site/public/halftone.svg");
}
