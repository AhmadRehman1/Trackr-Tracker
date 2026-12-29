// A page for each thing students search for: "spring weeks 2027", "law
// vacation schemes 2027", "engineering placements 2027". The firm pages answer
// "when does this firm open?"; these answer the search most people start with,
// which the site had no page for. Each is today's list, narrowed to one kind
// (and one of the four lists, for some), drawn by the Worker inside the static
// pages' frame like /closing, with the figures worked out from it. Nothing is
// written here that the list can say for itself.

import { dayTowers, monday, until } from "./closing.js";
import { openingNext, weekGroups } from "./opening.js";
import { cycleYear, dayGroup, headFigures, inDays, kindChips, LIGHT, lightOf, longDay, plural } from "./firms.js";
import { esc, isOpen, today } from "./seo.js";
import { inSectors } from "../app/src/lib/sectors.js";
import { keep } from "./keep.js";
import { firstYearsOf } from "../app/src/lib/tags.js";

const INSIGHT = ["Insight day", "Insight programme", "Programme"];
const SUMMER = ["Summer internship", "Internship", "Off-cycle internship"];
/** The kinds that are for first years unless they say otherwise. */
const forFirstYears = (l) => l.kind === "Spring week" || INSIGHT.includes(l.kind);
const LENGTH = {
  spring: ["What is a spring week?", "A few days to a week at a firm, usually around Easter, for first years (and second years on a four-year course). You meet people, try the work and often get a head start on the firm’s summer internship. Some firms call it an insight day, week or programme."],
  summer: ["What is a summer internship?", "Usually eight to twelve weeks of paid work over the summer. Most are for students in their second to last year, and many firms offer graduate jobs to their interns."],
  placement: ["What is an industrial placement?", "Paid work for most of a year, usually between the second and final year of a degree. It’s also called a placement year, a sandwich year or a year in industry. Ask your department early if your course doesn’t already have one."],
  law: ["What is a vacation scheme?", "One to four weeks at a law firm in the winter, spring or summer holidays. It’s the main way firms choose their trainees, so many interview for training contracts at the end. Law and non-law students can usually both apply, often from different years, so check each firm’s page."],
  firstLaw: ["What is a first-year law scheme?", "From a day to a week at a law firm, for first years. Firms call it an insight scheme, an open day or a first-year vacation scheme. You meet trainees, try some of the work and hear how training contracts are given out. Some take any degree and some only law, so check each firm’s page."],
  insight: ["What is an insight day?", "A day or two at a firm, in person or online, to see what the work is like and meet the people who do it. A programme can run for longer, or be spread over a few months. Most are for first years, but not all, so check who each one is for."],
  offCycle: ["What is an off-cycle internship?", "An internship outside the usual summer one, often three to six months long, that can start at any point in the year. They suit people who’ve finished their degree, are between courses or can take time out. Banks, funds and trading firms offer the most."],
  banking: ["What does an investment banking intern do?", "Usually eight to ten weeks in the summer with a team that advises companies on buying other companies, selling up or raising money. Expect research, spreadsheets and slides. Most programmes are for students in their second to last year, and banks often offer graduate jobs to their interns."],
  consulting: ["What does a consulting intern do?", "Companies pay consultants to work out how to fix or improve something. An intern joins a team on a real project: finding data, talking to people and helping to put together what the team recommends. Many firms take any degree, and many interview with a case study."],
  accounting: ["What does an accounting intern do?", "A few weeks to a few months with a team that checks companies’ accounts (audit) or works on their tax. You don’t need an accounting degree for most of them. A good summer can lead to a graduate job, where the firm trains you for a professional qualification."],
  accountingYear: ["What is an accounting placement?", "Paid work for most of a year with an accountancy firm or a company’s finance team, usually between the second and final year of a degree. Most of it is audit, tax or preparing accounts. Ask your department early if your course doesn’t already have a placement year."],
  bigFour: ["Who are the Big Four?", "Deloitte, EY, KPMG and PwC, the four biggest accountancy firms. They do audit and tax, and also consulting, deals, technology and law. Each team and office can have a closing date of its own, so check the one you want."],
  quant: ["What does a quant intern do?", "Quants use maths, statistics and code to price things and find trades. Most internships are eight to twelve weeks at a trading firm, hedge fund or bank. Firms mostly look for maths, physics, computer science or something close, and test you on probability, mental maths and coding."],
  hedgeFund: ["What does a hedge fund intern do?", "A hedge fund invests money for large investors, and can bet on prices falling as well as rising. Interns usually help one team with its research, data or code over the summer. Most funds take only a few, and many look for maths or coding."],
  assets: ["What does an asset management intern do?", "Asset managers invest money for other people, such as savers and pension funds. Interns usually spend the summer with one or two teams, from research and investing to looking after clients or managing risk. Most programmes are for students in their second to last year."],
  first: ["Can first years get internships?", "Some, yes. Most summer internships are for students in their second to last year, so the ones here are those whose adverts say first years can apply. Spring weeks and insight days are the more common way in, and they’re on their own page."],
};

