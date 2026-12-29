import { lookup } from "node:dns/promises";
import { daysUntil } from "./dates.js";
import { fetchFinalUrl, fetchJsonStatus, fetchPage, fetchStatus, fetchText, mapWithConcurrency } from "./http.js";
import { isSmartRecruitersJob, jobGone, onlyByHand, smartRecruitersPage } from "./smartrecruiters.js";
import { companyKey, jobPosting, titleWords } from "./filters.js";

// A firm's general careers page ("/careers/students-and-graduates/"), not a
// job's own advert: no job board posting, no job number or id in the path,
// and a path that's about careers. When one goes dead the firm has usually
// moved its pages, not closed the programme.
const CAREERS_WORDS = /careers?|students?|graduates?|early[-_]?careers?|internships?|placements?|join[-_]?us|programmes?|programs?|opportunities|emerging[-_]?talent|university/i;
export function isCareersPage(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (jobPosting(url) || u.search) return false;
  const segments = u.pathname.split("/").filter(Boolean);
  if (!segments.length || segments.some((s) => /\d{5,}|[0-9a-f]{8}-[0-9a-f]{4}|^(?:job|jobs|vacancies|postings?|position|advert)$/i.test(s))) return false;
  return segments.some((s) => CAREERS_WORDS.test(s));
}

