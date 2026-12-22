// A picture of each practice drill: a small night scene of what the test
// looks like, drawn from its own rules (site/app/src/lib/drills.js). Where
// windows or floors are counted they are the test's real numbers (Maven's
// four towers are 50, 30, 18 and 1 questions). Decoration: the drill's name
// and its description are always beside it, so it's hidden from screen
// readers. 320 by 180; it has to read at 120px wide on a phone, so few
// things, drawn large.
//
// Colours are classes, never styles (the CSP): l amber, h red, d dark,
// p pale, m muted, s a tile, k the panel's own ink, g the green the reaction
// test really turns; o draws the outline in that colour.

const INK = "k";
const c = (n) => `dp-${n}`;

/* ----- Pieces ----- */

const T = ({ x, y, s = 26, a = "middle", k = "p", children }) => (
  <text x={x} y={y} fontSize={s} textAnchor={a} className={c(k)}>
    {children}
  </text>
);
const R = ({ x, y, w, h, r = 3, k = "d", o }) => <rect x={x} y={y} width={w} height={h} rx={r || undefined} className={o ? `${c(o)}o` : c(k)} strokeWidth={o && 3} />;
const C = ({ x, y, r, k = "d", o }) => <circle cx={x} cy={y} r={r} className={o ? `${c(o)}o` : c(k)} strokeWidth={o && 3} />;
const P = ({ d, k = "d", o, w = 3 }) => <path d={d} className={o ? `${c(o)}o` : c(k)} strokeWidth={o && w} />;

/** Many rectangles of one colour as one path: [[x, y], …], each w by h. */
const cells = (at, w, h) => at.map(([x, y]) => `M${x} ${y}h${w}v${h}h-${w}z`).join("");
/** The top-left corners of the first `n` places in a grid, row by row. */
const grid = (n, { x, y, cols, dx, dy }) => Array.from({ length: n }, (_, i) => [x + (i % cols) * dx, y + Math.floor(i / cols) * dy]);
/** The same, filling from the ground up, as a tower does. */
const tower = (n, { x, y, cols, dx, dy }) => Array.from({ length: n }, (_, i) => [x + (i % cols) * dx, y - Math.floor(i / cols) * dy]);

/** A circle, square, triangle or cross of about 2r across. */
function Shape({ s, x, y, r = 12, k = "p", o }) {
  if (s === "circle") return <C x={x} y={y} r={r} k={k} o={o} />;
  if (s === "square") return <R x={x - r * 0.9} y={y - r * 0.9} w={r * 1.8} h={r * 1.8} r={1} k={k} o={o} />;
  if (s === "triangle") return <P d={`M${x} ${y - r}L${x + r * 1.1} ${y + r * 0.85}H${x - r * 1.1}z`} k={k} o={o} />;
  const t = r * 0.36;
  return <P d={`M${x - t} ${y - r}h${2 * t}v${r - t}h${r - t}v${2 * t}h-${r - t}v${r - t}h-${2 * t}v-${r - t}h-${r - t}v-${2 * t}h${r - t}z`} k={k} o={o} />;
}
const SHAPES = ["circle", "square", "triangle", "cross"];

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const Die = ({ n, x, y, s = 64, k = "p" }) => (
  <>
    <R x={x} y={y} w={s} h={s} r={s / 7} k={k} />
    {PIPS[n].map(([i, j]) => (
      <C x={x + s / 2 + i * s * 0.27} y={y + s / 2 + j * s * 0.27} r={s * 0.085} k={INK} key={`${i}${j}`} />
    ))}
  </>
);
const Hidden = ({ x, y, s = 64 }) => (
  <>
    <R x={x} y={y} w={s} h={s} r={s / 7} o="l" />
    <T x={x + s / 2} y={y + s * 0.68} s={s * 0.52} k="l">
      ?
    </T>
  </>
);

/** Lines of writing: widths in a column. */
const Lines = ({ x, y, ws, dy = 15, h = 6, k = "d" }) => <P d={ws.map((w, i) => `M${x} ${y + i * dy}h${w}v${h}h-${w}z`).join("")} k={k} />;

/** Terms in boxes with what happens between each written over the arcs; the last is the gap. */
function Series({ terms, steps, alt }) {
  const w = 44;
  const gap = 11;
  const x0 = (320 - terms.length * w - (terms.length - 1) * gap) / 2;
  const at = (i) => x0 + i * (w + gap);
  return (
    <>
      {steps.map((s, i) => (
        <g key={i}>
          <P d={`M${at(i) + w / 2} 88q${(w + gap) / 2} -30 ${w + gap} 0`} o={alt && i % 2 ? "h" : "l"} />
          <T x={at(i) + w + gap / 2} y={62} s={17} k="m">
            {s}
          </T>
        </g>
      ))}
      {terms.map((t, i) => (
        <g key={i}>
          <R x={at(i)} y={94} w={w} h={48} o={t === "?" ? "l" : undefined} />
          <T x={at(i) + w / 2} y={126} s={22} k={t === "?" ? "l" : "p"}>
            {t}
          </T>
        </g>
      ))}
    </>
  );
}