const isSummer = (l) => SUMMER.includes(l.kind);
/** Has any of these tags (src/tags.js): an area of work, or a kind of firm. */
const tagged = (l, ...tags) => tags.some((t) => l.tags?.includes(t));

/** Each page: its address, its name, the words for what's on it, what it takes, and where the same list is in the app. */
export const LISTS = [
  { slug: "spring-weeks", name: "Spring weeks", one: "spring week or insight day", many: "spring weeks and insight days", takes: forFirstYears, about: LENGTH.spring, app: "type=spring" },
  { slug: "insight-days", name: "Insight days and programmes", one: "insight day or programme", many: "insight days and programmes", takes: (l) => INSIGHT.includes(l.kind), about: LENGTH.insight, app: "type=spring" },
  { slug: "summer-internships", name: "Summer internships", one: "summer internship", many: "summer internships", takes: (l) => l.kind === "Summer internship", about: LENGTH.summer, app: "type=internships" },
  { slug: "industrial-placements", name: "Industrial placements", one: "placement", many: "industrial placements and placement years", takes: (l) => l.kind === "Placement", about: LENGTH.placement, app: "type=placements" },
  { slug: "law-vacation-schemes", name: "Law vacation schemes", one: "vacation scheme", many: "law vacation schemes", takes: (l) => l.kind === "Vacation scheme", about: LENGTH.law, app: "type=internships&sector=law" },
  { slug: "first-year-law-schemes", name: "First-year law schemes", one: "first-year law scheme", many: "first-year law schemes", takes: (l) => inSectors(l, ["law"]) && (forFirstYears(l) ? firstYearsOf(l) !== "no" : firstYearsOf(l) === "yes"), about: LENGTH.firstLaw, app: "type=spring&sector=law" },
  { slug: "first-year-internships", name: "First-year internships", one: "internship or placement", many: "internships and placements for first years", takes: (l) => [...SUMMER, "Placement", "Vacation scheme", "Work experience"].includes(l.kind) && firstYearsOf(l) === "yes", about: LENGTH.first, app: "type=internships&first-years=1" },
  { slug: "finance-internships", name: "Finance internships", one: "finance internship", many: "finance internships", takes: (l) => SUMMER.includes(l.kind) && inSectors(l, ["finance"]), about: LENGTH.summer, app: "type=internships&sector=finance" },
  { slug: "investment-banking-internships", name: "Investment banking internships", one: "investment banking internship", many: "investment banking internships", takes: (l) => isSummer(l) && tagged(l, "Investment banking"), about: LENGTH.banking, app: "type=internships&area=investment+banking" },
  { slug: "consulting-internships", name: "Consulting internships", one: "consulting internship", many: "consulting internships", takes: (l) => isSummer(l) && (tagged(l, "Consulting") || (tagged(l, "Consultancy") && !tagged(l, "Engineering", "Technology"))), about: LENGTH.consulting, app: "type=internships&area=consulting" },
  { slug: "big-four-internships", name: "Big Four internships and placements", one: "Big Four programme", many: "Big Four programmes", takes: (l) => l.kind !== "Event" && tagged(l, "Big Four"), about: LENGTH.bigFour, app: "type=all&firm=big+four" },
  { slug: "accounting-internships", name: "Accounting internships", one: "accounting internship", many: "audit, tax and accounting internships", takes: (l) => isSummer(l) && tagged(l, "Audit and accounting", "Tax"), about: LENGTH.accounting, app: "type=internships&area=audit+and+accounting" },
  { slug: "accounting-placements", name: "Accounting placements", one: "accounting placement", many: "audit, tax and accounting placements", takes: (l) => l.kind === "Placement" && tagged(l, "Audit and accounting", "Tax"), about: LENGTH.accountingYear, app: "type=placements&area=audit+and+accounting" },
  { slug: "quant-internships", name: "Quant internships", one: "quant internship", many: "quant and trading internships", takes: (l) => isSummer(l) && tagged(l, "Quant", "Trading firm"), about: LENGTH.quant, app: "type=internships&area=quant" },
  { slug: "hedge-fund-internships", name: "Hedge fund internships", one: "hedge fund internship", many: "hedge fund internships", takes: (l) => isSummer(l) && tagged(l, "Hedge funds", "Hedge fund"), about: LENGTH.hedgeFund, app: "type=internships&firm=hedge+fund" },
  { slug: "asset-management-internships", name: "Asset management internships", one: "asset management internship", many: "asset management internships", takes: (l) => isSummer(l) && tagged(l, "Asset management", "Asset manager"), about: LENGTH.assets, app: "type=internships&area=asset+management" },
  { slug: "off-cycle-internships", name: "Off-cycle internships", one: "off-cycle internship", many: "off-cycle internships", takes: (l) => l.kind === "Off-cycle internship", about: LENGTH.offCycle, app: "type=internships&q=off-cycle" },
  { slug: "tech-internships", name: "Tech internships", one: "tech internship", many: "software, data and tech internships", takes: (l) => SUMMER.includes(l.kind) && inSectors(l, ["tech"]), about: LENGTH.summer, app: "type=internships&sector=tech" },
  { slug: "engineering-internships", name: "Engineering internships", one: "engineering internship", many: "engineering and science internships", takes: (l) => SUMMER.includes(l.kind) && inSectors(l, ["engineering"]), about: LENGTH.summer, app: "type=internships&sector=engineering" },
  { slug: "finance-placements", name: "Finance placements", one: "finance placement", many: "finance placements and placement years", takes: (l) => l.kind === "Placement" && inSectors(l, ["finance"]), about: LENGTH.placement, app: "type=placements&sector=finance" },
  { slug: "tech-placements", name: "Tech placements", one: "tech placement", many: "software, data and tech placements", takes: (l) => l.kind === "Placement" && inSectors(l, ["tech"]), about: LENGTH.placement, app: "type=placements&sector=tech" },
  { slug: "engineering-placements", name: "Engineering placements", one: "engineering placement", many: "engineering and science placements", takes: (l) => l.kind === "Placement" && inSectors(l, ["engineering"]), about: LENGTH.placement, app: "type=placements&sector=engineering" },
];
export const listAt = (path) => LISTS.find((x) => path === `/${x.slug}` || path === `/${x.slug}/`) ?? null;

