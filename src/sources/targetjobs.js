import { fetchJson } from "../http.js";
import { cleanUrl } from "../links.js";
import { forPostgraduatesOnly, isUkLocation, isUnwantedTitle, kindByLength, locationCountry, needsUsWorkPermit, studentRoleKind } from "../filters.js";
import { today, toIsoDate } from "../dates.js";
import { fromText } from "../application.js";
import { readYears } from "../years.js";
import { sectorsThatFit } from "../sectors.js";
import { companyAtLink } from "./firm-boards.js";
import { namesAFirm } from "../../site/app/src/lib/firms.js";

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

// And for the other lists (src/sectors.js). Science is part of UK Engineering.
const OTHER_SECTORS = {
  tech: ["Technology", "Software engineering", "Software testing", "Data science", "Web development", "Network engineering", "Business & systems analysis", "Communications & telecoms"],
  law: ["Law", "Law solicitors", "Law barristers", "Law, legal services & patents", "Commercial law", "Corporate law", "Banking law", "Tax law", "Private equity law", "Capital markets law", "Construction law", "IT & communications law", "Energy, transport & infrastructure law"],
  engineering: [
    ...["Engineering", "Aerospace", "Automotive", "Building services", "Chemical", "Civil & structural", "Electronic & electrical", "Mechanical", "Materials & metals", "Manufacturing/production/process", "Manufacturing & processing", "Energy, natural resources & utilities", "Utilities"],
    ...["Science, R&D, food industry", "Biotechnology", "Pharmaceutical", "Product R&D", "Academic research", "Environmental", "Food", "Agriculture"],
  ],
};
const ALL_SECTORS = [...SECTORS, ...Object.values(OTHER_SECTORS).flat()];

/** The site's lists a result is in, from TargetJobs' sectors and its title. None: it isn't for any of them. */
function listsOf(doc) {
  const theirs = [doc.sectors ?? []].flat();
  // The search only answers with these sectors, so one that doesn't say which is taken as finance, as it always was.
  if (theirs.length === 0) return ["finance"];
  const ids = Object.keys(OTHER_SECTORS).filter((id) => theirs.some((s) => OTHER_SECTORS[id].includes(s)));
  if (theirs.some((s) => SECTORS.includes(s))) ids.push("finance");
  return sectorsThatFit(ids, doc.title);
}

// Agencies that charge for internships, mostly abroad, and a clinic whose unpaid placement is for master’s projects.
const SELLS_INTERNSHIPS = /intern group|beyond academy|go abroad china|crcc|capital placement|natucate|hashir international/i;

const PAGE_SIZE = 100;
const MAX_RESULTS = 3000;

