import { fetchJson } from "../http.js";
import { forPostgraduatesOnly, kindByLength, isFirstYearTitle, isUkLocation, kindFromTitle, studentRoleKind } from "../filters.js";
import { deadlineFromText, formatDate } from "../dates.js";
import { fromText } from "../application.js";
import { readYears } from "../years.js";
import { namesAFirm } from "../../site/app/src/lib/firms.js";

// eFinancialCareers' public job-search API (used by its own site). Its search
// is relevance-ranked and fuzzy - "spring week" also returns Java developer
// roles - so titles are re-checked locally, and each query's pages are read
// until one has nothing for students (everything after it is less relevant
// still), up to MAX_PAGES.
const SEARCH_URL = "https://job-search-api.efinancialcareers.com/v1/efc/jobs/search";
const SITE = "https://www.efinancialcareers.co.uk";

const QUERIES = [
  "spring week",
  "spring insight",
  "insight programme",
  "insight day",
  "first year",
  "discovery programme",
  "open day",
  "work experience",
  // Internships and placements, mostly for penultimate years.
  "summer internship",
  "summer analyst",
  "off-cycle internship",
  "industrial placement",
  "placement year",
];

const PAGE_SIZE = 100;
// The longest search for students ran out on page 14 (22 December). Stopping
// before the end costs more than the pages: none of eFC's closed listings can
// be taken off that day (see `partial`).
const MAX_PAGES = 20;

// Everything a firm filed under "Internships & Graduate Trainee", whatever
// it's called: about 1,000 worldwide, and a dozen here that no search finds
// ("Intern - SPG Sales"). The searches are still needed: most firms file
// theirs under "Permanent".
const INTERNSHIPS = { q: "", "filters.positionType": "INTERNSHIPS_AND_GRADUATE_TRAINEE" };

export default {
  id: "efinancialcareers",
  name: "eFinancialCareers",

  async fetch() {
    const entries = new Map();
    // The same job posted again under a new id: firm, title and place.
    const reposts = new Map();
    const warnings = [];
    // Set when a query still had listings for students on its last page
    // read: then none of eFC's listings count as closed for being missing
    // today (see fullyLoaded).
    let partial = false;

    for (const search of [...QUERIES.map((q) => ({ q })), INTERNSHIPS]) {
      // Not sorted by how well it matches, so a page with nothing for students isn't the end of it.
      const sorted = search !== INTERNSHIPS;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const params = new URLSearchParams({ ...search, countryCode2: "GB", page: String(page), pageSize: String(PAGE_SIZE), language: "en" });
        const jobs = (await fetchJson(`${SEARCH_URL}?${params}`)).data ?? [];
        let relevant = 0;
        for (const job of jobs) if (addJob(entries, reposts, job)) relevant++;
        // The last page, or a page with nothing for students: nothing further down will have any.
        if (jobs.length < PAGE_SIZE || (sorted && relevant === 0)) break;
        // Nothing for the owner to do about it, so the run's log says so, not
        // their email; `partial` keeps eFC's unread listings from being retired.
        if (page === MAX_PAGES) {
          console.log(`eFinancialCareers: its ${sorted ? `"${search.q}" search` : "internships list"} still had listings for students after ${MAX_PAGES} pages; only those were read.`);
          partial = true;
        }
      }
    }

    return { entries: [...entries.values()], warnings, partial };
  },
};

/**
 * Adds one search result to `entries` when it's for students in the UK; true
 * if it was one (even if already added). A job posted again under a new id
 * (same firm, title, place and description) is kept once: the newer posting.
 */
function addJob(entries, reposts, job) {
  const location = job.jobLocation?.displayName ?? "";
  const firstYear = isFirstYearTitle(job.title);
  const wideKind = firstYear ? null : studentRoleKind(job.title);
  if (!firstYear && !wideKind) return false;
  // Its own country first: "Portsmouth, United States" and "Colombo, Sri Lanka" are in its UK results too.
  const country = job.jobLocation?.country;
  if ((country && country !== "United Kingdom") || !isUkLocation(location) || isLawFirmPosting(job)) return false;
  if (entries.has(job.id)) return true;
  // The description too: two teams can post the same title in the same city.
  const repost = [job.companyName || job.clientBrandName, job.title, location, job.description].map((s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase()).join("|");
  const earlier = reposts.get(repost);
  if (earlier) {
    if ((job.postedDate ?? "") <= (earlier.postedDate ?? "")) return true;
    entries.delete(earlier.id);
  }
  reposts.set(repost, { id: job.id, postedDate: job.postedDate });
  entries.set(job.id, {
    id: job.id,
    ...companyAndTitle(job),
    url: SITE + job.detailsPageUrl,
    ...(firstYear ? { kind: kindFromTitle(job.title) } : { kind: kindByLength(wideKind, job.title, job.description), wide: true, ...(forPostgraduatesOnly(job.description) && { postgrad: true }) }),
    application: fromText(job.description),
    years: readYears(job.description),
    described: !!job.description,
    // eFC's expirationDate is a far-future placeholder: only a closing date written in the description.
    deadline: deadlineFromText(job.description),
    details: [
      job.jobLocation?.city || location,
      job.postedDate && `Posted ${formatDate(job.postedDate.slice(0, 10))}`,
    ]
      .filter(Boolean)
      .join(" · "),
  });
  return true;
}

// Recruiting platforms post on firms' behalf as "Spring Insight (2027) |
// Evercore", under their own name; credit the firm instead.
function companyAndTitle(job) {
  const poster = job.companyName || job.clientBrandName || "Unknown company";
  const m = /^(.+?)\s*\|\s*([^|]+)$/.exec(job.title);
  // Not when the last part is the job itself: Goldman's "2027 | EMEA | London | ... | Seasonal/Off Cycle Internship".
  if (m && m[2].trim().toLowerCase() !== poster.toLowerCase() && namesAFirm(m[2])) {
    return { company: m[2].trim(), title: `${m[1]} (via ${poster})` };
  }
  return { company: poster, title: job.title };
}

// Law firms post their insight days here too; they're tagged with a legal
// sub-sector (COMPLIANCE_LEGAL/OTHER, .../IN_HOUSE_LEGAL), unlike banks'
// compliance roles (COMPLIANCE_LEGAL/COMPLIANCE...).
function isLawFirmPosting(job) {
  const sectors = job.sectors ?? [];
  return sectors.length > 0 && sectors.every((s) => /^COMPLIANCE_LEGAL\/(?!COMPLIANCE)/.test(s));
}