const keptLists = new WeakMap();
const keptStanding = new WeakMap();

/** The firms with something on this page, each with only that: what closing.js draws a picture from too. */
export const narrowed = (list, firms) => keep(keptLists, firms, list, () => narrow(list, firms));
function narrow(list, firms) {
  const out = new Map();
  for (const [slug, firm] of firms) {
    const listings = firm.listings.filter(list.takes);
    if (listings.length) out.set(slug, { ...firm, listings });
  }
  return out;
}

/** { dated, undated, later, all }: open with a closing date (soonest first), open without one, and not open (or not confirmed), as [{ l, firm }]. */
const standing = (firms, now) => keep(keptStanding, firms, now, () => stand(firms, now));
function stand(firms, now) {
  const all = [...firms.values()].flatMap((firm) => firm.listings.map((l) => ({ l, firm })));
  const open = all.filter(({ l }) => isOpen(l, now));
  const byFirm = (a, b) => a.firm.name.localeCompare(b.firm.name) || (a.l.title ?? "").localeCompare(b.l.title ?? "");
  return {
    all,
    dated: open.filter(({ l }) => l.deadline).sort((a, b) => a.l.deadline.localeCompare(b.l.deadline) || byFirm(a, b)),
    undated: open.filter(({ l }) => !l.deadline).sort(byFirm),
    later: all.filter(({ l }) => !isOpen(l, now)).sort(byFirm),
  };
}

/** [{ firm, rows }], each firm once, from rows in firm order. */
function perFirm(rows) {
  const out = [];
  for (const { l, firm } of rows) {
    if (out.at(-1)?.firm === firm) out.at(-1).rows.push(l);
    else out.push({ firm, rows: [l] });
  }
  return out;
}

