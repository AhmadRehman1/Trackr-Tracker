import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const site = new URL("../site/", import.meta.url);
const read = (path, enc = "utf8") => readFile(new URL(path, site), enc);

// Browsers keep a tab icon by its address for weeks, so the new mark has its
// own (/favicon.svg): a page still asking for /icon.svg shows the old T.
test("every page asks for the new tab icon", async () => {
  const drills = (await readdir(new URL("public/practice/", site))).filter((f) => f.endsWith(".html")).map((f) => `public/practice/${f}`);
  const pages = (await readdir(new URL("public/", site))).filter((f) => f.endsWith(".html")).map((f) => `public/${f}`);
  for (const file of ["app/index.html", "src/worker.js", ...pages, ...drills]) {
    const html = await read(file);
    assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml"/, file);
    assert.doesNotMatch(html, /<link rel="icon" href="\/icon\.svg"/, file);
  }
});

test("favicon.ico holds three PNGs, where its index says they are", async () => {
  const ico = await read("public/favicon.ico", null);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 3);
  [16, 32, 48].forEach((size, i) => {
    const at = 6 + 16 * i;
    assert.equal(ico.readUInt8(at), size);
    const png = ico.subarray(ico.readUInt32LE(at + 12), ico.readUInt32LE(at + 12) + ico.readUInt32LE(at + 8));
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(png.readUInt32BE(16), size);
  });
});
