import { fetchJson } from "../http.js";
import {
  academicStartYear,
  eligibilityExcludesFirstYears,
  hasFirstYearSignal,
  isFirstYearTitle,
  isForWomen,
  isUnwantedForAnyYear,
  notForStudents,
  isUnwantedTitle,
  kindByLength,
  kindFromTitle,
} from "../filters.js";
import { monthRangeIsOver, monthYearIsOver, parseDayMonthYear, singleDate, spellMonthYear, today as londonToday, toIsoDate } from "../dates.js";
import { fromTrackr } from "../application.js";
import { readYears } from "../years.js";
import { cleanUrl, isTrackrLink } from "../links.js";
import { addSectors } from "../sectors.js";

const API_URL = "https://api.the-trackr.com/programmes";

// The Trackr's own JSON API (the same endpoint its Angular frontend calls).
// Besides the spring weeks list, it files some smaller firms' spring weeks
// under internships (e.g. "Maven Securities — Trading Spring Week"), and its
// events feed has first-year insight days, so those are checked too.
//
// `keep` picks out what's for first years (spring weeks and the like), which
// gets `kind`. A feed with `wide` also lists everything else in it under
// that kind: summer and off-cycle internships and placement years, which are
// mostly for penultimate-year students. An `optional` feed that can't be
// read is a warning, not a failed check.
//
// `sectors`: which of the site's lists its programmes are in (UK Finance
// unless it says). The Tech list's are in UK Tech; the ones at banks, trading
// firms and the like are in UK Finance as well (src/sectors.js sectorsFromTags).
const TECH = ["tech"];
const FEEDS = [
  { type: "spring-weeks", kind: "Spring week", keep: () => true },
  {
    type: "events",
    kind: "Event",
    keep: (p) => !eligibilityExcludesFirstYears(p.eligibility) && !isUnwantedTitle(p.name),
  },
  { type: "summer-internships", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name), wide: "Summer internship" },
  { type: "off-cycle-internships", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name), wide: "Off-cycle internship" },
  { type: "industrial-placements", keep: () => false, wide: "Placement" },
  // Its tech list has the banks' and trading firms' technology spring weeks.
  { industry: "Tech", sectors: TECH, type: "spring-weeks", kind: "Spring week", keep: (p) => isFirstYearTitle(p.name) },
  { industry: "Tech", sectors: TECH, type: "events", kind: "Event", keep: (p) => isFirstYearTitle(p.name) && !eligibilityExcludesFirstYears(p.eligibility) },
  // Fetched only to learn which firms The Trackr covers at all, for the
  // "not on The Trackr" flag on other sources' listings.
  { type: "graduate-programmes", keep: () => false },
  // The tech list's internships and placements (banks' technology divisions, trading firms, tech firms).
  { industry: "Tech", sectors: TECH, type: "summer-internships", keep: () => false, wide: "Summer internship", optional: true },
  { industry: "Tech", sectors: TECH, type: "off-cycle-internships", keep: () => false, wide: "Off-cycle internship", optional: true },
  { industry: "Tech", sectors: TECH, type: "industrial-placements", keep: () => false, wide: "Placement", optional: true },
  // Law firms' vacation schemes. Its training contracts are left out, as graduate schemes are.
  { industry: "Law", sectors: ["law"], type: "vacation-schemes", keep: () => false, wide: "Vacation scheme", optional: true },
  // Engineering, and the science placements it files there.
  { industry: "Engineering", sectors: ["engineering"], type: "summer-internships", keep: () => false, wide: "Summer internship", optional: true },
  { industry: "Engineering", sectors: ["engineering"], type: "industrial-placements", keep: () => false, wide: "Placement", optional: true },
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
    const today = londonToday();
    const entries = new Map();
    const companies = new Set();
    // Some programmes are listed under two types with different ids.
    const seenNames = new Map();
    const warnings = [];
    // Set when an optional feed couldn't be read: then none of The Trackr's
    // listings count as closed for being missing today (see fullyLoaded).
    let partial = false;

    for (const feed of FEEDS) {
      const params = new URLSearchParams({ region: "UK", industry: feed.industry ?? "Finance", season, type: feed.type });
      let data;
      try {
        data = await fetchJson(`${API_URL}?${params}`);
      } catch (err) {
        if (!feed.optional) throw err;
        warnings.push(`couldn't read its ${feed.industry ?? "Finance"} ${feed.type} list (${err.message})`);
        partial = true;
        continue;
      }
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
        if (isOver(p, today)) continue;
        const sectors = feed.sectors ?? ["finance"];
        // Listed already, from another of its lists: it's in both.
        const listed = entries.get(p.id) ?? seenNames.get(name);
        if (listed) {
          if (feed.wide || feed.kind) {
            addSectors(listed, sectors);
            if (sectors.includes("finance")) listed.financeList = true;
          }
          continue;
        }
        // For first years (a spring week, an insight day...), or else, on a
        // wide feed, an internship or placement for other years.
        let kind = firstYearKind(feed, p, season);
        let wide = false;
        if (!kind && feed.wide) {
          if (isUnwantedForAnyYear(p.name, new Date(), { season, sectors }) || notForStudents(p.name)) continue;
          // Filed with the internships, but called a spring week ("Trading Spring Week 2027"): it's one.
          if (/\bspring\s*weeks?\b/i.test(p.name)) kind = "Spring week";
          else {
            kind = kindByLength(feed.wide, p.name, p.notes);
            wide = true;
          }
        }
        if (!kind) continue;
        // The firm's own link: never one of The Trackr's own pages (app.the-trackr.com),
        // which only sends students back to The Trackr. With no link to the firm, it's left out.
        const ownUrl = firmLink(p.url);
        const url = ownUrl || firmLink(p.company?.careersSite);
        if (!url) continue;
        // "20 Oct 26", or "25 Mar" without a year.
        const eventDate = singleDate(p.eventDate);
        const entry = {
          id: p.id,
          company,
          title: p.name,
          // Not open yet: no application link, so the firm's careers page.
          url,
          // Open once The Trackr has an application link, even one to its own
          // page: `url` is then the firm's careers page, since a Trackr page is never shown.
          opening: (ownUrl || cleanUrl(p.url)) ? null : { opens: day(p.openingDate), lastYear: lastRound(p.lastYearOpening, today) },
          kind,
          sectors: [...sectors],
          ...(sectors.includes("finance") && { financeList: true }),
          // An internship or placement from a wide feed (see FEEDS).
          ...(wide && { wide: true }),
          deadline: toIsoDate(p.closingDate),
          eventDate,
          // Unparsed event dates are ranges like "Sep - Nov"; still worth showing.
          details: [eligibilityLabel(p), !eventDate && spellMonthYear(p.eventDate), formatLabel(p.format)].filter(Boolean).join(" · "),
          application: fromTrackr(p),
          // Who can apply, when its eligibility or notes say ("Class of 2028", "Open to first-year students").
          years: readYears([p.eligibility, p.notes].filter(Boolean).join(". "), new Date(), "trackr"),
        };
        entries.set(p.id, entry);
        seenNames.set(name, entry);
      }
    }

    return { entries: [...entries.values()], companies, warnings, partial };
  },
};

