// The page's copy of the listings is packed (site/app/src/lib/pack.js): the
// app must get back exactly what /api/demo would have given it.
import test from "node:test";
import assert from "node:assert/strict";
import { POOLED, pack, unpack } from "../site/app/src/lib/pack.js";

const apply = { applyWith: "CV", then: "Online test → Interview", practice: [{ label: "SHL practice tests", url: "https://www.shl.com/" }] };
const data = {
  statuses: ["not_started", "applied"],
  firstUpload: "2026-10-13T11:35:34.096Z",
  lastChecked: "2026-12-10T05:50:45.831Z",
  listings: [
    { key: "a", company: "A", apply, tags: ["Banking"], firstYearsWhy: "Open to all years" },
    { key: "b", company: "B", apply: { ...apply }, tags: ["Banking"], firstYearsWhy: "Open to all years" },
    { key: "c", company: "C", apply: null, tags: [], deadline: null },
    { key: "d", company: "D", apply: { applyWith: "Form" } },
  ],
};

test("pack then unpack gives back the same listings", () => {
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(data)))), data);
});

test("each repeated value is written once", () => {
  const packed = pack(data);
  assert.equal(packed.pools.apply.length, 2, "the two equal notes share one entry; null isn't pooled");
  assert.equal(packed.pools.firstYearsWhy.length, 1);
  assert.equal(packed.listings[0].apply, packed.listings[1].apply);
  assert.equal(packed.listings[2].apply, null);
  assert.ok(JSON.stringify(packed).length < JSON.stringify(data).length);
  assert.deepEqual(Object.keys(packed.pools), POOLED);
});

test("pack leaves its input alone", () => {
  const before = JSON.stringify(data);
  pack(data);
  assert.equal(JSON.stringify(data), before);
});

test("unpack passes through data that wasn't packed (/api/demo)", () => {
  assert.equal(unpack(data), data);
  assert.equal(unpack(null), null);
});
