import { fetchJson as plainFetchJson, fetchText, mapWithConcurrency } from "../http.js";
import { decodeEntities } from "../pipeline.js";
import { boardId, boardOf, boardsToRead, readFoundBoards, TOO_MANY } from "../boards.js";
import { forPostgraduatesOnly, isFirstYearTitle, isUkLocation, kindByLength, kindFromTitle, locationCountry, studentRoleKind } from "../filters.js";
import { fromText } from "../application.js";
import { CDR_SPRING_INSIGHT } from "../hand-checked.js";
import { SCIENCE_SCHEMES } from "../science-schemes.js";
import { FOUND_PROGRAMMES } from "../found-programmes.js";
import { readYears } from "../years.js";
import { deadlineFromText, today as londonToday, toIsoDate } from "../dates.js";
import { jobAdvert, newRun, searchJobs } from "../smartrecruiters.js";
import { readFileSync } from "node:fs";

// Smaller trading firms, hedge funds and boutiques often post spring/insight
// programmes on their own careers pages before (or instead of) any
// aggregator. These are the ones whose careers pages run on an applicant
// tracking system with a public JSON API. To add a firm, find the board in
// its careers page URL: boards.greenhouse.io/<slug>, jobs.lever.co/<slug>,
// jobs.ashbyhq.com/<slug>, jobs.smartrecruiters.com/<slug>,
// <tenant>.wd<N>.myworkdayjobs.com/<site>, or <host>/hcmUI/CandidateExperience/en/sites/<site>
// (Oracle). There's no need to add one that a listing already links to:
// those are found and read by themselves (src/boards.js). `sectors` says which
// of the site's lists a firm is for when no other site has it (["law"]);
// without it, that's UK Finance.
const BOARDS = [
  { ats: "greenhouse", slug: "akunacapital", company: "Akuna Capital" },
  { ats: "greenhouse", slug: "capstoneinvestmentadvisors", company: "Capstone Investment Advisors" },
  { ats: "greenhouse", slug: "drweng", company: "DRW" },
  { ats: "greenhouse", slug: "exoduspoint", company: "ExodusPoint" },
  { ats: "greenhouse", slug: "fiveringsllc", company: "Five Rings" },
  { ats: "greenhouse", slug: "flowtraders", company: "Flow Traders" },
  { ats: "greenhouse", slug: "generalatlantic", company: "General Atlantic" },
  { ats: "greenhouse", slug: "gsacapital", company: "GSA Capital" },
  { ats: "greenhouse", slug: "imc", company: "IMC Trading" },
  { ats: "greenhouse", slug: "janestreet", company: "Jane Street" },
  { ats: "greenhouse", slug: "jumptrading", company: "Jump Trading" },
  { ats: "greenhouse", slug: "lincolninternational", company: "Lincoln International" },
  { ats: "greenhouse", slug: "liontree", company: "LionTree" },
  { ats: "greenhouse", slug: "mako", company: "Mako Trading" },
  { ats: "greenhouse", slug: "mangroup", company: "Man Group" },
  { ats: "greenhouse", slug: "marshallwace", company: "Marshall Wace" },
  // Old Mission (greenhouse/oldmissioncapital) closed its board in November 2026 (404 every day);
  // add it back here once its new careers board is known.
  { ats: "greenhouse", slug: "point72", company: "Point72" },
  { ats: "greenhouse", slug: "quadraturecapital", company: "Quadrature Capital" },
  { ats: "greenhouse", slug: "quberesearchandtechnologies", company: "Qube Research & Technologies" },
  { ats: "greenhouse", slug: "schonfeld", company: "Schonfeld" },
  { ats: "greenhouse", slug: "squarepointcapital", company: "Squarepoint Capital" },
  { ats: "greenhouse", slug: "stepstone", company: "StepStone Group" },
  { ats: "greenhouse", slug: "towerresearchcapital", company: "Tower Research Capital" },
  { ats: "greenhouse", slug: "virtu", company: "Virtu Financial" },
  { ats: "greenhouse", slug: "wehrtyou", company: "Hudson River Trading" },
  { ats: "greenhouse", slug: "winton", company: "Winton" },
  { ats: "greenhouse", slug: "xtxmarketstechnologies", company: "XTX Markets" },
  { ats: "lever", slug: "raine", company: "The Raine Group" },
  { ats: "greenhouse", slug: "aqr", company: "AQR Capital Management" },
  { ats: "greenhouse", slug: "dvtrading", company: "DV Trading" },
  { ats: "greenhouse", slug: "optiverus", company: "Optiver" },
  { ats: "greenhouse", slug: "williamblair", company: "William Blair" },
  { ats: "greenhouse", slug: "chicagotrading", company: "Chicago Trading Company" },
  { ats: "greenhouse", slug: "genevatrading", company: "Geneva Trading" },
  { ats: "greenhouse", slug: "pdtpartners", company: "PDT Partners" },
  { ats: "greenhouse", slug: "lmr", company: "LMR Partners" },
  { ats: "greenhouse", slug: "xantium", company: "Xantium" },
  { ats: "greenhouse", slug: "eclipsetrading", company: "Eclipse Trading" },
  { ats: "greenhouse", slug: "rothesaylife", company: "Rothesay" },
  { ats: "greenhouse", slug: "monzo", company: "Monzo" },
  { ats: "greenhouse", slug: "tide", company: "Tide" },
  { ats: "greenhouse", slug: "ebury", company: "Ebury" },
  { ats: "greenhouse", slug: "stripe", company: "Stripe" },
  { ats: "lever", slug: "belvederetrading", company: "Belvedere Trading" },
  { ats: "lever", slug: "zopa", company: "Zopa" },
  { ats: "ashby", slug: "trading212", company: "Trading 212" },
  { ats: "ashby", slug: "clearbank", company: "ClearBank" },
  { ats: "ashby", slug: "oaknorth", company: "OakNorth" },
  { ats: "smartrecruiters", slug: "Experian", company: "Experian" },
  // Wise, IQ-EQ and Shawbrook list theirs on their own sites (LISTED_ELSEWHERE in src/smartrecruiters.js).
  // Banks, asset managers, insurers and others on Workday: <tenant>.wd<N>.myworkdayjobs.com/<site>.
  ...workday([
    ["mmc", 1, "Careers", "Marsh McLennan"],
    ["mufgub", 3, "MUFG-Careers", "MUFG"],
    ["citi", 5, "2", "Citi"],
    ["ms", 5, "External", "Morgan Stanley"],
    ["barclays", 3, "External_Career_Site_Barclays", "Barclays"],
    ["db", 3, "DBWebSite", "Deutsche Bank"],
    ["santander", 3, "santandercareers", "Santander"],
    ["lbg", 3, "lbg_Careers", "Lloyds Banking Group"],
    ["rbs", 3, "RBS", "NatWest Group"],
    ["statestreet", 1, "Global", "State Street"],
    ["ntrs", 1, "northerntrust", "Northern Trust"],
    ["wf", 1, "WellsFargoJobs", "Wells Fargo"],
    ["rbc", 3, "RBCGLOBAL1", "RBC Capital Markets"],
    ["bmo", 3, "Campus", "BMO"],
    ["td", 3, "TD_Bank_Careers", "TD Securities"],
    ["mq", 3, "CareersatMQ", "Macquarie Group"],
    ["rothschildandco", 3, "Rothschildandco_Lateral", "Rothschild & Co"],
    ["moelis", 1, "Experienced-Hires", "Moelis & Company"],
    ["hl", 1, "Campus", "Houlihan Lokey"],
    ["pjtpartners", 1, "Careers", "PJT Partners"],
    ["blackstone", 1, "Blackstone_Careers", "Blackstone"],
    ["carlyle", 1, "Carlyle", "Carlyle"],
    ["blackrock", 1, "BlackRock_Professional", "BlackRock"],
    ["fil", 3, "001", "Fidelity International"],
    ["pimco", 1, "pimco-careers", "PIMCO"],
    ["abrdn", 3, "abrdn", "abrdn"],
    ["mgpru", 3, "mandgprudential", "M&G"],
    ["jupiteram", 3, "Jupiter_Careers", "Jupiter Asset Management"],
    ["wellington", 5, "Campus", "Wellington Management"],
    ["ameriprise", 5, "Ameriprise", "Columbia Threadneedle"],
    ["gresearch", 103, "G-Research", "G-Research"],
    ["brevanhoward", 3, "BH_ExternalCareers", "Brevan Howard"],
    ["aviva", 1, "External", "Aviva"],
    ["hiscox", 3, "Hiscox_External_Site", "Hiscox"],
    ["aig", 1, "aig", "AIG"],
    ["lseg", 3, "Careers", "LSEG"],
    ["spgi", 5, "SPGI_Careers", "S&P Global"],
    ["cmegroup", 1, "cme_careers", "CME Group"],
    ["mastercard", 1, "Campus", "Mastercard"],
    ["visa", 5, "Visa", "Visa"],
    ["hargreaveslansdown", 3, "hargreaveslansdown", "Hargreaves Lansdown"],
    ["fticonsulting", 108, "fticonsultingcareers", "FTI Consulting"],
    ["accenture", 103, "accentureCareers", "Accenture"],
  ]),
  // Oracle Recruiting Cloud. The API accepts any site number, so take it from the careers page's links.
  { ats: "oracle", slug: "jpmc", host: "jpmc.fa.oraclecloud.com", site: "CX_1001", locationId: "300000000289276", company: "J.P. Morgan" },
  { ats: "oracle", slug: "bny", host: "eofe.fa.us2.oraclecloud.com", site: "BNY-Careers", company: "BNY" },
  { ats: "oracle", slug: "lazard", host: "icbpjb.fa.ocs.oraclecloud.com", site: "LazardProfessionalCareers", company: "Lazard" },
  { ats: "oracle", slug: "schroders", host: "ekbq.fa.em2.oraclecloud.com", site: "CX_2", company: "Schroders" },
  { ats: "oracle", slug: "bankofengland", host: "eoff.fa.em1.ukg.oraclecloud.com", site: "CX_1001", company: "Bank of England" },
  { ats: "oracle", slug: "chubb", host: "fa-ewgu-saasfaprod1.fa.ocs.oraclecloud.com", site: "CX_2001", company: "Chubb" },
  // Goldman's own campus jobs site (higher.gs.com).
  { ats: "goldman", slug: "gs", company: "Goldman Sachs" },
  // Jane Street's programmes (INSIGHT, SEE, FTTP, Bridge...), from the feed its
  // Programs and Events page reads. They're also on a hidden Greenhouse board
  // (jshiddenevents), but those postings say "This is not a valid application
  // route", so the links go to Jane Street's own apply pages instead.
  { ats: "janestreet", slug: "programmes", company: "Jane Street", programmes: true },
];

