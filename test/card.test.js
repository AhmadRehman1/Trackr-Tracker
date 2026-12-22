import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync, crc32 } from "node:zlib";
import { cardKit, CHARS, drawCard, H, png, W } from "../site/src/card.js";
import { firmCard } from "../site/src/firms.js";

// A firm's link preview (site/src/card.js), drawn from the files scripts/firm-card.mjs makes.

const file = (name) => {
  const b = readFileSync(new URL(`../site/public/card/${name}.bin`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const kit = cardKit(file("base"), file("type"));
const DRAW = { name: "Goldman Sachs", line: "3 open now", blocks: [[2, 1], [0]] };

test("a card is a real PNG of the right size, every part checked, under WhatsApp's limit", async () => {
  const bytes = Buffer.from(await png(drawCard(kit, DRAW), kit.palette));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const parts = {};
  for (let at = 8; at < bytes.length; ) {
    const n = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    assert.equal(bytes.readUInt32BE(at + 8 + n), crc32(bytes.subarray(at + 4, at + 8 + n)), type);
    parts[type] = bytes.subarray(at + 8, at + 8 + n);
    at += 12 + n;
  }
  assert.deepEqual(Object.keys(parts), ["IHDR", "PLTE", "IDAT", "IEND"]);
  assert.deepEqual([parts.IHDR.readUInt32BE(0), parts.IHDR.readUInt32BE(4)], [W, H]);
  assert.equal(inflateSync(parts.IDAT).length, (W + 1) * H);
  assert.ok(bytes.length < 300_000, String(bytes.length));
});

test("any firm's name and tower draw inside the picture, long, foreign or empty", () => {
  for (const [name, floors] of [["EY", 1], ["Castleton Commodities International Limited Partnership", 35], ["Crédit Agricole", 3], ["Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogoch", 2], ["北京 Bank ✨", 0], ["A", 80]]) {
    const px = drawCard(kit, { name, line: `${"9".repeat(80)} open now`, blocks: floors ? [Array(floors).fill(1)] : [] });
    assert.equal(px.length, W * H);
    assert.notDeepEqual(px, kit.night, name);
  }
  // The night itself is never drawn on: the next card starts clean.
  assert.deepEqual(kit.night, cardKit(file("base"), file("type")).night);
  assert.equal(new Set(CHARS).size, CHARS.length);
});

test("the same firm draws the same card, and a floor opening changes it", () => {
  assert.deepEqual(drawCard(kit, DRAW), drawCard(kit, DRAW));
  assert.notDeepEqual(drawCard(kit, DRAW), drawCard(kit, { ...DRAW, blocks: [[2, 1], [1]] }));
});

test("firmCard: what the card says, from the firm's listings", () => {
  const l = (deadline, extra = {}) => ({ key: Math.random().toString(), company: "X", title: "Spring Week", kind: "Spring week", deadline, active: true, details: "", ...extra });
  const say = (...listings) => firmCard({ name: "X", slug: "x", listings }, "2026-12-22").line;
  assert.equal(say(), "Nothing listed yet");
  assert.equal(say(l("2027-01-08"), l("2026-12-26")), "2 open now, next closes 26 Dec");
  assert.equal(say(l(null, { details: "Not open yet" })), "1 programme, not open yet");
  assert.deepEqual(firmCard({ name: "X", slug: "x", listings: [l("2026-12-26"), l("2027-02-01")] }, "2026-12-22").blocks, [[2, 1]]);
});
