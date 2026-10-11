import { fetchJson } from "../http.js";
import { isUnwantedTitle } from "../filters.js";

// TargetJobs' own search service, as called by its frontend. It returns empty
// results unless the request carries the same Origin and x-host headers.
const SEARCH_URL = "https://targetjobs.co.uk/ext/svc/inferno-search-service-1-0/search";
const HEADERS = { Origin: "https://targetjobs.co.uk", "x-host": "users.targetjobs.co.uk" };
const SITE = "https://targetjobs.co.uk";

// Finance-adjacent sectors (the trailing spaces are in TargetJobs' own data).
const SECTORS = [
  "Accounting & finance",
  "Accounting",
  "Actuarial",
  "Banking, insurance & financial services",
  "Compliance & regulation",
  "Consulting",
  "Corporate finance ",
  "Financial management",
  "Fintech",
  "Insurance",
  "Internal audit ",
  "Investment banking & fund management",
  "Investment banking",
  "Investment management",
  "Management consulting",
  "Regulation & compliance",
  "Risk management",
  "Risk management ",
  "Tax",
];

const PAGE_SIZE = 100;
const MAX_RESULTS = 1000;

export default {
  id: "targetjobs",
  name: "TargetJobs",

  async fetch() {
    const entries = [];

    // Insight programmes and work experience whose deadline hasn't passed.
    const opportunities = await search(
      [
        anyOf("type", ["opportunity"]),
        anyOf("opportunity_type", ["Insight programme", "Work experience"]),
        { conjunction: "OR", conditions: [{ name: "application_deadline_date", value: ["0", "NOW"], operator: "NOT BETWEEN" }] },
      ],
      ["nid", "title", "url", "location", "application_deadline_date", "source_organisation_name", "parent_organisation_title"],
    );
    for (const doc of opportunities) {
      if (isUnwantedTitle(doc.title)) continue;
      entries.push({
        id: `job-${doc.nid}`,
        company: companyOf(doc),
        title: doc.title.trim(),
        url: SITE + doc.path,
        details: [doc.location, doc.applicationDeadline && `Deadline ${formatUnix(doc.applicationDeadline)}`]
          .filter(Boolean)
          .join(" · "),
      });
    }

    // Employer events (insight evenings, webinars, networking) that haven't happened yet.
    const events = await search(
      [anyOf("type", ["event"]), anyOf("exclude_from_search", ["0"])],
      ["nid", "title", "url", "location", "event_start_date", "parent_organisation_title", "source_organisation_name"],
    );
    const today = new Date().toISOString().slice(0, 10);
    for (const doc of events) {
      if (isUnwantedTitle(doc.title)) continue;
      if (doc.startDate && doc.startDate.slice(0, 10) < today) continue;
      entries.push({
        id: `event-${doc.nid}`,
        company: companyOf(doc),
        title: doc.title.trim(),
        url: SITE + doc.path,
        // Event locations are full postal addresses; the first part is the venue.
        details: ["Event", doc.startDate && formatIso(doc.startDate), doc.location?.split(",")[0]]
          .filter(Boolean)
          .join(" · "),
      });
    }

    return { entries };
  },
};

function anyOf(name, values) {
  return { conjunction: "OR", conditions: values.map((value) => ({ name, value, operator: "=" })) };
}

async function search(groups, fields) {
  const documents = [];
  for (let offset = 0; offset < MAX_RESULTS; offset += PAGE_SIZE) {
    const data = await fetchJson(SEARCH_URL, {
      method: "POST",
      headers: HEADERS,
      body: {
        fields,
        keys: [""],
        groupBy: null,
        conditionGroup: { conjunction: "AND", groups: [...groups, anyOf("sectors", SECTORS)] },
        facets: [],
        sort: null,
        conditions: [],
        limit: PAGE_SIZE,
        offset,
        includePromoted: false,
      },
    });
    const page = data.search?.documents ?? [];
    documents.push(...page);
    if (page.length < PAGE_SIZE || documents.length >= data.search.result_count) break;
  }
  return documents;
}

function companyOf(doc) {
  return (doc.organisation?.title || doc.sourceOrganisationName || "Unknown company").trim();
}

function formatUnix(seconds) {
  return formatIso(new Date(seconds * 1000).toISOString());
}

function formatIso(iso) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
