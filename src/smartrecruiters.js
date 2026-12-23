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

const LIST_HOST = "careers.smartrecruiters.com";
// A list without place headings shows 49 jobs, then "more" as you scroll.
const FLAT_LIST_MAX = 49;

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

/** One of its pages, in turn: what fetchPage (src/http.js) returns. */
export function smartRecruitersPage(url) {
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

/**
 * The jobs on a firm's list page: { jobs: [{ id, title, location }], cut },
 * where `cut` says a UK heading (or a list with none) has more jobs than
 * the page shows. Null if it isn't such a page.
 */
export function listedJobs(html) {
  const page = String(html ?? "");
  const parts = page.split(/<section\b/).slice(1);
  // Some firms' lists are under a heading for each department, not each place.
  const byPlace = !/is-active"[^>]*>(?:<spl-icon\b[^>]*><\/spl-icon>)?Department</.test(page);
  const jobs = [];
  let cut = false;
  for (const part of parts) {
    const heading = /<h3[^>]*class="[^"]*opening-title[^>]*>([^<]*)/.exec(part)?.[1];
    const place = byPlace ? heading : null;
    let shown = 0;
    for (const [, id, inner] of part.matchAll(/<a\s[^>]*href="https:\/\/jobs\.smartrecruiters\.com\/[^/"]+\/(\d+)[^"]*"[^>]*js-job-ad-link[^>]*>([\s\S]*?)<\/a>/g)) {
      shown++;
      const title = /<h4[^>]*>([\s\S]*?)<\/h4>/.exec(inner)?.[1];
      const own = /<(?:li class="job-desc"|span class="spl-me-1")>([^<]*)/.exec(inner)?.[1];
      if (title) jobs.push({ id, title: decodeEntities(title).trim(), location: decodeEntities(place ?? own ?? "").trim() || null });
    }
    const all = Number(/^[^>]*data-qty="(\d+)"/.exec(part)?.[1] ?? 0);
    if (heading ? all > shown && (!byPlace || /United Kingdom/.test(heading)) : shown >= FLAT_LIST_MAX) cut = true;
  }
  if (jobs.length === 0 && !page.includes('id="st-noOpeningsFound"')) return null;
  return { jobs, cut };
}

/** A firm's jobs matching any of `words`: { jobs, cut } (see listedJobs). Throws if its list can't be read. */
export async function searchJobs(slug, words) {
  if (LISTED_ELSEWHERE.has(slug.toLowerCase())) {
    throw Object.assign(new Error("not read: its jobs are listed on the firm's own site"), { skipped: true });
  }
  const byId = new Map();
  let cut = false;
  for (const word of words) {
    const url = `https://${LIST_HOST}/${encodeURIComponent(slug)}?${new URLSearchParams({ search: word })}`;
    const page = await smartRecruitersPage(url);
    if (page.skipped) throw Object.assign(new Error("skipped this run: SmartRecruiters asked us to slow down"), { status: 429, skipped: true });
    if (page.status !== 200) throw Object.assign(new Error(`GET ${url} failed: ${page.status ?? page.failure}`), { status: page.status });
    if (new URL(page.finalUrl).hostname !== LIST_HOST) throw new Error(`its list now sends you to ${page.finalUrl}`);
    const found = listedJobs(page.text);
    if (!found) throw new Error(`no list of jobs on ${url}`);
    for (const job of found.jobs) if (!byId.has(job.id)) byId.set(job.id, job);
    cut ||= found.cut;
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
