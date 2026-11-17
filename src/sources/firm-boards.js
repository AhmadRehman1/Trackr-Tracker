import { fetchJson, mapWithConcurrency } from "../http.js";
import { isFirstYearTitle, isUkLocation, kindFromTitle, studentRoleKind } from "../filters.js";
import { fromText } from "../application.js";
import { deadlineFromText } from "../dates.js";

// Smaller trading firms, hedge funds and boutiques often post spring/insight
// programmes on their own careers pages before (or instead of) any
// aggregator. These are the ones whose careers pages run on an applicant
// tracking system with a public JSON API. To add a firm, find the board in
// its careers page URL: boards.greenhouse.io/<slug>, jobs.lever.co/<slug>,
// jobs.ashbyhq.com/<slug>, jobs.smartrecruiters.com/<slug>,
// <tenant>.wd<N>.myworkdayjobs.com/<site>, or <host>/hcmUI/CandidateExperience/en/sites/<site>
// (Oracle).
const BOARDS = [
  { ats: "greenhouse", slug: "akunacapital", company: "Akuna Capital" },
  { ats: "greenhouse", slug: "capstoneinvestmentadvisors", company: "Capstone Investment Advisors" },
  { ats: "greenhouse", slug: "drweng", company: "DRW" },
  { ats: "greenhouse", slug: "exoduspoint", company: "ExodusPoint" },
  { ats: "greenhouse", slug: "fiveringsllc", company: "Five Rings" },
  { ats: "greenhouse", slug: "flowtraders", company: "Flow Traders" },
  { ats: "greenhouse", slug: "generalatlantic", company: "General Atlantic" },
  { ats: "greenhouse", slug: "gsacapital", company: "GSA Capital" },
  { ats: "greenhouse", slug: "imc", company: "IMC Trading" },
  { ats: "greenhouse", slug: "janestreet", company: "Jane Street" },
  { ats: "greenhouse", slug: "jumptrading", company: "Jump Trading" },
  { ats: "greenhouse", slug: "lincolninternational", company: "Lincoln International" },
  { ats: "greenhouse", slug: "liontree", company: "LionTree" },
  { ats: "greenhouse", slug: "mako", company: "Mako Trading" },
  { ats: "greenhouse", slug: "mangroup", company: "Man Group" },
  { ats: "greenhouse", slug: "marshallwace", company: "Marshall Wace" },
  { ats: "greenhouse", slug: "oldmissioncapital", company: "Old Mission" },
  { ats: "greenhouse", slug: "point72", company: "Point72" },
  { ats: "greenhouse", slug: "quadraturecapital", company: "Quadrature Capital" },
  { ats: "greenhouse", slug: "quberesearchandtechnologies", company: "Qube Research & Technologies" },
  { ats: "greenhouse", slug: "schonfeld", company: "Schonfeld" },
  { ats: "greenhouse", slug: "squarepointcapital", company: "Squarepoint Capital" },
  { ats: "greenhouse", slug: "stepstone", company: "StepStone Group" },
  { ats: "greenhouse", slug: "towerresearchcapital", company: "Tower Research Capital" },
  { ats: "greenhouse", slug: "virtu", company: "Virtu Financial" },
  { ats: "greenhouse", slug: "wehrtyou", company: "Hudson River Trading" },
  { ats: "greenhouse", slug: "winton", company: "Winton" },
  { ats: "greenhouse", slug: "xtxmarketstechnologies", company: "XTX Markets" },
  { ats: "lever", slug: "raine", company: "The Raine Group" },
  { ats: "greenhouse", slug: "aqr", company: "AQR Capital Management" },
  { ats: "greenhouse", slug: "dvtrading", company: "DV Trading" },
  { ats: "greenhouse", slug: "optiverus", company: "Optiver" },
  { ats: "greenhouse", slug: "williamblair", company: "William Blair" },
  { ats: "greenhouse", slug: "chicagotrading", company: "Chicago Trading Company" },
  { ats: "greenhouse", slug: "genevatrading", company: "Geneva Trading" },
  { ats: "greenhouse", slug: "pdtpartners", company: "PDT Partners" },
  { ats: "greenhouse", slug: "lmr", company: "LMR Partners" },
  { ats: "greenhouse", slug: "xantium", company: "Xantium" },
  { ats: "greenhouse", slug: "eclipsetrading", company: "Eclipse Trading" },
  { ats: "greenhouse", slug: "rothesaylife", company: "Rothesay" },
  { ats: "greenhouse", slug: "monzo", company: "Monzo" },
  { ats: "greenhouse", slug: "tide", company: "Tide" },
  { ats: "greenhouse", slug: "ebury", company: "Ebury" },
  { ats: "greenhouse", slug: "stripe", company: "Stripe" },
  { ats: "lever", slug: "belvederetrading", company: "Belvedere Trading" },
  { ats: "lever", slug: "zopa", company: "Zopa" },
  { ats: "ashby", slug: "trading212", company: "Trading 212" },
  { ats: "ashby", slug: "clearbank", company: "ClearBank" },
  { ats: "ashby", slug: "oaknorth", company: "OakNorth" },
  { ats: "smartrecruiters", slug: "Wise", company: "Wise" },
  { ats: "smartrecruiters", slug: "Experian", company: "Experian" },
  { ats: "smartrecruiters", slug: "IQEQ", company: "IQ-EQ" },
  { ats: "smartrecruiters", slug: "Shawbrook", company: "Shawbrook" },
  // Banks, asset managers, insurers and others on Workday: <tenant>.wd<N>.myworkdayjobs.com/<site>.
  ...workday([
    ["mmc", 1, "Careers", "Marsh McLennan"],
    ["mufgub", 3, "MUFG-Careers", "MUFG"],
    ["citi", 5, "2", "Citi"],
    ["ms", 5, "External", "Morgan Stanley"],
    ["barclays", 3, "External_Career_Site_Barclays", "Barclays"],
    ["db", 3, "DBWebSite", "Deutsche Bank"],
    ["santander", 3, "santandercareers", "Santander"],
    ["lbg", 3, "lbg_Careers", "Lloyds Banking Group"],
    ["rbs", 3, "RBS", "NatWest Group"],
    ["statestreet", 1, "Global", "State Street"],
    ["ntrs", 1, "northerntrust", "Northern Trust"],
    ["wf", 1, "WellsFargoJobs", "Wells Fargo"],
    ["rbc", 3, "RBCGLOBAL1", "RBC Capital Markets"],
    ["bmo", 3, "Campus", "BMO"],
    ["td", 3, "TD_Bank_Careers", "TD Securities"],
    ["mq", 3, "CareersatMQ", "Macquarie Group"],
    ["rothschildandco", 3, "Rothschildandco_Lateral", "Rothschild & Co"],
    ["moelis", 1, "Experienced-Hires", "Moelis & Company"],
    ["hl", 1, "Campus", "Houlihan Lokey"],
    ["pjtpartners", 1, "Careers", "PJT Partners"],
    ["blackstone", 1, "Blackstone_Careers", "Blackstone"],
    ["carlyle", 1, "Carlyle", "Carlyle"],
    ["blackrock", 1, "BlackRock_Professional", "BlackRock"],
    ["fil", 3, "001", "Fidelity International"],
    ["pimco", 1, "pimco-careers", "PIMCO"],
    ["abrdn", 3, "abrdn", "abrdn"],
    ["mgpru", 3, "mandgprudential", "M&G"],
    ["jupiteram", 3, "Jupiter_Careers", "Jupiter Asset Management"],
    ["wellington", 5, "Campus", "Wellington Management"],
    ["ameriprise", 5, "Ameriprise", "Columbia Threadneedle"],
    ["gresearch", 103, "G-Research", "G-Research"],
    ["brevanhoward", 3, "BH_ExternalCareers", "Brevan Howard"],
    ["aviva", 1, "External", "Aviva"],
    ["hiscox", 3, "Hiscox_External_Site", "Hiscox"],
    ["aig", 1, "aig", "AIG"],
    ["lseg", 3, "Careers", "LSEG"],
    ["spgi", 5, "SPGI_Careers", "S&P Global"],
    ["cmegroup", 1, "cme_careers", "CME Group"],
    ["mastercard", 1, "Campus", "Mastercard"],
    ["visa", 5, "Visa", "Visa"],
    ["hargreaveslansdown", 3, "hargreaveslansdown", "Hargreaves Lansdown"],
    ["fticonsulting", 108, "fticonsultingcareers", "FTI Consulting"],
    ["accenture", 103, "accentureCareers", "Accenture"],
  ]),
  // Oracle Recruiting Cloud. The API accepts any site number, so take it from the careers page's links.
  { ats: "oracle", slug: "jpmc", host: "jpmc.fa.oraclecloud.com", site: "CX_1001", locationId: "300000000289276", company: "J.P. Morgan" },
  { ats: "oracle", slug: "bny", host: "eofe.fa.us2.oraclecloud.com", site: "BNY-Careers", company: "BNY" },
  { ats: "oracle", slug: "lazard", host: "icbpjb.fa.ocs.oraclecloud.com", site: "LazardProfessionalCareers", company: "Lazard" },
  { ats: "oracle", slug: "schroders", host: "ekbq.fa.em2.oraclecloud.com", site: "CX_2", company: "Schroders" },
  { ats: "oracle", slug: "bankofengland", host: "eoff.fa.em1.ukg.oraclecloud.com", site: "CX_1001", company: "Bank of England" },
  // Goldman's own campus jobs site (higher.gs.com).
  { ats: "goldman", slug: "gs", company: "Goldman Sachs" },
];

