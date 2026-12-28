import { test } from "node:test";
import assert from "node:assert/strict";
import { fitsEngineering, fitsLaw, fitsTech, sectorsFromFirms, sectorsFromTags, sectorsThatFit, shareSectors } from "../src/sectors.js";
import { tagsFor } from "../src/tags.js";
import { studentRoleKind } from "../src/filters.js";
import { SCIENCE_SCHEMES } from "../src/science-schemes.js";
import { resolveSectors, SECTOR_IDS, sectorsOf } from "../site/app/src/lib/sectors.js";
import { matchingListings, openingType, typeCounts } from "../site/app/src/lib/listings.js";
import { DEFAULT_VIEW } from "../site/app/src/lib/constants.js";
import { searchWithView, viewFromSearch } from "../site/app/src/lib/viewUrl.js";
import { nameOf } from "../site/app/src/lib/saved-query.js";

test("a listing that doesn't say is in UK Finance, where every listing was", () => {
  assert.deepEqual(sectorsOf({}), ["finance"]);
  assert.deepEqual(sectorsOf({ sectors: ["law"] }), ["law"]);
});

test("a job site's sectors only count when the title fits the list", () => {
  const all = ["finance", "tech", "law", "engineering"];
  assert.deepEqual(sectorsThatFit(all, "Software Engineer Placement"), ["finance", "tech", "engineering"]);
  assert.deepEqual(sectorsThatFit(["tech", "engineering"], "Protein Engineering Placement"), ["engineering"]);
  assert.deepEqual(sectorsThatFit(["law", "tech"], "One Year Management Placement - Durham"), []);
  assert.deepEqual(sectorsThatFit(["law"], "Summer Vacation Scheme 2027"), ["law"]);
  for (const t of ["Marketing Placement", "HR Placement", "Press Placement 2027", "Undergraduate Branding & Apparel Placement"]) assert.ok(!fitsEngineering(t) && !fitsTech(t), t);
  assert.ok(fitsEngineering("Research Chemist Student Placement"));
  assert.ok(!fitsLaw("Finance Placement, Legal & General"));
});

test("copies share their lists, and a firm's own board goes where the firm is", () => {
  const root = { company: "Lubrizol", sectors: ["engineering"] };
  const copy = { company: "Lubrizol", sectors: ["finance"], duplicateOf: root };
  const board = { company: "The Lubrizol", title: "Lab Placement" };
  const unknown = { company: "Somewhere New" };
  shareSectors([root, copy, board]);
  assert.deepEqual(root.sectors, ["finance", "engineering"]);
  sectorsFromFirms([root, board, unknown]);
  assert.deepEqual(board.sectors, ["finance", "engineering"]);
  assert.deepEqual(unknown.sectors, ["finance"]);
});

test("tags: science, engineering and law, and a bank's software role is in UK Tech too", () => {
  const tags = (title, company, sectors, kind = "Placement") => tagsFor({ title, company, sectors, kind });
  for (const t of ["Research Chemist Student Placement", "Infectious Diseases, Research", "CMC, QC Stability", "R&D Scientist Internship", "Plant Science Research"]) assert.ok(tags(t, "Immunocore", ["engineering"]).includes("Science and research"), t);
  assert.ok(!tags("Computer Science Placement", "Acme", ["engineering"]).includes("Science and research"));
  // At a bank, research is equity research, and "engineering" is software.
  assert.ok(!tags("Research Summer Analyst", "Barclays", ["finance"], "Summer internship").includes("Science and research"));
  assert.ok(!tags("Engineering Summer Analyst", "Goldman Sachs", ["finance"], "Summer internship").includes("Engineering"));
  assert.deepEqual(tags("Engineering Intern 2027", "Thales", ["engineering"]), ["Engineering"]);
  assert.deepEqual(tags("Vacation Scheme 2027", "Forsters", ["law"], "Vacation scheme"), ["Law", "Law firm"]);
  // A law firm's first-year days too, but not the Big Four's, nor a placement in a company's legal team.
  assert.deepEqual(tags("First Year Insight Scheme 2027", "Freshfields", ["law"], "Insight programme"), ["Law", "Law firm"]);
  assert.ok(!tags("Black Talent in Business Programme 2027 - Legal Services", "PwC", ["law"], "Insight programme").includes("Law firm"));
  assert.ok(!tags("Legal Placement 2027", "Unilever", ["law"]).includes("Law firm"));
  // Willkie Farr & Gallagher is a law firm; Gallagher is an insurance broker.
  assert.deepEqual(tags("First Year Insight Day 2027", "Willkie Farr & Gallagher", ["law"], "Insight day"), ["Law", "Law firm"]);
  assert.ok(tags("Summer Internship 2027", "Gallagher", ["finance"], "Summer internship").includes("Insurer"));
  const bank = { company: "Barclays", title: "Technology Summer Analyst", sectors: ["finance"], kind: "Summer internship" };
  bank.tags = tagsFor(bank);
  assert.deepEqual(sectorsFromTags(bank).sectors, ["finance", "tech"]);
});