/** The boards above, by the name src/boards.js gives each. */
export const KNOWN_BOARDS = new Set(BOARDS.filter((b) => !["goldman", "janestreet"].includes(b.ats)).map(boardId));

/**
 * The firm whose job board a link is on, from the boards above (Barclays
 * for barclays.wd3.myworkdayjobs.com/...), or null. For aggregators that
 * name the recruitment platform instead of the firm ("Talentbrew").
 */
export function companyAtLink(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const first = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  const board = BOARDS.find((b) => {
    if (b.ats === "workday") return host === `${b.slug}.wd${b.wd}.myworkdayjobs.com`.toLowerCase();
    if (b.ats === "oracle") return host === b.host;
    if (b.ats === "greenhouse") return /(^|\.)greenhouse\.io$/.test(host) && first === b.slug.toLowerCase();
    if (b.ats === "lever") return /(^|\.)lever\.co$/.test(host) && first === b.slug.toLowerCase();
    if (b.ats === "ashby") return host === "jobs.ashbyhq.com" && first === b.slug.toLowerCase();
    if (b.ats === "smartrecruiters") return host === "jobs.smartrecruiters.com" && first === b.slug.toLowerCase();
    return false;
  });
  return board?.company ?? null;
}

// Programmes a firm runs from a page of its own rather than a job board,
// checked by hand. Listed until `until` (the end of that season), and only
// while the page is there: firms take the page down when the programme
// closes, so a page that's gone (404) drops the listing (dropGonePostings in
// src/links.js) rather than having its link swapped for the careers page.
// Goldman's Get Set page went in November 2026 and its programme pages no
// longer mention it, so it's off the site until the page is back.
export const PROGRAMMES = [
  {
    id: "goldman-get-set",
    company: "Goldman Sachs",
    title: "Get Set for GS Spring Insight Programme",
    url: "https://www.goldmansachs.com/careers/students/programs/emea/get-set-for-gs-spring-insight-programme.html",
    kind: "Spring week",
    // Opened 15 Aug 2026; no fixed closing date.
    details: "For first years on a 3-year degree · London, Birmingham · Rolling deadline",
    until: "2027-03-31",
  },
  // Checked 7 Dec 2026 on the firms' own pages (see src/checked-dates.js for the fields).
  {
    id: "lek-london-summer-associate-2027",
    company: "L.E.K. Consulting",
    title: "London Office - Summer Associate 2027",
    url: "https://lek.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-2/candidate/so/pm/1/pl/1/opp/4121-London-Office-Summer-Associate-2027/en-GB",
    kind: "Summer internship",
    wide: true,
    // "We do not review applications on a rolling basis ... Application Deadline: 3rd January 2027, 23:55"
    details: "London · 8 weeks from early July",
    years: { first: false, quote: "open to penultimate year students", from: "hand" },
    deadline: "2027-01-03",
    verified: { on: "2026-12-07", by: "firm" },
    until: "2027-01-03",
  },
  {
    id: "bcg-london-summer-internship-2027",
    company: "BCG",
    title: "London Summer Internship 2027",
    url: "https://careers.bcg.com/global/en/locations/united-kingdom/associate-jobs",
    kind: "Summer internship",
    wide: true,
    // "Applications will open on 1 January 2027 and close on 24 January 2027." Decisions after the deadline, so not rolling.
    details: "London · July and August",
    years: { first: false, quote: "penultimate year of a Bachelors, Masters, or Advanced Degree programme", from: "hand" },
    deadline: "2027-01-24",
    opening: { opens: "2027-01-01", lastYear: null },
    verified: { on: "2026-12-07", by: "firm" },
    until: "2027-01-24",
  },
  // Checked 10 Dec 2026 on Knight Frank's own page.
  {
    id: "knight-frank-opening-doors-to-property-2027",
    company: "Knight Frank",
    title: "Opening Doors to Property",
    url: "https://knightfrankearlycareers.com/jobs/opening-doors-to-property/",
    kind: "Work experience",
    // "Applications open: Monday 7th December 2026 / Applications close: 11:59pm on Monday 18th January 2027"
    // "We reserve the right to close applications sooner at our discretion."
    details: "London · Paid three days, 16–18 March 2027 · Networking event 11 Feb 2027",
    years: { first: true, quote: "Be a first-year student on a three-year undergraduate degree programme, or a second-year student on a confirmed four-year undergraduate degree programme", from: "hand" },
    deadline: "2027-01-18",
    eventDate: "2027-03-16",
    verified: { on: "2026-12-10", by: "firm" },
    until: "2027-01-18",
  },
  // CD&R's own application page (Ahmad, 22 Dec 2026): open since 18 Dec, no closing date given.
  // Titled as the page's own heading, which is also The Trackr's name for it, so the two are
  // one listing: The Trackr's is the one kept (it's what people already follow), with what this
  // page says added to it (CDR_SPRING_INSIGHT in src/hand-checked.js).
  {
    id: "cdr-spring-insight-2027",
    company: "CD&R",
    title: CDR_SPRING_INSIGHT.title,
    url: CDR_SPRING_INSIGHT.url,
    kind: "Spring week",
    details: CDR_SPRING_INSIGHT.details,
    years: { ...CDR_SPRING_INSIGHT.years, from: "hand" },
    opened: "2026-12-18",
    eventDate: "2027-04-07",
    // The form is set to stop taking applications after this day. The page doesn't tell
    // students so, so it isn't shown as a closing date; it's only how long this entry is kept.
    until: "2027-01-22",
  },
  // Found by the audit of 26 Dec 2026, on the firms' own pages; no site we read has them.
  {
    id: "kirkland-accelerate-2027",
    company: "Kirkland & Ellis",
    title: "ACCELERATE Early Access Programme 2027",
    url: "https://ukgraduate.kirkland.com/your-application/",
    kind: "Insight programme",
    sectors: ["law"],
    // "Applications will open on 1 January 2027 and close on 14 February 2027."
    details: "London · For first-year law students, second years on four-year law degrees, and penultimate-year students of other subjects",
    years: { first: true, quote: "First-year students of a three-year law degree, second-year students of a four-year law degree, and penultimate-year students of a non-law degree will be eligible to apply", from: "hand" },
    opening: { opens: "2027-01-01", lastYear: null },
    deadline: "2027-02-14",
    verified: { on: "2026-12-26", by: "firm" },
    until: "2027-02-14",
  },
  // Bosch's adverts are only read by a person (onlyByHand in src/smartrecruiters.js), so this has the listing's old id and
  // its closing date. "Deadline for Applications: 04/01/2027" (Ahmad, 29 Dec 2026): 4 January, as it's a job in Worcester,
  // and the advert beside it for the same site says "Deadline for Applications: January 2027".
  {
    id: "smartrecruiters-BoschGroup-744000166426639",
    company: "Bosch",
    title: "Undergraduate Placement Year 2027 Fleet & Field Administrator (Internship)",
    url: "https://jobs.smartrecruiters.com/BoschGroup/744000166426639",
    kind: "Placement",
    wide: true,
    sectors: ["engineering"],
    details: "Worcester, England, United Kingdom",
    deadline: "2027-01-04",
    verified: { on: "2026-12-29", by: "firm" },
    until: "2027-01-04",
  },
  {
    id: "jll-quantity-surveying-intern-2027",
    company: "JLL",
    title: "Quantity Surveying Intern - London (July 2027 Start)",
    url: "https://jll.wd1.myworkdayjobs.com/en-US/jllcareers/job/London-GBR/Quantity-Surveying-Intern---London--July-2027-Start-_REQ535029",
    kind: "Summer internship",
    wide: true,
    sectors: ["finance", "engineering"],
    details: "London · 6 weeks from 5 July · £15.45 an hour",
    deadline: "2027-01-12",
    verified: { on: "2026-12-26", by: "firm" },
    until: "2027-01-12",
  },
];

