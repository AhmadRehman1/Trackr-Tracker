// A hand check of the Workday boards (docs/chrome-workday-check-prompt.md)
// turned into data/workday.json by scripts/workday-from-csv.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addToSnapshot, parseCsv, snapshotFromRows } from "../scripts/workday-from-csv.mjs";

const CSV = `firm,board_url,title,url,location,kind,deadline,who_its_for,evidence
Citi,https://citi.wd5.myworkdayjobs.com/2,"Technology - Application Development, Placement Analyst, Belfast 2027",https://citi.wd5.myworkdayjobs.com/2/job/Belfast--United-Kingdom/Technology---Placement-Analyst--Belfast-2027_261002927,Belfast,placement,,first_year,Graduation between Dec 2028 and July 2029
Citi,https://citi.wd5.myworkdayjobs.com/2,"Banking, Summer Analyst, London 2027",https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Banking--Summer-Analyst_26993182,London,summer_internship,2026-12-20,penultimate,"""You are in your penultimate year"""
Barclays,https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays,2027 Operations Internship,https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Knutsford/Ops_JR-0000129124,Knutsford,summer_internship,2026-11-27,penultimate,penultimate year
Morgan Stanley,https://ms.wd5.myworkdayjobs.com/External,NONE,,,,,,
Visa,https://visa.wd5.myworkdayjobs.com/Visa,NOT_CHECKED,,,,,,security check
`;

test("a hand check becomes the snapshot: open programmes per board, NONE as an empty board, NOT_CHECKED left out", () => {
  const snap = snapshotFromRows(parseCsv(CSV), "2026-12-07");
  assert.equal(snap.at, "2026-12-07T12:00:00.000Z");
  assert.deepEqual(Object.keys(snap.boards), ["citi/2", "barclays/External_Career_Site_Barclays", "ms/External"]);
  assert.deepEqual(snap.boards["ms/External"].entries, [], "nothing open: the board counts as checked");
  assert.deepEqual(snap.boards["barclays/External_Career_Site_Barclays"].entries, [], "closed before the check");
  const [placement, analyst] = snap.boards["citi/2"].entries;
  assert.deepEqual(
    { id: placement.id, title: placement.title, kind: placement.kind, wide: placement.wide, years: placement.years, details: placement.details },
    { id: "workday-citi-261002927", title: "Technology - Application Development, Placement Analyst, Belfast 2027", kind: "Placement", wide: true, years: { first: true, quote: "Graduation between Dec 2028 and July 2029", from: "listing" }, details: "Belfast" },
  );
  assert.deepEqual([analyst.deadline, analyst.years.first, analyst.years.quote], ["2026-12-20", false, "You are in your penultimate year"]);
});

test("a check that didn't reach every board adds to the file: the rest keep what was last found, and the day it was", () => {
  const board = (company, ...titles) => ({ company, entries: titles.map((title) => ({ id: `workday-${title}`, title })) });
  const old = {
    at: "2026-11-20T12:00:00.000Z",
    boards: {
      "citi/2": board("Citi", "Gone now"),
      // NOT_CHECKED this time, and not in the check at all.
      "visa/Visa": board("Visa", "Summer Internship"),
      "mgpru/mandgprudential": { ...board("M&G", "Finance Internship"), keptFrom: "2026-11-02T12:00:00.000Z" },
      "bmo/Campus": { company: "BMO", error: "turned away" },
    },
  };
  const read = snapshotFromRows(parseCsv(CSV), "2026-12-07");
  const snap = addToSnapshot(old, read);
  assert.equal(snap.at, "2026-12-07T12:00:00.000Z");
  for (const key of Object.keys(read.boards)) assert.deepEqual(snap.boards[key], read.boards[key], `${key} is as this check found it`);
  assert.deepEqual(snap.boards["visa/Visa"], { ...old.boards["visa/Visa"], keptFrom: "2026-11-20T12:00:00.000Z" });
  assert.equal(snap.boards["mgpru/mandgprudential"].keptFrom, "2026-11-02T12:00:00.000Z", "the day it was read, not the day it was kept");
  assert.ok(!("bmo/Campus" in snap.boards), "nothing to keep");
  assert.deepEqual(addToSnapshot(null, read), read, "the first check");
});

test("who a programme is for is shown in the firm's words, without the notes a check adds after them", () => {
  const [head, , row] = CSV.split("\n");
  const quoteOf = (evidence) => snapshotFromRows(parseCsv(`${head}\n${row.replace(/,"""You are in.*$/, `,"${evidence.replaceAll('"', '""')}"`)}`), "2026-12-07").boards["citi/2"].entries[0].years.quote;
  assert.equal(quoteOf('"penultimate/final year of university"; rolling, no deadline'), "penultimate/final year of university");
  assert.equal(quoteOf('"Be in your penultimate year at university." Page conflict: End Date field says 10 Jan 2027'), "Be in your penultimate year at university.");
  assert.equal(quoteOf('Postgraduates only: "Master\'s degree or higher"'), "Master's degree or higher");
  assert.equal(quoteOf("penultimate year"), "penultimate year", "no quote marks: as it is");
});

test("a job's address is saved without the language, as the job sites give it", () => {
  const row = CSV.split("\n").find((l) => l.includes("26993182")).replace("myworkdayjobs.com/2/job", "myworkdayjobs.com/en-US/2/job");
  const [e] = snapshotFromRows(parseCsv(`${CSV.split("\n")[0]}\n${row}`), "2026-12-07").boards["citi/2"].entries;
  assert.equal(e.url, "https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Banking--Summer-Analyst_26993182");
});
