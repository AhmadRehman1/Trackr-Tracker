import { fetchPage } from "./http.js";
import { decodeEntities } from "./pipeline.js";

// Job boards on SmartRecruiters, read from the pages anyone can open: a
// firm's list at careers.smartrecruiters.com/<firm>?search=<word>, and each
// job at jobs.smartrecruiters.com/<firm>/<id>. Not from its API
// (api.smartrecruiters.com), whose robots.txt asks everyone but LinkedIn to
// stay away. One page at a time, with a pause in between, and none left for
// this run once it asks us to slow down.
export const SMARTRECRUITERS = { gapMs: Number(process.env.SMARTRECRUITERS_GAP_MS ?? 1000) };

// Firms whose list can't be read here, so it isn't asked for: the page sends
// you to the firm's own careers site (checked 23 December 2026), and
// SmartRecruiters' robots.txt also names Bosch. Listings already on the site
// are kept as they were, so check by hand now and then that Bosch's are open.
export const LISTED_ELSEWHERE = new Set(["boschgroup", "partnersgroupag", "wise", "iqeq", "shawbrook"]);

// The one whose adverts we don't open either, whoever links to them, as robots.txt names it.
const NOT_OPENED = new Set(["boschgroup"]);

const LIST_HOST = "careers.smartrecruiters.com";
// A list without headings shows 49 jobs, and the next ones as you scroll.
const FLAT_LIST_MAX = 49;
// The most "Show more jobs" pages read for one firm in a run.
const MOST_MORE = 40;

let queue = Promise.resolve();
let busy = false;
// Each page is asked for once a run: its text, and whether the job is still open.
const pages = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Forgets the last run's pages. */
export function newRun() {
  busy = false;
  pages.clear();
}

/** Whether a link is a job's page on SmartRecruiters. */
export function isSmartRecruitersJob(url) {
  try {
    const u = new URL(url);
    return u.hostname === "jobs.smartrecruiters.com" && /^\/[^/]+\/\d+/.test(u.pathname);
  } catch {
    return false;
  }
}

/** Whether a link is to an advert we don't open: only a person can say what it says, and when it closes. */
export function onlyByHand(url) {
  return isSmartRecruitersJob(url) && NOT_OPENED.has(new URL(url).pathname.split("/")[1].toLowerCase());
}

/** One of its pages, in turn: what fetchPage (src/http.js) returns. */
export function smartRecruitersPage(url) {
  if (onlyByHand(url)) return Promise.resolve({ status: null, finalUrl: url, text: "", failure: null, skipped: true });
  // The same job, however its link was written (".../744000-spring-week?utm_source=x").
  const key = isSmartRecruitersJob(url) ? /^\/[^/]+\/\d+/.exec(new URL(url).pathname)[0].toLowerCase() : url;
  if (!pages.has(key)) {
    const turn = queue.then(async () => {
      if (busy) return { status: 429, finalUrl: url, text: "", failure: null, skipped: true };
      const page = await fetchPage(url);
      if (page.status === 429) busy = true;
      await sleep(SMARTRECRUITERS.gapMs);
      return page;
    });
    queue = turn.catch(() => {});
    pages.set(key, turn);
  }
  return pages.get(key);
}

/** The jobs in a piece of a list page; `place` is the heading they're under, if that's a place. */
function jobsIn(html, place) {
  const jobs = [];
  for (const [, id, inner] of html.matchAll(/<a\s[^>]*href="https:\/\/jobs\.smartrecruiters\.com\/[^/"]+\/(\d+)[^"]*"[^>]*js-job-ad-link[^>]*>([\s\S]*?)<\/a>/g)) {
    const title = /<h4[^>]*>([\s\S]*?)<\/h4>/.exec(inner)?.[1];
    const own = /<(?:li class="job-desc"|span class="spl-me-1")>([^<]*)/.exec(inner)?.[1];
    if (title) jobs.push({ id, title: decodeEntities(title).trim(), location: decodeEntities(place ?? own ?? "").trim() || null });
  }
  return jobs;
}

/**
 * The jobs on a firm's list page: { jobs: [{ id, title, location }], more },
 * where `more` is what its "Show more jobs" would add: [{ query, place,
 * left }], `left` being how many (null if it doesn't say). Places abroad are
 * left out of it. Null if it isn't such a page.
 */
