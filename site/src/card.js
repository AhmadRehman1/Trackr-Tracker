// A firm's link preview (/card/<slug>.png): what WhatsApp, iMessage and
// LinkedIn show when its page is shared. It's the firm's own tower as it is
// today, a floor for each programme, lit if it's open and red in its last
// week, with its name and what's open.
//
// Drawn by the Worker with no library, so it has to be cheap: a 256-colour
// picture, one byte a pixel, over a night made beforehand
// (scripts/firm-card.mjs), in flat rectangles, then compressed lightly: the
// usual level takes three times as long to save 9 KB, and the free plan
// allows about 10 ms of processor time. Then it's kept at the edge.

import { deflateSync } from "node:zlib";

export const W = 800;
export const H = 420;
/** The letters' sizes and weights: the name, a long name, and the line under it. */
export const SIZES = [[62, 600], [42, 600], [25, 500]];
export const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ..."’‘“”–·éèêëáàäãåçñóòöôúùüíîïøæßÉÖÜŁłń£"].join("");

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const NIGHT = hex("#061a21");
const ramp = (to) => Array.from({ length: 16 }, (_, i) => NIGHT.map((v, k) => Math.round(v + ((hex(to)[k] - v) * i) / 15)));
// The card's own colours, at the front of the palette.
const FLAT = {
  front: "#143542", side: "#0a222b", cap: "#24505f", edge: "#e2a266", mast: "#2d4c57", beacon: "#ff4a38",
  open: "#ffc061", openLow: "#d99a48", openSide: "#a8793b", hot: "#f0553b", hotLow: "#c33f2b", hotSide: "#8d3325", dim: "#2b5360", dimLow: "#1f414d", dimSide: "#17323c",
  openWet: "#6d5833", hotWet: "#672f27", dimWet: "#11303a", wet: "#0a222b",
};
export const COLOURS = [...ramp("#eaf2f2"), ...ramp("#a9bdc2"), ...ramp("#ffc061"), ...Object.values(FLAT).map(hex)];
const [WHITE, MUTED] = [0, 16];
const C = Object.fromEntries(Object.keys(FLAT).map((k, i) => [k, 48 + i]));
const LIGHTS = [["dim", "dimLow", "dimSide", "dimWet"], ["open", "openLow", "openSide", "openWet"], ["hot", "hotLow", "hotSide", "hotWet"]].map((s) => s.map((k) => C[k]));

/** The two files of scripts/firm-card.mjs, ready to use. */
export function cardKit(base, type) {
  const size = new DataView(type).getUint32(0, true);
  return { palette: new Uint8Array(base, 0, 768), night: new Uint8Array(base, 768), glyphs: JSON.parse(new TextDecoder().decode(new Uint8Array(type, 4, size))), cover: new Uint8Array(type, 4 + size) };
}

const TIGHT = [-1.9, -1.1, -0.2]; // letter spacing, by size
const LOWER = [66, 46, 34]; // line height, by size
const known = (text) => [...String(text).normalize("NFC")].map((c) => (CHARS.includes(c) ? c : (c.normalize("NFD")[0] ?? ""))).filter((c) => CHARS.includes(c)).join("");

