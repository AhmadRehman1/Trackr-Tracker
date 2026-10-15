import { fetchJson } from "../http.js";
import {
  academicStartYear,
  eligibilityExcludesFirstYears,
  hasFirstYearSignal,
  isFirstYearTitle,
  isForWomen,
  isUnwantedTitle,
  kindFromTitle,
} from "../filters.js";
import { monthRangeIsOver, monthYearIsOver, parseDayMonthYear, singleDate, spellMonthYear, toIsoDate } from "../dates.js";
import { fromTrackr } from "../application.js";
import { TRACKR_PAGE, cleanUrl } from "../links.js";

const API_URL = "https://api.the-trackr.com/programmes";

// The Trackr's own JSON API (the same endpoint its Angular frontend calls).
// Besides the spring weeks list, it files some smaller firms' spring weeks
// under internships (e.g. "Maven Securities — Trading Spring Week"), and its
// events feed has first-year insight days, so those are checked too.
const FEEDS = [
  { type: "spring-weeks", kind: "Spring week", keep: () => true },
  {
    type: "events",
    kind: "Event",
    keep: (p) => !eligibilityExcludesFirstYears(p.eligibility) && !isUnwantedTitle(p.name),
  },
  { type: "summer-internships", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name) },
  { type: "off-cycle-internships", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name) },
  // Its tech list has the banks' and trading firms' technology spring weeks.
  { industry: "Tech", type: "spring-weeks", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name) },
  { industry: "Tech", type: "events", kind: "Event", keep: (p) => isFirstYearTitle(p.name) && !eligibilityExcludesFirstYears(p.eligibility) },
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
      const params = new URLSearchParams({ region: "UK", industry: feed.industry ?? "Finance", season, type: feed.type });
      const data = await fetchJson(`${API_URL}?${params}`);
      const programmes = data.programmes ?? [];

      if (feed.type === "spring-weeks" && !feed.industry && programmes.length === 0) {
        throw new Error(
          `Trackr returned zero spring weeks for season ${season} - something's likely wrong upstream or the query params need adjusting`,
        );
      }

      for (const p of programmes) {
        const company = p.company?.name ?? p.companyId ?? "Unknown company";
        companies.add(company);
        const name = `${company}|${p.name.trim().toLowerCase()}`;
        // The season is in the query, so a stale year in a name ("2026 STEM into Spring") is just an old name.
        if (!feed.keep(p) || isUnwantedTitle(p.name, new Date(), { season }) || isOver(p, today)) continue;
        if (entries.has(p.id) || seenNames.has(name)) continue;
        // The Trackr's note says it isn't for first years after all.
        if (NOT_FOR_FIRST_YEARS.test(fromTrackr(p)?.note ?? "")) continue;
        const kind = feed.kind === "Event" ? "Event" : kindFromTitle(p.name, feed.kind);
        // Its spring weeks list also has summer internships, some only speculative
        // ("Investment Banking Summer Intern"): kept only if something says first years can apply.
        if (kind === "Internship" && !hasFirstYearSignal(p.name, `${p.eligibility ?? ""} ${p.notes ?? ""}`)) continue;
        seenNames.add(name);
        // "20 Oct 26", or "25 Mar" without a year.
        const eventDate = singleDate(p.eventDate);
        entries.set(p.id, {
          id: p.id,
          company,
          title: p.name,
          // Not open yet: no application link, so the firm's careers page.
          url: cleanUrl(p.url) || cleanUrl(p.company?.careersSite) || TRACKR_PAGE,
          opening: cleanUrl(p.url) ? null : { opens: day(p.openingDate), lastYear: day(p.lastYearOpening) },
          kind,
          deadline: toIsoDate(p.closingDate),
          eventDate,
          // Unparsed event dates are ranges like "Sep - Nov"; still worth showing.
          details: [eligibilityLabel(p), !eventDate && spellMonthYear(p.eventDate), formatLabel(p.format)].filter(Boolean).join(" · "),
          application: fromTrackr(p),
        });
      }
    }

    return { entries: [...entries.values()], companies };
  },
};

// "Open to penultimate-year students", "Requires 2027/28 placement year as part of course".
const NOT_FOR_FIRST_YEARS = /\bopen (?:only )?to penultimate|penultimate[- ]years? (?:students )?only|requires? [^.]{0,40}placement year/i;

/** The eligibility tag ("Black Heritage", "Women"), with "Women" added for a women's programme that has none. */
function eligibilityLabel(p) {
  if (p.eligibility) return p.eligibility;
  return isForWomen(p.name) ? "Women" : null;
}

function day(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/** Applications closed, or (for events) the event date has passed. */
function isOver(p, today) {
  if (p.closingDate && p.closingDate.slice(0, 10) < today) return true;
  const eventDay = singleDate(p.eventDate);
  if (eventDay !== null) return eventDay < today;
  // "Sep - Oct": a series whose last month has passed.
  // "Sep - Oct": a series whose last month has passed; "Oct 26": that month has passed.
  const at = new Date(`${today}T12:00:00Z`);
  return monthRangeIsOver(p.eventDate, at) || monthYearIsOver(p.eventDate, at);
}

// Events' format: "In-Person", "Remote", "Various".
function formatLabel(format) {
  if (format === "In-Person") return "In person";
  if (format === "Remote") return "Online";
  return null;
}
