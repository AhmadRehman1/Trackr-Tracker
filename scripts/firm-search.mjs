// Helpers for the twice-weekly firm search (docs/firm-search.md), which looks
// for programmes that none of the job sites we read has.
//
//   node scripts/firm-search.mjs next [list]          whose turn it is, and the firms to look at
//   node scripts/firm-search.mjs have "<firm>" ...    whether the site has each, and who's been looked at
//   node scripts/firm-search.mjs page <url>           what a page says, read politely (--all of it, or in a --browser)
//   node scripts/firm-search.mjs board <url> [list]   what the tracker would list from a firm's job board
//   node scripts/firm-search.mjs check [--all]        every quote in src/found-programmes.js, looked for on its page,
//                                                     and whether the daily run would keep it
//   node scripts/firm-search.mjs save <run.json>      adds a run to the record (--sign "<last lines of the commit>")
//
// `have` also takes names one to a line on stdin. The record of who's been
// looked at, what was found and who's next is firm-search.json, on a branch of
// its own (LOG). It's never merged, so a run that finds nothing leaves
// nothing to approve.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { htmlToText } from "../src/application.js";
import { boardOf } from "../src/boards.js";
import { deadlineFromText, today, toIsoDate } from "../src/dates.js";
import { companyKey, isKnownCompany } from "../src/filters.js";
import { fetchJson, fetchPage } from "../src/http.js";
import { onlyByHand } from "../src/smartrecruiters.js";
import { readYears } from "../src/year-rules.js";
import { sectorsOf, SECTOR_IDS, SECTORS } from "../site/app/src/lib/sectors.js";
import { WIDE_KINDS } from "../site/app/src/lib/tags.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SITE = "https://ahmadstrackr.me";
const REPO = "AhmadRehman1/Trackr-Tracker";
export const LOG = { branch: "claude/firm-search-log", file: "firm-search.json" };

// What a look at a firm can come to.
export const RESULTS = {
  added: "added to the site",
  none: "nothing for university students in the UK",
  later: "not open or not announced yet",
  closed: "this year's has closed",
  have: "already on the site",
  refused: "its site turns automated visitors away",
  workday: "on Workday, which only Ahmad's computer reads",
};
// Looked at again after this long, about when the next year's programmes come out.
const NEXT_SEASON_DAYS = 240;
// Which list goes first when none has been searched: the one with the least for first years.
const FIRST_TURNS = ["law", "engineering", "tech", "finance"];

const labelOf = (id) => SECTORS.find((s) => s.id === id)?.label ?? id;
const addDays = (iso, days) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const emptyLog = () => ({ runs: [], firms: {}, queue: Object.fromEntries(SECTOR_IDS.map((id) => [id, []])) });

// ------------------------------------------------------------ who's next

/** The list searched longest ago; one never searched comes first. */
export function whoseTurn(runs) {
  const last = (id) => runs.filter((r) => r.list === id).map((r) => r.on).sort().at(-1) ?? "";
  return [...FIRST_TURNS].sort((a, b) => last(a).localeCompare(last(b)))[0];
}

/** Whether first years can apply, by what the site says. */
const forFirstYears = (l) => (l.firstYears ? l.firstYears === "yes" : !WIDE_KINDS.includes(l.kind));

/** The site's firms: companyKey → { name, lists, titles, first: [titles first years can apply to] }. */
export function firmsOnSite(listings) {
  const firms = new Map();
  for (const l of listings) {
    const key = companyKey(l.company);
    if (!firms.has(key)) firms.set(key, { name: l.company, lists: new Set(), titles: [], first: [] });
    const f = firms.get(key);
    for (const id of sectorsOf(l)) f.lists.add(id);
    f.titles.push(l.title);
    if (forFirstYears(l)) f.first.push(l.title);
  }
  return firms;
}

