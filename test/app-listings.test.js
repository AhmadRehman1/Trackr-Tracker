import { test } from "node:test";
import assert from "node:assert/strict";

// The app's modules read the page address when they load.
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { closeExpired, matchingListings, soonestOf } = await import("../site/app/src/lib/listings.js");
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

// Dates relative to today on this machine, as the app works them out.
const dayFrom = (days) => {
  const t = new Date();
  return new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate() + days)).toISOString().slice(0, 10);
};
const firm = (key, company, extra = {}) => ({ key, company, title: "Spring Week", kind: "Spring week", details: "", url: "https://example.com/", deadline: null, eventDate: null, active: true, ...extra });
const list = (listings, view = {}, progress = {}) => matchingListings({ listings, progress, firstUpload: null, me: { university: null } }, { ...DEFAULT_VIEW, type: "all", status: "all", ...view });

test("a listing that closed since the morning's update shows as closed, only when tracked", () => {
  const listings = closeExpired([
    firm("closed", "Jefferies", { deadline: dayFrom(-1) }),
    firm("today", "Lazard", { deadline: dayFrom(0) }),
    firm("event", "G-Research", { kind: "Event", eventDate: dayFrom(-2) }),
    firm("open", "Deutsche Bank", { deadline: dayFrom(10), eventDate: dayFrom(-1) }),
  ]);
  assert.deepEqual(listings.map((l) => l.active), [false, true, false, true]);
  assert.deepEqual(list(listings, { sort: "open" }).map((l) => l.key), ["today", "open"]);
  // Tracked: shown, but after everything still open, whichever sort.
  const progress = { closed: { status: "applied" } };
  assert.deepEqual(list(listings, { sort: "open" }, progress).map((l) => l.key), ["today", "open", "closed"]);
  assert.deepEqual(list(listings, { sort: "date" }, progress).map((l) => l.key), ["today", "open", "closed"]);
});

test("a firm's folded row shows its soonest date, however the list is sorted", () => {
  const rows = [firm("b", "Morgan Stanley", { deadline: dayFrom(30) }), firm("a", "Morgan Stanley", { deadline: dayFrom(20) }), firm("c", "Morgan Stanley")];
  assert.equal(soonestOf(rows).key, "a");
  assert.equal(soonestOf([firm("x", "A")]).key, "x");
});

test("a short search matches the start of words, and the firm it names comes first", () => {
  const listings = [
    firm("keyrock", "Keyrock"),
    firm("bdo", "BDO", { title: "Money Markets Spring Week" }),
    firm("ey", "EY"),
    firm("parthenon", "EY Parthenon"),
    firm("jpm", "J.P. Morgan"),
  ];
  assert.deepEqual(list(listings, { q: "ey", sort: "firm" }).map((l) => l.key), ["ey", "parthenon"]);
  assert.deepEqual(list(listings, { q: "EY", sort: "open" }).map((l) => l.key), ["ey", "parthenon"]);
  // Longer words still match inside names.
  assert.deepEqual(list(listings, { q: "morgan" }).map((l) => l.key), ["jpm"]);
  assert.deepEqual(list(listings, { q: "rock" }).map((l) => l.key), ["keyrock"]);
});

test("a name with \"&\" is one name: \"M&G\" finds M&G, not every listing with an m, a g and an \"and\"", () => {
  const listings = [
    firm("mg", "M&G", { title: "Finance Internship" }),
    firm("glen", "Glencore", { title: "Marketing and Graduate Programme", details: "Mining and Metals" }),
    firm("gsk", "GSK", { title: "Manufacturing and Supply Spring Week" }),
    firm("pg", "P&G", { title: "Software Development Industrial Placement", kind: "Placement" }),
    firm("cmd", "Command Group", { title: "Programme and Graduates" }),
  ];
  for (const q of ["M&G", "m&g", "M & G", "m and g"]) assert.deepEqual(list(listings, { q }).map((l) => l.key), ["mg"], q);
  assert.deepEqual(list(listings, { q: "procter and gamble" }).map((l) => l.key), ["pg"]);
  assert.deepEqual(list(listings, { q: "p&g placement" }).map((l) => l.key), ["pg"]);
  // A lone "and" between words is left out ("sales and trading" finds "Sales & Trading").
  assert.deepEqual(list([firm("st", "Nomura", { title: "Sales & Trading Spring Week" }), firm("s", "Citi", { title: "Sales Spring Week" })], { q: "sales and trading" }).map((l) => l.key), ["st"]);
});

