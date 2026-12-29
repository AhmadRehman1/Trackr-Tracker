// A page for each firm (/firms/<slug>) and an A to Z of them (/firms):
// what it has open, closing dates, what the application usually involves,
// and a link to sign up. Students search for exactly this ("goldman sachs
// spring week 2027"), so these pages are how most people find the site.
//
// They're drawn by the Worker from the same listings as the app, inside the
// static pages' own header and footer (taken from faq.html, so the menus
// never differ). `?l=<key>` is a share link to one listing: the page shows
// it first and the link preview names it.

import { replyIn } from "../app/src/lib/reply-time.js";
import { MIN_PEOPLE } from "./timings.js";
import { namesAFirm, slugOf } from "../app/src/lib/firms.js";
import { CALLED } from "../app/src/lib/firm-names.js";
import { firstYearsOf, WIDE_KINDS } from "../app/src/lib/tags.js";
import { awaitsDate, deadlineStatus, displayTitle, expectedOpening } from "../app/src/lib/dates.js";
import { FIRMS, firmTests } from "../../src/firm-tests.js";
import { companyKey, firmDisplayName } from "../../src/filters.js";
import { PROVIDERS } from "../../src/practice.js";
import { drillsFor } from "../../src/firm-drills.js";
import { plotSvg, towerSvg } from "./tower.js";
import { day, esc, isOpen, isPast, nextDate, today } from "./seo.js";

export { namesAFirm, slugOf };

// Other names the job sites use for a firm (by slug), so each firm has one page.
const ALIASES = {
  jpmc: "J.P. Morgan",
  jpmorganchase: "J.P. Morgan",
  "jpmorgan-chase-and-co": "J.P. Morgan",
  "mgpru-mandgprudential": "M&G",
  "qube-rt": "Qube Research & Technologies",
  "financial-conduct-authority-fca": "FCA",
  "financial-conduct-authority": "FCA",
  "credit-agricole-cib": "Crédit Agricole",
  "mufg-bank-ltd": "MUFG",
  "mufg-bank": "MUFG",
  "bny-mellon": "BNY",
  "the-bank-of-new-york-mellon-corporation": "BNY",
  "the-bank-of-new-york-mellon": "BNY",
  "bank-of-new-york-mellon": "BNY",
  td: "TD Securities",
  "td-bank-group": "TD Securities",
  "td-bank": "TD Securities",
  "capgemini-uk": "Capgemini",
  "sw-group": "S&W",
  sw: "S&W",
  "aon-corporation": "Aon",
  mbdacareers: "MBDA",
  // Renamed or split (src/hand-checked.js): the old name's page goes to the new one.
  gunvor: "Centalion (formerly Gunvor)",
  "siemens-energy": "Omterra (formerly Siemens Energy)",
  "general-electric": "GE Vernova",
};

// Legal endings that don't change which firm it is.
const ENDING = /(,?\s+(ltd\.?|limited|plc|inc\.?|llp|llc|corporation|corp\.?))+\s*$/i;

/** The name a firm's page goes by. */
export function firmName(company) {
  const name = String(company ?? "").trim();
  const known = firmTests(name);
  if (known) return known.name;
  const alias = ALIASES[slugOf(name)] ?? firmDisplayName(companyKey(name));
  if (alias) return firmTests(alias)?.name ?? alias;
  return name.replace(ENDING, "").trim() || name;
}