// Programmes a firm runs from a page of its own rather than a job board,
// checked by hand. Listed until `until` (the end of that season) unless the
// page is updated; the daily link check swaps the link if the page moves.
export const PROGRAMMES = [
  {
    id: "goldman-get-set",
    company: "Goldman Sachs",
    title: "Get Set for GS Spring Insight Programme",
    url: "https://www.goldmansachs.com/careers/students/programs/emea/get-set-for-gs-spring-insight-programme.html",
    kind: "Spring week",
    // Opened 15 Aug 2026; no fixed closing date.
    details: "For first years on a 3-year degree · London, Birmingham · Rolling deadline",
    until: "2027-03-31",
  },
];

/** The hand-checked programme pages still in season. They aren't on The Trackr. */
export function programmePages(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return PROGRAMMES.filter((p) => today <= p.until).map(({ until, ...p }) => ({ ...p, direct: true, deadline: null, notOnTrackr: true }));
}

function workday(rows) {
  return rows.map(([tenant, wd, site, company]) => ({ ats: "workday", slug: tenant, wd, site, company }));
}

// Big employers' boards hold thousands of jobs, so they're searched with
// these words, and only titles for students are looked at closely.
const SEARCHES = ["insight", "spring", "discovery", "open day", "internship", "summer analyst", "off-cycle", "placement"];

