// Turns a hand check of the Workday boards (docs/chrome-workday-check-prompt.md,
// run in Claude for Chrome) into data/workday.json, which the daily run uses
// instead of asking Workday: the same file `npm run workday` writes.
//
//   node scripts/workday-from-csv.mjs trackr-workday-check.csv [YYYY-MM-DD]
//
// The date is when the check was done (today if left out). A board with a
// NONE row has no student programmes; a board with only NOT_CHECKED rows, or
// none at all, is left out, so the daily run asks it as before. Programmes
// already past their closing date are left out.
import { readFileSync, writeFileSync } from "node:fs";
import { WORKDAY_SNAPSHOT } from "../src/sources/firm-boards.js";

const KINDS = {
  spring_week: "Spring week",
  insight: "Insight programme",
  summer_internship: "Summer internship",
  off_cycle_internship: "Off-cycle internship",
  placement: "Placement",
};
const WIDE = new Set(["Summer internship", "Off-cycle internship", "Placement"]);

/** Rows of a CSV file (quoted fields, doubled quotes, commas and newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  const [head, ...rest] = rows;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

/** The snapshot for a hand check's rows, as checked on `day` (YYYY-MM-DD). */
export function snapshotFromRows(rows, day) {
  const boards = {};
  for (const r of rows) {
    const m = /^https:\/\/([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/?#]+)/i.exec(r.board_url ?? "");
    if (!m) continue;
    const [, tenant, site] = m;
    const key = `${tenant}/${site}`;
    if (r.title === "NOT_CHECKED") continue;
    boards[key] ??= { company: r.firm, entries: [] };
    if (r.title === "NONE" || !r.url) continue;
    if (r.deadline && r.deadline < day) continue;
    const kind = KINDS[r.kind] ?? "Summer internship";
    const ref = decodeURIComponent(new URL(r.url).pathname.split("/").pop()).split("_").pop();
    const who = { first_year: true, penultimate: false, final_or_grad: false }[r.who_its_for];
    boards[key].entries.push({
      id: `workday-${tenant}-${ref}`,
      company: r.firm,
      title: r.title,
      url: r.url,
      direct: true,
      kind,
      ...(WIDE.has(kind) ? { wide: true } : {}),
      deadline: /^\d{4}-\d\d-\d\d$/.test(r.deadline) ? r.deadline : null,
      details: r.location ?? "",
      application: null,
      years: typeof who === "boolean" ? { first: who, quote: r.evidence.replace(/^"+|"+$/g, ""), from: "listing" } : null,
      described: true,
    });
  }
  return { at: `${day}T12:00:00.000Z`, from: "hand check (docs/chrome-workday-check-prompt.md)", boards };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, day = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  if (!file) {
    console.error("Usage: node scripts/workday-from-csv.mjs trackr-workday-check.csv [YYYY-MM-DD]");
    process.exit(1);
  }
  const snap = snapshotFromRows(parseCsv(readFileSync(file, "utf8")), day);
  writeFileSync(WORKDAY_SNAPSHOT.path, `${JSON.stringify(snap, null, 1)}\n`);
  const boards = Object.values(snap.boards);
  console.log(`${boards.length} boards, ${boards.reduce((n, b) => n + b.entries.length, 0)} programmes still open, saved in data/workday.json.`);
}
