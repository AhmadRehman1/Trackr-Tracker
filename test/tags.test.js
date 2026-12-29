import { test } from "node:test";
import assert from "node:assert/strict";
import { tagsFor } from "../src/tags.js";
import { TAGS, tagWords } from "../site/app/src/lib/tags.js";

const tags = (company, title, details = "") => tagsFor({ company, title, details });

test("tags name the area from the title", () => {
  assert.deepEqual(tags("Citi", "Investment Banking - FIG, Summer Analyst, 2027"), ["Investment banking", "Bank"]);
  assert.deepEqual(tags("ABN AMRO", "Intern - UK Debt Capital Markets"), ["Investment banking", "Bank"]);
  assert.deepEqual(tags("Bank of America", "2027 Spring Insight - Global Markets"), ["Markets and trading", "Bank"]);
  assert.deepEqual(tags("EY", "Tax Technology & Transformation Summer Internship"), ["Tax", "Consulting", "Technology", "Big Four"]);
  assert.deepEqual(tags("Deloitte", "Women who Audit: Step into Summer"), ["Audit and accounting", "Big Four", "Women"]);
  assert.deepEqual(tags("Nomura", "2027 - Risk - Industrial Placement"), ["Risk and compliance", "Bank"]);
  assert.deepEqual(tags("Amazon", "2027 Software Dev Engineer Intern (Machine Learning)"), ["Technology", "Data and AI", "Tech company"]);
  assert.deepEqual(tags("Babcock International", "Engineering Undergraduate Placement Year"), ["Engineering"]);
});

test("a firm's kind fills in the area when the title doesn't say", () => {
  assert.deepEqual(tags("Evercore", "2027 Summer Analyst"), ["Investment banking", "Boutique bank"]);
  assert.deepEqual(tags("Optiver", "FutureFocus 2027"), ["Markets and trading", "Trading firm"]);
  assert.deepEqual(tags("Marshall Wace", "Quant Research Intern - 2027"), ["Quant", "Hedge funds", "Research and economics", "Hedge fund"]);
  assert.deepEqual(tags("RSM", "Internship 2027"), ["Audit and accounting", "Accountancy firm"]);
  assert.deepEqual(tags("CBRE", "2027 Summer Internship"), ["Real estate"]);
  // At a bank, sales is sales and trading.
  assert.deepEqual(tags("J.P. Morgan", "2027 Sales Off-cycle Internship"), ["Markets and trading", "Bank"]);
});

test("the more particular kind of firm wins", () => {
  // Public bodies aren't banks, the Big Four aren't consultancies, and an insurer's fund arm is an asset manager.
  assert.deepEqual(tags("Bank of England", "2027 Summer Internship Programme"), ["Public sector"]);
  assert.ok(!tags("Susquehanna International Group", "Quantitative Strategy Developer Internship: Summer 2027").includes("Consulting"), "a quant's strategy isn't a consultant's");
  assert.deepEqual(tags("EY-Parthenon", "Summer Internship 2027"), ["Consulting", "Big Four"]);
  assert.deepEqual(tags("AXA Investment Managers", "Internship"), ["Asset management", "Asset manager"]);
  assert.deepEqual(tags("Rothschild & Co", "Global Advisory Spring Insight"), ["Investment banking", "Boutique bank"]);
});

test("names that only look like a kind of firm don't get it", () => {
  assert.deepEqual(tags("Tower Research Capital", "Software Engineer Intern"), ["Technology", "Trading firm"]);
  assert.deepEqual(tags("Apollo Fire Detectors", "Student Software Engineer"), ["Technology"]);
  assert.deepEqual(tags("Clearwater Analytics", "Software Development Intern"), ["Technology"]);
  // Goldman Sachs's Engineering division writes software.
  assert.deepEqual(tags("Goldman Sachs", "2027 | EMEA | London | Engineering | Summer Analyst"), ["Technology", "Bank"]);
  assert.deepEqual(tags("Summer Analyst", "2027 | EMEA | London | Engineering (via Goldman Sachs, Inc.)"), ["Technology", "Bank"]);
  assert.deepEqual(tags("Cambridge Consultants", "RF Systems Engineering Internship, Telecommunications"), ["Technology", "Consultancy"]);
});

