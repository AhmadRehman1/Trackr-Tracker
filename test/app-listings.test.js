import { test } from "node:test";
import assert from "node:assert/strict";

// The app's modules read the page address when they load.
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { campusOf, campuses, matchingListings } = await import("../site/app/src/lib/listings.js");
const { DEFAULT_VIEW } = await import("../site/app/src/lib/constants.js");

const listing = (key, title, kind, details = "") => ({ key, company: "PwC", title, kind, details, url: "https://example.com/", deadline: null, eventDate: null, active: true });

const LISTINGS = [
  listing("a", "Meet PwC at Durham University", "Event", "Durham University"),
  listing("b", "Meet PWC at Queen Mary University of London", "Event", "Queen Mary University of London"),
  listing("c", "Meet PwC at the University of Leeds", "Event"),
  listing("d", "Spring into PwC", "Spring week", "For 1st years · London"),
  listing("e", "PwC insight evening", "Event", "Online"),
];

test("campus events are matched to their university, everything else to none", () => {
  assert.deepEqual(LISTINGS.map(campusOf), ["Durham University", "Queen Mary University of London", "University of Leeds", null, null]);
  assert.deepEqual(campuses(LISTINGS), ["Durham University", "Queen Mary University of London", "University of Leeds"]);
});

test("choosing a university hides only other universities' campus events", () => {
  const data = { listings: LISTINGS, progress: {}, firstUpload: null };
  const keys = (view) => matchingListings(data, { ...DEFAULT_VIEW, sort: "firm", ...view }).map((l) => l.key).sort();
  assert.deepEqual(keys({}), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(keys({ uni: "Durham University" }), ["a", "d", "e"]);
});
