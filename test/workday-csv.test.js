// A hand check of the Workday boards (docs/chrome-workday-check-prompt.md)
// turned into data/workday.json by scripts/workday-from-csv.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, snapshotFromRows } from "../scripts/workday-from-csv.mjs";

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
