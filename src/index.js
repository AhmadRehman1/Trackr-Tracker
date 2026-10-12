import trackr from "./sources/trackr.js";
import firmBoards from "./sources/firm-boards.js";
import higherin from "./sources/higherin.js";
import targetjobs from "./sources/targetjobs.js";
import efinancialcareers from "./sources/efinancialcareers.js";
import { companyKey, isKnownCompany, isSameProgramme } from "./filters.js";
import { loadPreviousEntries, saveEntries } from "./state.js";
import { sendDigest } from "./notify.js";
import { writeReport } from "./report.js";

// Priority order: when the same programme is listed on several sites, it's
// only reported under the first source that has it.
const SOURCES = [trackr, firmBoards, higherin, targetjobs, efinancialcareers];

// --dry-run: fetch and print what would be emailed, without emailing or
// touching data/.
const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  const previous = await loadPreviousEntries();
  const results = await Promise.all(SOURCES.map(runSource));

  const failed = results.filter((r) => r.error);
  for (const r of failed) console.error(`${r.source.name}: check failed - ${r.error.message}`);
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
    if (fresh.length > 0) {
      sections.push({
        name: r.source.name,
        firstScan,
        entries: fresh.sort((a, b) => Number(b.notOnTrackr) - Number(a.notOnTrackr)),
      });
    }
  }

  const warnings = [
    ...failed.map((r) => `${r.source.name}: ${r.error.message}`),
    ...results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.source.name}: ${w}`)),
  ];
  for (const w of warnings) console.warn(`Warning: ${w}`);

  if (DRY_RUN) {
    printSections(sections);
    return;
  }

  if (sections.length > 0) {
    await sendDigest({ sections, warnings });
    console.log("Notification email sent.");
  } else {
    console.log("Nothing new.");
  }

  await saveEntries(nextState(results, previous));
  await writeReport(
    results.map((r) => ({ ...r, entries: (r.entries ?? []).filter((e) => !e.duplicate) })),
  );

  // Surface a broken source as a failed run, after the working ones are saved.
  if (failed.length > 0) process.exitCode = 1;
}

async function runSource(source) {
  try {
    const { entries, companies, warnings } = await source.fetch();
    return {
      source,
      companies,
      warnings,
      entries: entries.map((e) => ({ ...e, key: `${source.id}:${e.id}`, notOnTrackr: false })),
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

function printSections(sections) {
  if (sections.length === 0) {
    console.log("\n[dry run] Nothing new.");
    return;
  }
  console.log("\n[dry run] Would email:");
  for (const s of sections) {
    console.log(`\n== ${s.name}${s.firstScan ? " (first check)" : ""}: ${s.entries.length}`);
    for (const e of s.entries) {
      console.log(`  ${e.notOnTrackr ? "★" : " "} ${e.company} — ${e.title}${e.details ? `  [${e.details}]` : ""}`);
    }
  }
}

main().catch((err) => {
  console.error("Opportunity check failed:", err);
  process.exitCode = 1;
});
