// Turns a hand check of the Workday boards (docs/chrome-workday-check-prompt.md,
// run in Claude for Chrome) into data/workday.json, which the daily run uses
// instead of asking Workday: the same file `npm run workday` writes.
//
//   node scripts/workday-from-csv.mjs trackr-workday-check.csv [YYYY-MM-DD]
//
// The date is when the check was done (today if left out). A board with a
// NONE row has no student programmes. A board with only NOT_CHECKED rows, or
// none at all (the check can be done in several sittings), keeps what the file
// already had, marked with the day that was read. Programmes already past
// their closing date are left out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
      url: r.url.replace(/(\.myworkdayjobs\.com)\/[a-z]{2}-[A-Z]{2}\//, "$1/"),
      direct: true,
      kind,
      ...(WIDE.has(kind) ? { wide: true } : {}),
      deadline: /^\d{4}-\d\d-\d\d$/.test(r.deadline) ? r.deadline : null,
      details: r.location ?? "",
      application: null,
      // Only the firm's words, which the site shows: the check's own notes come after them ("...; rolling, no deadline").
      years: typeof who === "boolean" ? { first: who, quote: /"([^"]+)"/.exec(r.evidence)?.[1] ?? r.evidence, from: "listing" } : null,
      described: true,
    });
  }
  return { at: `${day}T12:00:00.000Z`, from: "hand check (docs/chrome-workday-check-prompt.md)", boards };
}

/** The file after a check that may not have reached every board: what it read, and the rest as they were (`keptFrom`, as scripts/workday.mjs marks them). */
export function addToSnapshot(old, read) {
  const kept = Object.entries(old?.boards ?? {})
    .filter(([key, b]) => !read.boards[key] && b.entries)
    .map(([key, b]) => [key, { ...b, keptFrom: b.keptFrom ?? old.at }]);
  return { ...read, boards: { ...read.boards, ...Object.fromEntries(kept) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, day = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  if (!file) {
    console.error("Usage: node scripts/workday-from-csv.mjs trackr-workday-check.csv [YYYY-MM-DD]");
    process.exit(1);
  }
  const read = snapshotFromRows(parseCsv(readFileSync(file, "utf8")), day);
  const snap = addToSnapshot(existsSync(WORKDAY_SNAPSHOT.path) ? JSON.parse(readFileSync(WORKDAY_SNAPSHOT.path, "utf8")) : null, read);
  writeFileSync(WORKDAY_SNAPSHOT.path, `${JSON.stringify(snap, null, 1)}\n`);
  const say = (boards) => `${boards.length} boards, ${boards.reduce((n, b) => n + b.entries.length, 0)} programmes`;
  console.log(`${say(Object.values(read.boards))} still open, saved in data/workday.json.`);
  const kept = Object.values(snap.boards).filter((b) => b.keptFrom);
  if (kept.length) console.log(`Not in this check, so kept as they were last read: ${say(kept)} (${kept.map((b) => `${b.company}, ${b.keptFrom.slice(0, 10)}`).join("; ")}).`);
}
