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
import { deadlineStatus, displayTitle } from "../app/src/lib/dates.js";
import { FIRMS, firmTests } from "../../src/firm-tests.js";
import { companyKey, firmDisplayName } from "../../src/filters.js";
import { PROVIDERS } from "../../src/practice.js";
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
  { id: "internships", label: "Internships", kinds: ["Summer internship", "Off-cycle internship", "Internship"] },
  { id: "placements", label: "Placements", kinds: ["Placement"] },
  { id: "work", label: "Work experience", kinds: ["Work experience"] },
  { id: "events", label: "Events", kinds: ["Event"] },
];

// The tabs' kinds as words for a headline: "spring weeks", "internships".
const PLURAL = { spring: "spring weeks", insight: "insight days", internships: "internships", placements: "placements", work: "work experience", events: "events" };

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
const lightOf = (l, now) => (!isOpen(l, now) ? 0 : l.deadline && soon(l.deadline, now) ? 2 : 1);
const LIGHT = ["is-dim", "is-lit", "is-hot"];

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

function row(l, firm, now, shared, id = anchor(l.key)) {
  const when = whenOf(l, now);
  // An internship or placement says whether first years can apply (src/years.js), when it's known.
  const years = WIDE_KINDS.includes(l.kind) ? { yes: "Open to first years", no: "Not for first years" }[firstYearsOf(l)] : null;
  const later = notYet(l) && !when?.text.startsWith("May be open");
  // "Opening later" says it once: some firms' own "Not open yet" is in the details too.
  const own = (l.details ?? "").replace(/^Register interest( · )?/, "").replace(later ? /(^| · )Not open yet(?= · |$)/i : /$^/, "").replace(/^ · /, "");
  const details = [l.kind, years, own, later ? "Opening later" : null].filter(Boolean);
  const title = external(l.url) ? `<a class="title" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(titleOf(l))}<span class="visually-hidden"> (opens in a new tab)</span></a>` : `<span class="title">${esc(titleOf(l))}</span>`;
  const share = `/firms/${firm.slug}?l=${encodeURIComponent(l.key)}`;
  // "Tell me when it opens": a link to sign up that follows it (nav.js adds
  // where the visit came from); share.js makes it follow straight away for
  // someone with a tracker on this device.
  const follow = !notYet(l)
    ? ""
    : `<p class="follow-line"><a class="follow-toggle" href="/signup?from=${encodeURIComponent(`/firms/${firm.slug}`)}&amp;follow=${encodeURIComponent(l.key)}" rel="nofollow" data-follow="${esc(l.key)}">Tell me when it opens<span class="visually-hidden">: ${esc(titleOf(l))}</span></a></p>`;
  return `<li class="firm-row ${LIGHT[lightOf(l, now)]}${shared ? " is-shared" : ""}"${id ? ` id="${id}"` : ""}>
  <div class="firm-row-main">${title}<p class="meta">${details.map(esc).join(" · ")}</p>${follow}</div>
  ${when ? `<span class="when${when.urgent ? " urgent" : ""}">${esc(when.text)}</span>` : ""}
  <button type="button" class="share-button" data-share="${esc(share)}" data-share-title="${esc(`${firm.name}: ${titleOf(l)}`)}"${when ? ` data-share-when="${esc(when.text)}"` : ""} hidden>Share<span class="visually-hidden"> ${esc(titleOf(l))}</span></button>
</li>`;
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
  const links = [...info.prep, ...practice].map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.label)}</a></li>`).join("");
  // The test preparation page's own anchor for the firm (site/app/src/pages/TestPrep.jsx).
  const prepId = info.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `<section class="firm-section firm-apply" aria-labelledby="apply-title">
  <h2 class="section-title" id="apply-title">What the application involves</h2>
  <p class="section-lede">${esc(info.what)}</p>
  ${tests.length ? `<p class="firm-tests"><span class="label">Usually</span> ${tests.map(esc).join(" · ")}</p>` : ""}
  ${links ? `<ul class="firm-links">${links}</ul>` : ""}
  ${replyLine(firm, replies)}
  <p class="small">Firms change their tests from year to year, so the invite you get has the final word. <a href="/test-prep#${prepId}">More on test preparation</a></p>
</section>`;
}

/** Live figures beside a page's heading: up to three [number, label, light] as large figures; the light is the City's, beside its label. */
function headFigures(items) {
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
  const inOrder = groups.flatMap(([, rows]) => rows);
  const said = (l) => whenOf(l, now)?.text ?? (notYet(l) ? "Opening later" : l.kind ?? "");
  const blocks = groups.map(([, rows]) => rows.map((l) => ({ id: anchor(l.key), state: lightOf(l, now), name: esc(`${titleOf(l)}: ${said(l)}`) })));
  const at = Math.max(0, inOrder.indexOf(named));
  const l = inOrder[at];
  const { svg, at: down } = towerSvg(blocks, { seed: firm.slug, at });
  // The spacer's height puts the label level with its floor: the CSP allows no style attribute, but a size is no style.
  return `<div class="firm-tower" data-tower aria-hidden="true">
