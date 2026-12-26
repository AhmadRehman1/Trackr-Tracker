import { fetchJson, fetchText, mapWithConcurrency } from "../http.js";
import { forPostgraduatesOnly, isFirstYearTitle, isUnwantedTitle, kindByLength, kindFromTitle, studentRoleKind } from "../filters.js";
import { parseDayMonthYear } from "../dates.js";
import { fromText } from "../application.js";
import { fromRelevantFor, readYears } from "../years.js";
import { addSectors, sectorsThatFit } from "../sectors.js";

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

// Higherin job-role filters to search within for UK Finance.
const ROLE_SLUGS = ["banking-parent", "financial", "accountancy-tax", "business"];

// The roles read for the other lists (src/sectors.js). Employers tick roles
// loosely (a car-hire firm's management scheme is under law, IT and science),
// so each listing's title has to fit the list as well.
const OTHER_ROLES = [
  ...["computer-science", "software-engineering", "information-technology", "cyber-security", "artificial-intelligence", "data-analysis"].map((role) => ({ role, sector: "tech" })),
  ...["commercial-law", "corporate-law", "legal-law", "intellectual-property-law"].map((role) => ({ role, sector: "law" })),
  ...["engineering-manufacturing", "science", "sciences", "chemistry", "pharmaceutical", "environmental-science", "research"].map((role) => ({ role, sector: "engineering" })),
];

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
      const roles = [...(section.roles ?? ROLE_SLUGS).map((role) => ({ role, sector: "finance" })), ...OTHER_ROLES];
      // A role Higherin has renamed answers with the whole section, not an error: how many pages that is.
      let wholeSection = null;
      roles: for (const { role, sector } of roles) {
        for (let page = 1; page <= MAX_PAGES; page++) {
          let data;
          try {
            data = await fetchJson(`${BASE_URL}/${section.path}/${role}?page=${page}`, {
              headers: { "X-Requested-With": "XMLHttpRequest" },
            });
          } catch (err) {
            if (!section.optional && sector === "finance") throw err;
            warnings.push(`couldn't read its ${section.path} (${err.message})`);
            partial = true;
            break roles;
          }
          if (sector !== "finance" && page === 1 && data.meta?.pagination?.lastPage > 1) {
            wholeSection ??= await pagesOf(section.path);
            if (data.meta.pagination.lastPage >= wholeSection) {
              warnings.push(`its ${role} role isn't there any more (it answers with every ${section.path} listing), so it was skipped`);
              break;
            }
          }

          for (const job of data.data ?? []) {
            if (sector !== "finance" && sectorsThatFit([sector], job.jobTitle).length === 0) continue;
            if (entries.has(job.id)) {
              addSectors(entries.get(job.id), [sector]);
              continue;
            }
            const read = { sectors: [sector] };
            // In the internships and placements sections, a listing open to first
          // years is still an internship unless its title says it's a spring week
          // or the like (relevantFor marks most of them "1st-year" too).
          const firstYear = isForFirstYears(job, read) && (!section.wide || isFirstYearTitle(job.jobTitle));
            // An internship or placement: by its title, else by the section it's in.
            const wideKind = !firstYear && section.wide ? studentRoleKind(job.jobTitle, new Date(), read) ?? studentRoleKind(`${job.jobTitle} ${section.wide}`, new Date(), read) : null;
            if (firstYear || wideKind) {
              // `deadline` is text: "31st January 2027", "Ongoing", or null.
              const deadline = parseDayMonthYear(job.deadline);
              entries.set(job.id, {
                id: String(job.id),
                company: job.companyName,
                // "Register Your Interest - ..." is handled for every source in src/index.js.
                title: job.jobTitle,
                url: job.url,
                sectors: [sector],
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
        if (entry.wide) {
          entry.kind = kindByLength(entry.kind, entry.title, description);
          if (forPostgraduatesOnly(description)) entry.postgrad = true;
        }
      } catch {
        entry.application = null;
        unread++;
      }
    });
    if (unread > 0) warnings.push(`couldn't read ${unread} of its ${list.length} job pages, so those have no application details or year groups today`);

    return { entries: list, warnings, partial };
  },
};

/** How many pages a whole section has: what a role that doesn't exist answers with. */
async function pagesOf(path) {
  const data = await fetchJson(`${BASE_URL}/${path}/no-such-role?page=1`, { headers: { "X-Requested-With": "XMLHttpRequest" } });
  return data.meta?.pagination?.lastPage ?? Infinity;
}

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
function isForFirstYears(job, read) {
  if (isUnwantedTitle(job.jobTitle, new Date(), read)) return false;
  if (job.relevantFor) return /1st-year/.test(job.relevantFor);
  return isFirstYearTitle(job.jobTitle);
}
