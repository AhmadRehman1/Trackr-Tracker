import { weakTopics } from "../../../public/practice/weak-topics.js";

// A plan for an online test: what to practise on each day until it's due,
// from the drills that train it and how the ones on this device have gone.
// Worked out afresh each time from the date and the runs, so there's nothing
// to save and nothing to fall behind on: miss a day and the rest make room.

const DAY = 86_400_000;
const DAYS_SHOWN = 7;
const BUDGET = 25; // minutes a day
const A_DAY = 2;
export const WEAK = { slug: "weak-spots", name: "Your weak spots", mins: 12 };

const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * - days: whole days until the test (0: today)
 * - drills: [{ slug, name, mins, full }], the likeliest first (lib/plan-drills.js)
 * - runs: every run on this device, by drill: { slug: [{ p, t, l }] }
 * Returns [{ in: days from today, drills: [{ slug, name, mins, full, done }] }],
 * from today to the day before the test (on the day itself, one short
 * warm-up), a week at most. `done` is that drill's best run today, "9 / 12".
 */
export function testPlan({ days, drills, runs = {}, now = new Date() }) {
  if (days < 0 || !drills.length) return [];
  const today = startOf(now);
  const of = (slug) => (Array.isArray(runs[slug]) ? runs[slug] : []);
  // As it stood this morning, so finishing one doesn't swap the next one from under you.
  const before = Object.fromEntries(Object.entries(runs).map(([slug, list]) => [slug, (Array.isArray(list) ? list : []).filter((r) => r.t < today)]));
  const done = (slug) => {
    const now = of(slug).filter((r) => r.t >= today);
    return now.length ? now.reduce((a, b) => ((b.p ?? b.s) > (a.p ?? a.s) ? b : a)).l : null;
  };
  const day = (n, list) => ({ in: n, drills: list.map((d) => ({ ...d, done: n === 0 ? done(d.slug) : null })) });

  const whole = drills.find((d) => d.full) ?? null;
  const parts = drills.filter((d) => !d.full).slice(0, 5);
  if (!parts.length) parts.push(whole);
  // The day itself: warm up, then take it.
  if (days === 0) return [day(0, [[...parts].sort((a, b) => a.mins - b.mins)[0]])];

  const weak = weakTopics(before).length > 0;
  const state = new Map(parts.map((d, i) => [d, { goes: (before[d.slug] ?? []).length, last: (before[d.slug] ?? []).at(-1)?.p ?? null, order: i }]));
  // Never tried first, then the fewest goes, then the lowest latest score.
  const next = (used) =>
    parts
      .filter((d) => !used.includes(d))
      .sort((a, b) => {
        const [x, y] = [state.get(a), state.get(b)];
        return (x.goes > 0) - (y.goes > 0) || x.goes - y.goes || (x.last ?? 60) - (y.last ?? 60) || x.order - y.order;
      })[0];

  const out = [];
  const count = Math.min(days, DAYS_SHOWN);
  for (let n = 0; n < count; n++) {
    const list = [];
    const mins = () => list.reduce((sum, d) => sum + d.mins, 0);
    // The whole test, in one sitting, the day before: time to put it right, and no longer to forget.
    if (n === days - 1 && whole) list.push(whole);
    // Every third day, what's been going wrong.
    if (weak && n % 3 === 1 && !list.length) list.push(WEAK);
    while (list.length < A_DAY) {
      const d = next(list);
      if (!d || (list.length && mins() + d.mins > BUDGET)) break;
      list.push(d);
      state.get(d).goes++;
    }
    out.push(day(n, list));
  }
  return out;
}

export const minutesOf = (day) => day.drills.reduce((n, d) => n + d.mins, 0);
/** The date `n` days from today, "Wed 23 Dec". */
export const dayName = (n, now = new Date(), long = false) => new Intl.DateTimeFormat("en-GB", long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short" }).format(new Date(startOf(now) + n * DAY + DAY / 2));