export function listedJobs(html) {
  const page = String(html ?? "");
  // Some firms' lists are under a heading for each department, not each place.
  const byPlace = !/is-active"[^>]*>(?:<spl-icon\b[^>]*><\/spl-icon>)?Department</.test(page);
  const jobs = [];
  const more = [];
  for (const part of page.split(/<section\b/).slice(1)) {
    const heading = /<h3[^>]*class="[^"]*opening-title[^>]*>([^<]*)/.exec(part)?.[1];
    const place = byPlace ? heading : undefined;
    const shown = jobsIn(part, place);
    jobs.push(...shown);
    if (heading) {
      const left = Number(/^[^>]*data-qty="(\d+)"/.exec(part)?.[1] ?? 0) - shown.length;
      const [, value, type] = /data-value="([^"]*)" data-type="([^"]*)"/.exec(part) ?? [];
      if (left > 0 && (!byPlace || /United Kingdom/.test(heading))) more.push({ query: value ? `&type=${type}&value=${value}` : null, place, left });
    } else if (shown.length >= FLAT_LIST_MAX) more.push({ query: "", place, left: null });
  }
  if (jobs.length === 0 && !page.includes('id="st-noOpeningsFound"')) return null;
  return { jobs, more };
}

/**
 * A firm's jobs matching any of `words`: { jobs, cut }, where `cut` says some
 * in the UK may be missing. Throws if its list can't be read.
 */
export async function searchJobs(slug, words) {
  if (LISTED_ELSEWHERE.has(slug.toLowerCase())) {
    throw Object.assign(new Error("not read: its jobs are listed on the firm's own site"), { skipped: true });
  }
  const byId = new Map();
  const add = (jobs) => {
    for (const job of jobs) if (!byId.has(job.id)) byId.set(job.id, job);
  };
  const base = `https://${LIST_HOST}/${encodeURIComponent(slug)}`;
  const read = async (url) => {
    const page = await smartRecruitersPage(url);
    if (page.skipped) throw Object.assign(new Error("skipped this run: SmartRecruiters asked us to slow down"), { status: 429, skipped: true });
    if (page.status !== 200) throw Object.assign(new Error(`GET ${url} failed: ${page.status ?? page.failure}`), { status: page.status });
    if (new URL(page.finalUrl).hostname !== LIST_HOST) throw new Error(`its list now sends you to ${page.finalUrl}`);
    return page.text;
  };
  let cut = false;
  let moreRead = 0;
  for (const word of words) {
    const search = new URLSearchParams({ search: word });
    const found = listedJobs(await read(`${base}?${search}`));
    if (!found) throw new Error(`no list of jobs on ${base}?${search}`);
    add(found.jobs);
    for (const { query, place, left } of found.more) {
      let still = left ?? Infinity;
      for (let n = 1; still > 0; n++) {
        if (query === null || moreRead >= MOST_MORE) {
          cut = true;
          break;
        }
        moreRead++;
        const next = jobsIn(await read(`${base}/api/more?${search}&page=${n}${query}`), place);
        add(next);
        still -= next.length;
        // Nothing more: the end of a list that didn't say how long it was, else some are missing.
        if (next.length === 0) {
          if (left !== null) cut = true;
          break;
        }
      }
    }
  }
  return { jobs: [...byId.values()], cut };
}

/** The advert on a job's page (what the firm wrote, without the page around it), or null if there's none. */
export function advertText(html) {
  const sections = String(html ?? "").matchAll(/<section\b[^>]*\bid="st-(?:companyDescription|jobDescription|qualifications|additionalInformation)"[^>]*>([\s\S]*?)<\/section>/g);
  return [...sections].map((m) => m[1]).join("\n") || null;
}

/** The advert at a job's address; throws if the page can't be read. */
export async function jobAdvert(url) {
  const page = await smartRecruitersPage(url);
  if (page.status !== 200) throw Object.assign(new Error(`GET ${url} failed: ${page.status ?? page.failure}`), { status: page.status });
  return advertText(page.text) ?? "";
}

/** Whether a job's page says it has gone: no such page, or "Sorry, this job has expired" where the apply button was. */
export function jobGone({ status, text }) {
  return status === 404 || status === 410 || (status === 200 && /Sorry, this job has expired/i.test(text) && !/\bjs-oneclick\b/.test(text));
}
