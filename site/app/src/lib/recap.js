// "Your season", as a picture to share (components/Recap.jsx): the counts and
// a skyline of your own, a tower for each application. The higher it is, the
// further that one got. No firm is named, in the picture or its file.

const NIGHT = "#05161c";
const LIT = "#ffc061";
const HOW_TALL = { applied: 3, online_test: 7, interview: 11, offer: 17, rejected: 3 };
export const SIZE = [1080, 1350];

/** { applied, moved, interviews, offers }: how many got at least that far ("moved": past applying, whether or not there was a test). Rejected ones only count as applied for: how far they got isn't kept. */
export function seasonCounts(progress) {
  const at = Object.values(progress ?? {}).map((p) => p.status);
  const n = (...s) => at.filter((x) => s.includes(x)).length;
  return { applied: n("applied", "online_test", "interview", "offer", "rejected"), moved: n("online_test", "interview", "offer"), interviews: n("interview", "offer"), offers: n("offer") };
}

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** The lines of the picture: only what there is any of. */
export function seasonLines(c) {
  return [many(c.applied, "application"), c.moved && `${c.moved} moved on`, c.interviews && many(c.interviews, "interview"), c.offers && many(c.offers, "offer")].filter(Boolean);
}

/** A small seeded random number generator, so the picture is the same each time for the same season. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where each tower stands: the tallest near the middle, back row first. [{ x, w, floors, lit, back }] */
export function skylineOf(progress, width = SIZE[0]) {
  const all = Object.values(progress ?? {}).map((p) => p.status).filter((s) => HOW_TALL[s]);
  const r = random(all.length * 97 + 7);
  // Offers first, then roughly by height: exactly by height is a pyramid, not a city.
  const shown = [...all].sort((a, b) => HOW_TALL[b] - HOW_TALL[a]).slice(0, 60).map((s) => [s, HOW_TALL[s] + r() * 7]).sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const w = Math.max(16, Math.min(74, (width * 0.92) / Math.max(8, shown.length * 0.62)));
  const middle = width * 0.5;
  return shown
    .map((s, i) => {
      const side = i % 2 ? 1 : -1;
      const step = Math.ceil(i / 2) * w * 0.62;
      return { x: middle + side * step + (r() - 0.5) * w * 0.2 - w / 2, w: w * (0.8 + r() * 0.35), floors: HOW_TALL[s] + Math.floor(r() * 2), lit: s !== "rejected", offer: s === "offer", back: r() < 0.4, seed: Math.floor(r() * 1e9) };
    })
    .sort((a, b) => b.back - a.back);
}

/** Draws the picture on a canvas of SIZE. */
export function drawSeason(ctx, { progress, title }) {
  const [W, H] = SIZE;
  const shore = 1090;
  const sky = ctx.createLinearGradient(0, 0, 0, shore);
  for (const [at, c] of [[0, NIGHT], [0.45, "#0a2630"], [0.72, "#3a4a47"], [0.9, "#b0713f"], [1, "#e79a58"]]) sky.addColorStop(at, c);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, shore);

  const towers = skylineOf(progress);
  const tall = Math.max(...towers.map((t) => t.floors), 10);
  const floor = Math.min(34, 500 / tall);
  const draw = (up) => {
    for (const t of towers) {
      const h = t.floors * floor + 10;
      ctx.fillStyle = t.back ? "#17303a" : "#0a1d25";
      ctx.fillRect(t.x, up ? shore - h : shore, t.w, h);
      const r = random(t.seed);
      const cols = Math.max(2, Math.floor(t.w / 13));
      const cw = (t.w - 8) / cols;
      for (let k = 0; k < t.floors; k++)
        for (let c = 0; c < cols; c++) {
          const on = t.lit ? r() > (t.offer ? 0.04 : 0.16) : r() > 0.94;
          ctx.globalAlpha = on ? (t.back ? 0.6 : 0.75 + r() * 0.25) : 0.14;
          ctx.fillStyle = on ? (t.offer ? "#ffe0a6" : LIT) : "#6d8a92";
          const y = k * floor + 8;
          ctx.fillRect(t.x + 4 + c * cw + 1.5, up ? shore - y - floor + 5 : shore + y, cw - 3, floor - 9);
        }
      ctx.globalAlpha = 1;
    }
  };
  draw(true);
  // The river: the same upside down, sunk into the dark.
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, shore, W, H - shore);
  draw(false);
  const water = ctx.createLinearGradient(0, shore, 0, H);
  water.addColorStop(0, "rgb(5 22 28 / 0.62)");
  water.addColorStop(0.55, NIGHT);
  ctx.fillStyle = water;
  ctx.fillRect(0, shore, W, H - shore);

  const type = (size, weight = 600) => `${weight} ${size}px "Mona Sans", system-ui, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#a3b9bf";
  ctx.font = type(34, 500);
  ctx.fillText(title, 72, 118);
  const lines = seasonLines(seasonCounts(progress));
  ctx.letterSpacing = "-3px";
  lines.forEach((line, i) => {
    ctx.font = type(i ? 76 : 116);
    ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? LIT : "#eaf2f2";
    ctx.fillText(line, 68, i ? 246 + i * 88 : 238);
  });
  ctx.letterSpacing = "0px";
  // The mark and the address.
  ctx.fillStyle = "#eaf2f2";
  ctx.fillRect(72, 1246, 40, 9);
  for (const [y, c] of [[1259, "#eaf2f2"], [1268, LIT], [1277, "#eaf2f2"]]) {
    ctx.fillStyle = c;
    ctx.fillRect(85, y, 14, 6);
  }
  ctx.fillStyle = "#eaf2f2";
  ctx.font = type(32);
  ctx.fillText("ahmadstrackr.me", 132, 1277);
}
