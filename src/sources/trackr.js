import { fetchJson } from "../http.js";
import { academicStartYear, eligibilityExcludesFirstYears, isFirstYearTitle, isUnwantedTitle } from "../filters.js";

const API_URL = "https://api.the-trackr.com/programmes";

// The Trackr's own JSON API (the same endpoint its Angular frontend calls).
// Besides the spring weeks list, it files some smaller firms' spring weeks
// under internships (e.g. "Maven Securities — Trading Spring Week"), and its
// events feed has first-year insight days, so those are checked too.
const FEEDS = [
  { type: "spring-weeks", keep: () => true },
  { type: "events", keep: (p) => !eligibilityExcludesFirstYears(p.eligibility) && !isUnwantedTitle(p.name) },
  { type: "summer-internships", keep: (p) => isFirstYearTitle(p.name) },
  { type: "off-cycle-internships", keep: (p) => isFirstYearTitle(p.name) },
  // Fetched only to learn which firms The Trackr covers at all, for the
  // "not on The Trackr" flag on other sources' listings.
  { type: "graduate-programmes", keep: () => false },
  { type: "industrial-placements", keep: () => false },
];

/** Trackr's season is the year the programmes run in, which rolls over in August. */
function currentSeason() {
  return process.env.TRACKR_SEASON || String(academicStartYear() + 1);
}

export default {
  id: "trackr",
  name: "The Trackr",

  async fetch() {
    const season = currentSeason();
    const today = new Date().toISOString().slice(0, 10);
    const entries = new Map();
    const companies = new Set();
    // Some programmes are listed under two types with different ids.
    const seenNames = new Set();

    for (const feed of FEEDS) {
      const params = new URLSearchParams({ region: "UK", industry: "Finance", season, type: feed.type });
      const data = await fetchJson(`${API_URL}?${params}`);
      const programmes = data.programmes ?? [];

      if (feed.type === "spring-weeks" && programmes.length === 0) {
        throw new Error(
          `Trackr returned zero spring weeks for season ${season} - something's likely wrong upstream or the query params need adjusting`,
        );
      }

      for (const p of programmes) {
        const company = p.company?.name ?? p.companyId ?? "Unknown company";
        companies.add(company);
        const name = `${company}|${p.name.trim().toLowerCase()}`;
        if (!feed.keep(p) || isOver(p, today) || entries.has(p.id) || seenNames.has(name)) continue;
        seenNames.add(name);
        entries.set(p.id, {
          id: p.id,
          company,
          title: p.name,
          url: p.url || "https://app.the-trackr.com/uk-finance/spring-weeks",
          details: describe(p, feed.type),
        });
      }
    }

    return { entries: [...entries.values()], companies };
  },
};

/** Applications closed, or (for events) the event date has passed. */
function isOver(p, today) {
  if (p.closingDate && p.closingDate.slice(0, 10) < today) return true;
  const eventDay = parseEventDate(p.eventDate);
  return eventDay !== null && eventDay < today;
}

// Event dates are free text: "30 Nov 26", "27 Aug 2026", "Sep - Nov",
// "2026-27". Only single dates are parsed; anything else is kept.
function parseEventDate(text) {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{2}|\d{4})$/.exec(text?.trim() ?? "");
  if (!m) return null;
  const month = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[2].toLowerCase()) / 3;
  if (!Number.isInteger(month) || month < 0) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return new Date(Date.UTC(year, month, Number(m[1]))).toISOString().slice(0, 10);
}

function describe(p, type) {
  const parts = [];
  if (type === "events") parts.push(p.eventDate ? `Event: ${p.eventDate}` : "Event");
  else if (type !== "spring-weeks") parts.push("Listed under internships");
  if (p.eligibility) parts.push(p.eligibility);
  if (p.closingDate) parts.push(`Closes ${formatDate(p.closingDate)}`);
  return parts.join(" · ");
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