test("a tech firm's tech roles are only in UK Tech; a finance firm's are in both", () => {
  const of = (company, title, extra = {}) => {
    const e = { company, title, kind: "Summer internship", sectors: ["finance", "tech"], ...extra };
    e.tags = tagsFor(e);
    return sectorsFromTags(e).sectors;
  };
  for (const firm of ["Amazon", "Spotify", "AVEVA", "Meta", "Cambridge Consultants"]) assert.deepEqual(of(firm, "Software Engineer Internship"), ["tech"], firm);
  for (const firm of ["Barclays", "Citadel", "Deloitte", "Monzo", "StoneX", "DV Trading", "Financial Conduct Authority"]) assert.deepEqual(of(firm, "Software Engineer Internship", { sectors: ["tech"] }), ["finance", "tech"], firm);
  // A finance role at a tech firm, and anything on The Trackr's own Finance list, stays.
  assert.ok(of("Amazon", "Finance Internship").includes("finance"));
  assert.ok(of("Google", "Business Internship", { financeList: true }).includes("finance"));
});

test("a finance role isn't engineering because a job site ticked it, and names inside names don't tag a firm", () => {
  const of = (company, title, sectors) => {
    const e = { company, title, kind: "Placement", sectors };
    e.tags = tagsFor(e);
    return sectorsFromTags(e);
  };
  assert.deepEqual(of("M&G", "Risk & Compliance Internship", ["finance", "engineering"]).sectors, ["finance"]);
  assert.deepEqual(of("Barclays", "Summer Internships 2027", ["finance", "engineering"]).sectors, ["finance"]);
  assert.deepEqual(of("Shell", "Mechanical Engineering Placement", ["finance", "engineering"]).sectors, ["finance", "engineering"]);
  // "Waterman Group" has "man Group" in it.
  assert.deepEqual(of("Waterman Group", "2027 Intern Engineer", ["engineering"]).tags, ["Engineering"]);
  assert.ok(of("Man Group", "Quant Internship", ["finance"]).tags.includes("Hedge fund"));
  assert.ok(!of("Immunocore", "Quality Assurance", ["engineering"]).tags.includes("Audit and accounting"));
  assert.deepEqual(of("Lloyd's Register", "Intern Programme 2027", ["engineering"]).tags, ["Engineering"]);
});

test("law and clinical titles are only read for the lists that want them", () => {
  assert.equal(studentRoleKind("Legal Internship"), null);
  assert.equal(studentRoleKind("Legal Internship", new Date(), { sectors: ["law"] }), "Summer internship");
  assert.equal(studentRoleKind("Summer Vacation Scheme", new Date(), { sectors: ["law"] }), "Vacation scheme");
  assert.equal(studentRoleKind("Clinical Data Placement"), null);
  assert.equal(studentRoleKind("Clinical Data Placement", new Date(), { sectors: ["engineering"] }), "Placement");
});

test("the science schemes checked by hand have what a listing needs", () => {
  const ids = new Set(SCIENCE_SCHEMES.map((s) => s.id));
  assert.equal(ids.size, SCIENCE_SCHEMES.length);
  for (const s of SCIENCE_SCHEMES) {
    assert.match(s.url, /^https:\/\//);
    assert.match(s.until, /^20\d\d-\d\d-\d\d$/, s.id);
    assert.deepEqual(s.sectors, ["engineering"]);
    assert.ok(tagsFor(s).includes("Science and research"), s.id);
  }
});

const l = (key, kind, sectors) => ({ key, company: key, title: key, kind, active: true, ...(sectors && { sectors }) });
const data = (me, progress = {}) => ({ me, progress, listings: [l("a", "Spring week"), l("b", "Vacation scheme", ["law"]), l("c", "Placement", ["finance", "tech"]), l("d", "Placement", ["engineering"])] });
const keys = (d, view) => matchingListings(d, { ...DEFAULT_VIEW, type: "all", ...view }).map((x) => x.key).sort();

test("the list opens on your lists, and shows another when it's picked", () => {
  const me = { sectors: ["finance"] };
  assert.deepEqual(keys(data(me)), ["a", "c"]);
  assert.deepEqual(keys(data(me), { sector: "law" }), ["b"]);
  assert.deepEqual(keys(data(me), { sector: "all" }), ["a", "b", "c", "d"]);
  // A visitor hasn't said, so sees all four.
  assert.deepEqual(keys(data({ name: null })), ["a", "b", "c", "d"]);
  assert.equal(resolveSectors(DEFAULT_VIEW, null), null);
  // What you're tracking shows, whichever list it's in.
  assert.deepEqual(keys(data(me, { d: { status: "applied" } }), { status: "all" }), ["a", "c", "d"]);
  // And so does what you follow or have a note on.
  assert.deepEqual(keys(data(me, { d: { status: "not_started", follow: true }, b: { status: "not_started", note: "ask Sam" } })), ["a", "b", "c", "d"]);
});

test("a list with no spring weeks opens on something it has", () => {
  const d = data({ sectors: ["finance"], types: ["spring"] });
  const type = (sector) => {
    const view = { ...DEFAULT_VIEW, sector };
    return openingType(view, d.me, typeCounts(d, view));
  };
  assert.equal(type(""), "spring");
  assert.equal(type("law"), "internships");
  assert.equal(type("engineering"), "placements");
});

test("the list picked is in the address and in a saved search's name", () => {
  for (const id of SECTOR_IDS) assert.equal(viewFromSearch(searchWithView("", { ...DEFAULT_VIEW, sector: id })).sector, id);
  assert.deepEqual(viewFromSearch("?sector=retail"), {});
  assert.match(nameOf("?sector=engineering&type=placements&area=Science and research"), /UK Engineering.*placements.*Science and research/);
});