export default {
  id: "targetjobs",
  name: "TargetJobs",

  async fetch() {
    const entries = [];
    const warnings = [];
    // Set when a search couldn't be read in full: then none of TargetJobs'
    // listings count as closed for being missing today (see fullyLoaded).
    let partial = false;
    const note = (what, found) => {
      if (found.complete) return;
      warnings.push(`its ${what} search found ${found.total} results; only the first ${MAX_RESULTS} were read`);
      partial = true;
    };

    // Insight programmes and work experience whose deadline hasn't passed.
    const opportunities = await search(
      [
        anyOf("type", ["opportunity"]),
        anyOf("opportunity_type", ["Insight programme", "Work experience"]),
        { conjunction: "OR", conditions: [{ name: "application_deadline_date", value: ["0", "NOW"], operator: "NOT BETWEEN" }] },
      ],
      [
        "nid",
        "title",
        "sectors",
        "url",
        "application_url",
        "location",
        "opportunity_type",
        "application_deadline_date",
        "body",
        "source_organisation_name",
        "parent_organisation_title",
      ],
    );
    note("insight programmes", opportunities);
    // Each has a closing date (the search asks for ones still open), so none
    // at all means the field has been renamed, not that none close.
    if (opportunities.documents.length >= 10 && !opportunities.documents.some((d) => toIsoDate(d.applicationDeadline))) {
      warnings.push(`none of its ${opportunities.documents.length} insight programmes had a closing date we could read: its search may have renamed the field`);
    }
    for (const doc of opportunities.documents) {
      const sectors = listsOf(doc);
      if (sectors.length === 0 || isUnwantedTitle(doc.title, new Date(), { sectors }) || isUsJob(doc)) continue;
      entries.push({
        id: `job-${doc.nid}`,
        company: companyOf(doc),
        title: doc.title.trim(),
        ...linkOf(doc),
        kind: doc.opportunityType?.[0] ?? "Insight programme",
        sectors,
        application: fromText(doc.body),
        years: readYears(doc.body),
        deadline: toIsoDate(doc.applicationDeadline),
        details: doc.location ?? "",
      });
    }

    // Internships and placements, mostly for penultimate years. Best effort: if
    // the search fails, today's other listings still count.
    try {
      const roles = await search(
        [
          anyOf("type", ["opportunity"]),
          anyOf("opportunity_type", ["Internship", "Placement", "Summer internship", "Industrial placement"]),
          { conjunction: "OR", conditions: [{ name: "application_deadline_date", value: ["0", "NOW"], operator: "NOT BETWEEN" }] },
        ],
        ["nid", "title", "sectors", "url", "application_url", "location", "opportunity_type", "application_deadline_date", "body", "source_organisation_name", "parent_organisation_title"],
      );
      note("internships and placements", roles);
      for (const doc of roles.documents) {
        const type = doc.opportunityType?.[0] ?? "";
        // UK only, and not agencies selling internships abroad.
        if ((doc.location && !isUkLocation(doc.location)) || SELLS_INTERNSHIPS.test(companyOf(doc)) || isUsJob(doc)) continue;
        // By its title, else by TargetJobs' own type (still ruling out graduate and experienced roles).
        const sectors = listsOf(doc);
        if (sectors.length === 0) continue;
        const kind = studentRoleKind(doc.title, new Date(), { sectors }) ?? studentRoleKind(`${doc.title} ${/placement/i.test(type) ? "placement" : "internship"}`, new Date(), { sectors });
        if (!kind) continue;
        entries.push({
          id: `job-${doc.nid}`,
          company: companyOf(doc),
          title: doc.title.trim(),
          ...linkOf(doc),
          kind: kindByLength(kind, doc.title, doc.body),
          sectors,
          wide: true,
          ...(forPostgraduatesOnly(doc.body) && { postgrad: true }),
          application: fromText(doc.body),
          years: readYears(doc.body),
          described: !!doc.body,
          deadline: toIsoDate(doc.applicationDeadline),
          details: doc.location ?? "",
        });
      }
    } catch (err) {
      warnings.push(`couldn't read its internships and placements (${err.message})`);
      partial = true;
    }

    // Employer events (insight evenings, webinars, networking) that haven't happened yet.
    const events = await search(
      [anyOf("type", ["event"]), anyOf("exclude_from_search", ["0"])],
      ["nid", "title", "sectors", "url", "application_url", "location", "event_start_date", "parent_organisation_title", "source_organisation_name", "body"],
    );
    note("events", events);
    for (const doc of events.documents) {
      const sectors = listsOf(doc);
      if (sectors.length === 0 || isUnwantedTitle(doc.title, new Date(), { sectors })) continue;
      const eventDate = toIsoDate(doc.startDate);
      if (eventDate && eventDate < today()) continue;
      entries.push({
        id: `event-${doc.nid}`,
        company: companyOf(doc),
        title: doc.title.trim(),
        ...linkOf(doc),
        kind: "Event",
        sectors,
        eventDate,
        application: fromText(doc.body),
        // Event locations are full postal addresses; the first part is the venue.
        details: doc.location?.split(",")[0] ?? "",
      });
    }

    return { entries, warnings, partial };
  },
};

/** A job in the US, by its advert: it needs a US work permit, and its place isn't one we know in the UK ("Lenox"). */
function isUsJob(doc) {
  return locationCountry(doc.location) !== "uk" && needsUsWorkPermit(doc.body);
}

function anyOf(name, values) {
  return { conjunction: "OR", conditions: values.map((value) => ({ name, value, operator: "=" })) };
}