// The app's tabs (TYPES in site/app/src/lib/constants.js, which can't be
// loaded here: it reads the page's address), in the same order.
const TYPES = [
  { id: "spring", label: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", label: "Insight", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "internships", label: "Internships", kinds: ["Summer internship", "Off-cycle internship", "Internship", "Vacation scheme"] },
  { id: "placements", label: "Placements", kinds: ["Placement"] },
  { id: "work", label: "Work experience", kinds: ["Work experience"] },
  { id: "events", label: "Events", kinds: ["Event"] },
];

// The tabs' kinds as words for a headline: "spring weeks", "internships".
const PLURAL = { spring: "spring weeks", insight: "insight days", internships: "internships", placements: "placements", work: "work experience", events: "events" };

/** The same kinds with those words, for a page about more than one firm (closing.js). */
export const KINDS = TYPES.map((t) => ({ ...t, plural: PLURAL[t.id] }));

/** The recruiting year students search for: from August, next year's programmes. */
export function cycleYear(now = new Date()) {
  return now.getUTCMonth() >= 7 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/**
 * Every firm with a page: { slug, name, listings, known } by slug, plus
 * `aliases` (another spelling's slug -> the page's slug). Firms with open or
 * upcoming listings, the firms whose tests we've researched even when
 * nothing is listed (their pages say when to look out), and every firm
 * listed before (`everListed`, company names): once Google has a firm's
 * page it stays, saying nothing is open, rather than going missing when the
 * last listing closes, since most firms open again the next year.
 */
export function firmsOf(listings, everListed = []) {
  const firms = new Map();
  const aliases = new Map();
  const add = (name, known) => {
    const slug = slugOf(name);
    if (!slug) return null;
    if (!firms.has(slug)) firms.set(slug, { slug, name, listings: [], known: !!known, names: new Map() });
    return firms.get(slug);
  };
  for (const f of FIRMS) add(f.name, true);
  for (const company of everListed) {
    if (!namesAFirm(company)) continue;
    const firm = add(firmName(company), false);
    if (!firm) continue;
    firm.past = true;
    // The spelling it was listed under ("state-street-corporation") keeps
    // sending you on, after the listing that gave it closes: Google and
    // people's links still have it.
    const own = slugOf(company);
    if (own && own !== firm.slug) aliases.set(own, firm.slug);
  }
  const now = today();
  for (const l of listings) {
    // A board's number ("3173"), a job title ("Summer Analyst") or "Unknown
    // company" is no firm: listed, but no page (and no link to one, as the app agrees).
    if (!namesAFirm(l.company) || isPast(l, now)) continue;
    const name = firmName(l.company);
    const firm = add(name, false);
    if (!firm) continue;
    firm.listings.push(l);
    firm.names.set(l.company, (firm.names.get(l.company) ?? 0) + 1);
    const own = slugOf(l.company);
    if (own && own !== firm.slug) aliases.set(own, firm.slug);
  }
  // An old name ("gunvor") sends you on to the firm's page now, where there is one.
  for (const [slug, name] of Object.entries(ALIASES)) {
    const target = slugOf(firmName(name));
    if (target !== slug && !firms.has(slug) && hasPage(firms.get(target))) aliases.set(slug, target);
  }
  for (const firm of firms.values()) {
    // A firm we haven't researched is named the way its listings mostly spell it.
    if (!firm.known && firm.names.size) firm.name = firmName([...firm.names].sort((a, b) => b[1] - a[1])[0][0]);
    firm.listings.sort((a, b) => Number(isOpen(b, now)) - Number(isOpen(a, now)) || nextDate(a).localeCompare(nextDate(b)) || (a.title ?? "").localeCompare(b.title ?? ""));
    delete firm.names;
  }
  // The other spellings that lead to a firm, for finding it by them ("jpmc") on the A to Z.
  for (const [slug, target] of aliases) if (firms.has(target)) (firms.get(target).also ??= []).push(slug);
  return { firms, aliases };
}

/** The firms the A to Z and the sitemap list: everything with a page. */
/** Whether a firm gets a page: listings now, researched, or listed before. */
export const hasPage = (f) => !!(f && (f.listings.length || f.known || f.past));

export const listedFirms = (firms) => [...firms.values()].filter(hasPage).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

/**
 * The firm pages search engines are told about: only firms with something
 * listed. A page saying "nothing listed right now" stays up for anyone who
 * has it, but is marked noindex, so it isn't a thin page in Google.
 */
export const indexedFirms = (firms) => listedFirms(firms).filter((f) => f.listings.length > 0);

const typeOf = (l) => TYPES.find((t) => t.kinds?.includes(l.kind)) ?? null;
const anchor = (key) => `l-${String(key).replace(/[^A-Za-z0-9_-]/g, "-")}`;
const titleOf = (l) => displayTitle(l) || l.kind || "Programme";
const external = (url) => /^https?:\/\//i.test(url ?? "");

/** "spring weeks, internships and placements" for what a firm has listed. */
function whatItHas(firm) {
  const ids = TYPES.filter((t) => firm.listings.some((l) => t.kinds.includes(l.kind))).map((t) => PLURAL[t.id]);
  const words = ids.length ? ids.slice(0, 3) : ["spring weeks", "internships", "placements"];
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0];
}

const soon = (iso, now) => (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${now}T00:00:00Z`)) / 86_400_000 <= 7;
/** How a programme is lit, as everywhere on the site (Skyline.jsx lightOf): 2 in its last week, 1 taking applications, 0 not open (yet). */
export const lightOf = (l, now) => (!isOpen(l, now) ? 0 : l.deadline && soon(l.deadline, now) ? 2 : 1);
export const LIGHT = ["is-dim", "is-lit", "is-hot"];

function whenOf(l, now) {
  if (l.deadline) return { text: `Closes ${day(l.deadline)}`, urgent: soon(l.deadline, now) };
  if (l.eventDate) return { text: day(l.eventDate), urgent: false };
  // No date anywhere: say so, rather than leave it looking open (dates.js deadlineStatus).
  const status = deadlineStatus(l).id;
  if (status === "rolling") return { text: "Rolling, no fixed deadline", urgent: false };
  if (status === "unconfirmed") return { text: "Closing date not confirmed", urgent: false };
  // Last year it had opened by now: it may well be open, so say check.
  if (status === "due") return { text: "May be open now, check the firm’s page", urgent: false };
  return null;
}

// No closing date anywhere and not rolling: shown as "date not confirmed", not open or opening later.
const unconfirmed = (l, now) => !isOpen(l, now) && deadlineStatus({ ...l, active: l.active ?? true }).id === "unconfirmed";
// Not taking applications yet ("Opening soon", or "May be open now" going by last year).
const notYet = (l) => ["opening", "due"].includes(deadlineStatus({ ...l, active: l.active ?? true }).id);

const daysTo = (date, now) => Math.round((Date.parse(date) - Date.parse(now)) / 86_400_000);
/** "15 January", with the year when it's most of a year away. */
export const longDay = (iso, now) => (Math.abs(daysTo(iso, now)) > 300 ? LONG_YEAR : LONG).format(new Date(`${iso}T00:00:00Z`));
// Made once each: making one for every date is most of a page's CPU time (as DAY in seo.js).
const LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const LONG_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const inDays = (iso, now) => {
  const n = daysTo(iso, now);
  return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
};
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** What applying takes, in order: "Send CV, cover letter", then "Online test", "Interview". From the listing's own steps, where it has any. */
function stepsOf(l) {
  const together = (text) => text.split(" · ").map((w, i) => (i ? lowerFirst(w) : w)).join(", ");
  return [l.apply?.applyWith && `Send ${lowerFirst(l.apply.applyWith)}`, ...(l.apply?.then ?? "").split(" → ")].filter(Boolean).map(together);
}

const SHARE_ICON = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 12V3M6.5 6L10 2.5L13.5 6M5 9H4v8h12V9h-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** What's said under a programme's name: its kind, whether first years can apply, where and when. `dated`: its closing date too. */
function detailsOf(l, now, dated = false) {
  const when = whenOf(l, now);
  // An internship or placement says whether first years can apply (src/years.js), when it's known; anything else, only if they can't.
  const years = { yes: WIDE_KINDS.includes(l.kind) ? "Open to first years" : null, no: "Not for first years" }[firstYearsOf(l)] ?? null;
  // Its other details, without what the page says elsewhere (and every one is in the UK).
  const said = (l.details ?? "")
    .split("·")
    .map((part) => part.trim().replace(/, (United Kingdom|UK)$/, ""))
    // The day it opens is its heading (or said first, opening.js), except on its own.
    .filter((part) => part && !/^(Register interest|Not open yet|Rolling deadline)/.test(part) && (dated || !/^Opens \d/.test(part)));
  // The day it's on, unless its heading or its own details say so ("London, 7–9 April 2027").
  const sayDay = l.eventDate && (l.deadline || l.kind !== "Event") && !said.some((part) => part.includes(longDay(l.eventDate, now).split(" ")[1]));
  const early = l.deadline && deadlineStatus(l).id === "closingEarly" ? "May close early" : null;
  return [dated ? (when?.text ?? (notYet(l) ? "Opening later" : null)) : null, sayDay ? `${l.kind} on ${longDay(l.eventDate, now)}` : l.kind, years, ...said, early].filter(Boolean);
}

const titleHtml = (l) => (external(l.url) ? `<a class="title" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(titleOf(l))}<span class="visually-hidden"> (opens in a new tab)</span></a>` : `<span class="title">${esc(titleOf(l))}</span>`);
const metaHtml = (details) => (details.length ? `<p class="meta">${details.map(esc).join("\u00a0· ")}</p>` : "");

/**
 * "Tell me when it opens", or "Remind me before it closes" on what's open
 * with two days or more left (the last reminder is at 6pm the evening
 * before; site/app/src/lib/follow.js), or "Remind me if it gets a closing
 * date" on what gives none: a link to sign up that follows it (nav.js adds
 * where the visit came from, `from`); share.js makes it follow straight away
 * for someone with a tracker on this device.
 */
function followHtml(l, from, now) {
  const later = notYet(l);
  const closes = isOpen(l, now) && l.deadline && daysTo(l.deadline, now) >= 2;
  const undated = !later && !closes && awaitsDate(l);
  if (!later && !closes && !undated) return "";
  return `<p class="follow-line"><a class="follow-toggle" href="/signup?from=${encodeURIComponent(from)}&amp;follow=${encodeURIComponent(l.key)}${closes ? "&amp;closes=1" : undated ? "&amp;closes=date" : ""}" rel="nofollow" data-follow="${esc(l.key)}"${closes ? " data-closes" : undated ? ' data-closes="date"' : ""}>${closes ? "Remind me before it closes" : undated ? "Remind me if it gets a closing date" : "Tell me when it opens"}<span class="visually-hidden">: ${esc(titleOf(l))}</span></a></p>`;
}

/**
 * One programme. Its date is its group's heading, so it isn't said here
 * (`dated` says it: the listing someone was sent stands on its own).
 */
function row(l, firm, now, { shared = false, dated = false, id = true } = {}) {
  const when = whenOf(l, now);
  const open = isOpen(l, now);
  const steps = open ? stepsOf(l) : [];
  const share = `/firms/${firm.slug}?l=${encodeURIComponent(l.key)}`;
  return `<li class="firm-row ${LIGHT[lightOf(l, now)]}${shared ? " is-shared" : ""}"${id ? ` id="${anchor(l.key)}"` : ""} data-type="${typeOf(l)?.id ?? "other"}">
  <div class="firm-row-main">${titleHtml(l)}${metaHtml(detailsOf(l, now, dated))}${steps.length ? `<ol class="apply-steps" aria-label="How you apply">${steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}</div>
  ${followHtml(l, `/firms/${firm.slug}`, now)}
  ${external(l.url) && (!notYet(l) || isDue(l)) ? `<span class="firm-go" aria-hidden="true"><span>${open ? "Apply" : ""}</span></span>` : ""}
  <button type="button" class="share-button" data-share="${esc(share)}" data-share-title="${esc(`${firm.name}: ${titleOf(l)}`)}"${when ? ` data-share-when="${esc(when.text)}"` : ""} hidden>${SHARE_ICON}<span class="share-said">Share</span><span class="visually-hidden"> ${esc(titleOf(l))}</span></button>
</li>`;
}

/** Listings under one heading each: [{ id, what, big, small, rows }] by what `of` says of a listing, in the order met. */
function grouped(rows, of) {
  const groups = new Map();
  for (const l of rows) {
    const g = of(l);
    if (!groups.has(g.id)) groups.set(g.id, { ...g, rows: [] });
    groups.get(g.id).rows.push(l);
  }
  return [...groups.values()];
}

const dateHead = (g) => `<h3 class="date-head${g.light ? ` ${g.light}` : ""}">${g.what ? `<span class="date-what">${esc(g.what)}</span> ` : ""}<span class="date-big">${esc(g.big)}</span>${g.small ? ` <span class="date-small">${esc(g.small)}</span>` : ""}</h3>`;

const dateGroup = (g, firm, now, sharedKey) => `<div class="date-group">
  ${dateHead(g)}
  <ul class="firm-rows">
${g.rows.map((l) => row(l, firm, now, { shared: l.key === sharedKey })).join("\n")}
  </ul>
</div>`;

/** What closes on one day, whichever firm it is (/closing, and lists.js): `firms` is [{ firm, rows }], each named once; `from` is the page it's on, and `say` anything more to say of one (opening.js). */
export const dayGroup = (g, firms, now, from = "/closing", say = () => null) => `<div class="date-group" id="${g.id}">
  ${dateHead(g)}
  <div class="day-firms">
${firms
  .map(
    ({ firm, rows }) => `<div class="day-firm"><h4><a href="/firms/${firm.slug}">${esc(firm.name)}</a></h4>
<ul>${rows.map((l) => `<li class="firm-row" data-type="${typeOf(l)?.id ?? "other"}"${forFirstYears(l) ? " data-first" : ""}><div class="firm-row-main">${titleHtml(l)}${metaHtml([say(l), ...detailsOf(l, now)].filter(Boolean))}</div>${followHtml(l, from, now)}</li>`).join("\n")}</ul></div>`,
  )
  .join("\n")}
  </div>
</div>`;

/*
 * The page's sections: where a programme stands, one heading each. Each gives
 * { rows, html }, its programmes in the order they're shown, since the firm's
 * tower stacks its floors in that order; null when it has none.
 */

/** Taking applications, by closing date, soonest first; the rolling ones last. */
function openSection(open, firm, now, sharedKey) {
  if (!open.length) return null;
  const dated = open.filter((l) => l.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const rolling = open.filter((l) => !l.deadline);
  const groups = grouped([...dated, ...rolling], (l) =>
    l.deadline
      ? { id: l.deadline, what: "Closes", big: longDay(l.deadline, now), small: inDays(l.deadline, now), light: LIGHT[lightOf(l, now)] }
      : { id: "rolling", what: "Deadline", big: "Rolling", small: "read as they arrive, so apply early", light: LIGHT[1] },
  );
  const credit = open.find((l) => stepsOf(l).length && l.apply?.credit)?.apply.credit;
  const html = `<section class="firm-section" id="taking" aria-labelledby="open-title">
  <h2 class="section-title" id="open-title">Taking applications <span class="count">${open.length}</span></h2>
${groups.map((g) => dateGroup(g, firm, now, sharedKey)).join("\n")}
  ${credit ? `<p class="firm-credit">${esc(credit)}</p>` : ""}
</section>`;
  return { rows: groups.flatMap((g) => g.rows), html };
}

const isDue = (l) => deadlineStatus(l).id === "due";

/** Events with a day of their own and no closing date for signing up, by that day. */
function eventsSection(events, firm, now, sharedKey) {
  if (!events.length) return null;
  const groups = grouped([...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate)), (l) => ({ id: l.eventDate, what: "On", big: longDay(l.eventDate, now), small: inDays(l.eventDate, now) }));
  const html = `<section class="firm-section" id="events" aria-labelledby="events-title">
  <h2 class="section-title" id="events-title">Coming up <span class="count">${events.length}</span></h2>
  <p class="section-lede">Places can go before the day, so sign up early on ${esc(firm.name)}’s page.</p>
${groups.map((g) => dateGroup(g, firm, now, sharedKey)).join("\n")}
</section>`;
  return { rows: groups.flatMap((g) => g.rows), html };
}

/** Not seen open yet, though by now last year it was. */
function dueSection(due, firm, now, sharedKey) {
  if (!due.length) return null;
  const html = `<section class="firm-section" id="due" aria-labelledby="due-title">
  <h2 class="section-title" id="due-title">May be open now <span class="count">${due.length}</span></h2>
  <p class="section-lede">${due.length === 1 ? "It" : "They"} had opened by now last year, so check ${esc(firm.name)}’s page.</p>
  <ul class="firm-rows">
${due.map((l) => row(l, firm, now, { shared: l.key === sharedKey })).join("\n")}
  </ul>
</section>`;
  return { rows: due, html };
}

/** Opening later, by when it's expected, going by last year. */
function laterSection(later, firm, now, sharedKey) {
  if (!later.length) return null;
  // Past last year's date and still shut (someone has looked, or it'd be "may be open now").
  const late = (l) => (expectedOpening(l) ?? now) < now;
  const at = (l) => (late(l) ? "0" : (expectedOpening(l) ?? "9999"));
  const groups = grouped([...later].sort((a, b) => at(a).localeCompare(at(b))), (l) => {
    const date = expectedOpening(l);
    if (late(l)) return { id: "late", big: "Later than last year", small: "not open when we checked" };
    if (!date) return { id: "later", big: "No date yet", small: "we’ll see it when it opens" };
    if (l.opening?.opens) return { id: `on-${date}`, what: "Opens", big: longDay(date, now), small: inDays(date, now) };
    return { id: date, what: "Likely", big: longDay(date, now), small: "going by last year" };
  });
  const html = `<section class="firm-section" id="later" aria-labelledby="later-title">
  <h2 class="section-title" id="later-title">Opening later <span class="count">${later.length}</span></h2>
${groups.map((g) => dateGroup(g, firm, now, sharedKey)).join("\n")}
</section>`;
  return { rows: groups.flatMap((g) => g.rows), html };
}

// How many programmes with no date show before "Show the other N".
const UNDATED_FIRST = 6;

/** Listed with no closing date anywhere: said once, then a plain list. */
function undatedSection(rows, firm, now, sharedKey) {
  if (!rows.length) return null;
  const order = (l) => TYPES.findIndex((t) => t === typeOf(l));
  const sorted = [...rows].sort((a, b) => order(a) - order(b) || titleOf(a).localeCompare(titleOf(b)));
  // Plain lines, unless one or two are all the firm has.
  const plain = rows.length > 3 || firm.listings.length > rows.length;
  const list = (ls) => `<ul class="firm-rows${plain ? " is-plain" : ""}">
${ls.map((l) => row(l, firm, now, { shared: l.key === sharedKey })).join("\n")}
  </ul>`;
  // One left over isn't worth a button.
  const first = sorted.length > UNDATED_FIRST + 1 ? sorted.slice(0, UNDATED_FIRST) : sorted;
  const rest = sorted.slice(first.length);
  const html = `<section class="firm-section" id="undated" aria-labelledby="undated-title">
  <h2 class="section-title" id="undated-title">Closing date not confirmed <span class="count">${rows.length}</span></h2>
  <p class="section-lede">${rows.length === 1 ? "It’s listed, but we haven’t found a closing date anywhere. It" : "These are listed, but we haven’t found a closing date for them anywhere. They"} may be open now, so check ${esc(firm.name)}’s page.</p>
  ${list(first)}
  ${rest.length ? `<details class="more-rows"><summary>Show the other ${rest.length}</summary>\n${list(rest)}</details>` : ""}
</section>`;
  return { rows: sorted, html };
}

/* ----- Firms like it ----- */

// A kind of firm (src/tags.js) as a heading has it, and the kinds that count as the same.
const FIRMS_LIKE = {
  Bank: "Banks",
  "Boutique bank": "Boutique banks",
  "Trading firm": "Trading firms",
  "Hedge fund": "Hedge funds",
  "Asset manager": "Asset managers",
  "Private equity or VC": "Private equity and VC firms",
  "Big Four": "Accountancy firms",
  "Accountancy firm": "Accountancy firms",
  "Tech company": "Tech companies",
  Consultancy: "Consultancies",
  Insurer: "Insurers",
  Fintech: "Fintechs",
  "Exchange or data firm": "Exchanges and data firms",
  "Public sector": "Public sector employers",
};

/** What kind of firm it is, by most of its listings' tags: "Hedge fund", or null. */
function kindOfFirm(firm) {
  const n = new Map();
  for (const l of firm.listings) for (const t of l.tags ?? []) if (FIRMS_LIKE[t]) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const LIKE = 4;

/** Four more firms taking applications: the same kind of firm, else firms with the same kind of programme open. */
function likeSection(firm, firms, now) {
  if (!firms) return "";
  const open = openFirms([...firms.values()].filter((f) => f !== firm), now);
  const kind = kindOfFirm(firm);
  const same = kind ? open.filter(({ f }) => FIRMS_LIKE[kindOfFirm(f)] === FIRMS_LIKE[kind]) : [];
  const types = new Set(firm.listings.map((l) => typeOf(l)).filter(Boolean));
  const type = TYPES.find((t) => types.has(t));
  const alike = type ? open.filter((r) => r.open.some((l) => typeOf(l) === type)) : [];
  const [title, rows] =
    same.length >= 2 ? [`${FIRMS_LIKE[kind]} taking applications now`, same] : alike.length >= 2 ? [`Other firms with ${PLURAL[type.id]} open`, alike] : ["Other firms taking applications now", open];
  if (!rows.length) return "";
  return `<section class="firm-like" aria-labelledby="like-title">
  <h2 class="section-title" id="like-title">${esc(title)}</h2>
  <ul class="open-grid">
${rows.slice(0, LIKE).map((r) => openCard(r, now)).join("\n")}
  </ul>
  <p class="firm-back"><a href="/firms">Every firm, A to Z</a></p>
</section>`;
}

/** "Usually replies about 12 days after you apply", once enough people have shared theirs (timings.js). */
const replyLine = (firm, days) =>
  days ? `<p class="firm-reply"><strong>Usually replies in about ${replyIn(days)}</strong> <span>From applying to hearing back, going by at least ${MIN_PEOPLE} students who shared theirs from their own trackers. Plenty hear later, or not at all.</span></p>` : "";

function applySection(firm, replies) {
  const info = FIRMS.find((f) => f.name === firm.name);
  if (!info)
    return `<section class="firm-section firm-apply" aria-labelledby="apply-title">
  <h2 class="section-title" id="apply-title">Get ready to apply</h2>
  <p class="section-lede">We haven’t checked what ${esc(firm.name)}’s application involves. Many firms start with an online test or a video interview, and both get easier with practice.</p>
  <ul class="firm-links"><li><a href="/practice">Free practice tests</a></li><li><a href="/test-prep">What other firms ask for</a></li></ul>
  ${replyLine(firm, replies)}
</section>`;
  const tests = info.tests.filter((t) => t !== "own");
  const practice = PROVIDERS.filter((p) => tests.includes(p.name) && p.url);
  // Its own name isn't said again on its own page: "Goldman Sachs: how to prepare".
  const own = (label) => (label.startsWith(`${info.name}: `) ? label.slice(info.name.length + 2) : label);
  const links = [...info.prep, ...practice].map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(own(p.label).replace(/^./, (c) => c.toUpperCase()))}</a></li>`).join("");
  const drills = drillsFor(info.name);
  // The test preparation page's own anchor for the firm (site/app/src/pages/TestPrep.jsx).
  const prepId = info.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `<section class="firm-section firm-apply" aria-labelledby="apply-title">
  <h2 class="section-title" id="apply-title">What the application involves</h2>
  <p class="section-lede">${esc(info.what)}</p>
  ${tests.length ? `<p class="firm-tests"><span class="label">Usually</span> ${tests.map(esc).join(" · ")}</p>` : ""}
  ${drills ? `<h3 class="firm-apply-head">Practise it here, free</h3>\n  <ul class="firm-links">${drills.drills.map((d) => `<li><a href="/practice/${d.slug}">${esc(d.name)}</a></li>`).join("")}</ul>` : ""}
  ${links ? `<h3 class="firm-apply-head">Official advice and practice</h3>\n  <ul class="firm-links">${links}</ul>` : ""}
  ${replyLine(firm, replies)}
  <p class="small">Firms change their tests from year to year, so the invite you get has the final word. <a href="/test-prep#${prepId}">More on test preparation</a></p>
</section>`;
}

/** Live figures beside a page's heading: up to three [number, label, light] as large figures; the light is the City's, beside its label. */
export function headFigures(items) {
  const shown = items.filter(([n]) => Number.isFinite(n)).slice(0, 3);
  if (!shown.length) return "";
  return `<dl class="head-figures">${shown.map(([n, label, light]) => `<div><dt${light ? ` class="${light}"` : ""}>${esc(label)}</dt><dd>${n.toLocaleString("en-GB")}</dd></div>`).join("")}</dl>`;
}

/**
 * The firm's tower: a floor for each programme, in the page's order, with one
 * of them named beside it (the next to close, or the one shared). It's a
 * picture of the list below, which says the same in words, so it's hidden
 * from screen readers and skipped by Tab; pointing at a floor names it
 * (/firms.js), and without that script each floor still links to its row.
 */
function towerFigure(firm, groups, now, named) {
  if (!groups.length) return `<div class="firm-tower" aria-hidden="true">${plotSvg()}
<div class="tower-tag"><svg class="tower-space" width="1" height="75%"></svg><p class="is-dim"><strong>Nothing listed yet</strong><span>A floor goes up for each programme.</span></p></div></div>`;
  const inOrder = groups.flatMap(({ rows }) => rows);
  const said = (l) => whenOf(l, now)?.text ?? (notYet(l) ? "Opening later" : l.kind ?? "");
  const blocks = groups.map(({ rows }) => rows.map((l) => ({ id: anchor(l.key), state: lightOf(l, now), name: esc(`${titleOf(l)}: ${said(l)}`) })));
  const at = Math.max(0, inOrder.indexOf(named));
  const l = inOrder[at];
  const { svg, at: down } = towerSvg(blocks, { seed: firm.slug, at });
  // The spacer's height puts the label level with its floor: the CSP allows no style attribute, but a size is no style.
  return `<div class="firm-tower" data-tower aria-hidden="true">
${svg}
<div class="tower-tag"><svg class="tower-space" width="1" height="${down}%"></svg><a href="#${anchor(l.key)}" tabindex="-1" class="${LIGHT[lightOf(l, now)]}"><strong>${esc(titleOf(l))}</strong><span>${esc(said(l))}</span></a></div>
</div>`;
}

/**
 * Where each of a firm's programmes stands, and the page's sections in the
 * list's own order (OPEN_SECTIONS in dates.js). The tower on the page and the
 * one in its link preview both stack their floors in this order.
 */
function standing(firm, now, sharedKey = null) {
  const open = firm.listings.filter((l) => isOpen(l, now));
  // An event with a day of its own isn't "no date", even with no closing date for
  // signing up. A spring week with one is: it's the day it starts, and you apply long before.
  const onItsDay = (l) => l.kind === "Event" && l.eventDate;
  const events = firm.listings.filter((l) => unconfirmed(l, now) && onItsDay(l));
  const undated = firm.listings.filter((l) => unconfirmed(l, now) && !onItsDay(l));
  const rest = firm.listings.filter((l) => !open.includes(l) && !unconfirmed(l, now));
  const [due, later] = [rest.filter(isDue), rest.filter((l) => !isDue(l))];
  const groups = [openSection(open, firm, now, sharedKey), eventsSection(events, firm, now, sharedKey), undatedSection(undated, firm, now, sharedKey), dueSection(due, firm, now, sharedKey), laterSection(later, firm, now, sharedKey)].filter(Boolean);
  return { open, events, undated, later, groups };
}

/** What a firm's link preview is drawn from (card.js): its name, a line, and its tower's floors. */
export function firmCard(firm, now = today()) {
  const { open, later, groups } = standing(firm, now);
  const next = open.map((l) => l.deadline).filter(Boolean).sort()[0];
  const n = firm.listings.length;
  const line = !n ? "Nothing listed yet" : !open.length ? `${plural(n, "programme")} ${later.length === n ? "opening later" : "listed"}` : `${open.length} open now${next ? `, next closes ${CARD_DAY.format(new Date(`${next}T00:00:00Z`))}` : ""}`;
  return { name: firm.name, line, seed: firm.slug, blocks: groups.map(({ rows }) => rows.map((l) => lightOf(l, now))) };
}
const CARD_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The page's own content: what goes in faq.html's <main>, before its closing call to action. `firms` (every firm) adds firms like it at the end. */
export function firmBody(firm, { sharedKey = null, now = today(), year = cycleYear(), firms = null, replies = null } = {}) {
  const { open, events, undated, groups } = standing(firm, now, sharedKey);
  const unsure = undated.length;
  const next = open.find((l) => l.deadline);
  const daysLeft = next ? Math.round((Date.parse(next.deadline) - Date.parse(now)) / 86_400_000) : NaN;
  const shared = sharedKey ? firm.listings.find((l) => l.key === sharedKey) : null;
  const counts = firm.listings.length
    ? `${firm.listings.length} ${firm.listings.length === 1 ? "programme" : "programmes"} listed${open.length ? `, ${open.length} taking applications now` : ", none taking applications yet"}${unsure ? `, ${unsure} ${unsure === 1 ? "date" : "dates"} not confirmed` : ""}${next ? `. Next closing date: ${day(next.deadline)}` : ""}${!open.length && events.length ? `. Next event: ${day(events.map((l) => l.eventDate).sort()[0])}` : ""}.`
    : `Nothing from ${firm.name} is listed right now. Programmes usually open between September and January, and we check every morning.`;
  const sections = groups.map(({ html }) => html).join("\n");
  const chips = kindChips(firm.listings);
  const closing = firm.listings.filter((l) => lightOf(l, now) === 2).length;
  const h1 = `${firm.name} ${whatItHas(firm)} ${year}`;
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="/firms">Firms</a> <span aria-hidden="true">/</span> <span aria-current="page">${esc(firm.name)}</span></nav>
<div class="page-top firm-top night">
<section class="page-head firm-intro${h1.length > 50 ? " is-long" : ""}" aria-labelledby="page-title">
  <h1 id="page-title">${esc(h1)}</h1>
  <p class="lede">${esc(counts)}</p>
  <p class="button-row"><a href="/signup" class="button" data-start>${open.length ? "Email me before they close" : "Email me when they open"}</a> ${firm.listings.length ? `<a class="button quiet" href="/opportunities?q=${encodeURIComponent(firm.name)}" rel="nofollow">Track them in my list</a>` : `<a class="button quiet" href="/opportunities">Browse what’s open</a>`}</p>
</section>
${towerFigure(firm, groups, now, shared ?? next ?? open[0])}
${
  firm.listings.length
    ? `${headFigures([[firm.listings.length, "listed"], [open.length, "taking applications", "is-lit"], [closing || NaN, closing === 1 ? "closes within a week" : "close within a week", "is-hot"], [daysLeft > 0 ? daysLeft : NaN, daysLeft === 1 ? "day to the next closing date" : "days to the next closing date"]])}
<p class="tower-key">This is ${esc(firm.name)}: a floor for each programme, lit if it’s open, red if it closes within a week.</p>`
    : ""
}
</div>
<div class="firm-layout">
<div class="firm-main">
${
  sections
    ? ""
    : `<section class="firm-section" aria-labelledby="none-title">
  <h2 class="section-title" id="none-title">Nothing listed yet</h2>
  <p class="section-lede">Sign up and the morning email tells you the day ${esc(firm.name)} opens applications.</p>
</section>`
}${
  shared
    ? `<section class="firm-section shared-callout" aria-labelledby="shared-title">
  <h2 class="section-title" id="shared-title">Shared with you</h2>
  <ul class="firm-rows">
${row(shared, firm, now, { shared: true, dated: true, id: false })}
  </ul>
</section>`
    : ""
}
${chips}${sections}
</div>
<aside class="firm-aside" aria-label="About ${esc(firm.name)}">
${applySection(firm, replies)}
</aside>
</div>
${likeSection(firm, firms, now) || '<p class="firm-back"><a href="/firms">Every firm, A to Z</a></p>'}`;
}

const forFirstYears = (l) => firstYearsOf(l) === "yes";

/** A long list can be narrowed to one kind of programme, or to what `firstYears` can apply for (site/public/firms.js). */
export function kindChips(listings, { firstYears = false } = {}) {
  const types = TYPES.map((t) => [t, listings.filter((l) => typeOf(l) === t).length]).filter(([, count]) => count);
  if (listings.length < 8 || types.length < 2) return "";
  const first = firstYears ? listings.filter(forFirstYears).length : 0;
  return `<div class="firm-kinds" id="firm-kinds" role="group" aria-label="Kind of programme" hidden><button type="button" class="chip" data-kind="" aria-pressed="true">All <span class="count">${listings.length}</span></button>${first ? `<button type="button" class="chip" data-kind="first" aria-pressed="false">First years can apply <span class="count">${first}</span></button>` : ""}${types.map(([t, count]) => `<button type="button" class="chip" data-kind="${t.id}" aria-pressed="false">${esc(t.label)} <span class="count">${count}</span></button>`).join("")}</div>\n`;
}

/** A firm as a tiny tower, a floor for each programme (up to 8): red closes within a week, amber is open, dark isn't yet. The same as Floors in site/app/src/components/Skyline.jsx. */
function floors(firm, now) {
  const state = (l) => (!isOpen(l, now) ? 0 : l.deadline && daysTo(l.deadline, now) <= 7 ? 2 : 1);
  const s = firm.listings.map(state).sort((a, b) => b - a).slice(0, 8);
  if (!s.length) return "";
  const height = s.length * 4 - 1;
  // The brightest floors are the lowest, one path for each colour.
  const paths = [2, 1, 0].map((v) => {
    const at = s.flatMap((x, i) => (x === v ? [`M0 ${height - i * 4 - 3}h14v3H0z`] : []));
    return at.length ? `<path class="f${v}" d="${at.join("")}"/>` : "";
  });
  return `<svg class="floors" width="14" height="${height}" viewBox="0 0 14 ${height}" aria-hidden="true">${paths.join("")}</svg>`;
}

// How many of the firms taking applications show before "Show all".
const OPEN_FIRST = 12;

/** The firms taking applications, soonest to close first: [{ f, open, next }]. */
function openFirms(list, now) {
  return list
    .map((f) => ({ f, open: f.listings.filter((l) => isOpen(l, now)) }))
    .filter(({ open }) => open.length)
    .map((r) => ({ ...r, next: r.open.map((l) => l.deadline).filter(Boolean).sort()[0] ?? null }))
    .sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999") || b.open.length - a.open.length || a.f.name.localeCompare(b.f.name));
}

/** One of them as a card. */
function openCard({ f, open, next }, now, hidden = false) {
  const days = next ? daysTo(next, now) : null;
  const when = days === null ? "No closing date given" : days <= 7 ? `Closes ${inDays(next, now)}` : `Closes ${longDay(next, now)}`;
  return `    <li${hidden ? " hidden" : ""}><a href="/firms/${f.slug}">${floors(f, now)}<span class="open-name">${esc(f.name)}</span><span class="open-when${days !== null && days <= 7 ? " is-soon" : ""}">${when}</span><span class="open-n">${open.length} open</span></a></li>`;
}

/** The firms taking applications, at the top of the A to Z. */
function openNow(list, now) {
  const rows = openFirms(list, now);
  if (!rows.length) return "";
  return `<section class="open-now" id="open-now" aria-labelledby="open-title">
  <h2 class="section-title" id="open-title">Taking applications now</h2>
  <p class="section-lede">Soonest to close first.</p>
  <ul class="open-grid" id="open-grid">
${rows.map((r, i) => openCard(r, now, i >= OPEN_FIRST)).join("\n")}
  </ul>
  ${rows.length > OPEN_FIRST ? `<p><button type="button" class="button quiet" id="open-more" hidden>Show all ${rows.length} firms</button></p>` : ""}
</section>`;
}

/** /firms: who's taking applications, then every firm A to Z. site/public/firms.js adds the search and "Open now only". */
export function firmsIndexBody(firms, { now = today(), year = cycleYear() } = {}) {
  const list = listedFirms(firms);
  const letters = new Map();
  for (const f of list) {
    const letter = /^[a-z]/i.test(slugOf(f.name)) ? slugOf(f.name)[0].toUpperCase() : "#";
    if (!letters.has(letter)) letters.set(letter, []);
    letters.get(letter).push(f);
  }
  const withListings = list.filter((f) => f.listings.length).length;
  const jump = [...letters.keys()].map((l) => `<a href="#letter-${l === "#" ? "0" : l}">${l === "#" ? '<span aria-hidden="true">#</span><span class="visually-hidden">Numbers</span>' : l}</a>`).join("");
  const blocks = [...letters]
    .map(
      ([letter, fs]) => `<section class="az-group" id="letter-${letter === "#" ? "0" : letter}" aria-labelledby="az-${letter === "#" ? "0" : letter}">
  <h3 class="az-letter" id="az-${letter === "#" ? "0" : letter}">${letter}</h3>
  <ul class="az-list">
${fs
  .map((f) => {
    const open = f.listings.filter((l) => isOpen(l, now)).length;
    // Only "2 open" is written out: the tower and the key say the rest, and a screen reader hears it.
    const note = open ? `${open} open` : f.listings.some((l) => unconfirmed(l, now)) ? "Dates not confirmed" : f.listings.length ? "Opening later" : "Nothing listed yet";
    const also = [...(f.also ?? []), ...(CALLED[f.slug] ?? [])].join(" ");
    return `    <li class="${open ? "is-open" : f.listings.length ? "is-later" : "is-empty"}"${also ? ` data-also="${also}"` : ""}>${floors(f, now)}<a href="/firms/${f.slug}">${esc(f.name)}</a> <span class="${open ? "az-note is-open" : "visually-hidden"}">${note}</span></li>`;
  })
  .join("\n")}
  </ul>
</section>`,
    )
    .join("\n");
  const openCount = list.filter((f) => f.listings.some((l) => isOpen(l, now))).length;
  return `<div class="page-top firms-top night">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Firms</p>
  <h1 id="page-title">Every firm, A to Z.</h1>
  <p class="lede">${withListings} firms with spring weeks, internships and placements listed for ${year}, checked through the day. Each page has closing dates, what the application involves and links to apply.</p>
</section>
${headFigures([[withListings, "firms with programmes listed"], [openCount, "taking applications now"]])}
</div>
<section class="az" id="az" aria-labelledby="az-title" data-az>
<div class="az-tools">
<div class="az-find" role="search">
  <input type="search" id="find-firm" class="az-input" aria-label="Find a firm" placeholder="Find a firm" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
  <button type="button" class="az-now" id="az-now" aria-pressed="false">Open now <span class="count">${openCount}</span></button>
</div>
<nav class="az-jump" aria-label="Jump to a letter"><a class="az-to-find" href="#find-firm"><span class="visually-hidden">Find a firm</span></a><div class="az-letters">${jump}</div></nav>
</div>
${openNow(list, now)}
<div class="az-head">
  <h2 class="section-title" id="az-title">A to Z</h2>
  <ul class="az-key" aria-label="What the towers show">
    <li><i class="k2"></i>Closes within a week</li>
    <li><i class="k1"></i>Open</li>
    <li><i class="k0"></i>Not open yet</li>
  </ul>
</div>
<p class="az-status" id="az-status" role="status"></p>
${blocks}
<div class="az-none" id="az-none" hidden>
  <h2>No firm like that</h2>
  <p>Check the spelling, or try the start of its name. If a firm has a spring week, internship or placement in the UK, it should be here.</p>
  <p><a id="az-elsewhere" href="/opportunities">Search every programme</a></p>
  <p><button type="button" class="button" id="az-clear">Show every firm</button></p>
</div>
</section>`;
}

/** The title, description and link-preview text for a firm's page (or one shared listing on it). */
export function firmMeta(firm, { sharedKey = null, now = today(), year = cycleYear() } = {}) {
  const open = firm.listings.filter((l) => isOpen(l, now));
  const next = open.find((l) => l.deadline);
  const title = `${firm.name} ${whatItHas(firm)} ${year}: dates and how to apply`;
  const description = firm.listings.length
    ? `${firm.name}: ${firm.listings.length} UK ${firm.listings.length === 1 ? "programme" : "programmes"} for students${open.length ? `, ${open.length} open now` : ""}${next ? `, next closing ${day(next.deadline)}` : ""}. Closing dates, online tests and links to apply, checked daily.`
    : `When ${firm.name}'s spring weeks, internships and placements open, what the application involves, and an email when they do.`;
  const shared = sharedKey ? firm.listings.find((l) => l.key === sharedKey) : null;
  if (!shared) return { title, description, ogTitle: title, ogDescription: description };
  const when = whenOf(shared, now);
  return {
    title,
    description,
    ogTitle: `${firm.name}: ${titleOf(shared)}`,
    ogDescription: `${[shared.kind, when?.text].filter(Boolean).join(" · ")}. Track it free on Ahmad's Trackr and get an email before it closes.`,
  };
}

/**
 * faq.html with this page's head (title, description, canonical, link
 * preview) and `body` in place of the questions. Keeps faq.html's closing
 * call to action and footer. `script`: one more of our own scripts to load. `image`: { url, width, height, alt } for the link preview, instead of the site's own.
 */
export function inTemplate(html, { title, description, ogTitle = title, ogDescription = description, url, body, ld = null, noindex = false, script = null, image = null }) {
  const start = html.indexOf('<main class="wrap" id="content">');
  const end = html.indexOf('<section class="cta night"');
  if (start < 0 || end < start) throw new Error("faq.html has changed: can't find where its content starts and ends");
  const head = html
    .slice(0, start)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}: Ahmad's Trackr</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${esc(url)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(ogTitle)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(ogDescription)}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, (tag) => (image ? `<meta property="og:image" content="${esc(image.url)}">\n<meta property="og:image:width" content="${image.width}">\n<meta property="og:image:height" content="${image.height}">\n<meta property="og:image:alt" content="${esc(image.alt)}">` : tag))
    .replace("</head>", `${noindex ? '<meta name="robots" content="noindex, follow">\n' : ""}${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n` : ""}<script src="/share.js" defer></script>\n${script ? `<script src="${script}" defer></script>\n` : ""}</head>`)
    .replace('<body class="guest content-page">', '<body class="guest content-page firm-page">');
  return `${head}<main class="wrap" id="content">\n${body}\n\n${html.slice(end)}`;
}

/** Breadcrumbs for search results: Ahmad's Trackr > Firms > Goldman Sachs. */
export function breadcrumbs(origin, firm) {
  const items = [
    { name: "Ahmad's Trackr", item: `${origin}/` },
    { name: "Firms", item: `${origin}/firms` },
    ...(firm ? [{ name: firm.name, item: `${origin}/firms/${firm.slug}` }] : []),
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.item })),
  };
}