/**
 * The hand-checked programme pages still in season. The programmes aren't on
 * The Trackr, but the firms (Goldman, BCG) are, so they aren't "firms the big
 * trackers miss": that's decided by firm, as for every other listing.
 */
export function programmePages(now = new Date()) {
  const today = londonToday(now);
  return [...PROGRAMMES, ...SCIENCE_SCHEMES, ...FOUND_PROGRAMMES]
    .filter((p) => today <= p.until)
    .map(({ until, says, page, ...p }) => ({ ...p, direct: true, handKept: true, deadline: p.deadline ?? null }));
}

// Every firm's Workday site is served by Workday itself, which turns away a
// visitor that asks too often (429): from mid-November 2026 it turned away
// GitHub's servers almost every morning, however slowly they asked. So
// Workday is asked one request at a time with a pause between; a refusal
// isn't retried (waiting didn't help, and only made the morning emails
// late); once three boards in a row have turned us away the rest wait for
// tomorrow (their listings are kept meanwhile); and the boards take turns
// to go first, a different one each day, so the same few aren't always the
// only ones asked. `startAt` fixes the first board (for tests).
export const WORKDAY = { gapMs: Number(process.env.WORKDAY_GAP_MS ?? 600), giveUpAfter: 3, startAt: null };

/** The boards with the Workday ones in today's turn: each day the next one goes first. */
export function inTurn(boards, now = new Date()) {
  const wd = boards.filter((b) => b.ats === "workday");
  if (!wd.length) return boards;
  const day = Math.floor(now.getTime() / 86_400_000);
  const start = (WORKDAY.startAt ?? day) % wd.length;
  const turned = [...wd.slice(start), ...wd.slice(0, start)];
  return [...boards.filter((b) => b.ats !== "workday"), ...turned];
}
let workdayQueue = Promise.resolve();
let lastWorkday = 0;
let workdayRefusals = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetchJson for a Workday site: one at a time, with a pause between requests. */
function workdayJson(url, options) {
  const turn = workdayQueue.then(async () => {
    if (workdayRefusals >= WORKDAY.giveUpAfter) {
      throw Object.assign(new Error("skipped today: Workday asked us to slow down"), { status: 429, skipped: true });
    }
    await sleep(Math.max(0, lastWorkday + WORKDAY.gapMs - Date.now()));
    lastWorkday = Date.now();
    try {
      const data = await plainFetchJson(url, { ...options, slowDownRetries: 0 });
      workdayRefusals = 0;
      return data;
    } catch (err) {
      // Still turned away after fetchJson's retries.
      if (err.status === 429) workdayRefusals++;
      throw err;
    }
  });
  workdayQueue = turn.catch(() => {});
  return turn;
}

