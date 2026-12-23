import { test } from "node:test";
import assert from "node:assert/strict";
import { firmsOf, flightPlan, routeAt, stepAt } from "../site/app/src/lib/flight.js";

// The front page's flight through the City: what each part says is worked
// out from the list, and where the camera is from the scroll.

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
let id = 0;
const listing = (company, deadline, extra = {}) => ({ key: `t:${++id}`, company, title: `Programme ${id}`, url: "https://example.com", kind: "Spring week", deadline, details: "London", active: true, ...extra });

test("firmsOf: lit floors at the bottom, the soonest to close first, and nothing that has closed", () => {
  const [gs] = firmsOf([listing("Goldman Sachs", day(40)), listing("Goldman Sachs", null, { details: "Not open yet" }), listing("Goldman Sachs", day(3)), listing("Goldman Sachs", day(12)), listing("Goldman Sachs", day(-2)), listing("Goldman Sachs", day(5), { active: false })]);
  assert.deepEqual(gs.floors.map((f) => [f.state, f.l.deadline]), [[2, day(3)], [1, day(12)], [1, day(40)], [0, null]]);
});

test("flightPlan: real counts, the soonest at well-known firms, and one firm with something to say on each floor", () => {
  const list = [
    listing("Tiny Capital", day(1)),
    listing("Barclays", day(4)),
    listing("Barclays", day(4)),
    listing("Barclays", day(20)),
    listing("Barclays", day(30)),
    listing("Citi", day(2)),
    listing("Citi", null, { details: "Not open yet" }),
    listing("Lazard", day(6)),
    listing("Nobody & Co", day(9)),
  ];
  const plan = flightPlan(firmsOf(list));
  assert.equal(plan.week.count, 5);
  // One each, well-known firms before Tiny Capital, in the order they close.
  assert.deepEqual(plan.week.soonest.map((l) => l.company), ["Citi", "Barclays", "Lazard"]);
  assert.equal(plan.firm.name, "Barclays");
  assert.deepEqual([plan.firm.listed, plan.firm.taking], [4, 4]);
  // From the ground up, and each `k` is that programme's own floor.
  const barclays = firmsOf(list).find((f) => f.name === "Barclays");
  assert.deepEqual(plan.firm.floors.map((f) => f.k), [0, 1, 2, 3]);
  for (const { l, k } of plan.firm.floors) assert.equal(barclays.floors[k].l.key, l.key);
  assert.deepEqual(plan.mine.map((m) => m.l.company).sort(), ["Barclays", "Citi", "Lazard"]);
  assert.deepEqual(plan.stops, ["hero", "week", "firm", "mine", "dawn", "day"]);
});

test("flightPlan: with someone's own applications, those are the lights, the furthest along first, and never an example", () => {
  const list = [listing("Barclays", day(4)), listing("Tiny Capital", day(40)), listing("UBS", null, { details: "Not open yet" }), listing("Nomura", day(9)), listing("HSBC", day(9)), ...["PwC", "EY", "KPMG", "Deloitte"].map((f) => listing(f, day(20)))];
  const [a, b, c, d, e] = list.map((l) => l.key);
  const plan = flightPlan(firmsOf(list), { [a]: "applied", [b]: "interview", [c]: "online_test", [d]: "rejected", [e]: "not_started", gone: "applied" });
  assert.deepEqual(plan.mine.map((m) => [m.l.company, m.status]), [["Tiny Capital", "interview"], ["UBS", "online_test"], ["Barclays", "applied"]]);
  assert.equal(plan.yours, 3);
  // One is enough when it's theirs; with none, it's the example, and says so.
  assert.ok(flightPlan(firmsOf(list), { [a]: "offer" }).stops.includes("mine"));
  const example = flightPlan(firmsOf(list), {});
  assert.equal(example.yours, 0);
  assert.ok(example.mine.length >= 3 && example.mine.every((m) => !m.status));
});

test("flightPlan: a part with nothing true to show is left out", () => {
  assert.deepEqual(flightPlan(firmsOf([])).stops, ["hero"]);
  assert.deepEqual(flightPlan(firmsOf([listing("Citi", day(60))])).stops, ["hero", "dawn", "day"]);
});

test("routeAt: rests on even steps, travels on odd ones, and stays within the ends", () => {
  const marks = [0, 50, 700, 1300, 2000, 2800];
  assert.equal(routeAt(marks, -10), 0);
  assert.equal(routeAt(marks, 25), 0.5);
  assert.equal(routeAt(marks, 375), 1.5);
  assert.equal(routeAt(marks, 700), 2);
  assert.equal(routeAt(marks, 9999), 5);
  let last = 0;
  for (let y = 0; y < 3000; y += 7) {
    const at = routeAt(marks, y);
    assert.ok(at >= last);
    last = at;
  }
  assert.deepEqual([0, 0.1, 0.5, 0.9, 1].map((q) => stepAt(q, 5)), [0, 0, 2, 4, 4]);
});
