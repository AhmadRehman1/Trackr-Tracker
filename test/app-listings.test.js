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
