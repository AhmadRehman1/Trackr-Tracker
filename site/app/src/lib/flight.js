import { daysUntil, isOpenNow, nextDateOf } from "./dates.js";
import { campusOf, closeExpired } from "./listings.js";
import { FAMOUS } from "./constants.js";

// The front page's flight through the City (components/Flight.jsx): which
// real firms and programmes each part shows, and where on the camera's route
// (public/skyline.js) a scroll position is.

/** How a listing is lit, everywhere on the site: 2 in its last week, 1 taking applications, 0 not open (yet). */
export const lightOf = (l) => (!isOpenNow(l) ? 0 : l.deadline && daysUntil(l.deadline) <= 7 ? 2 : 1);

/** Today's list as firms, each with its programmes as floors: the lit ones at the bottom, soonest to close first. */
export function firmsOf(listings) {
  const firms = new Map();
  for (const l of closeExpired(listings)) {
    if (!l.active || campusOf(l)) continue;
    if (!firms.has(l.company)) firms.set(l.company, []);
    firms.get(l.company).push({ l, state: lightOf(l) });
  }
  const soonest = (a, b) => (nextDateOf(a.l) ?? "9").localeCompare(nextDateOf(b.l) ?? "9");
  return [...firms].map(([name, floors]) => ({ name, floors: floors.sort((a, b) => b.state - a.state || soonest(a, b)) }));
}

/** Up to `n` of a firm's lit floors, from the ground up: a different closing date each where it can, so they say different things. */
function spread(floors, n) {
  const lit = floors.map((f, k) => ({ ...f, k })).filter((f) => f.state);
  const first = lit.filter((f, i) => lit.findIndex((o) => o.l.deadline === f.l.deadline) === i);
  return [...first, ...lit.filter((f) => !first.includes(f))].slice(0, n).sort((a, b) => a.k - b.k);
}

/** One open programme each at up to sixteen well-known firms: the highest lit floor with a closing date, where it can be seen. */
function tourPicks(firms) {
  return firms
    .filter((f) => FAMOUS.test(f.name))
    .sort((a, b) => b.floors.length - a.floors.length || a.name.localeCompare(b.name))
    .map((f) => f.floors.map((floor, k) => ({ l: floor.l, k, state: floor.state })).findLast((x) => x.state && x.l.deadline))
    .filter(Boolean)
    .slice(0, 16)
    .map(({ l, k }) => ({ l, k }));
}

const OWN_STAGES = ["applied", "online_test", "interview", "offer"];

/**
 * What the flight shows, from today's list:
 * - week: how many close within a week, and the three soonest (well-known firms first)
 * - firm: one well-known firm with plenty open, and a few of its floors ({ l, state, k: which floor })
 * - mine: up to sixteen programmes as an example of a tracker, one per firm;
 *   or, with `own` ({ key: status }, someone's tracker), what they've applied
 *   to that's still listed, each with its `status`
 * - stops: the shots there's something to show in, in order
 */
export function flightPlan(firms, own = null) {
  const floors = firms.flatMap((f) => f.floors.map((floor, k) => ({ ...floor, k })));
  const fame = (l) => (FAMOUS.test(l.company) ? 1 : 0);
  const closing = floors.filter((f) => f.state === 2).map((f) => f.l);
  const soonest = closing
    .sort((a, b) => fame(b) - fame(a) || a.deadline.localeCompare(b.deadline))
    .filter((l, i) => closing.findIndex((o) => o.company === l.company) === i)
    .slice(0, 3)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const count = (f, state) => f.floors.filter((x) => x.state === state).length;
  // The more different closing dates it has, the more its floors have to say.
  const dates = (f) => new Set(f.floors.filter((x) => x.state && x.l.deadline).map((x) => x.l.deadline)).size;
  const best = firms
    .filter((f) => FAMOUS.test(f.name) && count(f, 1) + count(f, 2) >= 3)
    .sort((a, b) => dates(b) - dates(a) || count(b, 1) - count(a, 1) || b.floors.length - a.floors.length || a.name.localeCompare(b.name))[0];
  const firm = best && { name: best.name, listed: best.floors.length, taking: count(best, 1) + count(best, 2), floors: spread(best.floors, 5) };
  // What they're still in for, the furthest along first (it's named first). None yet: the example.
  const going = floors
    .filter((f) => OWN_STAGES.includes(own?.[f.l.key]))
    .map(({ l, k }) => ({ l, k, status: own[l.key] }))
    .sort((a, b) => OWN_STAGES.indexOf(b.status) - OWN_STAGES.indexOf(a.status));
  const mine = going.length ? going : tourPicks(firms);
  const enough = going.length > 0 || mine.length >= 3;
  const week = { count: closing.length, soonest };
  const stops = ["hero", week.count > 0 && "week", firm && "firm", enough && "mine", floors.length > 0 && "dawn", floors.length > 0 && "day"].filter(Boolean);
  return { week, firm, mine: enough ? mine : [], yours: going.length, stops };
}

/**
 * How far along the route `y` is. `marks` are the scroll points where each
 * shot's rest starts and ends, in turn: whole even steps are a rest, odd ones
 * the way to the next (1.5 is half way from the first shot to the second).
 */
export function routeAt(marks, y) {
  if (y <= marks[0]) return 0;
  for (let i = 1; i < marks.length; i++) {
    if (y < marks[i]) return i - 1 + (y - marks[i - 1]) / (marks[i] - marks[i - 1]);
  }
  return marks.length - 1;
}

/** Which of `n` steps a rest is on, `q` (0 to 1) of the way through it. */
export const stepAt = (q, n) => Math.min(n - 1, Math.max(0, Math.round(q * (n - 1))));
