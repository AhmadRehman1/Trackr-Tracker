// /opening: what usually opens next, across all firms, by the week it opened
// last time (or the day the firm itself gives). The firm pages answer "when
// does this firm open?"; this answers "what should I be ready for?", which is
// the question from New Year on: nearly half of the spring weeks with a known
// date last season opened after it. Drawn by the Worker inside the static
// pages' frame, like /closing, from the same rows.

import { add, kindsOf, monday } from "./closing.js";
import { cycleYear, dayGroup, headFigures, kindChips, longDay, plural } from "./firms.js";
import { keep } from "./keep.js";
import { day, esc, today } from "./seo.js";
import { expectedOpening, openState } from "../app/src/lib/dates.js";

const WEEK_MS = 7 * 86_400_000;

// About a quarter of a year: this week and the twelve after it.
const WEEKS = 13;
// Later than this, a programme may well not be running this time.
const LATE_WEEKS = 10;
/** The last day the page covers: the Sunday that ends the last of its weeks. */
export const lastDay = (now = today()) => add(monday(now), WEEKS * 7 - 1);

/**
 * What isn't open yet. `next`: likely to open from today to the page's last
 * day, soonest first, as [{ l, firm, at, sure }] (`sure`: the firm gives the
 * day; otherwise it's a year on from last time). `late`: had opened by now
 * last time, as [{ l, firm, at }], the most recent first, and `veryLate` how
 * many should have opened more than LATE_WEEKS ago. And how many are likely
 * `after` the last day, or `unknown`.
 */
export const openingNext = (firms, now = today()) => keep(kept, firms, now, () => soonest(firms, now));
const kept = new WeakMap();
function soonest(firms, now) {
  const end = lastDay(now);
  const since = add(now, -LATE_WEEKS * 7);
  const next = [];
  const late = [];
  let veryLate = 0;
  let after = 0;
  let unknown = 0;
  for (const firm of firms.values()) {
    for (const l of firm.listings) {
      if (![2, 3].includes(openState(l))) continue; // may be open now, or opening later
      const at = expectedOpening(l);
      if (!at) unknown++;
      else if (at < since) veryLate++;
      else if (at < now) late.push({ l, firm, at });
      else if (at > end) after++;
      else next.push({ l, firm, at, sure: l.opening?.opens === at });
    }
  }
  const byFirm = (a, b) => a.firm.name.localeCompare(b.firm.name) || (a.l.title ?? "").localeCompare(b.l.title ?? "");
  return { next: next.sort((a, b) => a.at.localeCompare(b.at) || byFirm(a, b)), late: late.sort((a, b) => b.at.localeCompare(a.at) || byFirm(a, b)), veryLate, after, unknown };
}

/** "this week", "next week", "in 3 weeks". */
const inWeeks = (week, now) => {
  const n = Math.round((Date.parse(week) - Date.parse(monday(now))) / WEEK_MS);
  return n < 2 ? ["this week", "next week"][n] : `in ${n} weeks`;
};

/** What's likely, a week at a time: each firm once in a week, in the order they're likely to open. `from` is the page it's on. */
export function weekGroups(next, now, from) {
  const weeks = new Map();
  const said = new Map(next.map(({ l, at, sure }) => [l, sure ? `Opens ${longDay(at, now)}` : `Opened ${longDay(at, now)} last time`]));
  for (const { l, firm, at } of next) {
    const week = monday(at);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const inIt = weeks.get(week);
    if (!inIt.has(firm)) inIt.set(firm, { firm, rows: [] });
    inIt.get(firm).rows.push(l);
  }
  return [...weeks].map(([week, inIt]) => dayGroup({ id: `w-${week}`, what: "Week of", big: longDay(week, now), small: inWeeks(week, now), light: "is-dim" }, [...inIt.values()], now, from, (l) => said.get(l))).join("\n");
}

/** How many are likely each week the page covers: [{ week, n }]. */
function perWeek(next, now) {
  const n = new Map();
  for (const { at } of next) n.set(monday(at), (n.get(monday(at)) ?? 0) + 1);
  return Array.from({ length: WEEKS }, (_, i) => add(monday(now), i * 7)).map((week) => ({ week, n: n.get(week) ?? 0 }));
}

const short = (date) => day(date).replace(/ \d{4}$/, "");
const firstOfMonth = (week) => week.slice(8) <= "07";

/**
 * A tower for each week, a dark floor for each programme likely to open in
 * it: dark, as it isn't open yet. A picture of the list below, so it's hidden
 * from screen readers and skipped by Tab; pressing a week goes to it.
 */
function weekTowers(next, now) {
  const weeks = perWeek(next, now);
  // A floor is 6 high, less when a week has more than fit.
  const floor = Math.min(6, 150 / Math.max(...weeks.map((w) => w.n)));
  const towers = weeks.map(({ week, n }, i) => {
    const tall = (n * floor).toFixed(1);
    const svg = n ? `<b>${n}</b><svg width="100%" height="${tall}" viewBox="0 0 10 ${tall}" preserveAspectRatio="none"><path d="${Array.from({ length: n }, (_, f) => `M0 ${(f * floor).toFixed(1)}h10v${(floor * 0.7).toFixed(1)}H0z`).join("")}"/></svg>` : "";
    // On a phone there's room for "This week", then the first of each month.
    const inside = `${svg}<span${i && (i < 3 || !firstOfMonth(week)) ? ' class="is-minor"' : ""}>${i ? short(week) : "This week"}</span>`;
    return n ? `<a href="#w-${week}" tabindex="-1" title="${plural(n, "programme")} likely in the week of ${longDay(week, now)}">${inside}</a>` : `<i>${inside}</i>`;
  });
  return `<div class="day-towers week-towers" aria-hidden="true">${towers.join("")}</div>`;
}

