import { lookup } from "node:dns/promises";
import { daysUntil } from "./dates.js";
import { fetchFinalUrl, fetchJsonStatus, fetchStatus, fetchText, mapWithConcurrency } from "./http.js";
import { companyKey, titleWords } from "./filters.js";

// Making every listing link somewhere useful. The Trackr only has an
// application link once a programme opens; before that, a listing links to
// the firm's careers page and says it isn't open yet, unless another site
// already has the programme's own page.

/** The Trackr's spring weeks page: only for a listing with no link at all. */
export const TRACKR_PAGE = "https://app.the-trackr.com/uk-finance/spring-weeks";

/** True for one of The Trackr's own pages (app.the-trackr.com...): never a listing's link. */
export function isTrackrLink(url) {
  try {
    return /(^|\.)the-trackr\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The URL without tracking parameters (utm_*, The Trackr's), or null if it isn't a web address. */
export function cleanUrl(url) {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const u = new URL(raw);
    // utm_* tags, and The Trackr's own (iis=Trackr, source=Trackr, gh_src=Trackr...).
    for (const [key, value] of [...u.searchParams]) {
      if (/^(utm_|_hs|hsa_|mc_[ce]id$|gclid$|fbclid$|_ga$)/i.test(key) || /trackr/i.test(value)) u.searchParams.delete(key);
    }
    // A Workday job's ".../apply" starts the application form, not the job's page.
    if (/\.myworkdayjobs\.com$/i.test(u.hostname)) u.pathname = u.pathname.replace(/\/(job|details)\/(.+)\/apply\/?$/, "/$1/$2");
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * "Opens 3 Nov" when the opening date is known and ahead, else "Not open
 * yet", with last year's opening date as a guide when there is one, or
 * "Register interest" for a register-your-interest listing.
 * `opening` is { opens, lastYear } (ISO dates or null).
 */
export function openingNote(opening, now = new Date()) {
  if (!opening) return null;
  if (opening.register) return "Register interest";
  if (opening.opens && daysUntil(opening.opens, now) > 0) return `Opens ${dayMonth(opening.opens)}`;
  // Its own opening date has come (BCG's, from the firm's page): it's open now.
  if (opening.opens && !opening.lastYear) return null;
  if (!opening.lastYear) return "Not open yet";
  // A year on from last year's opening is already past: it may be open, the listing just doesn't know.
  const yearOn = new Date(`${opening.lastYear.slice(0, 10)}T00:00:00Z`);
  yearOn.setUTCFullYear(yearOn.getUTCFullYear() + 1);
  if (daysUntil(yearOn.toISOString().slice(0, 10), now) < 0) return `Not open yet here (last year it opened ${dayMonth(opening.lastYear)}), so check the firm's site`;
  return `Not open yet (last year it opened ${dayMonth(opening.lastYear)})`;
}

function dayMonth(iso) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * When a programme not open yet should open (YYYY-MM-DD), or null: its own
 * opening date when one is ahead, else a year on from last year's.
 */
export function expectedOpening(opening, now = new Date()) {
  if (!opening || opening.register) return null;
  if (opening.opens && daysUntil(opening.opens, now) >= 0) return opening.opens.slice(0, 10);
  if (!opening.lastYear) return null;
  const yearOn = new Date(`${opening.lastYear.slice(0, 10)}T00:00:00Z`);
  yearOn.setUTCFullYear(yearOn.getUTCFullYear() + 1);
  return yearOn.toISOString().slice(0, 10);
}

/** True once a year has passed since last year's opening date: it's due, so worth looking for. */
export function isOverdue(opening, now = new Date()) {
  if (!opening?.lastYear || (opening.opens && daysUntil(opening.opens, now) > 0)) return false;
  const yearOn = new Date(`${opening.lastYear.slice(0, 10)}T00:00:00Z`);
  yearOn.setUTCFullYear(yearOn.getUTCFullYear() + 1);
  return daysUntil(yearOn.toISOString().slice(0, 10), now) <= 0;
}

/**
 * Every run, each listing that's past last year's opening date but still
 * "not open" is looked for on the page it links to (the firm's careers
 * page): a link there whose words include the programme's name and that
 * goes to a job's own page means it has opened. The listing then takes that
 * link. `pageOf(url)` is fetchText or a stand-in. Returns how many opened.
 */
export async function recheckOverdue(entries, { pageOf = fetchText, now = new Date() } = {}) {
  const due = entries.filter((e) => !e.duplicate && e.url && isOverdue(e.opening, now));
  let found = 0;
  await mapWithConcurrency(due, 6, async (e) => {
    let html;
    try {
      html = await pageOf(e.url);
    } catch {
      return; // the page is down today; tried again next run
    }
    const link = programmeLink(html, e);
    if (!link) return;
    e.url = link;
    e.opening = null;
    found++;
  });
  return found;
}

/** The first link on a page that names this programme and goes to a job's own page, or null. */
export function programmeLink(html, e) {
  const firm = new Set(companyKey(e.company).split(" "));
  const wanted = [...titleWords(e.title)].filter((w) => !firm.has(w) && w !== "programme");
  if (wanted.length === 0) return null;
  const years = new Set(e.title.match(/\b20\d\d\b/g) ?? []);
  for (const m of String(html ?? "").matchAll(/<a\b[^>]*\bhref="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");
    let href;
    try {
      href = new URL(m[1].replace(/&amp;/g, "&"), e.url).toString();
    } catch {
      continue;
    }
    const path = href.replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0];
    // A job's own page: an id (in the path or query, "JobDetail?jobId=24250") or a long slug.
    const jobPage = /\d{4,}|[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i.test(path) || /[?&][a-z]*id=\d{3,}/i.test(href);
    if (!jobPage || href.split("#")[0] === e.url.split("#")[0]) continue;
    const words = new Set([...titleWords(text), ...titleWords(decodeURIComponent(path).replace(/[-_/]+/g, " "))]);
    const linkYears = `${text} ${path}`.match(/\b20\d\d\b/g) ?? [];
    if (years.size && linkYears.length && !linkYears.some((y) => years.has(y))) continue;
    if (wanted.every((w) => words.has(w))) return href;
  }
  return null;
}

/** A link to a careers site's search results rather than one programme. */
export function isSearchPage(url) {
  return /[?&](keyword|keywords|q|query|search|searchText)=/i.test(url ?? "");
}

/**
 * The listings to announce as "Applications just opened": ones that weren't
 * open last run (`wasNotOpen`, keys) and are now, as the sites we read show
 * it (an application link appeared, or a firm's page now lists the job).
 * Not ones a hand check found open (`checkedOpen`, src/hand-checked.js): we
 * only learned they're open, they didn't open today, and a check made from
 * other sites can be wrong. `notOpen` are today's not-open keys, `previous`
 * last run's listings (a Map or Set by key).
 */
export function justOpened(entries, { wasNotOpen, notOpen, previous }) {
  return entries.filter((e) => !e.duplicate && !e.checkedOpen && wasNotOpen.has(e.key) && !notOpen.has(e.key) && previous?.has(e.key));
}

/**
 * After duplicates are marked (`e.duplicateOf`): a listing that isn't open
 * yet on The Trackr takes the programme's own page from another site, when
 * one has it (a firm's careers site first), as does one that only links to
 * search results, when the firm's own site has the programme's page. Then each not-yet-open listing
 * says so in its details. Returns the keys of listings still not open.
 */
export function settleLinks(entries, now = new Date()) {
  for (const e of entries) {
    const s = e.duplicateOf;
    if (!s || !e.url || e.url === TRACKR_PAGE) continue;
    // A link to search results is improved on by the firm's own page for it.
    if (!s.opening && !(isSearchPage(s.url) && e.direct && !isSearchPage(e.url))) continue;
    if (!s.takenFrom || (e.direct && !s.takenFrom.direct)) {
      s.url = e.url;
      s.takenFrom = e;
    }
  }
  const notOpen = new Set();
  for (const e of entries) {
    if (e.duplicate) continue;
    if (e.takenFrom) e.opening = null;
    if (e.opening) notOpen.add(e.key);
    const note = openingNote(e.opening, now);
    if (note) e.details = [note, e.details].filter(Boolean).join(" · ");
    delete e.takenFrom;
  }
  return notOpen;
}

// Jobs taken down before their closing date (filled, or closed early) and
// jobs with no closing date at all are never dropped by date, and a dead
// link would only be swapped for the firm's careers page. Where the job
// board can say for certain that a posting has gone, the listing goes.

/**
 * How to ask a job board whether the posting at `url` is still up: its
 * public API (`api`, read with `gone(body)`, a 404 meaning gone), or for
 * Greenhouse's EU boards, which have no public API, whether the page sends
 * you to the board's error page (`page`). `gone(body, status)` can also
 * read an error answer: Workday answers 403 with error code S22 for a job
 * it has taken down. Null for anything else: there, a page that loads
 * (Workday's own job pages always do, and draw "page not found" with
 * script) says nothing about whether the job is still open.
 */
export function postingCheck(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname;
  const path = u.pathname;
  let m;
  if (/^(job-boards|boards)\.greenhouse\.io$/.test(host) && (m = /^\/([^/]+)\/jobs\/(\d+)/.exec(path))) {
    return { api: `https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`, gone: () => false };
  }
  if (/^(job-boards|boards)\.eu\.greenhouse\.io$/.test(host) && /^\/[^/]+\/jobs\/\d+/.test(path)) {
    return { page: url, gone: (finalUrl) => /[?&]error=true\b/.test(finalUrl ?? "") };
  }
  if (/^jobs\.(eu\.)?lever\.co$/.test(host) && (m = /^\/([^/]+)\/([0-9a-f-]{36})/.exec(path))) {
    const api = host === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
    return { api: `https://${api}/v0/postings/${m[1]}/${m[2]}`, gone: () => false };
  }
  if (host === "jobs.ashbyhq.com" && (m = /^\/([^/]+)\/([0-9a-f-]{36})/.exec(path))) {
    const id = m[2];
    return { api: `https://api.ashbyhq.com/posting-api/job-board/${m[1]}`, gone: (b) => Array.isArray(b?.jobs) && !b.jobs.some((j) => j.id === id) };
  }
  if (host === "jobs.smartrecruiters.com" && (m = /^\/([^/]+)\/(\d+)/.exec(path))) {
    return { api: `https://api.smartrecruiters.com/v1/companies/${m[1]}/postings/${m[2]}`, gone: (b) => b?.active === false };
  }
  if (host === "apply.workable.com" && (m = /^\/([^/]+)\/j\/([A-Z0-9]+)/i.exec(path))) {
    return { api: `https://apply.workable.com/api/v2/accounts/${m[1]}/jobs/${m[2]}`, gone: (b) => typeof b?.state === "string" && b.state !== "published" };
  }
  if (/^[^.]+\.wd\d+\.myworkdayjobs\.com$/.test(host) && (m = /^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/(job\/.+)$/.exec(path))) {
    const tenant = host.split(".")[0];
    return {
      api: `https://${host}/wday/cxs/${tenant}/${m[1]}/${m[2]}`,
      workday: true,
      gone: (b, status) => (status === 403 && b?.errorCode === "S22") || (status === 200 && !b?.jobPostingInfo),
    };
  }
  if (/\.oraclecloud\.com$/.test(host) && (m = /\/sites\/([^/]+)\/(?:job|requisitions\/preview)\/(\d+)/.exec(path))) {
    const finder = `ById;Id=%22${m[2]}%22,siteNumber=${m[1]}`;
    return {
      api: `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`,
      gone: (b) => Array.isArray(b?.items) && !b.items.some((i) => i.Title),
    };
  }
  return null;
}

/**
 * Drops listings whose posting has gone: the job board's own API says so
 * (see postingCheck), or it's a programme page kept by hand (`handKept`)
 * that is no longer there (404/410), such as a firm taking its insight
 * programme's page down when it closes. Only a definite answer counts: a
 * site that's down, slow or turning us away today leaves the listing be.
 * Any other listing of the same page goes too. Returns what was
 * dropped. `ask(url)` is { status, body } from the API (fetchJsonStatus); `finalUrlOf` and
 * `statusOf` are fetchFinalUrl and fetchStatus (src/http.js), or stand-ins.
 */
export async function dropGonePostings(
  results,
  { ask = fetchJsonStatus, finalUrlOf = fetchFinalUrl, statusOf = fetchStatus, concurrency = 6, workdayGapMs = 600, workdayGiveUpAfter = 3 } = {},
) {
  const asked = new Map();
  const once = (key, fn) => {
    if (!asked.has(key)) asked.set(key, fn());
    return asked.get(key);
  };
  const isGone = async (e) => {
    if (e.handKept) {
      const status = await once(`status ${e.url}`, () => statusOf(e.url));
      return status === 404 || status === 410;
    }
    const check = postingCheck(e.url);
    if (!check) return false;
    if (check.page) return check.gone(await once(`page ${check.page}`, () => finalUrlOf(check.page)));
    const { status, body } = await once(`api ${check.api}`, () => (check.workday ? askWorkday(check.api) : ask(check.api)));
    if (status === 404 || status === 410) return true;
    return check.gone(body, status) && (status === 200 || check.workday === true);
  };
  // Workday turns away anyone who asks too often (see WORKDAY in
  // src/sources/firm-boards.js): one question at a time with a pause
  // between, and none left for today once it has said no three times running.
  let workdayTurn = Promise.resolve();
  let refusals = 0;
  const askWorkday = (api) => {
    const turn = workdayTurn.then(async () => {
      if (refusals >= workdayGiveUpAfter) return { status: null, body: null };
      await sleep(workdayGapMs);
      const answer = await ask(api);
      refusals = answer.status === 429 ? refusals + 1 : 0;
      return answer;
    });
    workdayTurn = turn.catch(() => {});
    return turn;
  };
  const entries = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => e.url)));
  const flags = await mapWithConcurrency(entries, concurrency, (e) => isGone(e).catch(() => false));
  const gone = entries.filter((_, i) => flags[i]);
  if (gone.length === 0) return [];
  const goneUrls = new Set(gone.map((e) => e.url));
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => !goneUrls.has(e.url));
  }
  return gone;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Checks every listing's link and swaps a dead one (404/410, or the site
 * doesn't answer: a closed job, or an event page taken down on the day)
 * for its first working backup: `e.fallbacks`, then the pages above it on
 * the same site (".../careers/students/x" -> ".../careers/students/" -> ...).
 * Bot walls (403 and the like) and slow sites count as working, since people
 * get through. `statusOf(url)` is fetchStatus (src/http.js) or a stand-in.
 * A listing still left on a site that no longer exists (its address has no
 * DNS record, like a firm's old domain after a rename) is passed to
 * `onDead`, for the owner to fix by hand; `hostExists(host)` asks DNS.
 * Returns how many links were swapped.
 */
export async function repairLinks(entries, { statusOf = fetchStatus, hostExists = dnsHasHost, onDead = () => {}, concurrency = 8 } = {}) {
  const checked = new Map();
  const works = (url) => {
    if (!checked.has(url)) checked.set(url, statusOf(url).then((s) => s !== null && s !== 404 && s !== 410));
    return checked.get(url);
  };

  const toCheck = entries.filter((e) => !e.duplicate && e.url);
  let swapped = 0;
  let next = 0;
  const worker = async () => {
    while (next < toCheck.length) {
      const e = toCheck[next++];
      if (await works(e.url)) continue;
      for (const candidate of [...(e.fallbacks ?? []), ...parentPages(e.url)].filter((u) => u !== e.url)) {
        if (await works(candidate)) {
          e.url = candidate;
          swapped++;
          break;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  for (const e of entries) delete e.fallbacks;
  // Still not answering: is the site gone altogether?
  const hosts = new Map();
  for (const e of toCheck) {
    if (await works(e.url)) continue;
    let host;
    try {
      host = new URL(e.url).hostname;
    } catch {
      continue;
    }
    if (!hosts.has(host)) hosts.set(host, hostExists(host).catch(() => true));
    if (!(await hosts.get(host))) onDead(e);
  }
  return swapped;
}

/** Whether DNS knows `host` (false only for "no such name"; any other trouble counts as yes). */
async function dnsHasHost(host) {
  try {
    await lookup(host);
    return true;
  } catch (err) {
    return !(err?.code === "ENOTFOUND" || err?.code === "ENODATA");
  }
}

// Ad click-trackers and link shorteners: the pages above one of their links
// are theirs, not the firm's ("https://ad.doubleclick.net/ddm/clk/" goes nowhere).
const REDIRECTORS = /(^|\.)(doubleclick\.net|bit\.ly|grnh\.se|lnkd\.in|t\.co|tinyurl\.com|ow\.ly)$/i;

/** The pages above a URL, nearest first, ending with the home page. */
function parentPages(url) {
  if (!cleanUrl(url)) return [];
  const { origin, pathname, hostname } = new URL(url);
  if (REDIRECTORS.test(hostname)) return [];
  const parts = pathname.split("/").filter(Boolean);
  const pages = [];
  for (let n = parts.length - 1; n >= 0; n--) pages.push(`${origin}/${parts.slice(0, n).map((p) => `${p}/`).join("")}`);
  return pages.slice(0, 4).concat(pages.length > 4 ? [`${origin}/`] : []);
}

/** The email's line about listings whose site no longer exists (none if there are none). */
export function deadSiteWarning(dead) {
  const live = dead.filter((e) => !e.duplicate);
  if (!live.length) return [];
  const shown = live.slice(0, 5).map((e) => `${e.company}: ${e.title} (${new URL(e.url).hostname})`);
  const more = live.length > 5 ? `; and ${live.length - 5} more` : "";
  return [`Check: ${live.length} listing${live.length === 1 ? " links" : "s link"} to a site that no longer exists (${shown.join("; ")}${more}). Find the firm's careers page now and add it in src/hand-checked.js.`];
}
