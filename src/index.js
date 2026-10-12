import trackr from "./sources/trackr.js";
import firmBoards from "./sources/firm-boards.js";
import higherin from "./sources/higherin.js";
import targetjobs from "./sources/targetjobs.js";
import efinancialcareers from "./sources/efinancialcareers.js";
import { companyKey, isKnownCompany, isSameProgramme, isWomenOnly } from "./filters.js";
import { writeFile } from "node:fs/promises";
import { loadPreviousEntries, saveEntries } from "./state.js";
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
// --test-email: email everything currently listed (as if nothing had been
// seen before), with "[Test]" in the subject, without touching data/.
const DRY_RUN = process.argv.includes("--dry-run");
const TEST_EMAIL = process.argv.includes("--test-email");
const FRESH = TEST_EMAIL || (DRY_RUN && process.argv.includes("--fresh"));
const PREVIEW_PATH = new URL("../email-preview.html", import.meta.url).pathname;

async function main() {
  const previous = FRESH ? null : await loadPreviousEntries();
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
    if (fresh.length > 0) sections.push({ name: r.source.name, firstScan, entries: fresh });
  }

  const warnings = [
    ...failed.map((r) => `${r.source.name}: ${r.error.message}`),
    ...results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.source.name}: ${w}`)),
  ];
  for (const w of warnings) console.warn(`Warning: ${w}`);

  const email = sections.length > 0 ? renderEmail({ sections, warnings, reportUrl: reportUrl() }) : null;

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

  await saveEntries(nextState(results, previous));
  await writeReport(
    results.map((r) => ({ ...r, entries: (r.entries ?? []).filter((e) => !e.duplicate) })),
  );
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
