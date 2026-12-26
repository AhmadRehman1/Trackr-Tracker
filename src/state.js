import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const STATE_PATH = new URL("../data/state.json", import.meta.url).pathname;

// Before multiple sources existed, ids were bare Trackr programme ids.
const LEGACY_SOURCE_ID = "trackr";

/**
 * Returns
 *   entries: Map<key, label> of previously-seen listings, keyed
 *            "<source id>:<entry id>", or null on first run
 *   done: Set<key> of listings ticked off in the tracker issue
 *   trackerIssue: the tracker issue's number, if one was created
 *   siteImported: whether those ticks have been moved to the tracker website
 *   lastDailyRun: the date (YYYY-MM-DD, UTC) of the last full run
 *   notOpen: Set<key> of listings that weren't open for applications yet
 *   widened: Set of source ids whose internships and placements have been
 *            through one run (until then they're added without announcing them);
 *            "<id>/sectors" once its UK Law and UK Engineering have been too
 *   years: { [key]: { at, first, quote } }: what each internship's or
 *          placement's own page said about first years (src/years.js), so
 *          each page is read once
 *   firstYearsOpen: { [key]: YYYY-MM-DD }: internships and placements first
 *          years can apply to, and the day each was found to (src/years.js)
 */
export async function loadState() {
  let raw;
  try {
    raw = await readFile(STATE_PATH, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return { entries: null, done: new Set(), trackerIssue: null, siteImported: false, lastDailyRun: null, notOpen: new Set(), widened: null, years: {}, firstYearsOpen: {} }; // first run: nothing to hold back
    throw err;
  }
  const { entries, done = [], trackerIssue = null, siteImported = false, lastDailyRun = null, notOpen = [], widened = [], years = {}, firstYearsOpen = {} } = JSON.parse(raw);
  return {
    entries: new Map(entries.map((e) => [e.id.includes(":") ? e.id : `${LEGACY_SOURCE_ID}:${e.id}`, e.label])),
    done: new Set(done),
    trackerIssue,
    siteImported,
    lastDailyRun,
    notOpen: new Set(notOpen),
    // Saved as `true` when only The Trackr's were listed.
    widened: new Set(widened === true ? ["trackr"] : Array.isArray(widened) ? widened : []),
    years: years && typeof years === "object" && !Array.isArray(years) ? years : {},
    firstYearsOpen: firstYearsOpen && typeof firstYearsOpen === "object" && !Array.isArray(firstYearsOpen) ? firstYearsOpen : {},
  };
}

const sortedKeys = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

/** Saves state, sorted so the committed file diffs cleanly. */
export async function saveState({ entries, done, trackerIssue, siteImported, lastDailyRun, notOpen = [], widened = [], years = {}, firstYearsOpen = {} }) {
  await mkdir(dirname(STATE_PATH), { recursive: true });
  const payload = {
    updatedAt: new Date().toISOString(),
    trackerIssue: trackerIssue ?? null,
    ...(siteImported ? { siteImported: true } : {}),
    ...(lastDailyRun ? { lastDailyRun } : {}),
    ...(widened.length > 0 ? { widened: [...widened].sort() } : {}),
    done: [...done].sort(),
    ...(notOpen.length > 0 ? { notOpen: [...notOpen].sort() } : {}),
    entries: [...entries].sort((a, b) => a.id.localeCompare(b.id)),
    ...(Object.keys(years).length > 0 ? { years: sortedKeys(years) } : {}),
    ...(Object.keys(firstYearsOpen).length > 0 ? { firstYearsOpen: sortedKeys(firstYearsOpen) } : {}),
  };
  await writeFile(STATE_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
}