/** { documents, total, complete }: `complete` is false when there were more than MAX_RESULTS. */
async function search(groups, fields) {
  const documents = [];
  let total = 0;
  for (let offset = 0; offset < MAX_RESULTS; offset += PAGE_SIZE) {
    const data = await fetchJson(SEARCH_URL, {
      method: "POST",
      headers: HEADERS,
      body: {
        fields,
        keys: [""],
        groupBy: null,
        conditionGroup: { conjunction: "AND", groups: [...groups, anyOf("sectors", ALL_SECTORS)] },
        facets: [],
        sort: null,
        conditions: [],
        limit: PAGE_SIZE,
        offset,
        includePromoted: false,
      },
    });
    const page = (data.search?.documents ?? []).map(normalise);
    // An answer with results but none we can read: its format has changed.
    if (page.length > 0 && !page.some((d) => d.title && d.path)) {
      throw new Error(`its search answered in a format we don't know (fields: ${Object.keys(data.search.documents[0] ?? {}).slice(0, 12).join(", ")})`);
    }
    documents.push(...page);
    total = Number(data.search?.result_count) || documents.length;
    if (page.length < PAGE_SIZE || documents.length >= total) return { documents, total, complete: true };
  }
  return { documents, total, complete: documents.length >= total };
}

/**
 * A search result with the field names used below. The search is asked for
 * fields by their index names (application_deadline_date) and has answered
 * with camelCase ones (applicationDeadline); either is read, so a change
 * between the two doesn't quietly empty a field. A date given as a unix
 * timestamp in a string ("1796000000") becomes a number.
 */
function normalise(doc) {
  const get = (...names) => names.map((n) => doc?.[n]).find((v) => v !== undefined && v !== null && v !== "");
  const timestamp = (v) => (typeof v === "string" && /^\d{9,13}$/.test(v.trim()) ? Number(v) : v);
  const type = get("opportunityType", "opportunity_type");
  const organisation = get("parent_organisation_title");
  return {
    ...doc,
    title: typeof get("title") === "string" ? get("title") : undefined,
    path: get("path", "url"),
    applicationUrl: get("applicationUrl", "application_url"),
    applicationDeadline: timestamp(get("applicationDeadline", "application_deadline_date")),
    startDate: timestamp(get("startDate", "event_start_date")),
    opportunityType: type === undefined ? undefined : [type].flat(),
    sourceOrganisationName: get("sourceOrganisationName", "source_organisation_name"),
    organisation: doc?.organisation ?? (organisation ? { title: organisation } : undefined),
  };
}

/** A TargetJobs page's full address (the search gives a path, or sometimes the whole address). */
function siteUrl(path) {
  return /^https?:\/\//i.test(path) ? path : SITE + path;
}

// The firm's own application page when TargetJobs has it, else the listing.
// The listing is the backup if the firm's page goes (see checkLinks).
function linkOf(doc) {
  // On GTI's sites "/apply" is a blank sign-up form; "/viewdetails" is the job (FCC Environment's).
  const direct = cleanUrl(doc.applicationUrl)?.replace(/^(https:\/\/[^/]*groupgti\.com\/.+)\/apply\/?$/i, "$1/viewdetails");
  return direct ? { url: direct, direct: true, fallbacks: [siteUrl(doc.path)] } : { url: siteUrl(doc.path) };
}

// Names TargetJobs sometimes gives for a job fed in from a firm's
// recruitment platform: the platform's, or its careers site's, not the firm's.
const PLATFORM_NAME = /^(talent ?brew|candidate experience site|workday|.+ careers|.+ campus recruiting)$/i;

function companyOf(doc) {
  // Its employer, else the name the job was fed in under. Either can be the
  // board's number rather than a name ("3173", for a job on
  // 3173.pinpointhq.com): then the firm whose board it is, where the watcher
  // knows it, else no name, as when TargetJobs gives none.
  const name = [doc.organisation?.title, doc.sourceOrganisationName].map((n) => n?.trim()).find(namesAFirm);
  if (!name) return companyAtLink(doc.applicationUrl) ?? "Unknown company";
  if (PLATFORM_NAME.test(name)) return companyAtLink(doc.applicationUrl) ?? name.replace(/ (careers|campus recruiting)$/i, "");
  // Or a name made from the board's address ("Mgpru Mandgprudential" for
  // mgpru.wd3.myworkdayjobs.com/mandgprudential, "Lloydsbankinggroup"):
  // the firm's own name, where the watcher knows the board.
  return (addressName(name, doc.applicationUrl) && companyAtLink(doc.applicationUrl)) || name;
}

function addressName(name, url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const squash = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  // The board's host and site, not the job's own title (which names the firm).
  const board = squash(`${u.hostname} ${u.pathname.split("/").filter((p) => p && !/^[a-z]{2}-[A-Z]{2}$/.test(p))[0] ?? ""}`);
  const words = name.split(/\s+/);
  return (words.length === 1 && name.length >= 12) || words.every((w) => squash(w).length > 2 && board.includes(squash(w)));
}
