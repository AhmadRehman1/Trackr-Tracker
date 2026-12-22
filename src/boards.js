// The firms' own job boards that listings link to. The Trackr, TargetJobs and
// the rest find one programme at a firm and link to it on the firm's board;
// the board itself often has more, or has the next one days earlier. So every
// board a listing has ever linked to is remembered here (data/boards.json)
// and read directly from the next run on (src/sources/firm-boards.js), with
// nobody having to add it. A firm found in October is still being watched the
// following autumn, when its programmes open again.
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { companyKey } from "./filters.js";

export const FOUND_BOARDS = { path: new URL("../data/boards.json", import.meta.url) };

// A board that says "not found" on this many days running is left alone...
const GONE_AFTER = 7;
// ...and tried again this often, as some firms take theirs down between seasons.
const RETRY_DAYS = 30;

// More UK student roles than any one firm's board has had (Cambridge
// Consultants' 18 is the most): a recruiter's, or one role posted over and over.
export const TOO_MANY = 30;

// Boards not worth reading: recruiters who advertise for many firms, one
// outfit that posts the same internship dozens of times under four names,
// sign-up forms with no jobs on them, and Goldman's, which is read through its own site.
const NOT_READ = new Set(["greenhouse/cfoinsights", "greenhouse/retailinsights", "greenhouse/novafounders", "greenhouse/privateequityinsights", "smartrecruiters/wiser", "greenhouse/axontalentcommunity", "greenhouse/alphasightsresumedrop", "oracle/hdpc.fa.us2.oraclecloud.com"]);
// Names some sites give when they don't know the firm.
const NO_NAME = /^(?:unknown company|candidate experience(?: site)?|careers?(?: site)?|confidential|\d+)$/i;

const SLUG = /^[a-z0-9][a-z0-9._ -]{0,79}$/i;

/**
 * The job board a link is on: { ats, slug, ... } as src/sources/firm-boards.js
 * reads it, or null for anything else. Only these hosts: a link on a listing
 * never decides what other addresses are asked.
 */
export function boardOf(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean).map(decode);
  const board = (ats, slug, more = {}) => (SLUG.test(slug ?? "") ? { ats, slug, ...more } : null);
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host)) {
    return board("greenhouse", (parts[0] === "embed" ? url.searchParams.get("for") : parts[0])?.toLowerCase());
  }
  if (host === "jobs.lever.co") return board("lever", parts[0]);
  if (host === "jobs.eu.lever.co") return board("lever", parts[0], { eu: true });
  if (host === "jobs.ashbyhq.com") return board("ashby", parts[0]);
  if (/^(?:jobs|careers)\.smartrecruiters\.com$/.test(host)) return board("smartrecruiters", parts[0]);
  // apply.workable.com/j/<job> doesn't say whose it is.
  if (host === "apply.workable.com") return ["j", "api"].includes(parts[0]) ? null : board("workable", parts[0]);
  const own = /^([a-z0-9-]+)\.(pinpointhq|teamtailor|recruitee|bamboohr)\.com$/.exec(host);
  if (own) return own[1] === "www" ? null : board(own[2] === "pinpointhq" ? "pinpoint" : own[2], own[1]);
  const personio = /^([a-z0-9-]+)\.jobs\.personio\.(?:com|de)$/.exec(host);
  if (personio) return board("personio", personio[1], { host });
  if (host.endsWith(".oraclecloud.com")) {
    const site = parts[parts.indexOf("sites") + 1];
    return parts.includes("sites") && SLUG.test(site ?? "") ? board("oracle", host.split(".")[0], { host, site }) : null;
  }
  const workday = /^([a-z0-9_-]+)\.wd(\d+)\.myworkdayjobs\.com$/.exec(host);
  if (workday) {
    const site = parts.find((p) => !/^[a-z]{2}-[a-z]{2}$/i.test(p));
    return SLUG.test(site ?? "") ? board("workday", workday[1], { wd: Number(workday[2]), site }) : null;
  }
  return null;
}