/** The site's firm by this name: { firm, sure }, where `sure` is false for one name that only starts the other. */
export function findFirm(name, site) {
  const key = companyKey(name);
  const tight = (k) => k.replace(/ /g, "");
  for (const [k, firm] of site) if (k === key || tight(k) === tight(key)) return { firm, sure: true };
  for (const [k, firm] of site) if (k && isKnownCompany(name, new Set([k]))) return { firm, sure: false };
  return null;
}

/** Whether a firm looked at before is due another look. */
const isDue = (seen, day) => day >= (seen.again ?? addDays(seen.on, NEXT_SEASON_DAYS));

/**
 * What a run should look at: { list, again, firms, left }. `again`: firms from
 * any list whose day to look again has come. `firms`: up to `count` more for
 * the list whose turn it is: the names waiting in the record, then the site's
 * own firms that have nothing for first years, those with most listings first.
 */
export function planRun({ log, listings, day, list = whoseTurn(log.runs), count = 40 }) {
  const site = firmsOnSite(listings);
  const again = Object.values(log.firms).filter((f) => f.again && f.again <= day);
  const seen = new Set(again.map((f) => companyKey(f.name)));
  const firms = [];
  const consider = (name) => {
    const key = companyKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    if (log.firms[key] && !isDue(log.firms[key], day)) return;
    const on = findFirm(name, site);
    if (on?.sure && on.firm.first.length) return;
    firms.push({ name, on: on?.sure ? on.firm : null, maybe: on && !on.sure ? on.firm.name : null });
  };
  for (const name of log.queue[list] ?? []) consider(name);
  for (const f of [...site.values()].filter((f) => f.lists.has(list)).sort((a, b) => b.titles.length - a.titles.length)) consider(f.name);
  return { list, again, firms: firms.slice(0, count), left: Math.max(0, firms.length - count) };
}

// ------------------------------------------------------------ the record