const n = (value) => value.toLocaleString("en-GB");
const are = (count) => (count === 1 ? "is" : "are");

export function listMeta(list, firms, { now = today(), year = cycleYear() } = {}) {
  const { dated, undated, all } = standing(narrowed(list, firms), now);
  const open = dated.length + undated.length;
  const next = dated[0]?.l.deadline;
  return {
    title: `${list.name} ${year}${open ? `: ${n(open)} open now` : ""}`,
    description: open
      ? `${n(open)} ${open === 1 ? list.one : list.many} open now for UK students, with closing dates and links to apply.${next ? ` Next closes ${longDay(next, now)}.` : ""} Free, checked daily.`
      : `${list.many[0].toUpperCase()}${list.many.slice(1)} for UK students, with closing dates and links to apply. Free, checked daily.`,
    // Nothing on it at all is a thin page: kept for anyone who has it, but not for search engines.
    noindex: !all.length,
  };
}

// How many that aren't open yet are shown with when they're likely to be: whole weeks, until there are this many.
const LIKELY_ENOUGH = 60;
/** Those likely to open next (opening.js), soonest first: as many whole weeks as it takes to reach LIKELY_ENOUGH, or all of them. */
function likelyNext(firms, now) {
  const { next } = openingNext(firms, now);
  if (next.length <= LIKELY_ENOUGH) return next;
  const week = monday(next[LIKELY_ENOUGH - 1].at);
  return next.filter(({ at }) => monday(at) <= week);
}

/** What the figures say, in sentences: only ever from today's list. */
function answers(list, { dated, undated, later }, likely, now, year) {
  const open = dated.length + undated.length;
  const per = new Map();
  for (const { l } of dated) per.set(l.deadline, (per.get(l.deadline) ?? 0) + 1);
  const [busiest, most] = [...per].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  const when = [
    dated.length && `${dated.length === open ? (open === 1 ? "The one open now gives a closing date" : `All ${n(open)} open now give a closing date`) : `${n(dated.length)} of the ${n(open)} open now ${dated.length === 1 ? "gives" : "give"} a closing date`}. The next is ${longDay(dated[0].l.deadline, now)}${most > 2 && busiest !== dated[0].l.deadline ? `, and the busiest day is ${longDay(busiest, now)}, when ${n(most)} close` : ""}.`,
    undated.length && `${dated.length ? `The other ${n(undated.length)} ${undated.length === 1 ? "reads" : "read"}` : `${undated.length === 1 ? "It reads" : "They read"}`} applications as they arrive, with no fixed date, so apply early.`,
    dated.length && "Firms can close early when they’ve had enough applications.",
  ].filter(Boolean);
  return [
    list.about,
    when.length && [`When do ${year} applications close?`, when.join(" ")],
    [`When do they open?`, `Most open between September and January for the following year.${likely.length ? ` Going by last time, or the day the firm gives, ${n(likely.length)} more open by ${longDay(likely.at(-1).at, now)}, and the next is ${likely[0].firm.name} on ${longDay(likely[0].at, now)}.` : ""}${later.length ? ` ${n(later.length)} on this page ${are(later.length)} not open yet, or we can’t confirm ${later.length === 1 ? "it is" : "they are"}. We can email you when ${later.length === 1 ? "it opens" : "they open"}.` : ""}`],
  ].filter(Boolean);
}

/** The other pages like this one that have something open. */
const others = (list, firms, now) => LISTS.filter((x) => x !== list && [...firms.values()].some((f) => f.listings.some((l) => x.takes(l) && isOpen(l, now))));