function widthOf(kit, text, size) {
  let w = 0;
  for (const c of text) w += kit.glyphs[size][c][5] + TIGHT[size];
  return w;
}
function write(px, kit, text, x, y, size, colour) {
  for (const c of text) {
    const [at, w, h, left, top, wide] = kit.glyphs[size][c];
    const [gx, gy] = [Math.round(x + left), y + top];
    for (let r = 0; r < h; r++) {
      for (let k = 0; k < w; k++) {
        const i = at + r * w + k;
        const v = (kit.cover[i >> 1] >> ((i & 1) * 4)) & 15;
        if (v > 1 && gx + k < W) px[(gy + r) * W + gx + k] = colour + v;
      }
    }
    x += wide + TIGHT[size];
  }
}
/** Text broken into lines no wider than `room`, or null if it needs more than `most`. */
function lines(kit, text, size, room, most) {
  const out = [""];
  for (const word of text.split(" ")) {
    const longer = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (widthOf(kit, longer, size) <= room) out[out.length - 1] = longer;
    else if (widthOf(kit, word, size) > room) return null;
    else out.push(word);
  }
  return out.length <= most ? out : null;
}
/** The text cut short with "..." to fit one line. */
function fit(kit, text, size, room) {
  if (widthOf(kit, text, size) <= room) return text;
  let cut = text;
  while (cut && widthOf(kit, `${cut.trimEnd()}...`, size) > room) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

const SHORE = 340; // where the river starts, in the night picture
function tower(px, blocks, seed) {
  const n = blocks.reduce((sum, b) => sum + b.length, 0);
  let s = 7;
  for (const c of seed) s = (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0;
  const lamp = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216;
  const fill = (x, y, w, h, c) => {
    for (let r = Math.max(0, y); r < Math.min(H, y + h); r++) px.fill(c, r * W + x, r * W + Math.min(W, x + w));
  };
  const floor = Math.max(5, Math.floor(Math.min(46, 268 / Math.max(n, 1))));
  const wide = Math.round(Math.max(64, 168 * Math.max(n, 1) ** -0.24));
  const deep = Math.round(wide * 0.4);
  const middle = 628;
  let y = SHORE;
  // From the ground up, a step in for each kind of programme; the list's order is from the top down.
  [...blocks].reverse().forEach((floors, step) => {
    const w = Math.round(wide * ([1, 0.84, 0.7, 0.58, 0.48][step] ?? 0.4));
    const d = Math.round(deep * ([1, 0.84, 0.7, 0.58, 0.48][step] ?? 0.4));
    const x = middle - Math.round((w + d) / 2);
    const cols = Math.max(3, Math.round(w / 12));
    const side = Math.max(2, Math.round(d / 12));
    [...floors].reverse().forEach((state) => {
      y -= floor;
      fill(x, y, d, floor, C.side);
      fill(x + d, y, w, floor, C.front);
      const [bright, low, dark, wet] = LIGHTS[state];
      const [pad, tall] = [Math.max(1, Math.round(floor * 0.18)), floor - Math.max(2, Math.round(floor * 0.36))];
      const pane = (left, span, count, flat) => {
        for (let k = 0; k < count; k++) {
          const from = left + 2 + Math.round((k * (span - 3)) / count);
          const to = left + 2 + Math.round(((k + 1) * (span - 3)) / count) - 2;
          const r = lamp();
          const c = state === 0 ? (r > 0.93 ? low : dark) : flat ? (r > 0.12 ? dark : LIGHTS[0][2]) : r > 0.3 ? bright : r > 0.08 ? low : LIGHTS[0][1];
          fill(from, y + pad, to - from, tall, state === 0 && !flat ? (r > 0.9 ? LIGHTS[0][0] : LIGHTS[0][1]) : c);
          // Its light on the water, shorter and broken up.
          const down = SHORE + Math.round((SHORE - y - floor) * 0.34) + 3;
          if (state && !flat && down < H - 6 && r > 0.25) fill(from, down, to - from, Math.max(1, Math.round(tall * 0.3)), wet);
        }
      };
      pane(x, d, side, true);
      pane(x + d, w, cols, false);
    });
    // Its roof, and the corner that catches the dawn.
    fill(x, y - 3, w + d, 3, C.cap);
    for (let r = y; r < y + floors.length * floor; r++) px[r * W + x + d] = C.edge;
    y -= 3;
  });
  if (n > 5) {
    fill(middle + 8, y - 30, 2, 30, C.mast);
    fill(middle + 7, y - 33, 4, 4, C.beacon);
  }
  if (!n) {
    // Nothing listed: the plot, marked out.
    for (let k = 0; k < 170; k++) if (k % 12 < 7) px[(SHORE - 60) * W + 545 + k] = px[(SHORE - 4) * W + 545 + k] = MUTED + 11;
    for (let k = 0; k < 56; k++) if (k % 12 < 7) px[(SHORE - 4 - k) * W + 545] = px[(SHORE - 4 - k) * W + 714] = MUTED + 11;
  }
}

/**
 * The picture's pixels. `blocks` are the firm's programmes by kind, in its
 * page's order, each floor 0 (not open), 1 (open) or 2 (closes within a week).
 */
export function drawCard(kit, { name, line, blocks, seed = name }) {
  const px = kit.night.slice();
  tower(px, blocks, seed);
  const room = 440;
  const said = known(name);
  const big = lines(kit, said, 0, room, 3);
  const size = big ? 0 : 1;
  const set = big ?? lines(kit, said, 1, room, 4) ?? [fit(kit, said, 1, room)];
  let y = 200 - Math.round(((set.length - 1) * LOWER[size]) / 2);
  for (const l of set) {
    write(px, kit, l, 40 - (size ? 1 : 3), y, size, WHITE);
    y += LOWER[size];
  }
  write(px, kit, fit(kit, known(line), 2, room), 40, y - LOWER[size] + 46, 2, MUTED);
  return px;
}

const DAYS = { left: 40, right: 760, top: 176 }; // where the days' towers stand, clear of the words above
const PAPER = 250; // the site's name is on the water to the left of this
/**
 * What's closing (/closing), as a picture: a tower for each day, a floor for
 * each programme that closes on it, red within a week. `days` are { n, hot,
 * label? } in order; `name` and `line` go above. For what opens next
 * (/opening) they're weeks, with `light: 0`: dark, as nothing's open yet.
 */
export function drawDays(kit, { name, line, days }) {
  const px = kit.night.slice();
  const fill = (x, y, w, h, c) => {
    for (let r = Math.max(0, y); r < Math.min(H, y + h); r++) px.fill(c, r * W + x, r * W + Math.min(W, x + w));
  };
  const most = Math.max(1, ...days.map((d) => d.n));
  const wide = (DAYS.right - DAYS.left) / Math.max(1, days.length);
  // A floor is a whole number of pixels with a gap over it; on a day with more than fit, some floors share a row.
  const floor = Math.max(2, Math.min(12, Math.floor((SHORE - DAYS.top) / most)));
  const fits = Math.floor((SHORE - DAYS.top) / floor);
  fill(DAYS.left, SHORE, DAYS.right - DAYS.left, 1, C.cap);
  days.forEach((d, i) => {
    const x = DAYS.left + Math.round(i * wide);
    const w = Math.max(2, DAYS.left + Math.round((i + 1) * wide) - x - 3);
    const rows = most > fits ? Math.max(d.n ? 1 : 0, Math.round((d.n * fits) / most)) : d.n;
    const [bright, , , wet] = LIGHTS[d.light ?? (d.hot ? 2 : 1)];
    for (let k = 0; k < rows; k++) {
      fill(x, SHORE - (k + 1) * floor, w, floor - 1, bright);
      if (k < 4 && k * 3 < rows) fill(x, SHORE + 3 + k * 3, w, 1, wet); // its light on the water, clear of the words there
    }
    if (d.label && x >= PAPER && x + widthOf(kit, d.label, 2) <= DAYS.right) write(px, kit, d.label, x, SHORE + 42, 2, MUTED);
  });
  const said = known(name);
  const room = DAYS.right - DAYS.left;
  const size = widthOf(kit, said, 0) <= room ? 0 : 1;
  write(px, kit, fit(kit, said, size, room), 40 - (size ? 1 : 3), 88, size, WHITE);
  write(px, kit, fit(kit, known(line), 2, room), 40, 132, 2, MUTED);
  return px;
}

let table = null;
function crc(...parts) {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = table[(c ^ p[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** The pixels as a PNG file. */
export function png(px, palette) {
  const rows = new Uint8Array((W + 1) * H); // each row starts with its filter: none
  for (let y = 0; y < H; y++) rows.set(px.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  const data = deflateSync(rows, { level: 3 });
  const head = new Uint8Array(13);
  const v = new DataView(head.buffer);
  v.setUint32(0, W);
  v.setUint32(4, H);
  head.set([8, 3, 0, 0, 0], 8); // 8 bits, a palette
  const chunk = (type, body) => {
    const name = new TextEncoder().encode(type);
    const out = new Uint8Array(12 + body.length);
    const d = new DataView(out.buffer);
    d.setUint32(0, body.length);
    out.set(name, 4);
    out.set(body, 8);
    d.setUint32(8 + body.length, crc(name, body));
    return out;
  };
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk("IHDR", head), chunk("PLTE", palette), chunk("IDAT", data), chunk("IEND", new Uint8Array(0))];
  const file = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (file.set(p, at), at + p.length), 0);
  return file;
}
