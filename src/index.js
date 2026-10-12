import trackr from "./sources/trackr.js";
import firmBoards from "./sources/firm-boards.js";
import higherin from "./sources/higherin.js";
import targetjobs from "./sources/targetjobs.js";
import efinancialcareers from "./sources/efinancialcareers.js";
import { companyKey, isKnownCompany, isSameProgramme, isWomenOnly } from "./filters.js";
import { writeFile } from "node:fs/promises";
import { loadState, saveState } from "./state.js";
import { daysUntil } from "./dates.js";
import { findTrackerIssue, parseTicks, renderTrackerBody, trackerConfig, writeTrackerIssue } from "./tracker.js";
import { renderEmail } from "./email.js";
import { sendEmail } from "./notify.js";
import { writeReport } from "./report.js";

// Priority order: when the same programme is listed on several sites, it's
// only reported under the first source that has it.
const SOURCES = [trackr, firmBoards, higherin, targetjobs, efinancialcareers];

// --dry-run: fetch and print what would be emailed, and write it to
// email-preview.html, without emailing or touching data/.
// --fresh (with --dry-run): ignore saved state, so everything currently
// listed counts as new - for previewing the full email.
// --test-email: send the email a run would send now (new listings plus
// everything still to do), even if it otherwise wouldn't, with "[Test]" in
// the subject, without touching data/.
const DRY_RUN = process.argv.includes("--dry-run");
const TEST_EMAIL = process.argv.includes("--test-email");
const FRESH = DRY_RUN && process.argv.includes("--fresh");
const PREVIEW_PATH = new URL("../email-preview.html", import.meta.url).pathname;

// A run emails when something is new, or when something not ticked off yet
// closes within this many days.
const REMIND_DAYS = 3;

async function main() {
  const state = await loadState();
  const previous = FRESH ? null : state.entries;
  const results = await Promise.all(SOURCES.map(runSource));

  const failed = results.filter((r) => r.error);
  for (const r of failed) console.error(`${r.source.name}: check failed - ${r.error.message}`);
  // Surface a broken source as a failed run; the working ones still get saved.
  if (failed.length > 0) process.exitCode = 1;
  if (failed.length === results.length) {
    console.error("Every source failed. Aborting without touching state.");
    process.exitCode = 1;
    return;
  }

  flagFirmsNotOnTrackr(results);
  dropCrossSourceDuplicates(results);

  const sections = [];
  for (const r of results) {
    if (r.error) continue;
    const firstScan = previous === null || ![...previous.keys()].some((k) => k.startsWith(`${r.source.id}:`));
    const fresh = r.entries.filter((e) => !e.duplicate && !previous?.has(e.key));
    const duplicates = r.entries.filter((e) => e.duplicate).length;
    console.log(
      `${r.source.name}: ${r.entries.length - duplicates} listed, ${fresh.length} new` +
        (duplicates > 0 ? ` (+${duplicates} already listed by a source above)` : "") +
        (firstScan ? " [first check]" : ""),
    );
    if (fresh.length > 0) sections.push({ name: r.source.name, sourceId: r.source.id, firstScan, entries: fresh });
  }

  const warnings = [
    ...failed.map((r) => `${r.source.name}: ${r.error.message}`),
    ...results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.source.name}: ${w}`)),
  ];
  for (const w of warnings) console.warn(`Warning: ${w}`);

  // Everything currently listed (once each), and what's still to do: open,
  // not new this run, and not ticked off in the tracker issue.
  const current = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  const freshKeys = new Set(sections.flatMap((s) => s.entries.map((e) => e.key)));
  const tracker = await readTracker(state, warnings);
  const done = new Set(state.done);
  for (const [key, ticked] of parseTicks(tracker.issue?.body)) {
    if (ticked) done.add(key);
    else done.delete(key);
  }
  const outstanding = current.filter((e) => !freshKeys.has(e.key) && !done.has(e.key));
  console.log(`Still to do: ${outstanding.length} (${done.size} ticked off)`);

  // Rebuild the checklist before emailing, so the email can link to it.
  if (tracker.cfg && !DRY_RUN) {
    try {
      tracker.issue = await writeTrackerIssue(tracker.cfg, tracker.issue, renderTrackerBody(current, done));
    } catch (err) {
      warnings.push(`Tracker issue: ${err.message}`);
      console.warn(`Warning: couldn't update the tracker issue: ${err.message}`);
    }
  }

  const closingSoon = outstanding.filter((e) => e.deadline && daysUntil(e.deadline) <= REMIND_DAYS);
  const shouldEmail = (sections.length > 0 || closingSoon.length > 0 || TEST_EMAIL) && current.length > 0;
  const email = shouldEmail
    ? renderEmail({ sections, outstanding, trackerUrl: tracker.issue?.html_url, warnings, reportUrl: reportUrl() })
    : null;

  if (DRY_RUN) {
    if (!email) {
      console.log("\n[dry run] Nothing new.");
      return;
    }
    await writeFile(PREVIEW_PATH, email.html, "utf8");
    console.log(`\n[dry run] Would email "${email.subject}" (HTML version written to email-preview.html):\n`);
    console.log(email.text);
    return;
  }

  if (email) {
    if (TEST_EMAIL) email.subject = `[Test] ${email.subject}`;
    await sendEmail(email);
    console.log(`Notification email sent: ${email.subject}`);
  } else {
    console.log("Nothing new.");
  }
  if (TEST_EMAIL) return; // leave saved state alone, so real runs are unaffected

  const entries = nextState(results, previous);
  const listed = new Set(entries.map((e) => e.id));
  await saveState({
    entries,
    // Ticks for listings that have closed no longer matter.
    done: [...done].filter((key) => listed.has(key)),
    trackerIssue: tracker.issue?.number ?? state.trackerIssue,
  });
  await writeReport(
    results.map((r) => ({ ...r, entries: (r.entries ?? []).filter((e) => !e.duplicate) })),
  );
}