${svg}
<div class="tower-tag"><svg class="tower-space" width="1" height="${down}%"></svg><a href="#${anchor(l.key)}" tabindex="-1" class="${LIGHT[lightOf(l, now)]}"><strong>${esc(titleOf(l))}</strong><span>${esc(said(l))}</span></a></div>
</div>`;
}

/** The page's own content: what goes in faq.html's <main>, before its closing call to action. */
/** A firm's programmes by kind, in its page's order: [[type, listings]]. */
const groupsOf = (firm) =>
  TYPES.map((t) => [t, firm.listings.filter((l) => typeOf(l) === t)])
    .concat([[{ id: "other", label: "Other programmes" }, firm.listings.filter((l) => !typeOf(l))]])
    .filter(([, rows]) => rows.length);

/** What a firm's link preview is drawn from (card.js): its name, a line, and its tower's floors. */
export function firmCard(firm, now = today()) {
  const open = firm.listings.filter((l) => isOpen(l, now));
  const next = open.map((l) => l.deadline).filter(Boolean).sort()[0];
  const n = firm.listings.length;
  const line = !n ? "Nothing listed yet" : !open.length ? `${n} ${n === 1 ? "programme" : "programmes"}, not open yet` : `${open.length} open now${next ? `, next closes ${CARD_DAY.format(new Date(`${next}T00:00:00Z`))}` : ""}`;
  return { name: firm.name, line, seed: firm.slug, blocks: groupsOf(firm).map(([, rows]) => rows.map((l) => lightOf(l, now))) };
}
const CARD_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function firmBody(firm, { sharedKey = null, now = today(), year = cycleYear(), replies = null } = {}) {
  const open = firm.listings.filter((l) => isOpen(l, now));
  const unsure = firm.listings.filter((l) => unconfirmed(l, now)).length;
  const next = open.find((l) => l.deadline);
  const daysLeft = next ? Math.round((Date.parse(next.deadline) - Date.parse(now)) / 86_400_000) : NaN;
  const shared = sharedKey ? firm.listings.find((l) => l.key === sharedKey) : null;
  const counts = firm.listings.length
    ? `${firm.listings.length} ${firm.listings.length === 1 ? "programme" : "programmes"} listed${open.length ? `, ${open.length} taking applications now` : ", none taking applications yet"}${unsure ? `, ${unsure} ${unsure === 1 ? "date" : "dates"} not confirmed` : ""}${next ? `. Next closing date: ${day(next.deadline)}` : ""}.`
    : `Nothing from ${firm.name} is listed right now. Programmes usually open between September and January, and we check every morning.`;
  const groups = groupsOf(firm);
  const sections = groups
    .map(
      ([t, rows]) => `<section class="firm-section" aria-labelledby="type-${t.id}">
  <h2 class="section-title" id="type-${t.id}">${esc(t.label)} <span class="count">${rows.length}</span></h2>
  <ul class="firm-rows">
${rows.map((l) => row(l, firm, now, l === shared)).join("\n")}
  </ul>
</section>`,
    )
    .join("\n");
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
${row(shared, firm, now, true, null)}
  </ul>
</section>`
    : ""
}
${sections}
</div>
<aside class="firm-aside" aria-label="About ${esc(firm.name)}">
${applySection(firm, replies)}
<p class="firm-back"><a href="/firms">Every firm, A to Z</a></p>
</aside>
</div>`;
}

const daysTo = (date, now) => Math.round((Date.parse(date) - Date.parse(now)) / 86_400_000);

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

/** The firms taking applications, soonest to close first. */
function openNow(list, now) {
  const rows = list
    .map((f) => ({ f, open: f.listings.filter((l) => isOpen(l, now)) }))
    .filter(({ open }) => open.length)
    .map((r) => ({ ...r, next: r.open.map((l) => l.deadline).filter(Boolean).sort()[0] ?? null }))
    .sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999") || b.open.length - a.open.length || a.f.name.localeCompare(b.f.name));
  if (!rows.length) return "";
  const card = ({ f, open, next }, i) => {
    const days = next ? daysTo(next, now) : null;
    const when = days === null ? "No closing date given" : days === 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : days <= 7 ? `Closes in ${days} days` : `Closes ${new Date(`${next}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;
    return `    <li${i >= OPEN_FIRST ? " hidden" : ""}><a href="/firms/${f.slug}">${floors(f, now)}<span class="open-name">${esc(f.name)}</span><span class="open-when${days !== null && days <= 7 ? " is-soon" : ""}">${when}</span><span class="open-n">${open.length} open</span></a></li>`;
  };
  return `<section class="open-now" id="open-now" aria-labelledby="open-title">
  <h2 class="section-title" id="open-title">Taking applications now</h2>
  <p class="section-lede">Soonest to close first.</p>
  <ul class="open-grid" id="open-grid">
${rows.map(card).join("\n")}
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
  const openFirms = list.filter((f) => f.listings.some((l) => isOpen(l, now))).length;
  return `<div class="page-top firms-top night">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Firms</p>
  <h1 id="page-title">Every firm, A to Z.</h1>
  <p class="lede">${withListings} firms with spring weeks, internships and placements listed for ${year}, checked through the day. Each page has closing dates, what the application involves and links to apply.</p>
</section>
${headFigures([[withListings, "firms with programmes listed"], [openFirms, "taking applications now"]])}
</div>
<section class="az" id="az" aria-labelledby="az-title" data-az>
<div class="az-tools">
<div class="az-find" role="search">
  <input type="search" id="find-firm" class="az-input" aria-label="Find a firm" placeholder="Find a firm" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
  <button type="button" class="az-now" id="az-now" aria-pressed="false">Open now <span class="count">${openFirms}</span></button>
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
