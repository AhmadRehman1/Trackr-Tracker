// A firm's own tower, for its page (/firms/<slug>, drawn by firms.js): a floor
// for each of its programmes, in the order the page lists them, so the tower
// is the list stood on end. Each kind of programme is a block of the building,
// stepped in from the one below. Lit means taking applications, red closes
// within a week, dark isn't open (yet): the same three lights as the City
// (site/public/skyline.js), and the same glass and dawn, closer up.
//
// It's an SVG written by the Worker, worked out in three dimensions and then
// put on the page flat: no script, and nothing the CSP minds (colours are
// classes in styles.css; an SVG's sizes are attributes, not styles).

export const BOX = { w: 500, h: 480, river: 72 };
const EYE = 114; // how high the viewer stands: the horizon in sky/quay.webp, which it's drawn over
const FAR = 900;
const TURN = (27 * Math.PI) / 180;
const [COS, SIN] = [Math.cos(TURN), Math.sin(TURN)];
const NEAR = 14; // the tower's near corner, back from the water
const PLINTH = 9;

/** How tall a floor is: a firm with few programmes is seen from closer to, one with many from further away. */
export const floorHeight = (n, blocks = 1) => Math.min(66 * n ** -0.48, (335 - 5 * blocks) / n);
const frontage = (n) => 190 * n ** -0.22;

const r1 = (n) => Math.round(n * 10) / 10;