/** The tracker issue, when running with a GitHub token; failures only warn. */
async function readTracker(state, warnings) {
  const cfg = trackerConfig();
  if (!cfg) return { cfg: null, issue: null };
  try {
    return { cfg, issue: await findTrackerIssue(cfg, state.trackerIssue) };
  } catch (err) {
    warnings.push(`Tracker issue: ${err.message}`);
    console.warn(`Warning: couldn't read the tracker issue: ${err.message}`);
    // Without the issue's current ticks, don't overwrite it.
    return { cfg: null, issue: null };
  }
}

async function runSource(source) {
  try {
    const { entries, companies, warnings } = await source.fetch();
    return {
      source,
      companies,
      warnings,
      entries: entries
        .filter((e) => !isWomenOnly(e.title))
        .map((e) => ({ ...e, key: `${source.id}:${e.id}`, notOnTrackr: false })),
    };
  } catch (err) {
    return { source, error: err };
  }
}

function flagFirmsNotOnTrackr(results) {
  const trackrResult = results.find((r) => r.source === trackr && !r.error);
  if (!trackrResult) return; // can't tell without Trackr's company list
  const known = new Set([...trackrResult.companies].map(companyKey));
  for (const r of results) {
    if (r.error || r.source === trackr) continue;
    for (const e of r.entries) e.notOnTrackr = !isKnownCompany(e.company, known);
  }
}

function dropCrossSourceDuplicates(results) {
  const seen = [];
  for (const r of results) {
    if (r.error) continue;
    for (const e of r.entries) e.duplicate = seen.some((s) => isSameProgramme(e, s));
    seen.push(...r.entries.filter((e) => !e.duplicate));
  }
}

/**
 * Everything currently listed (duplicates included, so they aren't reported
 * later if the other listing disappears first), plus the previous entries of
 * any source that failed this run, so they don't resurface as "new".
 */
function nextState(results, previous) {
  const state = new Map();
  for (const r of results) {
    if (r.error) {
      for (const [key, label] of previous ?? []) {
        if (key.startsWith(`${r.source.id}:`)) state.set(key, label);
      }
    } else {
      for (const e of r.entries) state.set(e.key, `${e.company} — ${e.title}`);
    }
  }
  return [...state].map(([id, label]) => ({ id, label }));
}

/** Link to data/opportunities.md on GitHub, when running in GitHub Actions. */
function reportUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_REF_NAME } = process.env;
  if (!GITHUB_SERVER_URL || !GITHUB_REPOSITORY) return null;
  return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/blob/${GITHUB_REF_NAME || "main"}/data/opportunities.md`;
}

main().catch((err) => {
  console.error("Opportunity check failed:", err);
  process.exitCode = 1;
});