function decode(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** One name per board, however its link was written. */
export function boardId(b) {
  // Oracle's API answers for the whole firm, whichever of its sites is named.
  const parts = b.ats === "oracle" ? [b.ats, b.host] : b.ats === "workday" ? [b.ats, b.slug, b.site] : [b.ats, b.slug];
  return parts.join("/").toLowerCase();
}

/** data/boards.json: { "<ats>/<slug>": { ats, slug, ..., company, found, read?, missed?, gone?, others?, shared? } }, or {} if there isn't one. */
export function readFoundBoards({ path = FOUND_BOARDS.path } = {}) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return {};
  }
  try {
    const boards = JSON.parse(text);
    if (boards && typeof boards === "object" && !Array.isArray(boards)) return boards;
  } catch {
    // said below
  }
  console.warn("Warning: data/boards.json can't be read, so only the boards in BOARDS were. Restore it from its last good version on GitHub.");
  return {};
}

export async function saveFoundBoards(boards, { path = FOUND_BOARDS.path } = {}) {
  const sorted = Object.fromEntries(Object.entries(boards).sort(([a], [b]) => a.localeCompare(b)));
  // One board to a line, so a day's change is easy to read.
  await writeFile(path, `{\n${Object.entries(sorted).map(([id, b]) => ` ${JSON.stringify(id)}: ${JSON.stringify(b)}`).join(",\n")}\n}\n`, "utf8");
}

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The found boards to read on `day`: not a recruiter's, and not gone (or due another try). `known`: ids already read anyway. */
export function boardsToRead(found, { day, known = new Set() }) {
  return Object.entries(found)
    .filter(([id, b]) => !known.has(id) && !b.shared && (!b.gone || daysBetween(b.gone, day) >= RETRY_DAYS))
    .map(([id, b]) => ({ ...b, id, found: true, firstRead: !b.read }));
}

/** Whether two names could be one firm's: "RSM" and "RSM UK", "Marsh" and "Marsh McLennan". */
function sameFirm(a, b) {
  const [x, y] = [companyKey(a), companyKey(b)];
  return !x || !y || x.split(" ")[0] === y.split(" ")[0] || x.includes(y) || y.includes(x);
}

/**
 * The found boards after a run: the ones its listings link to added, and how
 * reading each went noted. `listings`: [{ company, url, fallbacks? }], the
 * best source of names first; `outcomes`: [{ id, ok, status, tooMany }]. Returns
 * { boards, added: [company] }, leaving `found` as it was.
 */
export function updateFoundBoards(found, { listings = [], outcomes = [], known = new Set(), day }) {
  const boards = structuredClone(found);
  const added = [];
  for (const { company, url, fallbacks = [] } of listings) {
    if (!company || NO_NAME.test(company.trim())) continue;
    for (const link of [url, ...(fallbacks ?? [])]) {
      const b = boardOf(link);
      if (!b) continue;
      const id = boardId(b);
      if (known.has(id) || NOT_READ.has(id)) continue;
      if (!boards[id]) {
        boards[id] = { ...b, company: company.trim(), found: day };
        added.push(company.trim());
      } else if (!["workday", "oracle"].includes(b.ats)) {
        // Two names are usually one group's (TP ICAP and Liquidnet). Three firms
        // on one board is a recruiter's, so its jobs can't be put under any of them.
        const names = [boards[id].company, ...(boards[id].others ?? [])];
        if (names.every((n) => !sameFirm(n, company))) {
          boards[id].others = [...names.slice(1), company.trim()];
          if (boards[id].others.length >= 2) boards[id].shared = true;
        }
      }
    }
  }
  for (const { id, ok, status, tooMany } of outcomes) {
    const b = boards[id];
    if (!b) continue;
    if (tooMany) b.shared = true;
    if (ok) {
      b.read ??= day;
      delete b.missed;
      delete b.gone;
    } else if (status === 404 || status === 410) {
      b.missed = (b.missed ?? 0) + 1;
      if (b.gone || b.missed >= GONE_AFTER) b.gone = day;
    }
  }
  return { boards, added };
}

/** After a run: data/boards.json with the boards its listings link to. Only ever logs a problem: the day's emails have gone by now. */
export async function rememberBoards(listings, outcomes, { known, day, path = FOUND_BOARDS.path }) {
  try {
    const { boards, added } = updateFoundBoards(readFoundBoards({ path }), { listings, outcomes, known, day });
    if (Object.keys(boards).length === 0) return;
    await saveFoundBoards(boards, { path });
    if (added.length > 0) console.log(`Found ${added.length} more careers board${added.length === 1 ? "" : "s"} to read directly from the next run: ${added.join(", ")}.`);
  } catch (err) {
    console.warn(`Warning: couldn't save the careers boards found today: ${err.message}`);
  }
}
