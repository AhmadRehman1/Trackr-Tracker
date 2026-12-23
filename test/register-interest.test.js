import { test } from "node:test";
import assert from "node:assert/strict";
import { checkByHand } from "../src/register-interest.js";
import { justOpened, settleLinks } from "../src/links.js";
import { tidyEntry } from "../src/pipeline.js";

// Knight Frank's was checked by hand under its title with "- Register your
// interest" on the end (src/checked-dates.js): it opens on 11 January 2027.
const URL_KF = "https://targetjobs.co.uk/jobs/4-week-internship-london-register-your-interest-258769";
const TITLE = "4-Week Internship – London - Register your interest";

/** As the daily run does it: tidied, checked, settled, then checked again. */
function runOn(date, { title = TITLE, url = URL_KF, company = "Knight Frank" } = {}) {
  const now = new Date(`${date}T05:45:00Z`);
  const e = tidyEntry({ key: "targetjobs:job-1", company, title, url, deadline: null, details: "London", kind: "Summer internship" });
  const results = [{ entries: [e] }, { error: new Error("down") }];
  checkByHand(results, { now });
  const notOpen = settleLinks([e], now);
  checkByHand(results, { now });
  const opened = justOpened([e], { wasNotOpen: new Set([e.key]), notOpen, previous: new Map([[e.key, {}]]) });
  return { title: e.title, details: e.details, deadline: e.deadline, opens: e.opening?.opens ?? null, notOpen: notOpen.has(e.key), justOpened: opened.length === 1 };
}

test("a hand check still finds its listing once \"Register your interest\" is off the title, and says when it opens", () => {
  assert.deepEqual(runOn("2026-12-23"), { title: "4-Week Internship – London", details: "Opens 11 Jan · London", deadline: "2027-02-22", opens: "2027-01-11", notOpen: true, justOpened: false });
});

test("it's open from the day, and announced then, whether or not the site has changed its title", () => {
  const open = { title: "4-Week Internship – London", details: "London", deadline: "2027-02-22", opens: null, notOpen: false, justOpened: true };
  assert.deepEqual(runOn("2027-01-11"), open);
  assert.deepEqual(runOn("2027-01-11", { title: "4-Week Internship – London" }), open);
});

test("one nobody has checked by hand says \"Register interest\", with no date", () => {
  assert.deepEqual(runOn("2026-12-23", { company: "UHY Hacker Young", title: "Audit Placement - Register your interest", url: "https://targetjobs.co.uk/jobs/audit-placement-224804" }), {
    title: "Audit Placement", details: "Register interest · London", deadline: null, opens: null, notOpen: true, justOpened: false,
  });
});
