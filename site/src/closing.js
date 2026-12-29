// /closing: every programme with a closing date in the next five or six
// weeks, across all firms, by the day it closes. The firm pages answer "when
// does this firm close?"; this answers "what's closing this week?", which
// is what gets sent round a course group chat. Drawn by the Worker inside the
// static pages' frame, like the firm pages, from the same rows.

import { dayGroup, headFigures, inDays, KINDS, kindChips, LIGHT, lightOf, longDay, plural } from "./firms.js";
import { keep } from "./keep.js";
import { day, esc, isOpen, today } from "./seo.js";

const DAY_MS = 86_400_000;
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const add = (date, days) => iso(Date.parse(date) + days * DAY_MS);
/** The Monday of a day's week. */
export const monday = (date) => add(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** The last day the page covers: the Sunday that ends the fifth week after this one. */
export const until = (now = today()) => add(monday(now), 5 * 7 + 6);

/** What closes from today to `until`, soonest first: [{ l, firm }]. `later` counts what closes after that. */
export const closingSoon = (firms, now = today()) => keep(kept, firms, now, () => soonest(firms, now));
const kept = new WeakMap();
function soonest(firms, now) {
  const end = until(now);
  const rows = [];
  let later = 0;
  for (const firm of firms.values()) {
    for (const l of firm.listings) {
      if (!l.deadline || !isOpen(l, now)) continue;
      if (l.deadline > end) later++;
      else rows.push({ l, firm });
    }
  }
  rows.sort((a, b) => a.l.deadline.localeCompare(b.l.deadline) || a.firm.name.localeCompare(b.firm.name) || (a.l.title ?? "").localeCompare(b.l.title ?? ""));
  return { rows, later };
}

/** "This week", "Next week", then "4 to 10 January", "28 December to 3 January". */
function weekName(start, now) {
  const weeks = Math.round((Date.parse(start) - Date.parse(monday(now))) / DAY_MS / 7);
  if (weeks < 2) return ["This week", "Next week"][weeks];
  const end = add(start, 6);
  const [from, to] = [longDay(start, start), longDay(end, end)];
  return `${start.slice(0, 7) === end.slice(0, 7) ? from.split(" ")[0] : from} to ${to}`;
}

/**
 * A tower for each day, a floor for each programme that closes on it. A
 * picture of the list below, which says the same in words, so it's hidden from
 * screen readers and skipped by Tab; pressing a day goes to it.
 */
export function dayTowers(rows, now) {
  const n = new Map();
  for (const { l } of rows) n.set(l.deadline, (n.get(l.deadline) ?? 0) + 1);
  const most = Math.max(...n.values());
  // A floor is 5 high, less when a day has more than fit.
  const floor = Math.min(5, 170 / most);
  const days = [];
  for (let date = now; date <= until(now); date = add(date, 1)) {
    const count = n.get(date) ?? 0;
    const tall = (count * floor).toFixed(1);
    const svg = count ? `<svg width="100%" height="${tall}" viewBox="0 0 10 ${tall}" preserveAspectRatio="none"><path d="${Array.from({ length: count }, (_, i) => `M0 ${(i * floor).toFixed(1)}h10v${(floor * 0.7).toFixed(1)}H0z`).join("")}"/></svg>` : "";
    const label = date === now ? "Today" : date === monday(date) && Date.parse(date) - Date.parse(now) > 3 * DAY_MS ? day(date).replace(/ \d{4}$/, "") : "";
    const inside = `${svg}${label ? `<span>${label}</span>` : ""}`;
    const cls = (Date.parse(date) - Date.parse(now)) / DAY_MS <= 7 ? ' class="is-hot"' : "";
    days.push(count ? `<a${cls} href="#d-${date}" tabindex="-1" title="${plural(count, "programme")} ${count === 1 ? "closes" : "close"} on ${longDay(date, now)}">${inside}</a>` : `<i>${inside}</i>`);
  }
  return `<div class="day-towers" aria-hidden="true">${days.join("")}</div>`;
}

/** The kinds that are closing (or, in opening.js, on their way), as words: "spring weeks, internships and placements". */
export function kindsOf(rows) {
  const words = KINDS.filter((k) => rows.some(({ l }) => k.kinds.includes(l.kind))).map((k) => k.plural).slice(0, 4);
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "programmes");
}

/** What the link's picture is drawn from (card.js drawDays): the day's towers as at the top of the page, with the figures. */
export function closingCard(firms, now = today()) {
  const { rows } = closingSoon(firms, now);
  const n = new Map();
  for (const { l } of rows) n.set(l.deadline, (n.get(l.deadline) ?? 0) + 1);
  const week = rows.filter(({ l }) => lightOf(l, now) === 2).length;
  const by = longDay(until(now), now);
  const days = [];
  for (let date = now; date <= until(now); date = add(date, 1)) {
    days.push({ n: n.get(date) ?? 0, hot: (Date.parse(date) - Date.parse(now)) / DAY_MS <= 7, ...(date === monday(date) ? { label: day(date).replace(/ \d{4}$/, "") } : {}) });
  }
  const closes = (count) => `${count} ${count === 1 ? "closes" : "close"}`;
  return {
    name: week ? `${closes(week)} within a week` : rows.length ? `${closes(rows.length)} by ${by}` : "What’s closing, day by day",
    line: !rows.length ? "UK spring weeks, internships and placements" : week === rows.length ? "A tower for each day, a floor for each programme" : week ? `${rows.length} by ${by}. A tower a day, a floor a programme.` : "A tower for each day, a floor for each programme",
    days,
  };
}