export function listBody(list, firms, { now = today(), year = cycleYear() } = {}) {
  const here = standing(narrowed(list, firms), now);
  const { dated, undated, later } = here;
  const open = dated.length + undated.length;
  const soon = dated.filter(({ l }) => lightOf(l, now) === 2).length;
  const path = `/${list.slug}`;
  const days = new Map();
  for (const r of dated) {
    if (!days.has(r.l.deadline)) days.set(r.l.deadline, []);
    days.get(r.l.deadline).push(r);
  }
  const inView = dated.filter(({ l }) => l.deadline <= until(now));
  const groups = [...days].map(([date, rows]) => dayGroup({ id: `d-${date}`, what: "Closes", big: longDay(date, now), small: inDays(date, now), light: LIGHT[lightOf(rows[0].l, now)] }, perFirm(rows), now, path));
  if (undated.length) groups.push(dayGroup({ id: "no-date", what: "Deadline", big: "None given", small: "read as they arrive, so apply early", light: LIGHT[1] }, perFirm(undated), now, path));
  const likely = likelyNext(narrowed(list, firms), now);
  const shown = new Set(likely.map(({ l }) => l));
  const rest = later.filter(({ l }) => !shown.has(l));
  const laterFirms = perFirm(rest);
  return `<div class="page-top closing-top night">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Open now</p>
  <h1 id="page-title">${esc(list.name)} ${year}.</h1>
  <p class="lede">${open ? `${n(open)} ${esc(open === 1 ? list.one : list.many)} for UK students ${are(open)} taking applications${soon ? `, and ${n(soon)} ${soon === 1 ? "closes" : "close"} within a week` : ""}. Soonest to close first, with a link to apply to each.` : `None of the ${esc(list.many)} we list ${later.length ? "is taking applications right now. The firms below have run one before or have one coming" : "is up right now. Most open between September and January"}.`}</p>
  <p class="button-row"><a href="/signup" class="button" data-start>${open ? "Email me before they close" : "Email me when they open"}</a> <button type="button" class="button quiet" data-share="${path}" data-share-title="${esc(list.name)} ${year}: what’s open now" hidden><span class="share-said">Share</span></button></p>
</section>
${inView.length ? `${dayTowers(inView, now)}\n${headFigures([[open, "taking applications", "is-lit"], [soon || NaN, soon === 1 ? "closes within a week" : "close within a week", "is-hot"], [later.length || NaN, "not open, or not confirmed"]])}
<p class="tower-key">Each tower is a day, each floor a programme that closes on it, red if that’s within a week.</p>` : ""}
</div>
<div class="firm-layout closing-layout">
<div class="firm-main">
${kindChips([...dated, ...undated, ...likely].map(({ l }) => l), { firstYears: true })}${groups.length ? `<section class="firm-section" id="open" aria-labelledby="open-title">
  <h2 class="section-title" id="open-title">Taking applications <span class="count">${n(open)}</span></h2>
${groups.join("\n")}
</section>` : ""}
${likely.length ? `<section class="firm-section" id="next" aria-labelledby="next-title">
  <h2 class="section-title" id="next-title">Likely to open next <span class="count">${n(likely.length)}</span></h2>
  <p class="section-lede">Going by when each opened last time. Firms move their dates, so start checking a week or two before.</p>
${weekGroups(likely, now, path)}
</section>` : ""}
${laterFirms.length ? `<section class="closing-rest" aria-labelledby="later-title">
  <h2 class="section-title" id="later-title">${likely.length ? "Also not" : "Not"} open yet <span class="count">${n(rest.length)}</span></h2>
  <p>Or we can’t confirm they are. Each firm’s page has what we know, and “Tell me when it opens”.</p>
  <ul class="list-firms">${laterFirms.map(({ firm, rows }) => `<li><a href="/firms/${firm.slug}">${esc(firm.name)}</a>${rows.length > 1 ? ` <span class="count">${rows.length}</span>` : ""}</li>`).join("")}</ul>
</section>` : ""}
<section class="closing-rest list-answers" aria-label="Questions">
${answers(list, here, likely, now, year).map(([q, a]) => `  <h2>${esc(q)}</h2>\n  <p>${esc(a)}</p>`).join("\n")}
</section>
<section class="closing-rest" aria-labelledby="more-title">
  <h2 class="section-title" id="more-title">More lists</h2>
  <ul class="list-firms">${others(list, firms, now).map((x) => `<li><a href="/${x.slug}">${esc(x.name)}</a></li>`).join("")}<li><a href="/closing">Everything closing soon</a></li><li><a href="/opening">Everything opening next</a></li><li><a href="/opportunities?${esc(list.app)}">Search and filter the full list</a></li></ul>
</section>
</div>
</div>`;
}

/** For search results: Ahmad's Trackr > Spring weeks 2027. */
export const listCrumbs = (list, origin, year = cycleYear()) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Ahmad's Trackr", item: `${origin}/` },
    { "@type": "ListItem", position: 2, name: `${list.name} ${year}`, item: `${origin}/${list.slug}` },
  ],
});