/** The pages above a careers page on the same site, nearest first, never the home page: /a/b/c → /a/b/, /a/. */
function pagesAbove(url, levels = 3) {
  const u = new URL(url);
  const segments = u.pathname.split("/").filter(Boolean);
  const slash = u.pathname.endsWith("/") ? "/" : "";
  const out = [];
  for (let k = segments.length - 1; k >= 1 && out.length < levels; k--) out.push(`${u.origin}/${segments.slice(0, k).join("/")}${slash}`);
  return out;
}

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
  let raw = typeof url === "string" ? url.trim() : "";
  if (!/^https?:\/\//i.test(raw)) return null;
  // A link pasted onto the end of another ("https://www.bgf.co.uk/careers/https:/www.bgf.co.uk/careers/"):
  // the pasted one is the real one.
  // Only the same site's address, in the path: other links carry a whole
  // address on purpose (?next=https://..., web.archive.org/web/.../https://...).
  const pasted = /^https?:\/\/([^/?#]+)\/[^?#]*?(https?):\/+\1(?=[/?#]|$)/i.exec(raw);
  if (pasted) raw = `${pasted[2]}://${raw.slice(pasted[0].length - pasted[1].length)}`;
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
  await mapWithConcurrency(due, 14, async (e) => {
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
  // href="...", href='...' or href=... (unquoted).
  for (const m of String(html ?? "").matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? "").trim();
    if (!raw || raw.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(raw)) continue;
    const text = m[4].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");
    let href;
    try {
      href = new URL(raw.replace(/&amp;/g, "&"), e.url).toString();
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
  const u = url ?? "";
  // A search box's words, a page number of results, or a list of filters (program[]=73, %5B%5D encoded).
  return /[?&](keyword|keywords|q|query|search|searchText|paged)=/i.test(u) || /[?&][^=&]*(?:\[\]|%5B%5D)/i.test(decodeOnce(u));
}

function decodeOnce(u) {
  try {
    return decodeURIComponent(u);
  } catch {
    return u;
  }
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
    // A copy that isn't open itself ("Register your interest" on Higherin, or not open there either) doesn't open it.
    if (s.opening && e.opening) continue;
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
 * you to the board's error page (`page`), or for SmartRecruiters what the
 * page says (`text`). `gone(body, status)` can also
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
  // Its API asks to be left alone; the job's own page says when it has expired.
  if (isSmartRecruitersJob(url)) return { text: url, gone: jobGone };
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
 * `statusOf` are fetchFinalUrl and fetchStatus (src/http.js), and `pageOf`
 * smartRecruitersPage (src/smartrecruiters.js), or stand-ins.
 */
export async function dropGonePostings(
  results,
  { ask = fetchJsonStatus, finalUrlOf = fetchFinalUrl, statusOf = fetchStatus, pageOf = smartRecruitersPage, concurrency = 6, workdayGapMs = 600, workdayGiveUpAfter = 3, onWarning = () => {} } = {},
) {
  const asked = new Map();
  const once = (key, fn) => {
    if (!asked.has(key)) asked.set(key, fn());
    return asked.get(key);
  };
  const isGone = async (e) => {
    if (e.handKept) {
      if (onlyByHand(e.url)) return false;
      const status = await once(`status ${e.url}`, () => statusOf(e.url));
      return status === 404 || status === 410;
    }
    const check = postingCheck(e.url);
    if (!check) return false;
    if (check.text) return check.gone(await once(`text ${check.text}`, () => pageOf(check.text)));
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
  let notAsked = 0;
  const askWorkday = (api) => {
    const turn = workdayTurn.then(async () => {
      if (refusals >= workdayGiveUpAfter) {
        notAsked++;
        return { status: null, body: null };
      }
      await sleep(workdayGapMs);
      const answer = await ask(api);
      refusals = answer.status === 429 ? refusals + 1 : 0;
      return answer;
    });
    workdayTurn = turn.catch(() => {});
    return turn;
  };
  const entries = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => e.url)));
  let failed = 0;
  const flags = await mapWithConcurrency(entries, concurrency, (e) =>
    isGone(e).catch(() => {
      failed++;
      return false;
    }),
  );
  // Not knowing keeps a listing, but the owner hears how many weren't asked about.
  if (notAsked > 0) onWarning(`Workday turned us away ${workdayGiveUpAfter} times running, so ${notAsked} Workday posting${notAsked === 1 ? " wasn't" : "s weren't"} checked for being taken down today.`);
  if (failed > 0) console.warn(`Warning: ${failed} job board check${failed === 1 ? "" : "s"} failed, so ${failed === 1 ? "that listing was" : "those listings were"} kept.`);
  const goneUrls = new Set(entries.filter((_, i) => flags[i]).map((e) => e.url));
  if (goneUrls.size === 0) return [];
  // Every listing of a page that has gone, copies included.
  const gone = entries.filter((e) => goneUrls.has(e.url));
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => !goneUrls.has(e.url));
  }
  return gone;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetchPage, except that SmartRecruiters' pages are read in turn, and once a run. */
const pageAt = (url) => (isSmartRecruitersJob(url) ? smartRecruitersPage(url) : fetchPage(url));

/**
 * Checks every listing's link on the page it finally lands on, and says which
 * are dead, so the run can leave those listings out (and the website retire
 * them) instead of pointing people at a closed job. A link is dead when:
 *  - the page is gone (404 or 410);
 *  - it redirects from a page of its own to the site's home page or a
 *    sign-in page (how many careers sites retire a closed job);
 *  - the page itself says the job has closed (`closedReason`), for open
 *    listings only (see `scanText`);
 *  - its site no longer exists (no DNS record).
 * A dead link is replaced by the listing's own backup (`e.fallbacks`, such as
 * the TargetJobs page behind a firm's application link) when that passes the
 * same check. A job's advert is never swapped for the pages above it; but a
 * firm's general careers page that's gone (404, 410 or sent to the home page)
 * has usually moved, so the nearest page above it that's still up stands in,
 * and the listing is reported as `moved` for the owner to check.
 * Bot walls (403, 429), slow sites and server errors (5xx, tried twice) are
 * "unknown", not dead: people get through, or the site is down for a day.
 *
 * `pageOf(url)` is fetchPage (src/http.js) or a stand-in; `hostExists(host)`
 * asks DNS. Returns { dead: [{ entry, reason }], unsure: [{ entry, reason }],
 * moved: [{ entry, from, reason }], swapped }: `unsure` are pages that say the job has closed but also invite
 * applications, kept for the owner to check by hand.
 */
export async function checkLinks(entries, { pageOf = pageAt, hostExists = dnsHasHost, concurrency = 20, retryDelayMs = 2000 } = {}) {
  const verdicts = new Map();
  const hosts = new Map();
  const siteExists = (url) => {
    let host;
    try {
      host = new URL(url).hostname;
    } catch {
      return Promise.resolve(false);
    }
    if (!hosts.has(host)) hosts.set(host, hostExists(host).catch(() => true));
    return hosts.get(host);
  };
  const load = async (url) => {
    let page = await pageOf(url);
    // One more try for a site that didn't answer or had a server error (not a page we don't open).
    if (!page.skipped && (page.failure || page.status === null || page.status >= 500)) {
      await sleep(retryDelayMs);
      page = await pageOf(url);
    }
    return page;
  };
  // { state: "ok" | "dead" | "unknown" | "unsure", reason }
  const judge = (url, scan) => {
    const key = `${scan ? "scan" : "status"} ${url}`;
    if (!verdicts.has(key)) {
      verdicts.set(
        key,
        (async () => {
          if (!cleanUrl(url)) return { state: "dead", reason: "not a web address" };
          const page = await load(url);
          if (page.status === 404 || page.status === 410) return { state: "dead", reason: `page not found (${page.status})` };
          if (page.status === null) {
            if (page.failure === "network" && !(await siteExists(url))) return { state: "dead", reason: "the site no longer exists" };
            return { state: "unknown", reason: page.failure ?? "no answer" };
          }
          if (page.status >= 300) return { state: "unknown", reason: `answered ${page.status}` };
          // A bot check stood in for the page: it says nothing about the job.
          if (botCheck(page.finalUrl)) return { state: "unknown", reason: `a bot check (${hostOf(page.finalUrl)})` };
          const landing = genericLanding(url, page.finalUrl);
          if (landing) return { state: "dead", reason: `redirects to the site's ${landing} (${page.finalUrl})` };
          const landed = page.finalUrl ?? null;
          if (!scan) return { state: "ok", finalUrl: landed };
          const closed = closedReason(page.text);
          if (!closed) return { state: "ok", finalUrl: landed };
          return { state: closed.alsoOpen ? "unsure" : "dead", reason: closed.alsoOpen ? closed.quote : `the page says "${closed.quote}"`, named: closed.named, here: closed.here, finalUrl: landed };
        })().catch((err) => ({ state: "unknown", reason: err?.message ?? String(err) })),
      );
    }
    return verdicts.get(key);
  };

  const dead = [];
  const unsure = [];
  const moved = [];
  let swapped = 0;
  let untracked = 0;
  const toCheck = entries.filter((e) => e.url);
  await mapWithConcurrency(toCheck, concurrency, async (e) => {
    const scan = scanText(e);
    let verdict = await judge(e.url, scan);
    // The page says a programme it names has closed: only if that's this one.
    if (verdict.named) {
      const own = verdict.named.find((n) => namesProgramme(n.name, e));
      verdict = own ? { ...verdict, reason: verdict.state === "dead" ? `the page says "${own.quote}"` : own.quote } : { state: "ok", finalUrl: verdict.finalUrl };
    }
    // Closed to UK applicants, on a page about more than this one programme, or about another year's: a person looks.
    if (verdict.here && (isCareersPage(e.url) || !aboutThisYear(verdict.reason, e.title))) verdict = { ...verdict, state: "unsure" };
    // An ad link (EY's on TargetJobs go through doubleclick.net): the firm's page it lands on, without the ad tags.
    if (verdict.state !== "dead" && verdict.finalUrl && AD_TRACKER.test(hostOf(e.url) ?? "")) {
      const real = withoutAdTags(verdict.finalUrl);
      if (real && !AD_TRACKER.test(hostOf(real) ?? "")) {
        e.url = real;
        untracked++;
      }
    }
    if (verdict.state === "unsure") unsure.push({ entry: e, reason: verdict.reason });
    if (verdict.state !== "dead") return;
    for (const backup of (e.fallbacks ?? []).filter((u) => u !== e.url)) {
      if ((await judge(backup, scan)).state === "ok") {
        e.url = backup;
        swapped++;
        return;
      }
    }
    // A general careers page that's gone, not one saying the programme has closed: moved, most likely.
    if (isCareersPage(e.url) && !/^the page says/.test(verdict.reason)) {
      // Only a page that's still about careers ("/careers/", not "/about/") stands in.
      for (const above of pagesAbove(e.url).filter(isCareersPage)) {
        if ((await judge(above, false)).state === "ok") {
          moved.push({ entry: e, from: e.url, reason: verdict.reason });
          e.url = above;
          return;
        }
      }
    }
    dead.push({ entry: e, reason: verdict.reason });
  });
  for (const e of entries) delete e.fallbacks;
  return { dead, unsure, moved, swapped, untracked };
}

/** Whether what a page says names no year, or one the listing's title has too ("UK applications for 2026 are closed" isn't the 2027 one). */
const aboutThisYear = (said, title) => (String(said).match(/\b20\d\d\b/g) ?? []).every((y) => String(title).includes(y));

/**
 * Whether a listing's page is read for "applications have closed": only an
 * open listing's. One not open yet links to the firm's general careers page,
 * which often says last year's round has closed; one a person checked by
 * hand and found open (`checkedOpen`) was seen in a browser; a link to search
 * results is a list of many jobs.
 */
function scanText(e) {
  return !e.opening && !e.checkedOpen && !isSearchPage(e.url);
}

// Link shorteners: where they lead is the link the listing meant, so a short
// link that leads to a firm's home page was a home page link all along.
const SHORTENER = /^(?:bit\.ly|bitly\.com|tinyurl\.com|ow\.ly|buff\.ly|t\.co|lnkd\.in|rebrand\.ly|shorturl\.at|tiny\.cc|is\.gd|goo\.gl|cutt\.ly|rb\.gy)$/i;
// Bot checks a site can send a visitor to instead of the page (Radware's
// ShieldSquare, Cloudflare's challenge, PerimeterX, DataDome, captchas).
const BOT_CHECK = /(?:^|\.)(?:perfdrive\.com|captcha-delivery\.com|px-cdn\.net|perimeterx\.net|hcaptcha\.com)$|^validate\.|^challenges\.cloudflare\.com$/i;

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function botCheck(url) {
  return Boolean(url) && BOT_CHECK.test(hostOf(url));
}

// Sign-in pages a closed job's link can be sent to.
const LOGIN_HOST = /^(login\.microsoftonline\.com|accounts\.google\.com|login\.[^.]+\..+|[^.]+\.okta\.com|sso\.[^.]+\..+|auth\.[^.]+\..+)$/i;
const LOGIN_PATH = /\/(?:login|log-in|signin|sign-in|sign_in|logon|sso|saml2?|oauth2?|auth|authenticate|session\/new|account\/login|users\/sign_in)(?:[/.?]|$)/i;
// A home page: "/", "/en", "/en-gb/", "/home", "/index.html".
const HOME_PATH = /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?(?:home\/?|index\.html?)?$/i;

// Ad servers a listing's link can go through before reaching the firm's page.
const AD_TRACKER = /(^|\.)(?:doubleclick\.net|googleadservices\.com|clickserve\.dartsearch\.net|atdmt\.com|adform\.net|flashtalking\.com)$/i;
const AD_TAG = /^(?:utm_.*|gclid|dclid|fbclid|msclkid|gad_.*|gbraid|wbraid|wt_mc_id|aa_tsrc|_ga|mc_[ce]id)$/i;

/** A page's address without ad and campaign tags (and The Trackr's own), or null. */
export function withoutAdTags(url) {
  const clean = cleanUrl(url);
  if (!clean) return null;
  const u = new URL(clean);
  for (const key of [...u.searchParams.keys()]) if (AD_TAG.test(key)) u.searchParams.delete(key);
  return u.toString();
}

/**
 * "home page" or "sign-in page" when `url`, a page of its own, was sent to
 * one of those (`finalUrl`): the job behind it has gone. Null otherwise,
 * including a link that was a home or sign-in page to begin with.
 */
export function genericLanding(url, finalUrl) {
  let from, to;
  try {
    from = new URL(url);
    to = new URL(finalUrl ?? url);
  } catch {
    return null;
  }
  if (from.href === to.href) return null;
  if (SHORTENER.test(from.hostname)) return null;
  const isLogin = (u) => LOGIN_HOST.test(u.hostname) || LOGIN_PATH.test(u.pathname);
  if (isLogin(to) && !isLogin(from)) return "sign-in page";
  if (HOME_PATH.test(to.pathname) && !HOME_PATH.test(from.pathname) && !searchQuery(to)) return "home page";
  return null;
}

// Ad and campaign tags, which don't make a home page anything else.
const TRACKING_PARAM = /^(?:utm_.*|gclid|dclid|fbclid|msclkid|gad_.*|wt_mc_id|aa_tsrc|_ga|mc_[ce]id|ref|src|source|cid|paged)$/i;

/**
 * A home page with a real query ("/?jobs=...&program[]=41"): a job search on
 * the firm's site, which an ad link can land on, not a dead end.
 */
function searchQuery(u) {
  return [...u.searchParams.keys()].some((k) => !TRACKING_PARAM.test(k));
}

// What a closed job's page says. Never "expired" on its own: pages also say
// "your session has expired" or "this cookie expires".
const CLOSED = [
  /applications? (?:for (?:this|the) (?:role|position|job|vacancy|programme|program|opportunity|internship|placement) )?(?:have|has|are|is) (?:now )?closed/,
  /(?:no longer|not currently) accepting applications/,
  /(?:this|the) (?:job|role|position|vacancy|posting|advert|advertisement|opportunity|listing|requisition) (?:has |is )?(?:now )?(?:expired|closed|been filled|been removed|no longer (?:available|open|active|accepting))/,
  /(?:job|vacancy|posting|advert|listing) (?:has )?expired/,
  /(?:position|role|vacancy) (?:has been |is )?(?:now )?filled/,
  /(?:job|vacancy|position|role|posting) (?:you are looking for )?is no longer (?:available|open|active)/,
  /applications? (?:are )?no longer being accepted/,
  // Seen 22 Dec 2026: Morgan Stanley's, GSA's, Scotiabank's and Arbuthnot Latham's pages.
  /(?:this|the) (?:programme|program|competition|scheme|internship|placement) (?:has now closed|is now closed|is no longer (?:available|open|active|accepting))/,
  /not accepting (?:any )?(?:further|more|new) (?:applicants|applications)\b(?! from\b)/,
  /(?:could not|couldn't|cannot|can't) find the (?:job|vacancy|role|position) you(?: are|'re) looking for/,
];
// "Applications for 2027 GIC Internship Programme are now closed": closes the
// listing only when it's the programme named (`namesProgramme`), as a page can
// say it of last year's round or of another programme.
const CLOSED_NAMED = /applications? for (?!(?:this|the) (?:role|position|job|vacancy|programme|program|opportunity|internship|placement) )([^.!?;:]{3,80}?) (?:have|has|are|is) (?:now )?closed/g;
// Closed to students here, and still open to others: "Applications for UK and Republic of Ireland
// university applicants are now closed. Only EU university applicants are eligible" (Optiver, 24 Dec 2026).
const HERE = "(?:uk|u\\.k\\.|united kingdom|british|great britain)\\b";
const PEOPLE = "(?:applicants?|students?|candidates?|undergraduates?|graduates?|universit(?:y|ies)|residents?)\\b";
const CLOSED_HERE = [
  new RegExp(`applications? (?:for|from|to) (?:all |our )?${HERE}[^.!?;:]{0,60}?\\b${PEOPLE}[^.!?;:]{0,30}? (?:have|has|are|is) (?:now )?closed`),
  new RegExp(`(?:closed|no longer (?:open|available)) (?:to|for) (?:all |our )?${HERE}[^.!?;:]{0,60}?\\b${PEOPLE}`),
  new RegExp(`(?<!outside |outside the |non-|non )${HERE} applications? (?:have|has|are|is) (?:now )?closed`),
];
// "Once the position is filled, we will close the advert": what will happen
// later, not that it has (Cambridge Consultants' pages, 23 Dec 2026).
const NOT_YET = /\b(?:once|when|until|till|if|after|before|unless|as soon as) (?:(?:the|this|that|your|our|a|an|any|all) )?$/;
/** Every match of `pattern` in `text` that says so now. */
const saidNow = (text, pattern) => [...text.matchAll(new RegExp(pattern.source, "g"))].filter((m) => !NOT_YET.test(text.slice(0, m.index)));
// What an open one says: a page with both is left for a person to check.
const OPEN = /\bapply now\b|\bapply (?:for|to) this (?:job|role|position|programme)\b|applications? (?:for [^.!?;:]{3,80}? )?(?:are|is) (?:now )?open\b|\bstart (?:your|an) application\b/;

/**
 * { quote, alsoOpen } when a page's text says its job has closed (`quote` is
 * the words it used), else null. Scripts, styles and tags are left out first,
 * so code and hidden data don't count. When it's a named programme that has
 * closed, `named` lists them ([{ quote, name }]) for the caller to compare.
 * `here` when it's closed to UK applicants only.
 */
export function closedReason(html) {
  const text = visibleText(html);
  const alsoOpen = OPEN.test(text);
  for (const pattern of CLOSED_HERE) {
    const [m] = saidNow(text, pattern);
    // Its invitation to apply is to everyone else, so it isn't a page that says both.
    if (m) return { quote: m[0], alsoOpen: false, here: true };
  }
  for (const pattern of CLOSED) {
    const [m] = saidNow(text, pattern);
    if (m) return { quote: m[0], alsoOpen };
  }
  const named = saidNow(text, CLOSED_NAMED).map((m) => ({ quote: m[0], name: m[1] }));
  return named.length ? { quote: named[0].quote, alsoOpen, named } : null;
}

/**
 * Whether `name`, as a page writes it ("our 2027 GIC Internship Programme"),
 * is this listing: every word of it is in the listing's title or firm, and any
 * year it names is in the title ("2026 Summer Internship" isn't the 2027 one).
 */
export function namesProgramme(name, { title, company }) {
  const yearsIn = (s) => s.match(/\b20\d\d\b/g) ?? [];
  const own = titleWords(`${title} ${company}`);
  const said = [...titleWords(name)].filter((w) => !/^(?:our|all|this|programme)$/.test(w));
  const years = yearsIn(title);
  return said.length > 0 && said.every((w) => own.has(w)) && yearsIn(name).every((y) => years.includes(y));
}

/** A page's visible words, in lower case on one line. */
function visibleText(html) {
  return String(html ?? "")
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&rsquo;|&#8217;|&apos;|’/gi, "'")
    .replace(/\s+/g, " ")
    .toLowerCase();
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

/**
 * The email's lines about listings left out for a dead link that the owner
 * can fix: a programme page kept by hand, or a "not open yet" listing (a
 * firm's careers page that moved), and pages that say both closed and open.
 * `dead` and `unsure` are checkLinks's.
 */
export function deadLinkWarnings(dead, unsure = [], moved = []) {
  const examples = (list) => list.slice(0, 5).map(({ entry: e, reason }) => `${e.company}: ${e.title} (${reason})`).join("; ") + (list.length > 5 ? `; and ${list.length - 5} more` : "");
  const fixable = dead.filter(({ entry: e }) => !e.duplicate && (e.handKept || e.opening));
  const mixed = unsure.filter(({ entry: e }) => !e.duplicate);
  const shifted = moved.filter(({ entry: e }) => !e.duplicate);
  const lines = [];
  if (shifted.length) {
    lines.push(`Check: ${shifted.length} firm${shifted.length === 1 ? "'s careers page has" : "s' careers pages have"} moved, so ${shifted.length === 1 ? "its listing is" : "their listings are"} kept, linked to the nearest page still up (${shifted.slice(0, 5).map(({ entry: e }) => `${e.company}: ${e.title}, now ${e.url}`).join("; ")}${shifted.length > 5 ? `; and ${shifted.length - 5} more` : ""}). If you find the programme's own page, add it in src/hand-checked.js. They're in today's run log under "Careers pages that moved".`);
  }
  if (fixable.length) {
    const all = fixable.length > 5 ? ` Every one, with its link, is in today's run log under "Dropped ${dead.length} listing${dead.length === 1 ? "" : "s"} with a dead link".` : "";
    lines.push(`Check: ${fixable.length} listing${fixable.length === 1 ? " was" : "s were"} left out because ${fixable.length === 1 ? "its link is" : "their links are"} dead (${examples(fixable)}). Find the firm's page now and add it in src/hand-checked.js.${all}`);
  }
  if (mixed.length) {
    lines.push(`Check: ${mixed.length} listing${mixed.length === 1 ? "'s page says" : "s' pages say"} applications have closed but also invite${mixed.length === 1 ? "s" : ""} them, so ${mixed.length === 1 ? "it was" : "they were"} kept (${examples(mixed)}). If closed, add ${mixed.length === 1 ? "it" : "them"} to src/hand-checked.js. ${mixed.length === 1 ? "Its link is" : "Their links are"} in today's run log under "Pages that say both closed and open".`);
  }
  return lines;
}
