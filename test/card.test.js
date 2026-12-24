import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync, crc32 } from "node:zlib";
import { cardKit, CHARS, drawCard, drawDays, H, png, W } from "../site/src/card.js";
import { firmBody, firmCard } from "../site/src/firms.js";

// A firm's link preview (site/src/card.js), drawn from the files scripts/firm-card.mjs makes.

const file = (name) => {
  const b = readFileSync(new URL(`../site/public/card/${name}.bin`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const kit = cardKit(file("base"), file("type"));
const DRAW = { name: "Goldman Sachs", line: "3 open now", blocks: [[2, 1], [0]] };

test("a card is a real PNG of the right size, every part checked, under WhatsApp's limit", () => {
  const bytes = Buffer.from(png(drawCard(kit, DRAW), kit.palette));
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
  assert.equal(say(l(null, { details: "Not open yet" })), "1 programme opening later");
  assert.equal(say(l(null), l(null)), "2 programmes listed", "no date found isn't the same as not open");
  assert.deepEqual(firmCard({ name: "X", slug: "x", listings: [l("2026-12-26"), l("2027-02-01")] }, "2026-12-22").blocks, [[2, 1]]);
});

test("the preview's tower is the page's own, floor for floor", () => {
  const l = (key, extra) => ({ key, company: "X", title: key, kind: "Spring week", active: true, details: "", ...extra });
  const firm = { name: "X", slug: "x", listings: [l("later", { details: "Not open yet" }), l("undated", { kind: "Placement" }), l("open", { deadline: "2099-02-01" }), l("rolling", { details: "Rolling" }), l("day", { kind: "Event", eventDate: "2099-01-05" })] };
  const lit = { "is-dim": 0, "is-lit": 1, "is-hot": 2 };
  const page = [...firmBody(firm, { now: "2026-12-22" }).matchAll(/<li class="firm-row (is-\w+)/g)].map((m) => lit[m[1]]);
  assert.deepEqual(firmCard(firm, "2026-12-22").blocks.flat(), page);
  assert.deepEqual(firmCard(firm, "2026-12-22").blocks.map((b) => b.length), [2, 1, 1, 1]);
});

test("the closing page's picture: a tower a day to scale, red within a week, whatever the numbers", () => {
  const at = (px, x, y) => px[y * W + x];
  const days = Array.from({ length: 39 }, (_, i) => ({ n: [3, 0, 36, 1][i % 4], hot: i <= 7, ...(i % 7 === 4 ? { label: `${i} Jan` } : {}) }));
  const px = drawDays(kit, { name: "63 close within a week", line: "240 by 31 January", days });
  // How tall a day's tower is, in the picture's own pixels.
  const tall = (i) => {
    const x = 40 + Math.round((i * 720) / 39) + 4;
    let n = 0;
    for (let y = 176; y < 340; y++) if (at(px, x, y) !== at(kit.night, x, y)) n++; // under the words
    return n;
  };
  assert.ok(tall(2) > tall(0) && tall(0) > tall(3) && tall(3) > 0);
  assert.equal(tall(9), 0, "nothing closing, nothing standing");
  assert.notEqual(at(px, 40 + Math.round((2 * 720) / 39) + 4, 338), at(px, 40 + Math.round((10 * 720) / 39) + 4, 338), "red, then amber");
  // Nothing closing, one day of everything, and far more than fit: drawn inside the picture, under the words.
  for (const list of [[], [{ n: 500, hot: true }], days.map((d) => ({ ...d, n: d.n * 40 }))]) {
    const one = drawDays(kit, { name: "9".repeat(60), line: "9".repeat(200), days: list });
    assert.equal(one.length, W * H);
    assert.ok(png(one, kit.palette).length < 300_000);
  }
  assert.deepEqual(kit.night, cardKit(file("base"), file("type")).night, "the night is never drawn on");
});
