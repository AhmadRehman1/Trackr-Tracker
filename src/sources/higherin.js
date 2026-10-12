import { fetchJson } from "../http.js";
import { isFirstYearTitle, isUnwantedTitle } from "../filters.js";

// Higherin (formerly RateMyPlacement). Its search pages return JSON when
// requested as XHR, which is what the site's own Vue frontend does.
const BASE_URL = "https://higherin.com/search-jobs/insights";

// Higherin job-role filters to search within; law, engineering etc. are left out.
const ROLE_SLUGS = ["banking-parent", "financial", "accountancy-tax", "business"];

const MAX_PAGES = 20;

export default {
  id: "higherin",
  name: "Higherin (RateMyPlacement)",

  async fetch() {
    const entries = new Map();

    for (const role of ROLE_SLUGS) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const data = await fetchJson(`${BASE_URL}/${role}?page=${page}`, {
          headers: { "X-Requested-With": "XMLHttpRequest" },
        });

        for (const job of data.data ?? []) {
          if (!entries.has(job.id) && isForFirstYears(job)) {
            entries.set(job.id, {
              id: String(job.id),
              company: job.companyName,
              title: job.jobTitle,
              url: job.url,
              details: [job.relevantFor && `For ${job.relevantFor}`, job.deadline && `Deadline ${job.deadline}`]
                .filter(Boolean)
                .join(" · "),
            });
          }
        }

        if (!data.meta?.pagination?.hasMorePages) break;
      }
    }

    return { entries: [...entries.values()] };
  },
};

// `relevantFor` is e.g. "1st-year and 2nd-year"; when an employer fills it in
// it's authoritative, otherwise fall back to the title.
function isForFirstYears(job) {
  if (isUnwantedTitle(job.jobTitle)) return false;
  if (job.relevantFor) return /1st-year/.test(job.relevantFor);
  return isFirstYearTitle(job.jobTitle);
}
