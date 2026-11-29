import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { byDate, describeWhen } from "./email.js";
import { summariseApplication } from "./application.js";

const REPORT_PATH = new URL("../data/opportunities.md", import.meta.url).pathname;

/**
 * Writes data/opportunities.md: every first-year opportunity currently seen,
 * by source, so the full list can be browsed on GitHub rather than only the
 * new ones that get emailed.
 *
 * `results` is [{ source, entries, error }], entries already de-duplicated.
 */
export async function writeReport(results) {
  const now = new Date().toISOString().slice(0, 16).replace("T", " ");
  const lines = [
    "# First-year opportunities",
    "",
    `Everything the watcher currently sees, regenerated on every run (last run: ${now} UTC).`,
    "★ = the firm isn't listed anywhere on The Trackr, so it's likely a smaller firm worth a look.",
    "Listings that appear on more than one site are only shown under the first source.",
    "First years: for internships and placements, whether first years can apply (from the listing's own words where it says; see src/years.js).",
    "",
  ];

  for (const { source, entries, error } of results) {
    if (error) {
      lines.push(`## ${source.name}`, "", `_Couldn't be checked on this run: ${error.message}_`, "");
      continue;
    }

    lines.push(`## ${source.name} (${entries.length})`, "");
    if (entries.length === 0) {
      lines.push("_Nothing first-year-relevant listed right now._", "");
      continue;
    }

    // ★ firms first, then soonest deadline/event first.
    const sorted = [...entries].sort((a, b) => Number(b.notOnTrackr) - Number(a.notOnTrackr) || byDate(a, b));
    lines.push(
      "| | Firm | Opportunity | Type | First years | When | How to apply | Details | Tags |",
      "|---|---|---|---|---|---|---|---|---|",
    );
    for (const e of sorted) {
      const link = `[${cell(e.title)}](<${e.url.replace(/[<>\s]/g, encodeURIComponent)}>)`;
      const when = describeWhen(e)?.label;
      lines.push(
        `| ${e.notOnTrackr ? "★" : ""} | ${cell(e.company)} | ${link} | ${cell(e.kind)} | ${cell(e.firstYearsWhy ? FIRST_YEARS[e.firstYears] : "")} | ${cell(when)} | ${cell([summariseApplication(e.application), e.application?.note && `Note: ${e.application.note}`].filter(Boolean).join(" | "))} | ${cell(e.details)} | ${cell((e.tags ?? []).join(", "))} |`,
      );
    }
    lines.push("");
  }

  await mkdir(dirname(REPORT_PATH), { recursive: true });
  await writeFile(REPORT_PATH, lines.join("\n"), "utf8");
}

const FIRST_YEARS = { yes: "Yes", no: "No", unclear: "Not stated" };

function cell(text) {
  return (text ?? "").replace(/\|/g, "\\|").replace(/[[\]]/g, "\\$&").replace(/\s+/g, " ").trim();
}