test("who a programme is for, from its title or The Trackr's eligibility", () => {
  assert.deepEqual(tags("Citi", "Black Heritage Insight Programme 2027"), ["Bank", "Black heritage"]);
  assert.deepEqual(tags("bp", "Discovery Week 2027", "Black Heritage/Social Mobility/Disability"), ["Black heritage", "Social mobility", "Disability"]);
  assert.deepEqual(tags("PwC", "Advancing Social Mobility"), ["Big Four", "Social mobility"]);
  assert.deepEqual(tags("Some Firm", "Summer Internship 2027"), []);
});

test("every tag the daily run gives is one the site knows, and tags carry their other names into the search", () => {
  const known = new Set(TAGS.map((t) => t.tag));
  for (const [company, title] of [
    ["Lazard", "M&A Summer Analyst"],
    ["Jane Street", "Trading Internship"],
    ["KKR", "Private Equity Off-Cycle"],
    ["Aviva", "Actuarial Summer Internship"],
    ["Monzo", "Data Science Intern"],
    ["Allianz Global Investors", "ESG Research Internship"],
  ]) {
    for (const t of tagsFor({ company, title })) assert.ok(known.has(t), `${t} (${company}: ${title})`);
  }
  assert.equal(new Set(TAGS.map((t) => t.tag)).size, TAGS.length, "no tag is listed twice");
  assert.match(tagWords(["Investment banking"]), /\bib\b.*\bmergers\b/);
  assert.equal(tagWords(undefined), "");
});

test("'IT' only in capitals, 'impact' only as in impact investing, and corporate finance isn't accounting", () => {
  assert.deepEqual(tags("Deloitte", "IT Audit Industrial Placement 2027"), ["Audit and accounting", "Technology", "Big Four"]);
  assert.deepEqual(tags("Acme", "Make it count: Summer Internship"), []);
  assert.deepEqual(tags("KKR", "2027 Off Cycle Intern - Private Equity - Global Impact"), ["Private equity", "Sustainability", "Private equity or VC"]);
  assert.deepEqual(tags("Acme", "Impact Week 2027"), []);
  assert.deepEqual(tags("Ardian", "Corporate Finance Intern - January 2027"), ["Investment banking", "Private equity or VC"]);
  assert.deepEqual(tags("NatWest Group", "Finance - Internship"), ["Audit and accounting", "Bank"]);
});

test("who a programme is for comes from words that name those people, not look-alikes", () => {
  const who = (title, details = "") => tagsFor({ company: "Acme", title, details }).filter((t) => ["Women", "Black heritage", "Ethnic minorities", "Social mobility", "Disability", "LGBTQ+"].includes(t));
  // As listed today.
  assert.deepEqual(who("Black Heritage Insight Week"), ["Black heritage"]);
  assert.deepEqual(who("Black Talent in Business Programme 2027"), ["Black heritage"]);
  assert.deepEqual(who("Advancing Social Mobility programme 2027"), ["Social mobility"]);
  assert.deepEqual(who("Spring Insight", "Black Heritage · In person"), ["Black heritage"]);
  assert.deepEqual(who("Spring Insight", "Disability"), ["Disability"]);
  assert.deepEqual(who("Insight Day for Ethnic Minority Students"), ["Ethnic minorities"]);
  assert.deepEqual(who("Pride in Finance Insight Evening"), ["LGBTQ+"]);
  // Look-alikes.
  assert.deepEqual(who("Minority Investments Summer Analyst"), []);
  assert.deepEqual(who("African Markets Spring Week"), []);
  assert.deepEqual(who("Black Box Trading Internship"), []);
  assert.deepEqual(who("Take pride in your work: Summer Internship"), []);
  assert.deepEqual(who("Trans-Atlantic Desk Summer Analyst"), []);
  assert.deepEqual(who("Disability Insurance Claims Placement"), []);
});
