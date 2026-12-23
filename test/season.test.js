import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { isWinter } from "../src/season.js";
import { layout } from "../src/email-kit.js";
import { renderEmail } from "../src/email.js";
import { snowfall } from "../site/public/skyline.js";
import { towerSvg } from "../site/src/tower.js";

// Snow on the City: 1 December to 6 January, by the date in London (src/season.js).

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const vt = read("site/public/vt.js").toString();

const EDGES = [
  ["2026-11-30T23:59:59Z", false],
  ["2026-12-01T00:00:00Z", true],
  ["2026-12-25T12:00:00Z", true],
  ["2026-12-31T23:59:59Z", true],
  ["2027-01-01T00:00:00Z", true],
  ["2027-01-06T23:59:59Z", true],
  ["2027-01-07T00:00:00Z", false],
  ["2027-07-01T12:00:00Z", false],
];

test("winter is 1 December to 6 January, both days included, every year", () => {
  for (const [at, winter] of EDGES) assert.equal(isWinter(new Date(at)), winter, at);
  for (let year = 2024; year < 2040; year++) {
    assert.deepEqual(["11-30", "12-01", "01-06", "01-07"].map((d) => isWinter(new Date(`${year}-${d}T12:00:00Z`))), [false, true, true, false], `${year}`);
  }
});

test("the date is London's, at every hour of a year, wherever the reader is", () => {
  const london = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "numeric", day: "numeric" });
  for (let at = Date.UTC(2026, 5, 1); at < Date.UTC(2027, 5, 1); at += 3_600_000) {
    const { month, day } = Object.fromEntries(london.formatToParts(at).map((p) => [p.type, Number(p.value)]));
    assert.equal(isWinter(new Date(at)), month === 12 || (month === 1 && day <= 6), new Date(at).toISOString());
  }
  // Still 30 November in New York, already 1 December in London; 7 January in Sydney, still the 6th in London.
  assert.equal(isWinter(new Date("2026-11-30T19:30:00-05:00")), true);
  assert.equal(isWinter(new Date("2027-01-07T09:00:00+11:00")), true);
});

/** The classes vt.js puts on <html> on a page opened at `at`. */
function classesAt(at) {
  const classes = new Set();
  const now = Date.parse(at);
  vm.runInNewContext(vt, {
    addEventListener() {},
    localStorage: { getItem: () => null },
    location: { hash: "", pathname: "/" },
    document: { documentElement: { classList: { add: (...c) => c.forEach((x) => classes.add(x)) } } },
    Date: class extends Date {
      constructor(...a) {
        super(...(a.length ? a : [now]));
      }
    },
  });
  return [...classes];
}

test("a page works it out for itself before it draws, by the very same rule", () => {
  // vt.js can't import it, so it carries the function's text: one rule, not two.
  const plain = (code) => code.replace(/\s+/g, " ");
  assert.ok(plain(vt).includes(plain(isWinter.toString())), "site/public/vt.js has src/season.js's isWinter, word for word");
  for (const [at, winter] of EDGES) assert.deepEqual(classesAt(at), winter ? ["is-winter"] : [], at);
});

/** Width and height of a WebP or JPEG. */
function sizeOf(file) {
  if (file.toString("latin1", 0, 4) === "RIFF") {
    if (file.toString("latin1", 12, 16) === "VP8X") return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
    return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
  }
  for (let i = 2; i < file.length; i += 2 + file.readUInt16BE(i + 2)) if (file[i + 1] >= 0xc0 && file[i + 1] <= 0xc2) return [file.readUInt16BE(i + 7), file.readUInt16BE(i + 5)];
}

test("every still picture has a snowy one the same size, about as quick to load, and the styles swap each of them", () => {
  const css = read("site/public/styles.css").toString();
  for (const file of ["city.webp", "city-phone.webp", "horizon.webp", "quay.webp", "email.jpg"]) {
    const [plain, snowy] = [read(`site/public/sky/${file}`), read(`site/public/sky/winter/${file}`)];
    assert.deepEqual(sizeOf(snowy), sizeOf(plain), file);
    assert.ok(snowy.length < 90_000 && snowy.length < plain.length * 1.25, `${file}: ${snowy.length} bytes`);
    if (file === "email.jpg") continue;
    const name = `--sky-${file.replace(".webp", "")}`;
    assert.deepEqual([...css.matchAll(new RegExp(`${name}: url\\("([^"]+)"\\)`, "g"))].map((m) => m[1]), [`/sky/${file}`, `/sky/winter/${file}`]);
    assert.ok(css.includes(`var(${name})`), `${name} is used`);
  }
  // Named anywhere else, a picture would stay the same in winter.
  assert.equal(css.match(/\/sky\//g).length, 8);
});

test("an email's City has snow on it if it's sent in winter, and is as it was if not", () => {
  const picture = (now) => /<img src="([^"]*\/sky\/[^"]*)"/.exec(layout({ title: "", masthead: { headline: "Hello" }, brandImage: "https://site.test/brand.png", now }))[1];
  for (const [at, winter] of EDGES) assert.equal(picture(new Date(at)), `https://site.test/sky/${winter ? "winter/" : ""}email.jpg`, at);
  // The morning email goes by the day it's for.
  const morning = (now) => renderEmail({ sections: [], outstanding: [], brandImage: "https://site.test/brand.png", now: new Date(now) }).html;
  assert.match(morning("2026-12-24T05:45:00Z"), /site\.test\/sky\/winter\/email\.jpg/);
  assert.match(morning("2027-01-07T05:45:00Z"), /site\.test\/sky\/email\.jpg/);
});

test("falling snow has stopped within five seconds of the page, or the reader, coming to rest", () => {
  for (const frame of [1000 / 120, 1000 / 60, 60]) {
    let falling = 0;
    let most = 0;
    let stopped = null;
    for (let t = 0; t < 8000; t += frame) {
      falling = snowfall(falling, frame, t);
      most = Math.max(most, falling);
      if (t > 1000 && !falling) stopped ??= t;
      if (stopped) assert.equal(falling, 0, "and it doesn't start again by itself");
    }
    assert.equal(most, 1);
    assert.ok(stopped > 3000 && stopped < 5000, `${stopped} ms`);
    // Scrolling again brings it back.
    assert.ok(snowfall(falling, frame, 0) > 0);
  }
});

test("a firm's tower has snow on its roofs, never on a floor, and only winter shows it", () => {
  const floors = (n, state) => Array.from({ length: n }, (_, i) => ({ id: `l-${state}-${i}`, state, name: "Programme" }));
  const { svg } = towerSvg([floors(3, 2), floors(6, 1), floors(4, 0)], { seed: "firm" });
  assert.equal(svg.match(/class="tw-snow"/g).length, 4, "each block's roof, and the plant room's");
  for (const [floor] of svg.matchAll(/<a class="floor[\s\S]*?<\/a>/g)) assert.doesNotMatch(floor, /tw-snow/);
  const css = read("site/public/styles.css").toString();
  assert.match(css, /^\.tw-snow \{ display: none; \}$/m);
  assert.match(css, /^\.is-winter \.tw-snow \{ display: inline;/m);
});
