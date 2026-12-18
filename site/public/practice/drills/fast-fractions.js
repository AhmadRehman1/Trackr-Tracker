import { FRACTIONS } from "./_arith.js";

// A fraction and five decimals to four places; the wrong ones are the
// decimals of nearby fractions, so knowing roughly isn't enough.
function question(r, hard) {
  const pool = FRACTIONS.filter(([, d]) => (hard ? d >= 6 : d <= 12));
  const [n, d] = r.pick(pool);
  const v = n / d;
  const near = r.shuffle(FRACTIONS.filter(([a, b]) => a / b !== v && Math.abs(a / b - v) < 0.1)).slice(0, 4);
  while (near.length < 4) {
    const x = r.pick(FRACTIONS);
    if (x[0] / x[1] !== v && !near.includes(x)) near.push(x);
  }
  const vals = r.shuffle([v, ...near.map(([a, b]) => a / b)]);
  const show = (x) => (Math.abs(x - +x.toFixed(4)) > 1e-9 ? x.toFixed(3) : String(+x.toFixed(4)));
  return {
    stem: `${n}/${d}`,
    options: vals.map(show),
    answer: vals.indexOf(v),
    optionsClass: "is-row",
    topic: d === 16 || d === 8 ? "Eighths and sixteenths" : d === 3 || d === 6 || d === 9 || d === 12 ? "Thirds, sixths, ninths, twelfths" : d === 7 || d === 11 ? "Sevenths and elevenths" : "Halves to tenths, twentieths",
    explain: `${n}/${d} = ${(n / d).toFixed(4)}.`,
  };
}

const fmt = (secs, label, hard) => ({
  id: `${hard ? "hard" : "std"}-${secs}`,
  label,
  facts: [`${secs} seconds`, "five options", "a wrong pick voids the question"],
  blurb: hard ? "Sixths up to twenty-fifths, sevenths and elevenths included." : "Halves through twelfths and the sixteenths.",
  endless: true,
  time: secs,
  untilRight: true,
  skip: false,
  liveScore: true,
  unit: "matched first time",
  next: (r) => question(r, hard),
});

export default {
  id: "fast-fractions",
  name: "Fast fractions",
  kind: "paper",
  formats: [fmt(60, "1 minute", false), fmt(120, "2 minutes", false), fmt(120, "2 minutes, harder", true)],
};