/** A cleaned link to the firm, or null for none or for one of The Trackr's own pages. */
function firmLink(url) {
  const clean = cleanUrl(url);
  return clean && !isTrackrLink(clean) ? clean : null;
}

/** The kind of a programme that's for first years, or null if it isn't one. */
function firstYearKind(feed, p, season) {
  // The season is in the query, so a stale year in a name ("2026 STEM into Spring") is just an old name.
  if (!feed.keep(p) || isUnwantedTitle(p.name, new Date(), { season })) return null;
  // The Trackr's note says it isn't for first years after all.
  if (NOT_FOR_FIRST_YEARS.test(fromTrackr(p)?.note ?? "")) return null;
  const kind = feed.kind === "Event" ? "Event" : kindFromTitle(p.name, feed.kind);
  // Its spring weeks list also has summer internships, some only speculative
  // ("Investment Banking Summer Intern"): kept only if something says first years can apply.
  if (kind === "Internship" && !hasFirstYearSignal(p.name, `${p.eligibility ?? ""} ${p.notes ?? ""}`)) return null;
  return kind;
}

// "Open to penultimate-year students", "Requires 2027/28 placement year as part of course".
const NOT_FOR_FIRST_YEARS = /\bopen (?:only )?to penultimate|penultimate[- ]years? (?:students )?only|requires? [^.]{0,40}placement year/i;

/** The eligibility tag ("Black Heritage", "Women"), with "Women" added for a women's programme that has none. */
function eligibilityLabel(p) {
  if (p.eligibility) return p.eligibility;
  return isForWomen(p.name) ? "Women" : null;
}

function day(value) {
  return toIsoDate(value);
}

/** A day in the last two years or so, else null: a mistyped year ("1025-09-22") isn't a date to plan by. */
function recentDay(value, today) {
  const iso = day(value);
  return iso && Math.abs(Number(iso.slice(0, 4)) - Number(today.slice(0, 4))) <= 2 ? iso : null;
}

/**
 * The day it opened last year, for "last year it opened 28 Oct". A day in
 * this round isn't last year's: 384 of the engineering list's all say 4
 * September 2026, the day they were added.
 */
function lastRound(value, today) {
  const iso = recentDay(value, today);
  return iso && iso < `${academicStartYear(new Date(`${today}T12:00:00Z`))}-08-01` ? iso : null;
}

/** Applications closed, or (for events) the event date has passed. */
function isOver(p, today) {
  const closes = toIsoDate(p.closingDate);
  if (closes && closes < today) return true;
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