/** A thing to match on the left, five answers on the right with the right one lit. */
const Match = ({ options, right, children }) => (
  <>
    {children}
    {options.map((t, i) => (
      <g key={t}>
        <R x={182} y={17 + i * 30} w={112} h={26} k={i === right ? "l" : "d"} />
        <T x={238} y={36 + i * 30} s={17} k={i === right ? INK : "p"}>
          {t}
        </T>
      </g>
    ))}
  </>
);

/** A paper on one clock: its questions as windows, the ones done lit. */
const Paper = ({ clock, n, cols, done, wrong = [], w = 16, h = 12, dx = 22, dy = 18, y = 92 }) => {
  const all = grid(n, { x: (320 - cols * dx + (dx - w)) / 2, y, cols, dx, dy });
  return (
    <>
      <T x={160} y={70} s={48} k="p">
        {clock}
      </T>
      <P d={cells(all.slice(done), w, h)} k="d" />
      <P d={cells(all.slice(0, done).filter((_, i) => !wrong.includes(i)), w, h)} k="l" />
      {wrong.length > 0 && <P d={cells(wrong.map((i) => all[i]), w, h)} k="h" />}
    </>
  );
};

/** A test in sections: a tower each, a window for every question; the first is lit. */
const Towers = ({ sections, cols = 5, w = 8, h = 6, dx = 11, dy = 10, gap = 18, lit = 1 }) => {
  const width = cols * dx - (dx - w);
  const x0 = (320 - sections.length * width - (sections.length - 1) * gap) / 2;
  return (
    <>
      <P d="M24 150h272" o="d" />
      {sections.map((n, i) => (
        <P d={cells(tower(n, { x: x0 + i * (width + gap), y: 150 - dy, cols, dx, dy }), w, h)} k={i < lit ? "l" : "d"} key={i} />
      ))}
    </>
  );
};

/** Small tiles in rows, for tests that are several games in a row. `tiles` draw in a 100 by 100 box. */
function Tiles({ tiles, cols, s, gap = 12, lit = 1 }) {
  const rows = Math.ceil(tiles.length / cols);
  const y0 = (180 - rows * s - (rows - 1) * gap) / 2;
  return tiles.map((t, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, tiles.length - row * cols);
    const x0 = (320 - inRow * s - (inRow - 1) * gap) / 2;
    return (
      <g transform={`translate(${x0 + (i % cols) * (s + gap)} ${y0 + row * (s + gap)}) scale(${s / 100})`} key={i}>
        <R x={0} y={0} w={100} h={100} r={8} k="s" />
        {i < lit && <P d="M0 8a8 8 0 0 1 8 -8h84a8 8 0 0 1 8 8z" k="l" />}
        {t}
      </g>
    );
  });
}

const Balloon = ({ x, y, r, k }) => (
  <>
    <P d={`M${x} ${y + r * 1.1}v${r * 0.9}`} o="d" />
    <ellipse cx={x} cy={y} rx={r * 0.9} ry={r * 1.08} className={c(k)} />
    <P d={`M${x} ${y + r}l${r * 0.2} ${r * 0.24}h-${r * 0.4}z`} k={k} />
  </>
);

const Arrow = ({ x, y, r, left, k }) => {
  const f = left ? -1 : 1;
  return <P d={`M${x - f * r} ${y - r * 0.24}h${f * r}v-${r * 0.5}l${f * r} ${r * 0.74}l${-f * r} ${r * 0.74}v-${r * 0.5}h${-f * r}z`} k={k} />;
};

/** A circle with `part` quarters filled, starting `turn` quarters round. */
const Quarters = ({ x, y, r, turn, part, k }) => {
  const at = (q) => [x + r * Math.round(Math.sin((q * Math.PI) / 2)), y - r * Math.round(Math.cos((q * Math.PI) / 2))].join(" ");
  return (
    <>
      <C x={x} y={y} r={r} o="p" />
      <P d={`M${x} ${y}L${at(turn)}A${r} ${r} 0 0 1 ${at(turn + part)}z`} k={k} />
    </>
  );
};

const Card = ({ x, y, v, turn = 0, k = "p" }) => (
  <g transform={`rotate(${turn} ${x + 32} ${y + 46})`}>
    <R x={x - 3} y={y - 3} w={70} h={98} r={8} k={INK} />
    <R x={x} y={y} w={64} h={92} r={6} k={v ? k : "s"} />
    {v ? (
      <T x={x + 32} y={y + 60} s={38} k={INK}>
        {v}
      </T>
    ) : (
      <R x={x} y={y} w={64} h={92} r={6} o="l" />
    )}
  </g>
);