/** True for a first-year programme, or a student internship or placement. */
function forStudents(title) {
  return isFirstYearTitle(title) || !!studentRoleKind(title);
}

/**
 * A closing date that looks real. Sites put far-future placeholders in, so
 * those are ignored; past dates are real (the posting has closed) and kept.
 */
function plausibleDeadline(value) {
  const iso = typeof value === "string" ? value.slice(0, 10) : null;
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const days = (Date.parse(iso) - Date.now()) / 86_400_000;
  return days >= -365 && days <= 300 ? iso : null;
}

/** "LONDON, LONDON, United Kingdom" -> "London, United Kingdom". */
function tidyPlace(text) {
  const parts = (text ?? "").split(/,\s*/).map((p) => (p === p.toUpperCase() ? p.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : p));
  return [...new Set(parts)].join(", ");
}

/** Search results for each word, without repeats. */
async function searchAll(search) {
  const byId = new Map();
  for (const word of SEARCHES) for (const job of await search(word)) if (!byId.has(job.id)) byId.set(job.id, job);
  return [...byId.values()];
}

// Each returns [{ id, title, location, url, description }], where
// description is a function, since Greenhouse needs a request per job and
// only the few matching jobs need it.
const ADAPTERS = {
  async greenhouse({ slug }) {
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    return data.jobs.map((j) => ({
      id: j.id,
      title: j.title,
      location: j.location?.name,
      url: j.absolute_url,
      // Some firms' own job pages break; Greenhouse's application form always works.
      fallbacks: [`https://boards.greenhouse.io/embed/job_app?for=${slug}&token=${j.id}`],
      description: async () => (await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${j.id}`)).content,
    }));
  },
  async lever({ slug }) {
    const data = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    return data.map((j) => ({
      id: j.id,
      title: j.text,
      location: j.categories?.location,
      url: j.hostedUrl,
      description: async () =>
        [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${l.content}`), j.additionalPlain].join("\n"),
    }));
  },
  async ashby({ slug }) {
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    return data.jobs.map((j) => ({
      id: j.id,
      title: j.title,
      location: j.location,
      url: j.jobUrl,
      description: async () => j.descriptionHtml ?? j.descriptionPlain,
    }));
  },
  async smartrecruiters({ slug }) {
    const api = `https://api.smartrecruiters.com/v1/companies/${slug}/postings`;
    const jobs = await searchAll(async (q) => (await fetchJson(`${api}?${new URLSearchParams({ q, country: "gb", limit: "100" })}`)).content ?? []);
    return jobs.map((j) => ({
      id: j.id,
      title: j.name,
      location: j.location?.fullLocation ?? j.location?.city ?? "United Kingdom",
      url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
      description: async () => {
        const sections = (await fetchJson(`${api}/${j.id}`)).jobAd?.sections ?? {};
        return Object.values(sections).map((section) => section?.text ?? "").join("\n");
      },
    }));
  },
  async workday({ slug: tenant, wd, site }) {
    const base = `https://${tenant}.wd${wd}.myworkdayjobs.com`;
    const api = `${base}/wday/cxs/${tenant}/${site}`;
    const found = await searchAll(async (searchText) => {
      const data = await fetchJson(`${api}/jobs`, { method: "POST", body: { appliedFacets: {}, limit: 20, offset: 0, searchText } });
      return (data.jobPostings ?? []).filter((j) => j.externalPath).map((j) => ({ ...j, id: j.externalPath }));
    });
    // The list only says "2 Locations" for some jobs; each job's own page
    // has its places and country, and the description.
    const jobs = [];
    for (const j of found.filter((j) => forStudents(j.title))) {
      const info = (await fetchJson(`${api}${j.externalPath}`)).jobPostingInfo ?? {};
      jobs.push({
        id: info.jobReqId ?? j.bulletFields?.[0] ?? j.externalPath,
        title: j.title,
        location: [info.location ?? j.locationsText, ...(info.additionalLocations ?? []), info.country?.descriptor].filter(Boolean).join(", "),
        url: info.externalUrl || `${base}/${site}${j.externalPath}`,
        deadline: plausibleDeadline(info.endDate),
        description: async () => info.jobDescription,
      });
    }
    return jobs;
  },
  async goldman() {
    // The same query its search page sends; campus roles only, every page.
    const query = `query GetCampusRoles($searchQueryInput: RoleSearchQueryInput!) {
      roleSearch(searchQueryInput: $searchQueryInput) { totalCount items { roleId jobTitle locations { city country } } }
    }`;
    const roles = [];
    for (let page = 0; page < 10; page++) {
      const variables = { searchQueryInput: { page: { pageSize: 100, pageNumber: page }, sort: null, filters: [], experiences: ["CAMPUS"], searchTerm: "" } };
      const data = await fetchJson("https://api-higher.gs.com/gateway/api/v1/graphql", {
        method: "POST",
        headers: { Origin: "https://higher.gs.com" },
        body: { operationName: "GetCampusRoles", variables, query },
      });
      const items = data.data?.roleSearch?.items ?? [];
      roles.push(...items);
      if (items.length < 100) break;
    }
    return roles.map((r) => ({
      id: r.roleId,
      title: r.jobTitle,
      location: [...new Set((r.locations ?? []).flatMap((l) => [l.city, l.country]).filter(Boolean))].join(", "),
      url: `https://higher.gs.com/roles/${String(r.roleId).split("_")[0]}`,
      description: async () => null,
    }));
  },
  async oracle({ host, site, locationId }) {
    const api = `https://${host}/hcmRestApi/resources/latest`;
    const jobs = await searchAll(async (word) => {
      const finder = [`siteNumber=${site}`, "limit=25", "offset=0", `keyword="${word}"`, locationId && `locationId=${locationId}`, "sortBy=RELEVANCY"]
        .filter(Boolean)
        .join(",");
      const data = await fetchJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;${encodeURI(finder)}`);
      return (data.items?.[0]?.requisitionList ?? []).filter((j) => j.PrimaryLocationCountry === "GB").map((j) => ({ ...j, id: j.Id }));
    });
    return jobs.map((j) => ({
      id: j.Id,
      title: j.Title,
      location: tidyPlace(j.PrimaryLocation),
      url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${j.Id}`,
      details: async () => {
        const finder = encodeURI(`ById;Id="${j.Id}",siteNumber=${site}`);
        return (await fetchJson(`${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`)).items?.[0] ?? {};
      },
    }));
  },
};