test("search finds a programme by its type, old firm names and near misses", () => {
  const listings = [
    firm("sw", "Nomura", { title: "Global Markets Insight", kind: "Spring week" }),
    firm("si", "Barclays", { title: "Markets Summer Internship", kind: "Summer internship" }),
    firm("pwc", "PwC", { title: "Talent Academy", kind: "Insight programme", details: "London" }),
    firm("ubs", "UBS", { title: "Discovery Day", kind: "Insight day", details: "Manchester" }),
  ];
  // Searched by type, as the tab is: the spring week's title never says "spring week".
  assert.deepEqual(list(listings, { q: "spring week", sort: "firm" }).map((l) => l.key), ["sw"]);
  assert.deepEqual(list(listings, { q: "price waterhouse" }).map((l) => l.key), ["pwc"]);
  assert.deepEqual(list(listings, { q: "PricewaterhouseCoopers" }).map((l) => l.key), ["pwc"]);
  assert.deepEqual(list(listings, { q: "credit suisse" }).map((l) => l.key), ["ubs"]);
  // A typo finds the nearest word, and says which.
  const typo = list(listings, { q: "londn" });
  assert.deepEqual(typo.map((l) => l.key), ["pwc"]);
  assert.equal(typo.respelt, "london");
  assert.equal(list(listings, { q: "london" }).respelt, undefined, "only when the search itself found nothing");
  assert.deepEqual(list(listings, { q: "zzzzzz" }), []);
});

test("filters: programmes for a group, a city, rolling ones, and what's expected to open within 2 weeks", async () => {
  const { citiesOf, checkedLabel, expectedOpening } = await import("../site/app/src/lib/dates.js");
  const rolling = { flags: [{ text: "Rolling: reviewed as they arrive, so apply early", tone: "rolling" }] };
  const lastYear = (days) => {
    const [y, m, d] = dayFrom(days).split("-").map(Number);
    return `${y - 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  const listings = [
    firm("women", "Goldman Sachs", { tags: ["Women"], details: "For 1st years · London", deadline: dayFrom(20) }),
    firm("leeds", "FCA", { title: "Regulatory Summer Internship - Leeds", apply: rolling, deadline: dayFrom(40) }),
    firm("soon", "Barclays", { details: "Not open yet", opening: { opens: null, lastYear: lastYear(5) } }),
    firm("later", "UBS", { details: "Not open yet", opening: { opens: null, lastYear: lastYear(60) } }),
    firm("opens", "HSBC", { details: "Opens 3 Dec", opening: { opens: dayFrom(3), lastYear: null } }),
    firm("online", "Citi", { details: "Online", deadline: dayFrom(10) }),
  ];
  const keys = (view) => list(listings, { sort: "firm", ...view }).map((l) => l.key);
  assert.deepEqual(keys({ group: "Women" }), ["women"]);
  assert.deepEqual(keys({ city: "Leeds" }), ["leeds"]);
  assert.deepEqual(keys({ city: "Online" }), ["online"]);
  assert.deepEqual(keys({ early: true }), ["leeds"]);
  assert.deepEqual(keys({ opening: true }), ["soon", "opens"], "Barclays (a year on from last year's), HSBC (its own date); not UBS, in two months");
  assert.deepEqual(citiesOf(listings[0]), ["London"]);
  assert.equal(expectedOpening(listings[3]), dayFrom(60));
  // Older uploads without `opening`: from the details.
  assert.ok(expectedOpening(firm("old", "X", { details: "Not open yet (last year it opened 14 Oct)" })));
  assert.equal(checkedLabel({ active: true, lastSeen: `${dayFrom(0)}T06:00:00Z` }), "Last seen today");
  assert.equal(checkedLabel({ active: true, lastSeen: `${dayFrom(-3)}T06:00:00Z` }), "Last seen 3 days ago");
  assert.equal(checkedLabel({ active: false, lastSeen: `${dayFrom(0)}T06:00:00Z` }), null);
});