const fetchJson = plainFetchJson;

// Workable limits how often one address may ask, across all its firms: one
// board at a time, and once it says to slow down, the rest wait for the next run.
export const WORKABLE = { gapMs: 1500 };
let workableQueue = Promise.resolve();
let workableBusy = false;
function workableJson(url) {
  const turn = workableQueue.then(async () => {
    if (workableBusy) throw Object.assign(new Error("skipped this run: Workable asked us to slow down"), { status: 429, skipped: true });
    try {
      return await plainFetchJson(url, { slowDownRetries: 0 });
    } catch (err) {
      if (err.status === 429) workableBusy = true;
      throw err;
    } finally {
      await sleep(WORKABLE.gapMs);
    }
  });
  workableQueue = turn.catch(() => {});
  return turn;
}

/** The parts of an address that are there: "London, United Kingdom". */
const place = (...parts) => [...new Set(parts.flat().filter((p) => typeof p === "string" && p.trim()))].join(", ");
/** The text of an XML element, without its CDATA wrapper. */
const xmlText = (xml, tag) => (new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();

function workday(rows) {
  return rows.map(([tenant, wd, site, company]) => ({ ats: "workday", slug: tenant, wd, site, company }));
}

// Big employers' boards hold thousands of jobs, so they're searched with
// these words, and only titles for students are looked at closely.
const SEARCHES = ["insight", "spring", "discovery", "open day", "internship", "summer analyst", "off-cycle", "placement"];

// Law and clinical titles only count on a board that's for UK Law or UK Engineering.
const reading = (board) => ({ sectors: board.sectors ?? [] });

/** True for a first-year programme, or a student internship or placement. */
function forStudents(title, board) {
  return isFirstYearTitle(title, undefined, reading(board)) || !!studentRoleKind(title, undefined, reading(board));
}

/**
 * A closing date that looks real. Sites put far-future placeholders in, so
 * those are ignored; past dates are real (the posting has closed) and kept.
 */
function plausibleDeadline(value) {
  const iso = typeof value === "string" ? toIsoDate(value) : null;
  if (!iso) return null;
  const days = (Date.parse(iso) - Date.now()) / 86_400_000;
  return days >= -365 && days <= 300 ? iso : null;
}

/** "LONDON, LONDON, United Kingdom" -> "London, United Kingdom". */
function tidyPlace(text) {
  const parts = (text ?? "").split(/,\s*/).map((p) => (p === p.toUpperCase() ? p.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : p));
  return [...new Set(parts)].join(", ");
}

/** Search results for each word, without repeats. */
async function searchAll(search) {
  const byId = new Map();
  for (const word of SEARCHES) for (const job of await search(word)) if (!byId.has(job.id)) byId.set(job.id, job);
  return [...byId.values()];
}

// Each returns [{ id, title, location, url, description }], where
// description is a function, since Greenhouse needs a request per job and
// only the few matching jobs need it.
const ADAPTERS = {
  async greenhouse({ slug }) {
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    return data.jobs.map((j) => ({
      id: j.id,
      title: j.title,
      location: j.location?.name,
      url: j.absolute_url,
      // Some firms' own job pages break; Greenhouse's application form always works.
      fallbacks: [`https://boards.greenhouse.io/embed/job_app?for=${slug}&token=${j.id}`],
      description: async () => (await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${j.id}`)).content,
    }));
  },
  async lever({ slug, eu }) {
    const data = await fetchJson(`https://api.${eu ? "eu." : ""}lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
    return data.map((j) => ({
      id: j.id,
      title: j.text,
      location: j.categories?.location,
      url: j.hostedUrl,
      description: async () =>
        [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${l.content}`), j.additionalPlain].join("\n"),
    }));
  },
  async ashby({ slug }) {
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`);
    return data.jobs.map((j) => ({
      id: j.id,
      title: j.title,
      location: place(j.location, (j.secondaryLocations ?? []).map((l) => l.location), j.address?.postalAddress?.addressCountry),
      url: j.jobUrl,
      description: async () => j.descriptionHtml ?? j.descriptionPlain,
    }));
  },
  async smartrecruiters({ slug }) {
    const { jobs, cut } = await searchJobs(slug, SEARCHES);
    if (cut) partlyRead.add(`smartrecruiters-${slug}-`);
    return jobs.map((j) => {
      const url = `https://jobs.smartrecruiters.com/${slug}/${j.id}`;
      return { ...j, url, description: () => jobAdvert(url) };
    });
  },
  async workable({ slug }) {
    const data = await workableJson(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}?details=true`);
    return (data.jobs ?? []).map((j) => ({
      id: j.shortcode,
      title: j.title,
      location: place(j.locations?.length ? j.locations.flatMap((l) => [l.city, l.country]) : [j.city, j.country]),
      url: `https://apply.workable.com/${encodeURIComponent(slug)}/j/${j.shortcode}/`,
      description: async () => j.description,
    }));
  },
  async pinpoint({ slug }) {
    const { data = [] } = await fetchJson(`https://${slug}.pinpointhq.com/postings.json`);
    return data.map((j) => ({
      id: j.id,
      title: j.title,
      location: place(j.location?.city, j.location?.name, j.location?.province),
      url: j.url,
      deadline: plausibleDeadline(j.deadline_at),
      description: async () => [j.description, j.key_responsibilities, j.skills_knowledge_expertise, j.benefits].filter(Boolean).join("\n"),
    }));
  },
  async teamtailor({ slug }) {
    const { items = [] } = await fetchJson(`https://${slug}.teamtailor.com/jobs.json`);
    return items.map((j) => {
      const post = j._jobposting ?? {};
      return {
        id: post.identifier?.value ?? j.id,
        title: j.title,
        location: place([post.jobLocation ?? []].flat().flatMap((l) => [l.address?.addressLocality, l.address?.addressCountry === "GB" ? "United Kingdom" : l.address?.addressCountry])),
        url: j.url,
        deadline: plausibleDeadline(post.validThrough),
        description: async () => j.content_html ?? post.description,
      };
    });
  },
  async recruitee({ slug }) {
    const { offers = [] } = await fetchJson(`https://${slug}.recruitee.com/api/offers/`);
    return offers.map((j) => ({
      id: j.id,
      title: j.title,
      location: place(j.locations?.length ? j.locations.flatMap((l) => [l.city, l.country]) : [j.location]),
      url: j.careers_url,
      deadline: plausibleDeadline(j.close_at),
      description: async () => [j.description, j.requirements].filter(Boolean).join("\n"),
    }));
  },
  async personio({ host }) {
    const xml = await fetchText(`https://${host}/xml?language=en`, { accept: "application/xml, text/xml" });
    return [...xml.matchAll(/<position>([\s\S]*?)<\/position>/g)].map(([, p]) => ({
      id: xmlText(p, "id"),
      // <jobDescriptions> has names of its own, so the job's is the one outside it.
      title: decodeEntities(xmlText(p.replace(/<jobDescriptions>[\s\S]*?<\/jobDescriptions>/, ""), "name")),
      location: place(xmlText(p, "office"), [...p.matchAll(/<additionalOffices>([\s\S]*?)<\/additionalOffices>/g)].flatMap(([, o]) => [...o.matchAll(/<office>([^<]*)<\/office>/g)].map((m) => m[1]))),
      url: `https://${host}/job/${xmlText(p, "id")}`,
      description: async () => xmlText(p, "jobDescriptions"),
    }));
  },
  async bamboohr({ slug }) {
    const { result = [] } = await fetchJson(`https://${slug}.bamboohr.com/careers/list`);
    return result.map((j) => ({
      id: j.id,
      title: j.jobOpeningName,
      location: place(j.location?.city, j.location?.state, j.atsLocation?.city, j.atsLocation?.country),
      url: `https://${slug}.bamboohr.com/careers/${j.id}`,
      description: async () => (await fetchJson(`https://${slug}.bamboohr.com/careers/${j.id}/detail`)).result?.jobOpening?.description,
    }));
  },
  async workday({ slug: tenant, wd, site, sectors }) {
    const base = `https://${tenant}.wd${wd}.myworkdayjobs.com`;
    const api = `${base}/wday/cxs/${tenant}/${site}`;
    const found = await searchAll(async (searchText) => {
      const data = await workdayJson(`${api}/jobs`, { method: "POST", body: { appliedFacets: {}, limit: 20, offset: 0, searchText } });
      return (data.jobPostings ?? []).filter((j) => j.externalPath).map((j) => ({ ...j, id: j.externalPath }));
    });
    // The list only says "2 Locations" for some jobs; each job's own page
    // has its places and country, and the description.
    const jobs = [];
    for (const j of found.filter((j) => forStudents(j.title, { sectors }))) {
      const info = (await workdayJson(`${api}${j.externalPath}`)).jobPostingInfo ?? {};
      jobs.push({
        id: info.jobReqId ?? j.bulletFields?.[0] ?? j.externalPath,
        title: j.title,
        location: [info.location ?? j.locationsText, ...(info.additionalLocations ?? []), info.country?.descriptor].filter(Boolean).join(", "),
        url: info.externalUrl || `${base}/${site}${j.externalPath}`,
        deadline: plausibleDeadline(info.endDate),
        description: async () => info.jobDescription,
      });
    }
    return jobs;
  },
  async goldman() {
    // The same query its search page sends; campus roles only, every page.
    const query = `query GetCampusRoles($searchQueryInput: RoleSearchQueryInput!) {
      roleSearch(searchQueryInput: $searchQueryInput) { totalCount items { roleId jobTitle locations { city country } } }
    }`;
    const roles = [];
    for (let page = 0; page < 10; page++) {
      const variables = { searchQueryInput: { page: { pageSize: 100, pageNumber: page }, sort: null, filters: [], experiences: ["CAMPUS"], searchTerm: "" } };
      const data = await fetchJson("https://api-higher.gs.com/gateway/api/v1/graphql", {
        method: "POST",
        headers: { Origin: "https://higher.gs.com" },
        body: { operationName: "GetCampusRoles", variables, query },
      });
      const items = data.data?.roleSearch?.items ?? [];
      roles.push(...items);
      if (items.length < 100) break;
    }
    return roles.map((r) => ({
      id: r.roleId,
      title: r.jobTitle,
      location: [...new Set((r.locations ?? []).flatMap((l) => [l.city, l.country]).filter(Boolean))].join(", "),
      url: `https://higher.gs.com/roles/${String(r.roleId).split("_")[0]}`,
      description: async () => null,
    }));
  },
  async janestreet() {
    const site = "https://www.janestreet.com";
    const today = londonToday();
    const programmes = await fetchJson(`${site}/jobs/programs-endpoint.json`);
    // University programmes in London still taking applications.
    return programmes
      .filter((p) => (p.category_filter ?? []).includes("University"))
      .flatMap((p) =>
        (p.sessions ?? [])
          .filter((s) => s.office === "LDN" && s.apply_page && s.deadline?.slice(0, 10) >= today)
          .map((s) => {
            const year = String(s.dates ?? "").match(/20\d\d/g)?.pop() ?? "";
            const tracks = (s.categories ?? []).map((c) => c.name).join(", ");
            return {
              id: s.id,
              title: `${p.name} ${year}`.trim(),
              location: "London",
              note: [s.dates, tracks && `Tracks: ${tracks}`].filter(Boolean).join(" · "),
              url: `${site}${s.apply_page}/`,
              fallbacks: [`${site}/join-jane-street/programs-and-events/`],
              deadline: s.deadline.slice(0, 10),
              description: async () => null,
            };
          }),
      );
  },
  async oracle({ host, site, locationId, found }) {
    const api = `https://${host}/hcmRestApi/resources/latest`;
    // Its number for the UK, without which a global firm's first 25 results are rarely here.
    if (found) locationId = await oracleUk(api, site);
    if (found && !locationId) return [];
    const jobs = await searchAll(async (word) => {
      const finder = [`siteNumber=${site}`, "limit=25", "offset=0", `keyword="${word}"`, locationId && `locationId=${locationId}`, "sortBy=RELEVANCY"]
        .filter(Boolean)
        .join(",");
      const data = await fetchJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;${encodeURI(finder)}`);
      return (data.items?.[0]?.requisitionList ?? []).filter((j) => j.PrimaryLocationCountry === "GB").map((j) => ({ ...j, id: j.Id }));
    });
    return jobs.map((j) => ({
      id: j.Id,
      title: j.Title,
      location: tidyPlace(j.PrimaryLocation),
      url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${j.Id}`,
      details: async () => {
        const finder = encodeURI(`ById;Id="${j.Id}",siteNumber=${site}`);
        return (await fetchJson(`${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`)).items?.[0] ?? {};
      },
    }));
  },
};

/** An Oracle board's own number for "United Kingdom", or null if none of its jobs are here. */
async function oracleUk(api, site) {
  const finder = encodeURI(`findReqs;siteNumber=${site},facetsList=LOCATIONS,limit=1,offset=0`);
  const data = await fetchJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=locationsFacet&finder=${finder}`);
  return (data.items?.[0]?.locationsFacet ?? []).find((l) => /^(?:United Kingdom|UK|Great Britain)$/i.test(l.Name))?.Id ?? null;
}

// Job descriptions that couldn't be read this run (reset by fetch).
let unreadDescriptions = 0;
// Boards whose list showed only some of their jobs this run: "smartrecruiters-<slug>-" (reset by fetch).
const partlyRead = new Set();

/** One board's listings: its student roles in the UK, each with its kind, closing date and what its description says. */
async function readBoard(board, jobs) {
  jobs ??= await ADAPTERS[board.ats](board);
  // A programmes feed lists only student programmes, under their own names ("FTTP 2027").
  // A found board can be anyone's, anywhere, so its jobs have to say they're in the UK.
  const here = (j) => (board.found ? locationCountry(`${j.location ?? ""} ${j.title}`) === "uk" && locationCountry(j.title) !== "abroad" : isUkLocation(j.location));
  const matching = jobs.filter((j) => (board.programmes || forStudents(j.title, board)) && here(j));
  return Promise.all(
    matching.map(async (j) => {
      // Oracle has the description and closing date on the job's own record.
      // One that can't be read is counted, for the run's warnings: without it
      // the listing has no closing date from its text, nor year groups.
      const unread = () => {
        unreadDescriptions++;
        return null;
      };
      const more = j.details ? await j.details().catch(() => unread() ?? {}) : null;
      // Some firms (WTW, Cummins) write the closing date with the requirements, not in the description.
      const description = more
        ? [more.ExternalDescriptionStr, more.ExternalResponsibilitiesStr, more.ExternalQualificationsStr].filter(Boolean).join("\n") || null
        : await j.description().catch(unread);
      const firstYear = isFirstYearTitle(j.title, undefined, reading(board));
      return {
        id: `${board.ats}-${board.slug}-${j.id}`,
        company: board.company,
        ...(board.sectors && { boardSectors: board.sectors }),
        title: j.title.trim(),
        url: j.url,
        direct: true,
        fallbacks: j.fallbacks,
        // A first-year programme, or else an internship or placement (`wide`, see src/index.js).
        ...(board.programmes
          ? { kind: kindFromTitle(j.title, "Insight programme") }
          : firstYear
            ? { kind: kindFromTitle(j.title) }
            : { kind: kindByLength(studentRoleKind(j.title, undefined, reading(board)), j.title, description), wide: true }),
        ...(!firstYear && forPostgraduatesOnly(description) && { postgrad: true }),
        // The posting's own closing date, else one written in its description.
        deadline: j.deadline ?? plausibleDeadline(more?.ExternalPostedEndDate) ?? deadlineFromText(description),
        details: [j.location, j.note].filter(Boolean).join(" · "),
        application: fromText(description ?? null),
        years: readYears(description ?? null),
        described: !!description,
        // The first time a board is read, what's on it was mostly there already: not news (src/index.js).
        ...(board.firstRead ? { firstRead: true } : {}),
      };
    }),
  );
}

/**
 * What the daily run would list from the job board a link is on, for the firm
 * search to try one before it's added (scripts/firm-search.mjs): { id, row,
 * known, jobs, entries }. `known`: it's read already. No entries for a Workday
 * board, which isn't asked from here. Null for a link that isn't a board's.
 */
export async function tryBoard(link, { company, sectors } = {}) {
  const board = boardOf(link);
  if (!board) return null;
  const id = boardId(board);
  const row = { ...board, company: company ?? board.slug, ...(sectors?.length && { sectors }) };
  const known = KNOWN_BOARDS.has(id) || id in readFoundBoards();
  if (board.ats === "workday") return { id, row, known, jobs: null, entries: null };
  const jobs = await ADAPTERS[board.ats](row);
  return { id, row, known, jobs: jobs.length, entries: await readBoard(row, jobs) };
}

// Workday turns away cloud servers (GitHub's, every morning since mid-November
// 2026) with a "Security Check" page, which isn't something to get around. A
// person's own computer isn't turned away, so `npm run workday`
// (scripts/workday.mjs) reads every Workday board from there and saves what it
// found in data/workday.json; the daily run uses that instead of asking
// Workday itself. A board the file doesn't have (or had read more than
// WORKDAY_SNAPSHOT.maxDays ago) is asked as before. After WORKDAY_SNAPSHOT.oldDays
// the run says it's time to read it again. One left out of the latest reading
// keeps what the one before found, with the day that was (`keptFrom`).
export const WORKDAY_SNAPSHOT = { path: new URL("../../data/workday.json", import.meta.url), maxDays: 45, oldDays: 10 };
const boardKey = (b) => `${b.slug}/${b.site}`;
/** How many days ago a board in the file was read. */
const daysSinceRead = (snap, board, now) => (now - new Date(board.keptFrom ?? snap.at)) / 86_400_000;
/** The boards found from listings' links that aren't in the list above. */
const foundToRead = (found, now) => boardsToRead(found, { day: now.toISOString().slice(0, 10), known: KNOWN_BOARDS });

/** data/workday.json, with the boards read lately enough to use: { at, boards: { "<tenant>/<site>": { entries, keptFrom? } } }, or null if there are none. */
export function readWorkdaySnapshot(now = new Date(), { path = WORKDAY_SNAPSHOT.path } = {}) {
  let snap;
  try {
    snap = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
  if (!snap?.at || !snap.boards) return null;
  const boards = Object.entries(snap.boards).filter(([, b]) => daysSinceRead(snap, b, now) <= WORKDAY_SNAPSHOT.maxDays);
  return boards.length ? { ...snap, boards: Object.fromEntries(boards) } : null;
}

/**
 * Reads every Workday board, one request at a time (for scripts/workday.mjs,
 * run on a person's own computer): { at, boards: { key: { company, entries }
 * or { company, error } } }. `onBoard(board, result)` hears each as it's done.
 */
export async function readWorkdayBoards({ onBoard = () => {}, now = new Date(), found = readFoundBoards() } = {}) {
  workdayRefusals = 0;
  const boards = {};
  for (const board of [...BOARDS, ...foundToRead(found, now)].filter((b) => b.ats === "workday")) {
    let result;
    try {
      result = { company: board.company, entries: await readBoard(board) };
    } catch (err) {
      result = { company: board.company, error: err.message, status: err.status ?? null };
      // Keep asking the rest: from a person's own computer a refusal is rare, and one board's says nothing about the next.
      workdayRefusals = 0;
    }
    boards[boardKey(board)] = result;
    onBoard(board, result);
  }
  return { at: now.toISOString(), boards };
}

export default {
  id: "firm-boards",
  name: "Firms' own careers pages",

  async fetch({ now = new Date(), snapshot = readWorkdaySnapshot(now), found = readFoundBoards() } = {}) {
    const failures = [];
    const failedPrefixes = [];
    // How each found board went, for data/boards.json.
    const outcomes = [];
    workdayRefusals = 0;
    workableBusy = false;
    unreadDescriptions = 0;
    partlyRead.clear();
    newRun();
    const fromSnapshot = (board) => (board.ats === "workday" ? snapshot?.boards?.[boardKey(board)]?.entries : null);
    let notAsked = 0;
    const perBoard = await mapWithConcurrency([...inTurn(BOARDS, now), ...foundToRead(found, now)], 8, async (board) => {
      const saved = fromSnapshot(board);
      if (saved) return saved;
      if (board.found && board.ats === "workday") {
        // Only read from someone's own computer (see WORKDAY_SNAPSHOT): nothing to go on until then.
        if (!snapshot) failedPrefixes.push(`${board.ats}-${board.slug}-`);
        notAsked++;
        return [];
      }
      try {
        const entries = await readBoard(board);
        if (!board.found) return entries;
        const tooMany = entries.length > TOO_MANY;
        outcomes.push({ id: board.id, ok: true, tooMany });
        if (tooMany) {
          // Said once: the board isn't read again (src/boards.js).
          console.warn(`  ${board.company} (${board.id}): ${entries.length} student roles, so it looks like a recruiter's and is left out. If it's one firm, add it to BOARDS in src/sources/firm-boards.js.`);
          return [];
        }
        return entries;
      } catch (err) {
        if (board.found) {
          // Nobody chose to follow this board, so it's in the log but not the owner's email.
          if (!err.skipped) console.warn(`  ${board.company} (${board.id}, found from a link): ${err.message}`);
          outcomes.push({ id: board.id, ok: false, status: err.status ?? null });
          failedPrefixes.push(`${board.ats}-${board.slug}-`);
          return [];
        }
        // The full reason goes in the run's log; the email gets a summary (summarise below).
        if (!err.skipped) console.warn(`  ${board.company} (${board.ats}/${board.slug}): ${err.message}`);
        failures.push({ company: board.company, status: err.status ?? null, message: err.message, ats: board.ats });
        failedPrefixes.push(`${board.ats}-${board.slug}-`);
        return [];
      }
    });

    if (failures.length === BOARDS.length) {
      throw new Error(`every careers page failed, e.g. ${failures[0].company}: ${failures[0].message}`);
    }
    const warnings = summarise(failures);
    if (unreadDescriptions > 0) {
      warnings.push(`couldn't read ${unreadDescriptions} job description${unreadDescriptions === 1 ? "" : "s"}, so ${unreadDescriptions === 1 ? "that listing has" : "those listings have"} no closing date from ${unreadDescriptions === 1 ? "its" : "their"} text or year groups today`);
    }
    const workdayBoards = BOARDS.filter((b) => b.ats === "workday").length;
    const saved = BOARDS.filter((b) => fromSnapshot(b)).map((b) => Math.floor(daysSinceRead(snapshot, snapshot.boards[boardKey(b)], now)));
    const old = saved.filter((days) => days >= WORKDAY_SNAPSHOT.oldDays);
    if (old.length) {
      warnings.push(`${old.length < saved.length ? `${old.length} of the` : "The"} ${saved.length} Workday careers pages were last read on your computer ${Math.max(...old)} days ago: run \`npm run workday\` there to bring them up to date.`);
    } else if (!snapshot && failures.some((f) => f.ats === "workday" && f.status === 429)) {
      warnings.push(`Workday turns away GitHub's servers, so its ${workdayBoards} careers pages weren't read: run \`npm run workday\` on your own computer to read them.`);
    }
    // `partial`: ids starting with these weren't checked today, so their
    // listings are kept as they were rather than counted as gone.
    // Two of a firm's sites can carry the same job.
    const entries = [...new Map([...perBoard.flat(), ...programmePages(now)].map((e) => [e.id, e])).values()];
    const asked = perBoard.length - notAsked;
    const read = asked - failures.length - outcomes.filter((o) => !o.ok).length;
    return { entries, warnings, partial: [...failedPrefixes, ...partlyRead], outcomes, note: `${read} of ${asked} careers boards read` };
  },
};

/**
 * One line per kind of failure, for the email, rather than one per firm:
 * "29 of them asked us to slow down, so they're tried again tomorrow
 * (Citi, Barclays, Morgan Stanley and 26 more)".
 */
export function summarise(failures) {
  const names = (list) => {
    const shown = list.slice(0, 3).map((f) => f.company);
    return list.length > 3 ? `${shown.join(", ")} and ${list.length - 3} more` : shown.join(", ").replace(/, ([^,]*)$/, " and $1");
  };
  const busy = failures.filter((f) => f.status === 429);
  const gone = failures.filter((f) => f.status === 404);
  const other = failures.filter((f) => f.status !== 429 && f.status !== 404);
  const lines = [];
  if (busy.length) lines.push(`${busy.length} careers ${busy.length === 1 ? "page" : "pages"} asked us to slow down, so ${busy.length === 1 ? "it's" : "they're"} tried again tomorrow (${names(busy)}). Their listings are kept meanwhile.`);
  if (gone.length) lines.push(`${gone.length} careers ${gone.length === 1 ? "page has" : "pages have"} moved or closed (${names(gone)}): the board address in src/sources/firm-boards.js needs updating.`);
  if (other.length > 3) lines.push(`${other.length} careers pages couldn't be read today (${names(other)}); the run's log has the reasons.`);
  else for (const f of other) lines.push(`${f.company}: ${f.message}`);
  return lines;
}
