import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followKind, followLabel, followSaid } from "../site/app/src/lib/follow.js";

beforeEach(() => mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T10:00:00Z") }));
afterEach(() => mock.timers.reset());

const L = (extra = {}) => ({ key: "k", company: "BCG", title: "Placement", kind: "Placement", active: true, ...extra });
const on = { status: "not_started", follow: true };

test("a reminder is only offered while the last one, at 6pm the evening before, can still be sent", () => {
  const kinds = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2027-02-01"].map((deadline) => followKind(L({ deadline })));
  assert.deepEqual(kinds, [null, null, null, "closes", "closes"]);
  assert.equal(followKind(L()), "date", "no closing date yet");
  for (const extra of [{ details: "Rolling" }, { mayCloseEarly: true }, { status: "applied" }]) assert.equal(followKind(L(extra), extra.status && extra), null, JSON.stringify(extra));
  assert.equal(followKind(L({ kind: "Event", eventDate: "2027-01-10" })), null, "an event's own date isn't a closing date");
  assert.equal(followKind(L({ deadline: "2027-02-01", active: false })), null);
});

test("someone who followed before it opened gets the closing words once it has, and can always turn it off", () => {
  const waiting = L({ details: "Not open yet" });
  assert.equal(followKind(waiting, on), "opens");
  assert.equal(followKind(L({ deadline: "2027-01-10" }), on), "closes");
  assert.equal(followKind(L(), on), "date");
  for (const extra of [{ details: "Rolling" }, { deadline: "2026-12-22" }, { deadline: "2026-12-23" }]) assert.equal(followKind(L(extra), on), "following");
  assert.equal(followKind(L({ deadline: "2026-12-21" }), on), null, "closed: nothing left to turn off");
});

test("once it's marked as anything the reminders stop, so nothing offers them", () => {
  for (const status of ["applied", "online_test", "interview", "offer", "rejected", "not_interested"]) assert.equal(followKind(L({ deadline: "2027-01-10" }), { status, follow: true }), null, status);
  assert.equal(followKind(L({ details: "Not open yet" }), { status: "applied", follow: true }), "opens", "registered already, still waiting for it to open");
  assert.equal(followKind(L({ details: "Not open yet" }), { status: "not_interested", follow: true }), null);
});

test("the words promise an email only when one will come", () => {
  const bcg = L({ deadline: "2026-12-23" });
  for (const kind of ["opens", "closes", "date", "following"]) {
    assert.doesNotMatch(followLabel(kind, true, true) + followSaid(bcg, kind, true, true), /We’ll/, `${kind}, emails off`);
  }
  for (const kind of ["following", null]) assert.doesNotMatch(followSaid(bcg, kind, true, false), /We’ll/, `${kind}: too late, or marked already`);
  assert.equal(followSaid(bcg, "following", true, false), "You’re following BCG. Closes tomorrow.");
  // With no closing date, only an "if", and never a reason to put applying off.
  assert.match(followSaid(L(), "date", true, false), /^If BCG gives a closing date in time, we’ll remind you before it\. Some close without one, so don’t wait\.$/);
  assert.match(followLabel("date", true, false), / if /);
  assert.doesNotMatch(followLabel("closes", true, false) + followSaid(bcg, "closes", true, false), /opens/);
});

test("the firm pages' script says the same as the list", () => {
  const share = readFileSync(new URL("../site/public/share.js", import.meta.url), "utf8");
  for (const kind of ["opens", "closes", "date"]) for (const [on, off] of [[false, false], [true, false], [true, true]]) assert.ok(share.includes(`"${followLabel(kind, on, off)}"`), followLabel(kind, on, off));
});
