import { fetchJson } from "../http.js";
import { isFirstYearTitle, isUkLocation, kindFromTitle, studentRoleKind } from "../filters.js";
import { formatDate } from "../dates.js";
import { fromText } from "../application.js";
import { readYears } from "../years.js";
import { namesAFirm } from "../../site/app/src/lib/firms.js";

// eFinancialCareers' public job-search API (used by its own site). Its search
// is relevance-ranked and fuzzy - "spring week" also returns Java developer
// roles - so each query only needs its first page, and titles are re-checked
// locally.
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

export default {
  id: "efinancialcareers",
  name: "eFinancialCareers",

  async fetch() {
    const entries = new Map();

    for (const q of QUERIES) {
      const params = new URLSearchParams({ q, countryCode2: "GB", page: "1", pageSize: "100", language: "en" });
      const data = await fetchJson(`${SEARCH_URL}?${params}`);

      for (const job of data.data ?? []) {
        const location = job.jobLocation?.displayName ?? "";
        const firstYear = isFirstYearTitle(job.title);
        const wideKind = firstYear ? null : studentRoleKind(job.title);
        if (entries.has(job.id) || (!firstYear && !wideKind)) continue;
        if (!isUkLocation(location) || isLawFirmPosting(job)) continue;
        entries.set(job.id, {
          id: job.id,
          ...companyAndTitle(job),
          url: SITE + job.detailsPageUrl,
          ...(firstYear ? { kind: kindFromTitle(job.title) } : { kind: wideKind, wide: true }),
          application: fromText(job.description),
          years: readYears(job.description),
          described: !!job.description,
          // No usable deadline: eFC's expirationDate is a far-future placeholder.
          details: [
            job.jobLocation?.city || location,
            job.postedDate && `Posted ${formatDate(job.postedDate.slice(0, 10))}`,
          ]
            .filter(Boolean)
            .join(" · "),
        });
      }
    }

    return { entries: [...entries.values()] };
  },
};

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
