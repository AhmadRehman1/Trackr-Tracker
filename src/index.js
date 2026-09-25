import { scrapeSpringWeeks } from "./scrape.js";
import { loadPreviousEntries, saveEntries } from "./state.js";
import { notifyNewEntries } from "./notify.js";

async function main() {
  const currentEntries = await scrapeSpringWeeks();

  if (currentEntries.length === 0) {
    console.error(
      "Trackr API returned zero programmes - something's likely wrong upstream or the query params need adjusting. Aborting without touching state.",
    );
    process.exitCode = 1;
    return;
  }

  const previousEntries = await loadPreviousEntries();

  if (previousEntries === null) {
    // First run: establish a baseline, no notification (nothing to compare against).
    await saveEntries(currentEntries);
    console.log(`Baseline saved with ${currentEntries.length} entries. No notification sent.`);
    return;
  }

  const newEntries = currentEntries.filter((entry) => !previousEntries.has(entry.id));

  if (newEntries.length === 0) {
    console.log(`No new entries (${currentEntries.length} total, unchanged).`);
    return;
  }

  console.log(`Found ${newEntries.length} new entr${newEntries.length === 1 ? "y" : "ies"}:`);
  for (const entry of newEntries) console.log(`  - ${entry.label}`);

  await notifyNewEntries(newEntries.map((e) => e.label));
  await saveEntries(currentEntries);
  console.log("Notification email sent and state updated.");
}

main().catch((err) => {
  console.error("Spring week check failed:", err);
  process.exitCode = 1;
});
