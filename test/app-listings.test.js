import { test } from "node:test";
import assert from "node:assert/strict";

// The app's modules read the page address when they load.
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { matchingListings } = await import("../site/app/src/lib/listings.js");
const { DEFAULT_VIEW } = await import("../site/app/src/lib/constants.js");
const { campusOf, campusAllowed, sameUniversity, UNIVERSITIES } = await import("../site/app/src/lib/universities.js");

const listing = (key, title, kind, details = "") => ({ key, company: "PwC", title, kind, details, url: "https://example.com/", deadline: null, eventDate: null, active: true });

const LISTINGS = [
  listing("a", "Meet PwC at Durham University", "Event", "Durham University"),
  listing("b", "Meet PWC at Queen Mary University of London", "Event", "Queen Mary University of London"),
  listing("c", "Meet PwC at the University of Leeds", "Event"),
  listing("d", "Spring into PwC", "Spring week", "For 1st years · London"),
  listing("e", "PwC insight evening", "Event", "Online"),
  listing("f", "Meet PwC at Exeter University", "Event", "Exeter University"),
];

test("campus events are matched to their university, whatever the name's order", () => {
  assert.deepEqual(LISTINGS.map(campusOf), ["Durham University", "Queen Mary University of London", "University of Leeds", null, null, "Exeter University"]);
  assert.ok(sameUniversity("University of Exeter", "Exeter University"));
  assert.ok(sameUniversity("Queen Mary, University of London", "Queen Mary University of London"));
  assert.ok(!sameUniversity("University of Birmingham", "Birmingham City University"));
  assert.ok(UNIVERSITIES.includes("University of Exeter"));
  // No university chosen: no campus events; everything else as usual.
  assert.ok(!campusAllowed(LISTINGS[0], null));
  assert.ok(campusAllowed(LISTINGS[3], null));
});

test("campus events show only at your university, unless you ask for every university's", () => {
  const keys = (university, view = {}) =>
    matchingListings({ listings: LISTINGS, progress: {}, firstUpload: null, me: { university } }, { ...DEFAULT_VIEW, sort: "firm", ...view })
      .map((l) => l.key)
      .sort();
  assert.deepEqual(keys(null), ["d", "e"]);
  assert.deepEqual(keys("University of Exeter"), ["d", "e", "f"]);
  assert.deepEqual(keys("University of Exeter", { myCampus: true }), ["f"]);
  assert.deepEqual(keys("University of Exeter", { allCampuses: true }), ["a", "b", "c", "d", "e", "f"]);
});

test("the list filters by area, kind of firm and whether first years can apply, and finds tags by their other names", () => {
  const l = (key, title, kind, over = {}) => ({ key, company: "Firm", title, kind, details: "", url: "https://example.com/", deadline: null, eventDate: null, active: true, ...over });
  const listings = [
    l("spring", "Spring Week", "Spring week", { tags: ["Investment banking", "Bank"] }),
    l("ib-yes", "Summer Analyst", "Summer internship", { tags: ["Investment banking", "Boutique bank"], firstYears: "yes", firstYearsWhy: "The listing says: “Any year.”" }),
    l("ib-no", "Summer Analyst (penultimate)", "Summer internship", { tags: ["Investment banking", "Bank"], firstYears: "no", firstYearsWhy: "Its title says so." }),
    l("tech", "Software Intern", "Summer internship", { tags: ["Technology"], firstYears: "unclear", firstYearsWhy: "Not stated." }),
    // Uploaded before the daily run said: counted by its kind.
    l("old", "Placement Year", "Placement"),
  ];
  const keys = (view) =>
    matchingListings({ listings, progress: {}, firstUpload: null, me: null }, { ...DEFAULT_VIEW, type: "all", sort: "firm", ...view })
      .map((x) => x.key)
      .sort();
  assert.deepEqual(keys({ firstYears: true }), ["ib-yes", "spring"]);
  assert.deepEqual(keys({ area: "Investment banking" }), ["ib-no", "ib-yes", "spring"]);
  assert.deepEqual(keys({ area: "Investment banking", firm: "Boutique bank" }), ["ib-yes"]);
  assert.deepEqual(keys({ q: "IB" }), ["ib-no", "ib-yes", "spring"]);
  // "M&A" is one word, not the letters m and a.
  assert.deepEqual(keys({ q: "M&A" }), ["ib-no", "ib-yes", "spring"]);
  assert.deepEqual(keys({ q: "open to first years" }), ["ib-yes", "spring"]);
  assert.deepEqual(keys({ q: "software" }), ["tech"]);
});
