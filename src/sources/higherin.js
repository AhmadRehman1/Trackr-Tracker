import { fetchJson, fetchText, mapWithConcurrency } from "../http.js";
import { isFirstYearTitle, isUnwantedTitle, kindFromTitle, studentRoleKind } from "../filters.js";
import { parseDayMonthYear } from "../dates.js";
import { fromText } from "../application.js";
import { fromRelevantFor, readYears } from "../years.js";

// Higherin (formerly RateMyPlacement). Its search pages return JSON when
// requested as XHR, which is what the site's own Vue frontend does.
const BASE_URL = "https://higherin.com/search-jobs";

// Its insights section, and (best effort: a failure is a warning) its
// internships and placements, which are mostly for penultimate years.
// The internships and placements sections skip the "business" category:
// there it's mostly retail, rail and car-hire management schemes (one firm
// listed the same placement in 128 towns).
const SECTIONS = [
  { path: "insights" },
  { path: "internships", wide: "internship", optional: true, roles: ["banking-parent", "financial", "accountancy-tax"] },
  { path: "placements", wide: "placement", optional: true, roles: ["banking-parent", "financial", "accountancy-tax"] },
];

// Higherin job-role filters to search within; law, engineering etc. are left out.
const ROLE_SLUGS = ["banking-parent", "financial", "accountancy-tax", "business"];

const MAX_PAGES = 20;

export default {
  id: "higherin",
  name: "Higherin (RateMyPlacement)",

  async fetch() {
    const entries = new Map();
    const warnings = [];
    // Set when a section couldn't be read in full: then none of Higherin's
    // listings count as closed for being missing today (see fullyLoaded).
    let partial = false;

    for (const section of SECTIONS) {
      roles: for (const role of section.roles ?? ROLE_SLUGS) {
        for (let page = 1; page <= MAX_PAGES; page++) {
          let data;
          try {
            data = await fetchJson(`${BASE_URL}/${section.path}/${role}?page=${page}`, {
              headers: { "X-Requested-With": "XMLHttpRequest" },
            });
          } catch (err) {
            if (!section.optional) throw err;
            warnings.push(`couldn't read its ${section.path} (${err.message})`);
            partial = true;
            break roles;
          }

          for (const job of data.data ?? []) {
            if (entries.has(job.id)) continue;
            // In the internships and placements sections, a listing open to first
          // years is still an internship unless its title says it's a spring week
          // or the like (relevantFor marks most of them "1st-year" too).
          const firstYear = isForFirstYears(job) && (!section.wide || isFirstYearTitle(job.jobTitle));
            // An internship or placement: by its title, else by the section it's in.
            const wideKind = !firstYear && section.wide ? studentRoleKind(job.jobTitle) ?? studentRoleKind(`${job.jobTitle} ${section.wide}`) : null;
            if (firstYear || wideKind) {
              // `deadline` is text: "31st January 2027", "Ongoing", or null.
              const deadline = parseDayMonthYear(job.deadline);
              entries.set(job.id, {
                id: String(job.id),
                company: job.companyName,
                // "Register Your Interest - ..." is handled for every source in src/index.js.
                title: job.jobTitle,
                url: job.url,
                ...(firstYear ? { kind: kindFromTitle(job.jobTitle, "Insight programme") } : { kind: wideKind, wide: true }),
                deadline,
                details: [
                  // "1st-year and 2nd-year" -> "For 1st and 2nd years"
                  job.relevantFor && `For ${job.relevantFor.replace(/-year/g, "")} years`,
                  job.jobLocationNamesTrimmed,
                  !deadline && job.deadline === "Ongoing" && "Rolling deadline",
                ]
                  .filter(Boolean)
                  .join(" · "),
                // Which years it's for, when the employer says (else its description, below).
                years: fromRelevantFor(job.relevantFor),
              });
            }
          }

          if (!data.meta?.pagination?.hasMorePages) break;
          if (page === MAX_PAGES) {
            warnings.push(`its ${section.path}/${role} search has more than ${MAX_PAGES} pages; only those were read`);
            partial = true;
          }
        }
      }
    }

    // The search results have no description; each job page carries it in
    // its JobPosting structured data. Best effort: a page that fails to load
    // just means no application details for that listing.
    const list = [...entries.values()];
    let unread = 0;
    await mapWithConcurrency(list, 4, async (entry) => {
      try {
        const description = jobPostingDescription(await fetchText(entry.url));
        entry.application = fromText(description);
        // What the advert itself says wins over Higherin's "relevant for"
        // boxes, which employers tick for most years on most internships.
        const said = readYears(description);
        if (said) entry.years = said;
        entry.described = !!description;
      } catch {
        entry.application = null;
        unread++;
      }
    });
    if (unread > 0) warnings.push(`couldn't read ${unread} of its ${list.length} job pages, so those have no application details or year groups today`);

    return { entries: list, warnings, partial };
  },
};

function jobPostingDescription(html) {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(m[1]);
      if (data["@type"] === "JobPosting") return data.description ?? null;
    } catch {
      // not JSON we can use
    }
  }
  return null;
}

// `relevantFor` is e.g. "1st-year and 2nd-year"; when an employer fills it in
// it's authoritative, otherwise fall back to the title.
function isForFirstYears(job) {
  if (isUnwantedTitle(job.jobTitle)) return false;
  if (job.relevantFor) return /1st-year/.test(job.relevantFor);
  return isFirstYearTitle(job.jobTitle);
}