/* Little numbers that look scattered but are the same every build. */
const scatter = (n, w, h, seed) => {
  let s = seed;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let tries = 0; out.length < n && tries < 5000; tries++) {
    const p = [Math.round(next() * w), Math.round(next() * h)];
    if (out.every(([x, y]) => (x - p[0]) ** 2 + (y - p[1]) ** 2 > 130)) out.push(p);
  }
  return out;
};
const dots = (at, r) => at.map(([x, y]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`).join("");

/** A normal curve about 160 with a standard deviation of 34, from one x to another. */
const bell = (from, to) => {
  const at = (x) => `${x} ${(144 - 108 * Math.exp(-(((x - 160) / 34) ** 2) / 2)).toFixed(1)}`;
  const xs = [];
  for (let x = from; x < to; x += 6) xs.push(x);
  return `M${[...xs, to].map(at).join("L")}`;
};

/* ----- Tiles for the tests made of games ----- */

const G = {
  target: [<C x={50} y={54} r={28} o="p" key="a" />, <C x={50} y={54} r={12} k="l" key="b" />],
  code: <T x={50} y={66} s={34}>729</T>,
  deduce: [<P d={cells(grid(9, { x: 21, y: 25, cols: 3, dx: 21, dy: 21 }), 16, 16)} k="d" key="a" />, <P d={cells([[21, 25], [63, 46], [42, 67]], 16, 16)} k="l" key="b" />],
  balloon: <Balloon x={50} y={42} r={24} k="h" />,
  field: [<R x={18} y={22} w={64} h={64} o="d" key="a" />, <R x={29} y={33} w={42} h={42} o="p" key="b" />, <R x={41} y={45} w={18} h={18} k="l" key="c" />],
  towers: [<P d="M24 80h54M34 80V30M52 80V30M70 80V30" o="d" key="a" />, <R x={27} y={64} w={14} h={14} k="l" key="b" />, <R x={27} y={48} w={14} h={14} k="h" key="c" />, <R x={63} y={64} w={14} h={14} k="p" key="d" />],
  card: [<R x={22} y={26} w={34} h={50} r={4} k="d" key="a" />, <R x={44} y={30} w={34} h={50} r={4} k="p" key="b" />],
  key: [<R x={26} y={30} w={48} h={48} r={8} o="p" key="a" />, <R x={36} y={62} w={28} h={5} r={2} k="l" key="b" />],
  effort: <P d="M16 80L40 44L54 62L68 28L86 80z" k="d" />,
  lengths: [<R x={18} y={38} w={56} h={9} r={2} k="p" key="a" />, <R x={18} y={60} w={64} h={9} r={2} k="l" key="b" />],
  magnitudes: [<P d={dots([[24, 38], [36, 52], [22, 66], [38, 76]], 5)} k="p" key="a" />, <P d={dots([[62, 34], [78, 42], [64, 54], [80, 62], [64, 74], [78, 80]], 5)} k="l" key="b" />],
  stop: [<C x={50} y={54} r={26} k="h" key="a" />, <R x={36} y={49} w={28} h={10} r={1} k="p" key="b" />],
  money: [<C x={34} y={54} r={16} k="l" key="a" />, <P d="M56 46h24l-8 -8M80 62H56l8 8" o="p" w={5} key="b" />],
  arrows: [<Arrow x={30} y={54} r={14} left k="d" key="a" />, <Arrow x={70} y={54} r={14} k="l" key="b" />],
  sequence: [<P d={cells([[22, 26], [54, 26], [22, 58]], 24, 24)} k="d" key="a" />, <P d={cells([[54, 58]], 24, 24)} k="l" key="b" />],
  tickets: [<R x={20} y={32} w={60} h={18} r={2} k="p" key="a" />, <R x={20} y={58} w={60} h={18} r={2} k="d" key="b" />],
  dial: [<P d="M22 74a30 30 0 1 1 56 0" o="p" key="a" />, <P d="M50 64L68 40" o="l" w={6} key="b" />],
  tokens: [<P d={cells(grid(6, { x: 18, y: 32, cols: 3, dx: 23, dy: 23 }), 18, 18)} k="d" key="a" />, <C x={50} y={64} r={6} k="l" key="b" />],
  pattern: [<Shape s="triangle" x={32} y={40} r={12} key="a" />, <Shape s="triangle" x={68} y={40} r={12} key="b" />, <Shape s="triangle" x={32} y={72} r={12} key="c" />, <Shape s="triangle" x={68} y={72} r={12} o="l" key="d" />],
  rank: [<P d={cells([[36, 44], [36, 62], [36, 80]], 46, 6)} k="d" key="a" />, <P d={cells([[36, 26]], 46, 6)} k="p" key="b" />, <P d={cells([[18, 23]], 12, 12)} k="l" key="c" />, <P d={cells([[18, 41], [18, 59], [18, 77]], 12, 12)} k="d" key="d" />],
  mostLeast: [<P d={cells([[36, 26], [36, 44], [36, 62], [36, 80]], 46, 6)} k="d" key="a" />, <P d={cells([[18, 41]], 12, 12)} k="l" key="b" />, <P d={cells([[18, 77]], 12, 12)} k="h" key="c" />],
  slider: [<P d="M18 40h64M18 68h64" o="d" key="a" />, <C x={64} y={40} r={9} k="l" key="b" />, <C x={34} y={68} r={9} k="p" key="c" />],
  bars: [<P d={cells([[20, 56], [38, 44]], 13, 26)} k="d" key="a" />, <P d="M20 56h13v26h-13zM38 44h13v38h-13zM56 62h13v20h-13z" k="d" key="b" />, <P d="M74 30h11v52h-11z" k="l" key="c" />],
};

/* ----- The drills ----- */

const LATIN = [[0, 1, 2, 3], [2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, 0]];
const DOTS = scatter(52, 192, 128, 11);
const POINTS = scatter(60, 250, 40, 5).slice(0, 24).map(([x, y]) => [35 + x, Math.round(132 - x * 0.34 + (y - 20) * 0.9)]);

const PICTURES = {
  /* Speed and numeracy */
  "mental-maths": () => (
    <>
      <T x={160} y={80} s={54}>
        48 × 25
      </T>
      <R x={96} y={102} w={128} h={48} r={4} o="l" />
      <T x={154} y={135} s={28} k="l">
        1,200
      </T>
      <P d="M200 114h3v24h-3z" k="l" />
    </>
  ),
  "fast-fractions": () => (
    <Match options={["0.2875", "0.3025", "0.3125", "0.3215", "0.3750"]} right={2}>
      <T x={96} y={80} s={52}>
        5
      </T>
      <P d="M58 91h76v5H58z" k="l" />
      <T x={96} y={142} s={52}>
        16
      </T>
    </Match>
  ),
  sequences: () => <Series terms={["2", "6", "12", "20", "?"]} steps={["+4", "+6", "+8", "+10"]} />,
  "sequences-hard": () => <Series terms={["3", "6", "5", "10", "?"]} steps={["×2", "−1", "×2", "−1"]} alt />,
  "sequences-test": () => <Paper clock="25:00" n={26} cols={13} done={9} wrong={[5]} w={14} h={18} dx={20} dy={26} y={96} />,
  "case-maths": () => (
    <>
      <P d="M28 26h196a8 8 0 0 1 8 8v42a8 8 0 0 1 -8 8H62l-18 16V84H28a8 8 0 0 1 -8 -8V34a8 8 0 0 1 8 -8z" k="d" />
      <T x={126} y={64} s={26}>
        15% of £4.2m?
      </T>
      <P d="M174 108h118a8 8 0 0 1 8 8v34a8 8 0 0 1 -8 8H174a8 8 0 0 1 -8 -8v-34a8 8 0 0 1 8 -8z" k="l" />
      <T x={233} y={142} s={26} k={INK}>
        £630k
      </T>
    </>
  ),

  /* Numerical and verbal reasoning */
  "numerical-reasoning": () => (
    <>
      <R x={24} y={22} w={272} h={30} r={3} k="d" />
      <T x={172} y={43} s={18} k="m">2025</T>
      <T x={252} y={43} s={18} k="m">2026</T>
      {[["Food", "412", "388"], ["Toys", "96", "120"], ["Books", "57", "61"]].map(([a, b, d], i) => (
        <g key={a}>
          {i === 1 && <R x={214} y={92} w={76} h={32} k="l" />}
          <T x={36} y={78 + i * 37} s={20} a="start">{a}</T>
          <T x={172} y={78 + i * 37} s={20}>{b}</T>
          <T x={252} y={78 + i * 37} s={20} k={i === 1 ? INK : "p"}>{d}</T>
          {i < 2 && <P d={`M24 ${89 + i * 37}h${i ? 272 : 272}`} o="d" />}
        </g>
      ))}
    </>
  ),
  "data-statements": () => (
    <>
      <P d={cells(grid(6, { x: 24, y: 22, cols: 6, dx: 46, dy: 0 }), 42, 14)} k="d" />
      <P d={cells([[70, 22]], 42, 14)} k="l" />
      <P d="M40 78h24v36H40zM76 64h24v50H76zM112 86h24v28h-24zM148 56h24v58h-24zM184 70h24v44h-24zM220 48h24v66h-24zM256 60h24v54h-24z" k="d" />
      {["True", "False", "Can’t say"].map((t, i) => (
        <g key={t}>
          <R x={24 + i * 93} y={128} w={86} h={32} k={i === 1 ? "l" : "s"} />
          <T x={67 + i * 93} y={150} s={16} k={i === 1 ? INK : "p"}>{t}</T>
        </g>
      ))}
    </>
  ),
  "logical-statements": () => (
    <>
      <P d="M160 45a56 56 0 0 1 0 90a56 56 0 0 1 0 -90z" k="l" />
      <C x={126} y={90} r={56} o="p" />
      <C x={194} y={90} r={56} o="p" />
      <C x={95} y={90} r={6} k="p" />
      <C x={160} y={90} r={6} k={INK} />
      <C x={226} y={90} r={6} k="p" />
    </>
  ),
  "case-exhibits": () => (
    <>
      <P d="M24 150h272" o="d" />
      <P d="M36 90h36v60H36z" k="d" />
      <P d="M86 62h36v28H86zM136 38h36v24h-36z" k="l" />
      <P d="M186 38h36v44h-36z" k="h" />
      <P d="M236 82h36v68h-36z" k="p" />
      <P d="M72 90h14M122 62h14M172 38h14M222 82h14" o="m" />
    </>
  ),
  "shl-verbal": () => (
    <>
      <Lines x={28} y={32} ws={[150, 138, 146, 0, 142, 150, 96]} dy={17} h={7} />
      <P d="M28 83h54v7H28z" k="d" />
      <P d="M86 78h86v17H86z" k="l" />
      {["T", "F", "?"].map((t, i) => (
        <g key={t}>
          <C x={246} y={44 + i * 46} r={18} k={i === 0 ? "l" : undefined} o={i === 0 ? undefined : "d"} />
          <T x={246} y={51 + i * 46} s={20} k={i === 0 ? INK : "p"}>{t}</T>
        </g>
      ))}
    </>
  ),
  "verbal-statements": () => (
    <>
      <P d={cells(grid(6, { x: 24, y: 24, cols: 1, dx: 0, dy: 23 }), 52, 17)} k="d" />
      <P d={cells([[24, 47]], 52, 17)} k="l" />
      <Lines x={96} y={26} ws={[196, 184, 200, 120]} dy={16} h={7} />
      <P d={cells(grid(30, { x: 96, y: 104, cols: 10, dx: 20.4, dy: 20 }), 14, 14)} k="d" />
      <P d={cells(grid(12, { x: 96, y: 104, cols: 10, dx: 20.4, dy: 20 }), 14, 14)} k="l" />
    </>
  ),

  /* Abstract and logical reasoning */
  switch: () => (
    <>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Shape s={SHAPES[i]} x={79 + i * 54} y={38} r={15} />
          <R x={60 + i * 54} y={70} w={38} h={40} k="l" />
          <T x={79 + i * 54} y={99} s={26} k={INK}>{"3142"[i]}</T>
          <Shape s={SHAPES["3142"[i] - 1]} x={79 + i * 54} y={144} r={15} />
        </g>
      ))}
    </>
  ),
  "grid-gap": () => (
    <>
      <P d={cells(grid(16, { x: 88, y: 18, cols: 4, dx: 37, dy: 37 }), 33, 33)} k="d" />
      {LATIN.flatMap((row, j) =>
        row.map((s, i) =>
          i === 2 && j === 1 ? (
            <g key={`${i}${j}`}>
              <R x={88 + i * 37} y={18 + j * 37} w={33} h={33} k="l" />
              <T x={104.5 + i * 37} y={43 + j * 37} s={24} k={INK}>?</T>
            </g>
          ) : (
            <Shape s={SHAPES[s]} x={104.5 + i * 37} y={34.5 + j * 37} r={9} key={`${i}${j}`} />
          ),
        ),
      )}
    </>
  ),
  "inductive-reasoning": () => (
    <>
      {grid(9, { x: 86, y: 16, cols: 3, dx: 51, dy: 51 }).map(([x, y], i) => (
        <g key={i}>
          <R x={x} y={y} w={46} h={46} k="s" />
          {i === 5 && <R x={x} y={y} w={46} h={46} o="l" />}
          <Quarters x={x + 23} y={y + 23} r={14} turn={[0, 2, 1, 3, 0, 1, 2, 1, 3][i]} part={i === 5 ? 2 : 1} k={i === 5 ? "l" : "p"} />
        </g>
      ))}
    </>
  ),
  operators: () => (
    <>
      {[["circle", 52], ["triangle", 128]].map(([s, y], i) => (
        <g key={s}>
          <Shape s={s} x={64} y={y} r={24} o="p" />
          <P d={`M98 ${y}h28M194 ${y}h28`} o="d" />
          <R x={132} y={y - 27} w={56} h={54} r={27} k="d" />
          <P d={`M147 ${y}h26M160 ${y - 13}v26`} o="l" w={5} />
          {i === 0 ? <Shape s={s} x={256} y={y} r={24} /> : [<R x={230} y={y - 26} w={52} h={52} o="l" key="a" />, <T x={256} y={y + 11} s={32} k="l" key="b">?</T>]}
        </g>
      ))}
    </>
  ),
  "figure-series": () => (
    <>
      {[0, 1, 2, 3].map((i) => {
        const x = 26 + i * 69;
        const a = (i * Math.PI) / 4;
        const cx = x + 30.5;
        return (
          <g key={i}>
            <R x={x} y={59} w={61} h={61} k={i === 3 ? INK : "s"} />
            {i === 3 ? (
              <>
                <R x={x} y={59} w={61} h={61} o="l" />
                <T x={cx} y={103} s={36} k="l">?</T>
              </>
            ) : (
              <>
                <P d={`M${cx} 89.5L${(cx + 21 * Math.sin(a)).toFixed(1)} ${(89.5 - 21 * Math.cos(a)).toFixed(1)}`} o="p" w={4} />
                <P d={dots([[Number((cx + 21 * Math.sin(a)).toFixed(1)), Number((89.5 - 21 * Math.cos(a)).toFixed(1))]], 6)} k="l" />
              </>
            )}
          </g>
        );
      })}
    </>
  ),
  "shl-deductive": () => (
    <>
      {["M", "T", "W", "T", "F"].map((t, i) => (
        <T x={118 + i * 34} y={29} s={16} k="m" key={i}>{t}</T>
      ))}
      <P d={cells(grid(25, { x: 104, y: 38, cols: 5, dx: 34, dy: 25 }), 29, 20)} k="d" />
      <P d={cells([[172, 38], [104, 63], [240, 113]], 29, 20)} k="l" />
      <P d={cells(grid(5, { x: 40, y: 45, cols: 1, dx: 0, dy: 25 }), 48, 6)} k="p" />
    </>
  ),

  /* Situational judgement */
  "situational-judgement": () => (
    <>
      {[190, 158, 204, 134].map((w, i) => (
        <g key={i}>
          <R x={32} y={20 + i * 37} w={29} h={29} k={i === 0 ? "l" : i === 3 ? "h" : "d"} />
          <T x={46.5} y={41 + i * 37} s={19} k={i === 0 ? INK : "p"}>{i + 1}</T>
          <P d={`M76 ${26 + i * 37}h${w}v7H76zM76 ${38 + i * 37}h${w * 0.62}v7H76z`} k={i === 0 ? "p" : "d"} />
        </g>
      ))}
    </>
  ),

  /* Markets and estimation */
  probability: () => (
    <>
      <Die n={5} x={42} y={58} />
      <Die n={3} x={118} y={58} k="l" />
      <T x={246} y={80} s={34}>1</T>
      <P d="M218 90h56v4h-56z" k="l" />
      <T x={246} y={126} s={34}>18</T>
    </>
  ),
  "probability-hard": () => (
    <>
      <path d="M24 34h272M24 146h272" className="dp-ho" strokeWidth={3} strokeDasharray="6 7" />
      <P d="M30 90l18 -14l18 14l18 14l18 -14l18 -14l18 -14l18 14l18 14l18 14l18 14l18 -14l18 -14l18 -14l18 -14" o="l" w={4} />
      <C x={282} y={62} r={8} k="l" />
      <C x={30} y={90} r={5} k="p" />
    </>
  ),
  "pot-odds": () => (
    <>
      <circle cx={160} cy={90} r={58} className="dp-do" strokeWidth={16} />
      <path d="M160 32a58 58 0 0 1 50.2 87" className="dp-lo" strokeWidth={16} />
      <T x={160} y={102} s={34}>33%</T>
    </>
  ),
  fermi: () => (
    <>
      <P d="M28 112h264M36 104v16M85 104v16M135 104v16M185 104v16M234 104v16M284 104v16" o="d" />
      <P d="M112 62h100v28H112z" k="l" />
      <P d="M112 58v62M212 58v62" o="l" />
      <P d="M166 50h4v62h-4z" k="h" />
      <T x={112} y={146} s={18}>300</T>
      <T x={212} y={146} s={18}>900</T>
      <T x={162} y={40} s={20} k="m">90% sure</T>
    </>
  ),
  intervals: () => (
    <>
      <P d={dots(DOTS.map(([x, y]) => [x + 24, y + 26]), 4)} k="p" />
      <P d="M242 40h-10v100h10M286 40h10v100h-10" o="l" />
      <T x={264} y={78} s={26} k="l">60</T>
      <T x={264} y={122} s={26} k="l">45</T>
    </>
  ),
  "dice-markets": () => (
    <>
      <Die n={6} x={30} y={34} s={58} />
      <Die n={2} x={98} y={34} s={58} />
      <Hidden x={166} y={34} s={58} />
      <T x={262} y={78} s={44} k="l">11</T>
      <R x={30} y={114} w={92} h={34} k="d" />
      <R x={132} y={114} w={92} h={34} k="d" />
      <T x={76} y={137} s={18}>Sell</T>
      <T x={178} y={137} s={18}>Buy</T>
    </>
  ),
  "likelihood-list": () => (
    <>
      {[126, 210, 84, 158].map((w, i) => (
        <g key={i}>
          <T x={42} y={45 + i * 36} s={20} k="m">{"ABCD"[i]}</T>
          <R x={64} y={27 + i * 36} w={w} h={24} k={i === 1 ? "l" : "d"} />
        </g>
      ))}
    </>
  ),
  "make-market": () => (
    <>
      <R x={36} y={52} w={118} h={76} r={4} k="d" />
      <R x={166} y={52} w={118} h={76} r={4} k="l" />
      <T x={95} y={106} s={44}>24</T>
      <T x={225} y={106} s={44} k={INK}>27</T>
      <T x={95} y={38} s={18} k="m">Bid</T>
      <T x={225} y={38} s={18} k="m">Ask</T>
      <P d="M60 152l8 -12l8 12zM88 152l8 -12l8 12zM116 152l8 -12l8 12z" k="p" />
      <P d="M203 152l8 -12l8 12zM231 152l8 -12l8 12z" k="h" />
    </>
  ),
  "card-markets": () => (
    <>
      <Card x={36} y={48} v="K" turn={-9} />
      <Card x={97} y={42} v="7" turn={-3} />
      <Card x={159} y={42} turn={3} />
      <Card x={220} y={48} turn={9} />
    </>
  ),
  orderbooks: () => (
    <>
      {[[92, 40], [68, 66], [110, 88], [46, 116]].map(([a, b], i) => (
        <P d={`M156 ${26 + i * 34}h-${a}v26h${a}z`} k={i === 0 ? "l" : "d"} key={`a${b}`} />
      ))}
      {[52, 84, 70, 118].map((a, i) => (
        <P d={`M164 ${26 + i * 34}h${a}v26h-${a}z`} k={i === 0 ? "h" : "d"} key={i} />
      ))}
      <P d="M160 18v144" o="p" />
    </>
  ),

  /* Games, memory and reaction */
  "digit-match": () => (
    <Match options={["4829713", "4892173", "4829137", "4829173", "4829178"]} right={3}>
      <T x={94} y={99} s={30}>4829173</T>
    </Match>
  ),
  arrows: () => <>{[0, 1, 2, 3, 4].map((i) => <Arrow x={48 + i * 56} y={90} r={22} left={i !== 2} k={i === 2 ? "l" : "d"} key={i} />)}</>,
  "reaction-time": () => (
    <>
      <R x={24} y={24} w={272} h={132} r={6} k="g" />
      <T x={160} y={106} s={48} k={INK}>214 ms</T>
    </>
  ),
  "memory-digits": () => (
    <>
      {["3", "8", "1", "7"].map((t, i) => (
        <text x={[54, 100, 144, 206][i]} y={i === 3 ? 122 : 108} fontSize={i === 3 ? 92 : 50} textAnchor="middle" className={i === 3 ? "dp-l" : "dp-p"} opacity={[0.25, 0.45, 0.7, 1][i]} key={t}>
          {t}
        </text>
      ))}
      <P d="M244 117h32v5h-32z" k="d" />
    </>
  ),
  "sequence-memory": () => (
    <>
      <P d={cells(grid(9, { x: 89, y: 19, cols: 3, dx: 49, dy: 49 }), 44, 44)} k="d" />
      {[[89, 117], [138, 68], [187, 68], [187, 19]].map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width={44} height={44} className="dp-l" opacity={[0.35, 0.55, 0.78, 1][i]} />
          <T x={x + 22} y={y + 30} s={22} k={INK}>{i + 1}</T>
        </g>
      ))}
    </>
  ),
  "visual-memory": () => (
    <>
      <P d={cells(grid(24, { x: 58, y: 20, cols: 6, dx: 34.5, dy: 35.5 }), 31, 32)} k="d" />
      <P d={cells([1, 4, 8, 9, 15, 17, 18, 22].map((i) => grid(24, { x: 58, y: 20, cols: 6, dx: 34.5, dy: 35.5 })[i]), 31, 32)} k="l" />
    </>
  ),
  "chimp-test": () => (
    <>
      {[[44, 28], [188, 20], [120, 66], [244, 74], [56, 108], [178, 116]].map(([x, y], i) => (
        <g key={i}>
          <R x={x} y={y} w={42} h={42} k={i === 2 ? "l" : "d"} />
          <T x={x + 21} y={y + 30} s={25} k={i === 2 ? INK : "p"}>{[4, 2, 1, 6, 3, 5][i]}</T>
        </g>
      ))}
    </>
  ),
  balloons: () => (
    <>
      <Balloon x={76} y={86} r={28} k="p" />
      <Balloon x={160} y={68} r={46} k="l" />
      <Balloon x={248} y={82} r={34} k="h" />
    </>
  ),
  towers: () => (
    <>
      <P d="M36 148h248M80 148V42M160 148V42M240 148V42" o="d" w={5} />
      <R x={54} y={114} w={52} h={30} k="h" />
      <R x={54} y={81} w={52} h={30} k="p" />
      <R x={134} y={114} w={52} h={30} k="d" />
      <R x={214} y={30} w={52} h={30} k="l" />
    </>
  ),
  motion: () => (
    <>
      <R x={70} y={18} w={180} h={144} r={6} o="d" />
      <R x={78} y={26} w={74} h={32} k="d" />
      <R x={190} y={26} w={32} h={74} k="d" />
      <R x={118} y={66} w={32} h={88} k="p" />
      <R x={158} y={122} w={84} h={32} k="d" />
      <C x={95} y={138} r={14} k="l" />
      <C x={234} y={42} r={11} o="l" />
    </>
  ),
  neuro: () => (
    <Tiles
      cols={2}
      s={68}
      tiles={[
        <T x={50} y={66} s={34} key="a">K·K</T>,
        [<P d="M14 54h72" o="d" key="a" />, <C x={62} y={54} r={10} k="l" key="b" />],
        [<Shape s="square" x={32} y={54} r={16} k="l" key="a" />, <Shape s="circle" x={68} y={54} r={15} key="b" />],
        G.stop,
      ]}
    />
  ),

  /* Full assessments */
  battery: () => <Tiles cols={3} s={66} tiles={[G.target, G.code, G.deduce, G.balloon, G.field]} />,
  "pymetrics-style": () => <Tiles cols={4} s={62} tiles={[G.towers, G.card, G.key, G.effort, G.lengths, G.magnitudes, G.stop, G.money]} />,
  "arctic-shores-style": () => <Tiles cols={4} s={62} tiles={[G.balloon, G.arrows, G.sequence, G.tickets, G.dial, G.tokens, G.pattern]} />,
  "sig-style-quant": () => <Paper clock="60:00" n={17} cols={17} done={6} w={10} h={44} dx={15} y={98} />,
  "sig-style-macro": () => (
    <>
      {[[96, 34, 1], [84, 28, 1], [92, 22, 0], [76, 32, 1], [60, 30, 1], [70, 24, 0], [82, 26, 0], [62, 34, 1], [46, 28, 1], [36, 26, 1]].map(([y, h, up], i) => (
        <g key={i}>
          <P d={`M${40 + i * 27} ${y - 12}v${h + 24}`} o={up ? "l" : "h"} />
          <P d={`M${32 + i * 27} ${y}h16v${h}h-16z`} k={up ? "l" : "h"} />
        </g>
      ))}
    </>
  ),
  "sig-style-research": () => (
    <>
      <P d="M28 24v128h268" o="d" />
      <P d={dots(POINTS.slice(0, 12), 5)} k="p" />
      <P d={dots(POINTS.slice(12), 5)} k="d" />
      <P d="M36 132L290 46" o="l" w={4} />
    </>
  ),
  "gsa-style": () => <Towers sections={[10, 8, 7]} cols={1} w={52} h={9} dx={52} dy={12} gap={26} />,
  "citadel-style": () => (
    <>
      <P d="M24 146h272" o="d" />
      <P d={`${bell(231, 300)}V144H231z`} k="h" />
      <P d={bell(24, 296)} o="p" w={4} />
      <P d="M229 92h4v52h-4z" k="l" />
      <T x={250} y={80} s={24} k="l">t = 2.1</T>
    </>
  ),
  "maven-style": () => <Towers sections={[50, 30, 18, 1]} dy={12} h={8} />,
  "shl-verify": () => (
    <>
      {["square", "circle", "triangle"].map((s, k) => (
        <g key={s}>
          {grid(36, { x: 42, y: 36, cols: 9, dx: 29.5, dy: 36 })
            .filter((_, i) => i % 3 === k)
            .map(([x, y], i) => (
              <Shape s={s} x={x} y={y} r={9} k={i < 4 ? "l" : "d"} key={i} />
            ))}
        </g>
      ))}
    </>
  ),
  "watson-glaser": () => <Towers sections={[8, 8, 8, 8, 8]} cols={2} w={16} h={18} dx={20} dy={26} gap={20} lit={2} />,
  wonderlic: () => <Paper clock="12:00" n={50} cols={25} done={19} w={7} h={22} dx={11} dy={30} y={92} />,
  "capp-style": () => <Tiles cols={3} s={84} tiles={[G.rank, G.slider, G.bars]} />,
  "ey-style": () => <Tiles cols={3} s={84} tiles={[G.mostLeast, G.slider, G.bars]} />,
};

/** The picture for a drill, by slug. */
export default function DrillPicture({ slug, className = "" }) {
  const Scene = PICTURES[slug];
  if (!Scene) throw new Error(`DrillPicture: nothing drawn for "${slug}"`);
  return (
    <svg className={`drill-picture ${className}`.trim()} viewBox="0 0 320 180" aria-hidden="true" focusable="false">
      <Scene />
    </svg>
  );
}

export const DRAWN = Object.keys(PICTURES);