export default {
  id: "firm-boards",
  name: "Firms' own careers pages",

  async fetch() {
    const failures = [];
    const failedPrefixes = [];
    const perBoard = await mapWithConcurrency(BOARDS, 6, async (board) => {
      try {
        const jobs = await ADAPTERS[board.ats](board);
        const matching = jobs.filter((j) => forStudents(j.title) && isUkLocation(j.location));
        return Promise.all(
          matching.map(async (j) => {
            // Oracle has the description and closing date on the job's own record.
            const more = j.details ? await j.details().catch(() => ({})) : null;
            const description = more ? more.ExternalDescriptionStr : await j.description().catch(() => null);
            return {
              id: `${board.ats}-${board.slug}-${j.id}`,
              company: board.company,
              title: j.title.trim(),
              url: j.url,
              direct: true,
              fallbacks: j.fallbacks,
              // A first-year programme, or else an internship or placement (`wide`, see src/index.js).
              ...(isFirstYearTitle(j.title) ? { kind: kindFromTitle(j.title) } : { kind: studentRoleKind(j.title), wide: true }),
              // The posting's own closing date, else one written in its description.
              deadline: j.deadline ?? plausibleDeadline(more?.ExternalPostedEndDate) ?? deadlineFromText(description),
              details: j.location ?? "",
              application: fromText(description ?? null),
            };
          }),
        );
      } catch (err) {
        failures.push(`${board.company} (${board.ats}/${board.slug}): ${err.message}`);
        failedPrefixes.push(`${board.ats}-${board.slug}-`);
        return [];
      }
    });

    if (failures.length === BOARDS.length) {
      throw new Error(`every careers page failed, e.g. ${failures[0]}`);
    }
    // `partial`: ids starting with these weren't checked today, so their
    // listings are kept as they were rather than counted as gone.
    return { entries: [...perBoard.flat(), ...programmePages()], warnings: failures, partial: failedPrefixes };
  },
};