/** The record with one run added. Throws, naming everything that's wrong, rather than save half of it. */
export function addRun(log, run, day) {
  const wrong = [];
  if (!SECTOR_IDS.includes(run.list)) wrong.push(`"list" has to be one of ${SECTOR_IDS.join(", ")}`);
  const next = structuredClone({ ...emptyLog(), ...log, queue: { ...emptyLog().queue, ...log.queue } });
  for (const f of run.firms ?? []) {
    const key = companyKey(f.name);
    const say = (what) => wrong.push(`${f.name ?? "a firm with no name"}: ${what}`);
    if (!key) say("needs its name");
    if (!(f.result in RESULTS)) say(`"result" has to be one of ${Object.keys(RESULTS).join(", ")}`);
    if (String(f.why ?? "").trim().length < 12) say('"why" has to say what its page says');
    if (f.again && !(toIsoDate(f.again) === f.again && f.again > day && f.again <= addDays(day, 400))) say(`"again" has to be a day in the next year (YYYY-MM-DD), not ${f.again}`);
    if (["later", "closed"].includes(f.result) && !f.again) say(`"again" is needed: the day to look at it again`);
    if (f.url && !/^https:\/\//.test(f.url)) say("its link has to start with https://");
    next.firms[key] = { name: f.name, lists: f.lists ?? [run.list], on: day, result: f.result, why: f.why, ...(f.url && { url: f.url }), ...(f.again && { again: f.again }), ...(f.platform && { platform: f.platform }) };
  }
  for (const [list, names] of Object.entries(run.queue ?? {})) {
    if (!SECTOR_IDS.includes(list)) wrong.push(`"queue" has a list called ${list}`);
    else next.queue[list] = [...names, ...next.queue[list]];
  }
  if (wrong.length) throw new Error(`Nothing saved:\n- ${wrong.join("\n- ")}`);
  for (const list of SECTOR_IDS) {
    const kept = new Set();
    next.queue[list] = next.queue[list].filter((name) => {
      const key = companyKey(name);
      if (!key || next.firms[key] || kept.has(key)) return false;
      return kept.add(key);
    });
  }
  next.runs.push({ on: day, list: run.list, looked: run.firms?.length ?? 0, added: (run.firms ?? []).filter((f) => f.result === "added").length, ...(run.pr && { pr: run.pr }) });
  return next;
}

/** One run and one firm to a line, so a change is easy to read. */
export function logText({ runs, firms, queue }) {
  const lines = (entries) => (entries.length ? `\n${entries.map((e) => `  ${e}`).join(",\n")}\n ` : "");
  const sorted = Object.entries(firms).sort(([a], [b]) => a.localeCompare(b));
  return `{
 "runs": [${lines(runs.map((r) => JSON.stringify(r)))}],
 "firms": {${lines(sorted.map(([k, f]) => `${JSON.stringify(k)}: ${JSON.stringify(f)}`))}},
 "queue": {${lines(Object.entries(queue).map(([k, names]) => `${JSON.stringify(k)}: ${JSON.stringify(names)}`))}}
}
`;
}

const git = (args, input) => execFileSync("git", args, { cwd: ROOT, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1e8 }).trim();

function readLog() {
  try {
    git(["fetch", "-q", "origin", LOG.branch]);
  } catch (err) {
    if (!/couldn't find remote ref/i.test(err.stderr ?? "")) throw err;
    console.log(`There's no ${LOG.branch} branch, so this starts a new record.`);
    return { parent: null, log: emptyLog() };
  }
  const parent = git(["rev-parse", "FETCH_HEAD"]);
  return { parent, log: JSON.parse(git(["show", `${parent}:${LOG.file}`])) };
}

const ABOUT = `# The firm search's record

What the twice-weekly search (docs/firm-search.md on main) has looked at, what each firm's
page said, and who's next. Written by scripts/firm-search.mjs. This branch is never merged:
please don't delete it, or the search starts again from nothing.
`;

/** Saves the record as a new commit on its own branch, leaving this one alone. */
function pushLog(log, parent, message) {
  const blob = (text) => git(["hash-object", "-w", "--stdin"], text);
  const tree = git(["mktree"], `100644 blob ${blob(ABOUT)}\tREADME.md\n100644 blob ${blob(logText(log))}\t${LOG.file}\n`);
  const commit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : [])], message);
  git(["push", "-q", "origin", `${commit}:refs/heads/${LOG.branch}`]);
}

// ------------------------------------------------------------ reading a page