/** What the link's picture is drawn from (card.js drawDays): the weeks' towers, dark, as at the top of the page. */
export function openingCard(firms, now = today()) {
  const { next } = openingNext(firms, now);
  return {
    name: next.length ? `${next.length} likely to open by ${longDay(lastDay(now), now)}` : "What opens next, week by week",
    line: next.length ? "Going by last time. A tower a week, a floor a programme." : "UK spring weeks, internships and placements",
    // There's room to name the first week of each month.
    days: perWeek(next, now).map(({ week, n }) => ({ n, light: 0, ...(firstOfMonth(week) ? { label: short(week) } : {}) })),
  };
}

export function openingMeta(firms, { now = today(), year = cycleYear() } = {}) {
  const { next } = openingNext(firms, now);
  const end = longDay(lastDay(now), now);
  return {
    title: `When ${year} spring weeks and internships open, week by week`,
    description: next.length
      ? `${next.length} UK ${kindsOf(next)} likely to open by ${end}, going by last time. Get an email when each one opens.`
      : "When UK spring weeks, internships and placements usually open, week by week, with an email when each one does.",
    ogTitle: next.length ? `${plural(next.length, "programme")} likely to open by ${end}` : "What opens next, week by week",
    ogDescription: `UK ${kindsOf(next)}, by the week they opened last time. Free on Ahmad’s Trackr.`,
  };
}

export function openingBody(firms, { now = today() } = {}) {
  const { next, late, veryLate, after, unknown } = openingNext(firms, now);
  const end = longDay(lastDay(now), now);
  const soon = add(monday(now), 13);
  const rest = [after && `${after} usually ${after === 1 ? "opens" : "open"} after ${end}`, unknown && `${unknown} ${unknown === 1 ? "isn’t" : "aren’t"} open yet and we don’t know when ${unknown === 1 ? "it" : "they"} opened last time`].filter(Boolean);
  // Each firm once, with the day its most recent one opened last time.
  const lateFirms = new Map();
  for (const { firm, at } of late) if (!lateFirms.has(firm)) lateFirms.set(firm, at);
  return `<div class="page-top closing-top opening-top night">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Opening next</p>
  <h1 id="page-title">What opens next, week by week.</h1>
  <p class="lede">${next.length ? `Going by last time, ${next.length} UK ${kindsOf(next)} open by ${end}. Firms move their dates, so start checking a week or two before.` : `Nothing we list opened between now and ${end} last time.`}</p>
  <p class="button-row"><a href="/signup" class="button" data-start>Email me when they open</a> <button type="button" class="button quiet" data-share="/opening" data-share-title="What opens next: UK ${esc(kindsOf(next))}" hidden><span class="share-said">Share</span></button></p>
</section>
${next.length ? `${weekTowers(next, now)}\n${headFigures([[next.filter(({ at }) => at <= soon).length || NaN, `likely by ${longDay(soon, now)}`, "is-dim"], [next.length, `likely by ${end}`, "is-dim"], [late.length || NaN, "later than last time"]])}
<p class="tower-key">Each tower is a week, each floor a programme likely to open in it. They’re dark because none is open yet.</p>` : ""}
</div>
<div class="firm-layout closing-layout">
<div class="firm-main">
${kindChips(next.map(({ l }) => l), { firstYears: true })}${next.length ? `<section class="firm-section" id="next" aria-labelledby="next-title">
  <h2 class="section-title" id="next-title">Likely to open <span class="count">${next.length}</span></h2>
${weekGroups(next, now, "/opening")}
</section>` : ""}
${late.length ? `<section class="closing-rest" aria-labelledby="late-title">
  <h2 class="section-title" id="late-title">Later than last time <span class="count">${late.length}</span></h2>
  <p>These had opened by now last time, on the day beside each, so any of them could be next. Each firm’s page has “Tell me when it opens”.${veryLate ? ` Another ${veryLate} ${veryLate === 1 ? "is" : "are"} more than ${LATE_WEEKS} weeks late, and may not be running this time.` : ""}</p>
  <ul class="list-firms">${[...lateFirms].map(([firm, at]) => `<li><a href="/firms/${firm.slug}">${esc(firm.name)}</a> <span class="count">${short(at)}</span></li>`).join("")}</ul>
</section>` : ""}
<section class="closing-rest" aria-labelledby="rest-title">
  <h2 class="section-title" id="rest-title">Not here?</h2>
  <p>${rest.length ? `Another ${rest.join(", and ")}. ` : ""}<a href="/opportunities?type=all">See everything we list</a>, or <a href="/closing">what’s closing, day by day</a>.</p>
</section>
</div>
</div>`;
}
