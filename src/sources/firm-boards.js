import { fetchJson, mapWithConcurrency } from "../http.js";
import { isFirstYearTitle, isUkLocation, kindFromTitle } from "../filters.js";
import { fromText } from "../application.js";

// Smaller trading firms, hedge funds and boutiques often post spring/insight
// programmes on their own careers pages before (or instead of) any
// aggregator. These are the ones whose careers pages run on an applicant
// tracking system with a public JSON API. To add a firm, find the board slug
// in its careers page URL (boards.greenhouse.io/<slug>, jobs.lever.co/<slug>,
// jobs.ashbyhq.com/<slug>).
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
];

// Each returns [{ id, title, location, url, description }], where
// description is a function, since Greenhouse needs a request per job and
// only the few matching jobs need it.
const ADAPTERS = {
  async greenhouse(slug) {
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
  async lever(slug) {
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
  async ashby(slug) {
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    return data.jobs.map((j) => ({
      id: j.id,
      title: j.title,
      location: j.location,
      url: j.jobUrl,
      description: async () => j.descriptionHtml ?? j.descriptionPlain,
    }));
  },
};

export default {
  id: "firm-boards",
  name: "Firms' own careers pages",

  async fetch() {
    const failures = [];
    const perBoard = await mapWithConcurrency(BOARDS, 6, async (board) => {
      try {
        const jobs = await ADAPTERS[board.ats](board.slug);
        const matching = jobs.filter((j) => isFirstYearTitle(j.title) && isUkLocation(j.location));
        return Promise.all(
          matching.map(async (j) => ({
            id: `${board.ats}-${board.slug}-${j.id}`,
            company: board.company,
            title: j.title.trim(),
            url: j.url,
            direct: true,
            fallbacks: j.fallbacks,
            kind: kindFromTitle(j.title),
            details: j.location ?? "",
            application: fromText(await j.description().catch(() => null)),
          })),
        );
      } catch (err) {
        failures.push(`${board.company} (${board.ats}/${board.slug}): ${err.message}`);
        return [];
      }
    });

    if (failures.length === BOARDS.length) {
      throw new Error(`every careers page failed, e.g. ${failures[0]}`);
    }
    return { entries: perBoard.flat(), warnings: failures };
  },
};