/** Whether robots.txt lets us read `path`: the rules for Claude's own visits where it has some, else everyone's. The longest rule that fits wins. */
export function robotsAllow(text, path, agents = ["claude-user", "*"]) {
  const groups = [];
  let naming = false;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const [, field, value] = /^\s*([a-z-]+)\s*:\s*([^#]*?)\s*(?:#.*)?$/i.exec(line) ?? [];
    if (!field) continue;
    if (/^user-agent$/i.test(field)) {
      if (!naming) groups.push({ agents: [], rules: [] });
      groups.at(-1).agents.push(value.toLowerCase());
      naming = true;
      continue;
    }
    naming = false;
    if (/^(?:dis)?allow$/i.test(field) && value) groups.at(-1)?.rules.push({ allow: /^allow$/i.test(field), value });
  }
  const agent = agents.find((a) => groups.some((g) => g.agents.includes(a)));
  const fits = (value) => new RegExp(`^${value.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path);
  const rules = groups.filter((g) => g.agents.includes(agent)).flatMap((g) => g.rules).filter((r) => fits(r.value));
  rules.sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow));
  return rules[0]?.allow ?? true;
}

// Never opened from here: their "Security Check" is only for a person's own browser.
const WORKDAY = /(?:^|\.)myworkday(?:jobs|site)\.com$/i;
const BOT_WALL = /just a moment|attention required|verify (?:that )?you are (?:a )?human|are you a robot|access (?:is )?denied|security check|unusual traffic|pardon our interruption|incapsula|enable javascript and cookies/i;

const robots = new Map();
async function mayRead(url) {
  const { origin, pathname, search } = new URL(url);
  if (!robots.has(origin)) robots.set(origin, fetchPage(`${origin}/robots.txt`));
  const { status, text } = await robots.get(origin);
  // Having no rules (404) counts as a yes; an error as a no, for now.
  if (status === null) return "the site didn't answer. Check the address; if it's right, try again in a week";
  if (status >= 500) return `its robots.txt gave an error (${status}), which counts as a no for now. Try again in a week`;
  return robotsAllow(status < 300 ? text : "", pathname + search) ? null : "its robots.txt asks visitors like us not to read this page";
}

/** A page as { status, url, title, html }, or { refused: why }: nothing here gets round a site that says no. */
async function readPage(url, { browser = false } = {}) {
  if (WORKDAY.test(new URL(url).hostname)) return { refused: "it's on Workday, which is never opened from here", workday: true };
  const no = onlyByHand(url) ? "the job site asks automated visitors not to read this firm's adverts" : await mayRead(url);
  if (no) return { refused: no };
  let page;
  if (!browser) {
    const { status, finalUrl, text, failure } = await fetchPage(url, { timeoutMs: 25_000 });
    if (failure) return { refused: failure === "timeout" ? "it took too long to answer" : "it didn't answer" };
    page = { status, url: finalUrl, html: text };
  } else page = await inBrowser(url);
  page.title = htmlToText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(page.html)?.[1] ?? "");
  const words = pageText(page.html);
  if ([401, 403, 429, 503].includes(page.status) || BOT_WALL.test(page.title) || (words.length < 1500 && BOT_WALL.test(words))) return { refused: `it turns automated visitors away (${page.status ?? page.title})` };
  // A page drawn by its own scripts has hardly a word in it until a browser opens it.
  if (!browser && page.status < 300 && words.length < 600) return readPage(url, { browser: true });
  return page;
}

// The browser already on Claude's machines; elsewhere, Playwright's own.
const CHROMIUM = process.env.CHROMIUM_PATH ?? ["/opt/pw-browsers/chromium"].find((path) => existsSync(path));

async function inBrowser(url) {
  const { chromium } = await import("playwright").catch(() => createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright"));
  const browser = await chromium.launch({ executablePath: CHROMIUM });
  try {
    const tab = await browser.newPage();
    const response = await tab.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await tab.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    return { status: response?.status() ?? null, url: tab.url(), html: await tab.content() };
  } finally {
    await browser.close();
  }
}

/** Everything a page says, menus and all, a line for each piece. */
export function pageText(html) {
  return htmlToText(String(html ?? "").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " "))
    .replace(/[\u2010\u2011]/g, "-")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

const PROGRAMME_WORDS = String.raw`insights?[\s-]*(?:day|week|scheme|program|event|evening|session|into)|first[\s-]?years?|spring|vacation|intern(?:ship)?s?\b|placement|open[\s-]?(?:day|evening)|work[\s-]?experience|taster|discover(?:y)?[\s-]+(?:day|week|program|event|series|law)`;
const WORTH_READING = new RegExp(
  String.raw`${PROGRAMME_WORDS}|\b(?:1st|second|2nd|penultimate|final|any)[\s-]*years?\b|undergraduate|eligib|deadline|rolling|\bclos(?:e|es|ed|ing)\b|\bopen(?:s|ing)?\b[^.]{0,60}\b(?:appl|20\d\d|for|to)|\bappl(?:y|ied|ications?)\b[^.]{0,80}\b(?:by|open|clos|before|until|from|if|who|20\d\d)|\b20(?:2[7-9]|30)\b`,
  "i",
);
// Links that name a programme come before those that may lead to one. Law firms call their articles "insights".
const A_PROGRAMME = new RegExp(PROGRAMME_WORDS, "i");
const A_WAY_IN = /early[\s-]?(?:legal[\s-]?)?(?:career|talent)|student|undergrad|graduate|trainee|appl(?:y|ication)|scheme|programme|vacanc|\bjobs?\b|\bcareers?\b/i;
const NOT_FOR_STUDENTS = /experienced|qualified|laterals?\b|alumni|business[\s-](?:services|professional|team|support)|\/(?:news|blog|insights?|podcasts?|events?-and-insights|people)\/|privacy|cookie/i;

/** The lines about who a programme's for and when, out of everything a page says. */
export function linesWorthReading(text, most = 60) {
  const lines = [...new Set(text.split("\n"))].filter((line) => line.length > 14 && WORTH_READING.test(line));
  return { lines: lines.slice(0, most).map((l) => (l.length > 420 ? `${l.slice(0, 420)}…` : l)), left: Math.max(0, lines.length - most) };
}

/** A page's links that could lead to a programme, the likeliest first: [{ text, url }], without repeats. */
export function linksWorthOpening(html, base, most = 40) {
  const programmes = new Map();
  const others = new Map();
  for (const [, attrs, inner] of String(html ?? "").matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /href\s*=\s*["']([^"'#][^"']*)["']/i.exec(attrs)?.[1];
    const text = htmlToText(inner).replace(/\s+/g, " ").slice(0, 90);
    if (!href || !URL.canParse(href.replace(/&amp;/g, "&"), base)) continue;
    const url = new URL(href.replace(/&amp;/g, "&"), base);
    if (!/^https?:$/.test(url.protocol) || /(?:linkedin|facebook|instagram|twitter|x|youtube|tiktok)\.com$/i.test(url.hostname)) continue;
    url.hash = "";
    const words = `${text} ${url.pathname}`;
    const into = A_PROGRAMME.test(words) ? programmes : boardOf(url.href) || (A_WAY_IN.test(words) && !NOT_FOR_STUDENTS.test(words)) ? others : null;
    if (into && !into.get(url.href)) into.set(url.href, text);
  }
  return [...new Map([...others, ...programmes].map(([url, text]) => [url, { text, url }])).values()]
    .sort((a, b) => Number(programmes.has(b.url)) - Number(programmes.has(a.url)))
    .slice(0, most);
}

// ------------------------------------------------------------ the firm's own words

const plainWords = (text) =>
  htmlToText(String(text ?? ""))
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\s\u00a0\u200b]+/g, " ")
    .trim()
    .toLowerCase();

/** Whether a page's text has a quote, however its spaces, quote marks and dashes are written. "..." stands for words left out. */
export function saysIt(text, quote) {
  const page = plainWords(text);
  const parts = plainWords(quote).split(/\s*(?:\.{3}|…)\s*/).filter(Boolean);
  let from = 0;
  return parts.length > 0 && parts.every((part) => {
    const at = page.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Whether some words give this day: "31st January", "January 31, 2027", "31/01/2027" or "2027-01-31". Not another year's: "31 January 2026" was last year's round. */
export function namesDay(text, iso) {
  const [year, month, day] = iso.split("-");
  const d = `0?${Number(day)}(?:st|nd|rd|th)?`;
  const name = `${MONTHS[Number(month) - 1]}[a-z]*`;
  const written = new RegExp(`\\b(?:${d}(?:\\s+of)?\\s+${name}|${name}\\s+${d})\\b(?:,?\\s+(20\\d\\d))?`, "gi");
  const figures = new RegExp(`\\b0?${Number(day)}[/.-]0?${Number(month)}[/.-](?:${year}|${year.slice(2)})\\b|\\b${iso}`);
  const words = plainWords(text);
  return figures.test(words) || [...words.matchAll(written)].some((m) => !m[1] || m[1] === year);
}

/** Each of a found programme's quotes, with the page it's on: [{ at, quote }]. */
export function quotesOf(p) {
  const at = p.page ?? p.url;
  return [p.years?.quote, ...(p.says ?? [])].filter(Boolean).map((q) => (typeof q === "string" ? { at, quote: q } : q));
}

const KINDS = ["Spring week", "Insight day", "Insight programme", "Event", "Work experience", ...WIDE_KINDS];

/** What's missing or doesn't add up in a found programme, without looking at its page: [] when it's right. */
export function problemsWith(p) {
  const wrong = [];
  const iso = (d) => typeof d === "string" && toIsoDate(d) === d;
  for (const field of ["id", "company", "title", "url", "details"]) if (!p[field]) wrong.push(`needs its ${field}`);
  if (!KINDS.includes(p.kind)) wrong.push(`"kind" has to be one of ${KINDS.join(", ")}`);
  if (!p.sectors?.length || p.sectors.some((s) => !SECTOR_IDS.includes(s))) wrong.push(`"sectors" has to be from ${SECTOR_IDS.join(", ")}`);
  for (const url of [p.url, ...quotesOf(p).map((q) => q.at)]) if (!/^https:\/\//.test(url ?? "")) wrong.push(`${url} isn't an https link`);
  if (/(?:higherin|targetjobs|gradcracker|brightnetwork|lawcareers|legalcheek|efinancialcareers|the-trackr|linkedin|indeed|prospects)\./i.test(p.url ?? "")) wrong.push("has to link to the firm's own page, not a job site's");
  if (!iso(p.verified?.on) || p.verified.by !== "firm") wrong.push('needs verified: { on: "YYYY-MM-DD", by: "firm" }');
  if (!iso(p.until)) wrong.push("needs a closing date, or until: the last day to list it");
  if (p.deadline && p.until > p.deadline) wrong.push("would be listed after it closes");
  if (p.years && (typeof p.years.first !== "boolean" || !p.years.quote || p.years.from !== "hand")) wrong.push('years has to be { first, quote, from: "hand" }, or left out');
  // Never a guessed date: the firm's own words for each have to be there.
  const said = (p.says ?? []).map((q) => q.quote ?? q).join("\n");
  for (const [what, day] of [["closing date", p.deadline], ["opening date", p.opening?.opens], ["event date", p.eventDate]]) {
    if (day && !iso(day)) wrong.push(`the ${what} isn't YYYY-MM-DD`);
    else if (day && !namesDay(said, day)) wrong.push(`the ${what}, ${day}, isn't in the firm's words ("says")`);
  }
  return wrong;
}

// ------------------------------------------------------------ the commands

const listingsNow = async () => (await fetchJson(`${SITE}/api/demo`)).listings;

const firmLine = (f) => `${f.name}: ${f.on ? `on the site with nothing for first years (${f.on.titles.slice(0, 2).join("; ")}${f.on.titles.length > 2 ? `; ${f.on.titles.length - 2} more` : ""})` : f.maybe ? `not on the site by that name (${f.maybe} is)` : "not on the site"}`;
const seenLine = (f) => `looked at ${f.on}: ${RESULTS[f.result]}. ${f.why}${f.url ? ` ${f.url}` : ""}`;

const COMMANDS = {
  async next([list]) {
    if (list && !SECTOR_IDS.includes(list)) throw new Error(`There's no list called ${list}: it's ${SECTOR_IDS.join(", ")}.`);
    const day = today();
    const { log } = readLog();
    const plan = planRun({ log, listings: await listingsNow(), day, list });
    const last = log.runs.at(-1);
    const looked = Object.values(log.firms);
    console.log(`So far: ${plural(looked.length, "firm")} looked at, ${looked.filter((f) => f.result === "added").length} added.`);
    console.log(last ? `Last run: ${last.on}, ${labelOf(last.list)} (${last.looked} looked at, ${last.added} added${last.pr ? `, pull request ${last.pr}` : ""}).` : "Last run: none recorded.");
    if (last && last.on < addDays(day, -5)) console.log(`That's over five days ago, so a run was missed: say so to Ahmad.`);
    try {
      const open = JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/pulls?state=open&per_page=100`], { encoding: "utf8" })).filter((p) => /^claude\/firm-search-\d/.test(p.head.ref));
      for (const p of open) console.log(`Still open: pull request ${p.number} on ${p.head.ref}. Add to that one instead of opening another.`);
    } catch {
      console.log("Couldn't ask GitHub for open pull requests: look yourself, and add to an open one from this search.");
    }
    if (plan.again.length) console.log(`\nDue another look (${plan.again.length}):\n${plan.again.map((f) => `- ${f.name}: ${seenLine(f)}`).join("\n")}`);
    console.log(`\nThis run: ${labelOf(plan.list)}. ${plural(plan.firms.length, "firm")} to look at${plan.left ? `, then ${plan.left} more another day` : ""}:\n${plan.firms.map((f) => `- ${firmLine(f)}`).join("\n")}`);
  },

  async have(names) {
    if (!names.length) names = readFileSync(0, "utf8").split("\n").map((n) => n.trim()).filter(Boolean);
    const { log } = readLog();
    const site = firmsOnSite(await listingsNow());
    for (const name of names) {
      const on = findFirm(name, site);
      const seen = log.firms[companyKey(name)];
      const says = !on
        ? "not on the site"
        : `${on.sure ? "on the site" : `perhaps on the site as ${on.firm.name}`}, ${on.firm.first.length ? `${on.firm.first.length} for first years (${on.firm.first.slice(0, 3).join("; ")})` : "nothing for first years"}, ${plural(on.firm.titles.length, "listing")} in all`;
      console.log(`- ${name}: ${says}. ${seen ? `It was ${seenLine(seen)}` : "Never looked at."}`);
    }
  },

  async page(args) {
    const url = args.find((a) => !a.startsWith("--"));
    const page = await readPage(url, { browser: args.includes("--browser") });
    if (page.refused) return console.log(`NOT READ: ${page.refused}. Don't try to get round it: put it down as "${page.workday ? "workday" : "refused"}".`);
    if (page.status >= 400) return console.log(`That page isn't there (${page.status}). Search for the one the firm has now.`);
    const text = pageText(page.html);
    console.log(`${page.status} ${page.url}\n"${page.title}"`);
    if (args.includes("--all")) return console.log(text);
    const { lines, left } = linesWorthReading(text);
    console.log(`\nWhat it says about who and when${left ? ` (${left} more lines: use --all)` : ""}:\n${lines.join("\n") || "nothing: try its links, or --all"}`);
    const dated = [...page.html.matchAll(/"(validThrough|datePosted)"\s*:\s*"([^"]+)"/g)].map(([, k, v]) => `${k} ${v}`);
    if (dated.length) console.log(`\nIn the details it gives search engines: ${[...new Set(dated)].join(", ")}`);
    const years = readYears(text, new Date(), "page");
    console.log(`\nThe tracker would read: first years ${years ? `${years.first ? "yes" : "no"} ("${years.quote}")` : "not stated"}; closing date ${deadlineFromText(text) ?? "not found"}. Check both yourself.`);
    const links = linksWorthOpening(page.html, page.url);
    const boards = [...new Set(links.map((l) => boardOf(l.url)).filter(Boolean).map((b) => `${b.ats}/${b.slug}`))];
    if (boards.length) console.log(`\nJob boards it links to: ${boards.join(", ")}`);
    console.log(`\nLinks worth opening:\n${links.map((l) => `- ${l.text || "(no words)"}: ${l.url}`).join("\n") || "none"}`);
  },

  async board([url, list]) {
    const { tryBoard } = await import("../src/sources/firm-boards.js");
    const b = await tryBoard(url, { sectors: list ? [list] : undefined });
    if (!b) return console.log("Not a job board the tracker can read. If the firm has a programme, it goes in src/found-programmes.js from the firm's own page.");
    if (b.known) console.log(`${b.id} is read already.`);
    if (!b.entries) return console.log("It's on Workday, which only Ahmad's computer reads. Use the firm's own page about the programme, if it has one.");
    console.log(`${plural(b.jobs, "job")} on it, of which the tracker would list ${b.entries.length}:`);
    for (const e of b.entries) console.log(`- ${e.title} (${e.kind}; ${e.details || "no place given"}; ${e.deadline ? `closes ${e.deadline}` : "no closing date"}; first years ${e.years ? (e.years.first ? "yes" : "no") : "not stated"}) ${e.url}`);
    if (!b.known) console.log(`\nTo have it read every day, add this to BOARDS in src/sources/firm-boards.js, with the firm's name:\n  { ${Object.entries(b.row).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")} },`);
  },

  async check(args) {
    const { FOUND_PROGRAMMES } = await import("../src/found-programmes.js");
    const day = today();
    const due = FOUND_PROGRAMMES.filter((p) => p.until >= day && (args.includes("--all") || p.verified?.on >= addDays(day, -3)));
    const pages = new Map();
    let missing = 0;
    for (const p of due) {
      console.log(`${p.company}, ${p.title}`);
      const wrong = problemsWith(p);
      missing += wrong.length;
      for (const w of wrong) console.log(`  WRONG: ${w}`);
      for (const { at, quote } of quotesOf(p)) {
        if (!pages.has(at)) pages.set(at, await readPage(at).catch((err) => ({ refused: err.message })));
        let page = pages.get(at);
        let there = !page.refused && saysIt(pageText(page.html), quote);
        if (!there && !page.refused) {
          // Folded away until a browser opens the page.
          page = await readPage(at, { browser: true }).catch(() => page);
          if (page.html) pages.set(at, page);
          there = !page.refused && saysIt(pageText(page.html), quote);
        }
        if (!there) missing++;
        console.log(`  ${there ? "ok" : page.refused ? `CAN'T READ (${page.refused})` : "NOT THERE"}: "${quote}" ${there ? "" : at}`);
      }
    }
    // The daily run's own check of each link: a right one can still be dropped, for words on its page about another scheme.
    const { checkLinks } = await import("../src/links.js");
    const { programmePages } = await import("../src/sources/firm-boards.js");
    const { dead, unsure, moved } = await checkLinks(programmePages().filter((e) => due.some((p) => p.id === e.id)));
    for (const { entry: e, reason } of dead) console.log(`WOULD BE DROPPED by the daily run: ${e.company}, ${e.title}: ${reason}`);
    for (const { entry: e, reason } of [...unsure, ...moved]) console.log(`Look again at ${e.company}, ${e.title}: ${reason}`);
    missing += dead.length;
    console.log(missing ? `\n${plural(missing, "thing")} to put right: correct it from the page, or take the programme out.` : `\nAll ${due.length} are as the firms' pages say.`);
    if (missing) process.exitCode = 1;
  },

  async save(args) {
    const day = today();
    const run = JSON.parse(readFileSync(args[0], "utf8"));
    const sign = args.includes("--sign") ? args[args.indexOf("--sign") + 1] : "";
    for (let tries = 1; ; tries++) {
      const { parent, log } = readLog();
      const next = addRun(log, run, day);
      const { looked, added } = next.runs.at(-1);
      try {
        pushLog(next, parent, `Firm search ${day}: ${labelOf(run.list)}, ${looked} looked at, ${added} added${sign ? `\n\n${sign.replace(/\\n/g, "\n")}` : ""}\n`);
        return console.log(`Saved on ${LOG.branch}: ${looked} looked at, ${added} added. ${Object.entries(next.queue).map(([id, names]) => `${labelOf(id)} ${names.length}`).join(", ")} waiting.`);
      } catch (err) {
        // Another run saved in between: read its record and try once more.
        if (tries > 1) throw err;
      }
    }
  },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...args] = process.argv.slice(2);
  if (!COMMANDS[name]) {
    console.error(`Say which: ${Object.keys(COMMANDS).join(", ")} (see the top of scripts/firm-search.mjs).`);
    process.exitCode = 1;
  } else {
    await COMMANDS[name](args).catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    });
  }
}