/** Same tower every time: its own lamps on and off, from the firm's name. */
function lamps(seed) {
  let s = 7;
  for (const c of seed) s = (Math.imul(s, 31) + c.charCodeAt(0)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws the tower.
 * - blocks: the firm's programmes by kind, in the page's order: [[floor, ...], ...],
 *   each floor { id: its row's id on the page, state: 0 | 1 | 2, name }
 * - at: the floor the drawing's label points to
 * Returns { svg, at: how far down the drawing that floor is, in percent }.
 */
export function towerSvg(blocks, { seed = "", at = 0 } = {}) {
  const n = blocks.reduce((sum, b) => sum + b.length, 0);
  const rand = lamps(seed);
  const h = floorHeight(n, blocks.length);
  const W = frontage(n);
  const base = BOX.h - BOX.river;
  const middle = 372;

  // A box of the building, `s` its size against the ground floor's: its walls' points on the page.
  const box = (s) => {
    const [w, d] = [W * s, W * 0.72 * s];
    const [cx, cz] = [(-W * COS + W * 0.72 * SIN) / 2, NEAR + (W * SIN + W * 0.72 * COS) / 2]; // the middle of the plan
    const corner = [cx + (w * COS - d * SIN) / 2, cz - (w * SIN + d * COS) / 2];
    const put = (x, z, y) => {
      const k = FAR / (FAR + z);
      return [middle + (x - cx) * k, base - EYE + (EYE - y) * k];
    };
    return {
      w, d,
      front: (u, y) => put(corner[0] - (1 - u) * w * COS, corner[1] + (1 - u) * w * SIN, y),
      side: (u, y) => put(corner[0] + u * d * SIN, corner[1] + u * d * COS, y),
      back: (y) => put(corner[0] - w * COS + d * SIN, corner[1] + w * SIN + d * COS, y),
    };
  };
  const shape = (...points) => {
    let [x, y] = points[0].map(r1);
    let d = `M${x} ${y}`;
    for (const p of points.slice(1)) {
      const [nx, ny] = p.map(r1);
      d += `l${r1(nx - x)} ${r1(ny - y)}`;
      [x, y] = [nx, ny];
    }
    return `${d}z`;
  };
  // Upright edges stay upright here, so a wall or a window is two of them: where each is, and how its heights shrink with distance.
  const upright = (face, u) => {
    const [x, y] = face(u, 0);
    return [r1(x), y, y - face(u, 1)[1]];
  };
  const pane = ([x0, foot0, k0], [x1, foot1, k1], y0, y1) => `M${x0} ${r1(foot0 - y0 * k0)}V${r1(foot0 - y1 * k0)}L${x1} ${r1(foot1 - y1 * k1)}V${r1(foot1 - y0 * k1)}z`;
  const wall = (face, y0, y1) => pane(upright(face, 0), upright(face, 1), y0, y1);
  const roof = (b, y) => (y < EYE ? `<path class="tw-roof" d="${shape(b.front(0, y), b.front(1, y), b.side(1, y), b.back(y))}"/>` : "");
  const plain = (b, y0, y1) => `<path class="tw-front" d="${wall(b.front, y0, y1)}"/><path class="tw-side" d="${wall(b.side, y0, y1)}"/>${roof(b, y1)}`;

  // Snow lying on a roof at `y`: `deep` thick, hanging a little and unevenly over the edge (`hang` at most, so
  // it stops short of the windows). Always written, shown only in winter (styles.css: .is-winter).
  const flake = lamps(`${seed} snow`);
  const snow = (b, y, deep, hang) =>
    [["tw-snow", b.front, b.w], ["tw-snow is-east", b.side, b.d]]
      .map(([name, face, length]) => {
        const n = Math.max(3, Math.round(length / 9));
        const edge = Array.from({ length: n + 1 }, (_, i) => face(1 - i / n, y - hang * (0.15 + 0.85 * flake())));
        return `<path class="${name}" d="${shape(face(0, y + deep * 0.8), face(0.04, y + deep), face(0.96, y + deep), face(1, y + deep * 0.8), ...edge)}"/>`;
      })
      .join("");

  // Tall windows have a pane above the bar: one floor still reads as one.
  const panes = h > 22 ? [[0.14, 0.62], [0.665, 0.85]] : [[0.18, 0.83]];
  const glow = [];
  let label = 50;
  let leader = "";

  /** A block's windows along both its walls: [where each one's edges are, is it on the side]. */
  const windows = (b) =>
    [[b.front, b.w, false], [b.side, b.d, true]].flatMap(([face, length, side]) => {
      const cols = Math.max(3, Math.round(length / Math.min(15, Math.max(6.2, h * 0.52))));
      const bay = (c) => 0.03 + (0.94 * c) / cols; // a pier at each corner
      return Array.from({ length: cols }, (_, c) => [upright(face, bay(c + 0.13)), upright(face, bay(c + 0.87)), side]);
    });

  /** One floor: its walls, and its windows by how bright each lamp is. */
  const floor = (b, bays, f, y, index) => {
    const bright = { a: "", b: "", c: "", o: "" };
    for (const [left, right, side] of bays) {
      const lamp = rand();
      const level = f.state === 0 ? (lamp > 0.9 ? 1 : 3) : lamp < 0.08 ? 3 : lamp < 0.3 ? 2 : lamp < 0.62 ? 1 : 0;
      for (const [low, high] of panes) bright["abco"[Math.min(3, level + (side && level < 2 ? 1 : 0))]] += pane(left, right, y + h * low, y + h * high);
    }
    const kind = ["is-dim", "is-lit", "is-hot"][f.state];
    const [front, side] = [wall(b.front, y, y + h), wall(b.side, y, y + h)];
    glow.push([f.state, `<path class="${kind}" d="${front}${side}"/>`]);
    const [x, middleY] = b.front(0, y + h / 2);
    const down = r1((middleY / BOX.h) * 100);
    if (index === at) {
      label = down;
      leader = `<path class="tw-leader" d="M232 ${r1(middleY)}H${r1(x)}"/>`;
    }
    return `<a class="floor ${kind}" href="#${f.id}" tabindex="-1" data-y="${down}" data-x="${r1(x)}"><title>${f.name}</title><path class="tw-front" d="${front}"/><path class="tw-side" d="${side}"/>${Object.entries(bright).filter(([, d]) => d).map(([k, d]) => `<path class="tw-${k}" d="${d}"/>`).join("")}</a>`;
  };

  // From the ground up: [the height its roof is at, its drawing].
  const parts = [];
  let y = PLINTH;
  let index = n;
  const ground = box(1.05);
  parts.push([PLINTH, plain(ground, 0, PLINTH)]);
  [...blocks].reverse().forEach((floors, step) => {
    const b = box([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.38][step] ?? 0.34);
    const bays = windows(b);
    const start = y;
    let drawn = "";
    [...floors].reverse().forEach((f) => {
      index -= 1;
      drawn += floor(b, bays, f, y, index);
      y += h;
    });
    // The edge of its roof, and the corner that catches the dawn.
    const rim = Math.min(5, h * 0.3);
    drawn += plain(b, y, y + rim);
    y += rim;
    drawn += `<path class="tw-edge" d="M${b.front(1, start).map(r1)}L${b.front(1, y).map(r1)}"/><path class="tw-rim" d="M${b.front(0, y).map(r1)}L${b.front(1, y).map(r1)}L${b.side(1, y).map(r1)}"/>${snow(b, y, Math.min(4, h * 0.13), rim * 0.85)}`;
    parts.push([y, drawn]);
  });
  // The plant room on the roof, and a mast where the tower is tall enough to need its light.
  const top = box(0.34 * ([1, 0.85, 0.72, 0.61][blocks.length - 1] ?? 0.55) + 0.12);
  const plant = Math.max(6, Math.min(12, h * 0.55));
  parts.push([y + plant, plain(top, y, y + plant) + snow(top, y + plant, 3, 2)]);
  let mast = "";
  if (n > 5) {
    const [mx, my] = top.front(0.86, y + plant);
    const tip = my - 26 - Math.min(24, n);
    mast = `<path class="tw-mast" d="M${r1(mx)} ${r1(my)}V${r1(tip)}"/><circle class="tw-beacon" cx="${r1(mx)}" cy="${r1(tip)}" r="2"/>`;
  }
  // What's nearer the viewer goes on last: blocks below the eye from the ground up, those above it from the top down.
  const over = parts.findIndex(([roofAt]) => roofAt > EYE);
  const order = over < 0 ? parts : [...parts.slice(0, over), ...parts.slice(over).reverse()];

  const g = ground;
  const quay = shape([g.front(0, 0)[0] - 8, base], [g.side(1, 0)[0] + 8, base], [g.side(1, 0)[0] + 5, g.side(1, 0)[1]], [g.front(0, 0)[0] - 5, g.front(0, 0)[1]]);
  const svg = `<svg class="tower" viewBox="0 0 ${BOX.w} ${BOX.h}" focusable="false">
<defs><filter id="tw-soft" x="-60%" y="-40%" width="220%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="tw-water" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3 6" result="b"/><feTurbulence type="fractalNoise" baseFrequency="0.016 0.13" numOctaves="3" seed="4"/><feDisplacementMap in="b" scale="62" xChannelSelector="R" yChannelSelector="G"/></filter>
<linearGradient id="tw-deep" x1="0" y1="${base}" x2="0" y2="${BOX.h}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>
<linearGradient id="tw-street" x1="0" y1="${base}" x2="0" y2="${base - 34}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb35c" stop-opacity=".24"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></linearGradient>
<mask id="tw-river"><rect y="${base}" width="${BOX.w}" height="${BOX.river}" fill="url(#tw-deep)"/></mask></defs>
<g class="tw-glow" filter="url(#tw-soft)">${glow.filter(([lit]) => lit).map(([, d]) => d).join("")}</g>
<g mask="url(#tw-river)"><g class="tw-reflection" filter="url(#tw-water)" transform="matrix(1 0 0 -1 0 ${base * 2})">${glow.map(([, d]) => d).join("")}</g></g>
<path class="tw-quay" d="${quay}"/>
${mast}${order.map(([, d]) => d).join("\n")}
<path class="tw-street" fill="url(#tw-street)" d="${wall(ground.front, 0, 34)}${wall(ground.side, 0, 34)}"/>
${leader}
</svg>`;
  return { svg, at: label };
}

/** Nothing listed: the plot where the first floor will go, marked out in dashes. */
export function plotSvg() {
  const base = BOX.h - BOX.river;
  return `<svg class="tower is-plot" viewBox="0 0 ${BOX.w} ${BOX.h}" focusable="false">
<path class="tw-plot" d="M272 ${base - 12}L424 ${base - 4}L478 ${base - 14}V${base - 83}L424 ${base - 88}L272 ${base - 84}zM424 ${base - 4}V${base - 88}"/>
<path class="tw-leader" d="M232 ${base - 48}H272"/>
</svg>`;
}