export function closingMeta(firms, { now = today() } = {}) {
  const { rows } = closingSoon(firms, now);
  const [from, to] = [now, until(now)].map((d) => MONTH.format(Date.parse(d)));
  // From late in a month it reaches the month after next, so there's one in between to allow for.
  const between = Number(until(now).slice(5, 7)) - Number(now.slice(5, 7));
  const months = from === to ? `in ${from}` : (between + 12) % 12 > 1 ? `from ${from} to ${to}` : `in ${from} and ${to}`;
  const by = longDay(until(now), now);
  const week = rows.filter(({ l }) => lightOf(l, now) === 2).length;
  return {
    title: `Spring weeks and internships closing ${months}`,
    description: `${rows.length} UK ${kindsOf(rows)} for students close by ${by}${week ? `, ${week} of them within a week` : ""}. Every one by the day it closes, with links to apply. Updated through the day.`,
    ogTitle: week ? `${plural(week, "programme")} ${week === 1 ? "closes" : "close"} within a week` : `${plural(rows.length, "programme")} ${rows.length === 1 ? "closes" : "close"} by ${by}`,
    ogDescription: `UK ${kindsOf(rows)}, by the day they close, with links to apply. Free on Ahmad’s Trackr.`,
  };
}

export function closingBody(firms, { now = today() } = {}) {
  const { rows, later } = closingSoon(firms, now);
  const end = longDay(until(now), now);
  const soon = rows.filter(({ l }) => lightOf(l, now) === 2).length;
  // Weeks, then the days in each, then the firms in each day.
  const weeks = new Map();
  for (const { l, firm } of rows) {
    const start = monday(l.deadline);
    if (!weeks.has(start)) weeks.set(start, new Map());
    const days = weeks.get(start);
    if (!days.has(l.deadline)) days.set(l.deadline, []);
    const day = days.get(l.deadline);
    if (day.at(-1)?.firm === firm) day.at(-1).rows.push(l);
    else day.push({ firm, rows: [l] });
  }
  const sections = [...weeks].map(([start, days]) => {
    const id = `w-${start}`;
    const n = [...days.values()].flat().reduce((sum, d) => sum + d.rows.length, 0);
    return `<section class="firm-section" id="${id}" aria-labelledby="${id}-title">
  <h2 class="section-title" id="${id}-title">${weekName(start, now)} <span class="count">${n}</span></h2>
${[...days].map(([date, list]) => dayGroup({ id: `d-${date}`, what: WEEKDAY.format(Date.parse(date)), big: longDay(date, now), small: inDays(date, now), light: LIGHT[lightOf(list[0].rows[0], now)] }, list, now)).join("\n")}
</section>`;
  });
  return `<div class="page-top closing-top night">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Closing soon</p>
  <h1 id="page-title">What’s closing, day by day.</h1>
  <p class="lede">${rows.length ? `${rows.length} UK ${kindsOf(rows)} close by ${end}. Firms can close early, so don’t leave it to the last day.` : `Nothing we list has a closing date before ${end}.`}</p>
  <p class="button-row"><a href="/signup" class="button" data-start>Email me before they close</a> <button type="button" class="button quiet" data-share="/closing" data-share-title="What’s closing soon: UK ${esc(kindsOf(rows))}" hidden><span class="share-said">Share</span></button></p>
</section>
${rows.length ? `${dayTowers(rows, now)}\n${headFigures([[soon || NaN, soon === 1 ? "closes within a week" : "close within a week", "is-hot"], [rows.length, `close by ${end}`, "is-lit"]])}
<p class="tower-key">Each tower is a day, each floor a programme that closes on it, red if that’s within a week.</p>` : ""}
</div>
<div class="firm-layout closing-layout">
<div class="firm-main">
${kindChips(rows.map(({ l }) => l), { firstYears: true })}${sections.join("\n")}
<section class="closing-rest" aria-labelledby="rest-title">
  <h2 class="section-title" id="rest-title">Not here?</h2>
  <p>${later ? `${later === 1 ? "Another closes" : `Another ${later} close`} after ${end}. ` : ""}Some programmes take applications until they’re full, and some don’t give a closing date. <a href="/opening">What opens next</a> has what isn’t open yet, or <a href="/opportunities?type=all">see every programme</a>, or <a href="/firms">look up a firm</a>.</p>
</section>
</div>
</div>`;
}
