import { test } from "node:test";
import assert from "node:assert/strict";
import { companyKey, forPostgraduatesOnly, kindByLength, locationCountry } from "../src/filters.js";
import { readYears } from "../src/years.js";
import { tagsFor } from "../src/tags.js";
import { sectorsFromFirms, sectorsFromTags } from "../src/sectors.js";

// Rules from the audit of every live listing, 26 December 2026: each case is one it found.

test("how long a role lasts says what it is, not the word a firm uses", () => {
  const S = "Summer internship";
  const P = "Placement";
  const O = "Off-cycle internship";
  assert.equal(kindByLength(S, "Rail Signalling Intern (12 months) - York"), P);
  assert.equal(kindByLength(S, "Research Scientist Intern (9 Months)"), P);
  assert.equal(kindByLength(P, "Summer Placement - Data Analyst"), S);
  assert.equal(kindByLength(P, "Cyber Security Summer Intern 2027"), S);
  assert.equal(kindByLength(P, "Industrial and Summer Placements"), P);
  assert.equal(kindByLength(S, "2027 Global Advisory Long Term Internship"), O);
  assert.equal(kindByLength(S, "Tax Intern", "This is a 13 month fixed term contract for students on a placement year."), P);
  assert.equal(kindByLength(S, "2027 - Internship, Data Engineering", "A 3 to 6 months internship in London."), O);
  // An advert that speaks of both, or of nothing, changes nothing.
  assert.equal(kindByLength(S, "Internship 2027", "A 10-week internship. We also run a 12-month placement."), S);
  assert.equal(kindByLength(S, "2027 Summer Analyst", "Within 12 months of our internship you may get an offer."), S);
  assert.equal(kindByLength("Spring week", "Spring Week"), "Spring week");
});

test("only for a master's or PhD: left out, unless undergraduates can apply too", () => {
  assert.ok(forPostgraduatesOnly("Current university student pursuing a PhD or Master’s in machine learning"));
  assert.ok(forPostgraduatesOnly("Our off-cycle program is designed for postgraduate students."));
  assert.ok(!forPostgraduatesOnly("Pursuing a Bachelor’s, Master’s or PhD in computer science"));
  assert.ok(!forPostgraduatesOnly("Penultimate year of a degree, or studying for a master's"));
  assert.ok(!forPostgraduatesOnly("For students interested in pursuing PhD study after their current degree"));
  assert.ok(!forPostgraduatesOnly("Miguel worked at Siemens while working towards his master's degree"));
  // HM Land Registry's says the opposite, and Acteon's is an engineer's MEng.
  assert.ok(!forPostgraduatesOnly("Please note this post is not available for those that have or are studying for a Master's degree."));
  assert.ok(!forPostgraduatesOnly("Currently enrolled in an accredited master’s degree in engineering, with a predicted 2:1"));
  assert.ok(!forPostgraduatesOnly(""));
});

test("work experience for 14 to 17 year olds isn't for students", () => {
  assert.equal(readYears("This opportunity is open to young people aged 14-17 years old.")?.pupils, true);
});

test("tags are whole words", () => {
  const tags = (title, company = "Acme", sectors = ["finance"], kind = "Placement") => tagsFor({ title, company, sectors, kind });
  assert.ok(!tags("Quantity Surveying Intern").includes("Quant"));
  assert.ok(!tags("Quantum Software Intern").includes("Quant"));
  assert.ok(tags("Quantitative Researcher").includes("Quant") && tags("Quant Trading Intern").includes("Quant"));
  assert.ok(!tags("Adventure: Exploring Reinsurance", "Howden").includes("Venture capital"));
  assert.ok(!tags("Data Center Infra Engineer", "Amazon", ["tech"]).includes("Data and AI"));
  assert.ok(!tags("Intellectual Property Analyst").includes("Real estate") && tags("Property Placement").includes("Real estate"));
  assert.ok(!tags("DSP & Wireless Communications Internship").includes("Marketing"));
  assert.ok(!tags("Infrastructure Private Equity", "Goldman Sachs").includes("Technology"));
  assert.ok(!tags("Summer Vacation Scheme", "Trowers & Hamlins", ["law"], "Vacation scheme").includes("Asset manager"));
  assert.ok(tags("Summer Internship", "T. Rowe Price").includes("Asset manager"));
  assert.ok(!tags("Engineering Internship 2027", "Howden (A Chart Industries Company)", ["engineering"]).includes("Insurer"));
});

test("a role on a firm's own board goes by the role, not everywhere the firm is", () => {
  const other = [{ company: "Goldman Sachs", sectors: ["finance", "tech"] }, { company: "Oxford Nanopore", sectors: ["tech"] }, { company: "Travelport", sectors: ["tech"] }];
  const of = (company, title) => {
    const e = { company, title, kind: "Placement" };
    sectorsFromFirms([...other, e]);
    e.tags = tagsFor(e);
    return sectorsFromTags(e).sectors;
  };
  assert.deepEqual(of("Goldman Sachs", "Private Equity Summer Analyst"), ["finance"]);
  assert.deepEqual(of("Goldman Sachs", "Software Engineering Summer Analyst"), ["finance", "tech"]);
  assert.deepEqual(of("Oxford Nanopore", "Chemistry Laboratory Intern"), ["engineering"]);
  assert.deepEqual(of("Travelport", "Tax Intern"), ["finance"]);
});

test("the same firm under a job board's name, and places that aren't in the UK", () => {
  assert.equal(companyKey("Procter & Gamble"), companyKey("Pg 1000"));
  assert.equal(companyKey("LegalAndGeneral"), companyKey("Legal & General"));
  assert.equal(companyKey("Egger Group"), companyKey("Fritz Egger Gmbh & Co. Og"));
  for (const place of ["La Jolla", "Cleveland", "Baltimore", "Sofia", "Gift City"]) assert.equal(locationCountry(place), "abroad", place);
  assert.equal(locationCountry("Stamford"), "unknown");
});
