import { test } from "node:test";
import assert from "node:assert/strict";
import { BOX, floorHeight, towerSvg } from "../site/src/tower.js";
import { firmBody, firmsIndexBody, firmsOf, slugOf } from "../site/src/firms.js";

// A firm's own tower on its page (site/src/tower.js), and what the A to Z knows firms by.

const floors = (n, state = 1, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `l-${from + i}`, state, name: `Programme ${from + i}` }));

/** Every point of the drawing's paths, on the page. */
function points(svg) {
  const out = [];
  for (const [, d] of svg.replace(/<defs>[\s\S]*?<\/defs>/, "").replace(/<path class="tw-(leader|street)".*/g, "").replace(/<g mask=[\s\S]*?<\/g><\/g>/, "").matchAll(/ d="([^"]*)"/g)) {
    let [x, y] = [0, 0];
    for (const [, how, to] of d.matchAll(/([MLlVHz])([^MLlVHz]*)/g)) {
      const [a, b] = to.split(/[ ,]/).map(Number);
      if (how === "V") y = a;
      else if (how === "H") x = a;
      else if (how === "l") [x, y] = [x + a, y + b];
      else if (how !== "z") [x, y] = [a, b];
      out.push([x, y]);
    }
  }
  return out;
}

test("a tower of any size, 1 programme to 60, stands inside its picture and on the water's edge", () => {
  for (const blocks of [[floors(1)], [floors(2), floors(1, 0, 2)], [floors(1), floors(19, 0, 1)], [floors(19), floors(16, 2, 19)], [floors(60)], [1, 2, 3, 4, 5, 6, 7].map((n) => floors(n, n % 3, n * 10))]) {
    const n = blocks.flat().length;
    const { svg, at } = towerSvg(blocks, { seed: "firm" });
    assert.equal(svg.match(/<a class="floor /g).length, n, "a floor each");
    const all = points(svg);
    assert.ok(all.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
    assert.ok(Math.min(...all.map(([x]) => x)) > 240, `${n}: clear of the label on its left`);
    assert.ok(Math.max(...all.map(([x]) => x)) <= BOX.w, `${n}: inside on the right`);
    assert.ok(Math.min(...all.map(([, y]) => y)) >= 0, `${n}: inside at the top`);
    assert.ok(Math.max(...all.map(([, y]) => y)) <= BOX.h - BOX.river + 0.1, `${n}: not in the river`);
    assert.ok(at > 0 && at < 85, `${n}: the label is level with a floor (${at}%)`);
  }
  assert.ok(floorHeight(1) > floorHeight(5) && floorHeight(5) > floorHeight(30), "seen from further away as it grows");
});

test("the drawing carries nothing the Content Security Policy blocks, and is the same each time", () => {
  const { svg } = towerSvg([floors(4), floors(3, 2, 4)], { seed: "goldman-sachs" });
  assert.doesNotMatch(svg, /style=|<style|<script|\son\w+=/);
  assert.equal(svg, towerSvg([floors(4), floors(3, 2, 4)], { seed: "goldman-sachs" }).svg);
});

const LISTINGS = [
  { key: "a:1", company: "Goldman Sachs", title: "Spring <b>Week</b>", kind: "Spring week", url: "https://x.example/1", deadline: "2099-01-05" },
  { key: "a:2", company: "Goldman Sachs", title: "Summer Analyst", kind: "Summer internship", url: "https://x.example/2", details: "Not open yet · London" },
];

test("each floor is lit as its programme is, and leads to its row; names are escaped", () => {
  const firm = firmsOf(LISTINGS).firms.get("goldman-sachs");
  const html = firmBody(firm, { now: "2099-01-01" });
  assert.match(html, /<a class="floor is-hot" href="#l-a-1" tabindex="-1"[^>]*><title>Spring &lt;b&gt;Week&lt;\/b&gt;: Closes 5 Jan 2099<\/title>/);
  assert.match(html, /<a class="floor is-dim" href="#l-a-2"/);
  assert.match(html, /<li class="firm-row is-hot" id="l-a-1"/);
  assert.match(html, /1<\/dd><\/div><div><dt class="is-hot">closes within a week/);
  assert.doesNotMatch(html, /Not open yet/, "said once, as Opening later");
  assert.match(html, /id="later-title">Opening later <span class="count">1</);
});

test("a shared programme's row has its id once, so its link goes to one place", () => {
  const firm = firmsOf(LISTINGS).firms.get("goldman-sachs");
  const html = firmBody(firm, { now: "2099-01-01", sharedKey: "a:2" });
  assert.equal(html.split('id="l-a-2"').length - 1, 1);
  assert.match(html, /<div class="tower-tag">.*?<strong>Summer Analyst<\/strong>/s, "and it's the floor named");
});

test("a firm nobody has researched gets help all the same, and nothing is claimed about it", () => {
  const firm = firmsOf([{ ...LISTINGS[0], company: "Zed & Co" }]).firms.get(slugOf("Zed & Co"));
  assert.match(firmBody(firm), /We haven’t checked what Zed &amp; Co’s application involves/);
});

test("the A to Z can find a firm by its other names, and MBDA is one firm", () => {
  const { firms } = firmsOf([...LISTINGS, { ...LISTINGS[0], key: "b:1", company: "JPMC" }, { ...LISTINGS[0], key: "c:1", company: "Mbdacareers" }, { ...LISTINGS[0], key: "c:2", company: "MBDA" }]);
  const html = firmsIndexBody(firms);
  assert.match(html, /data-also="[^"]*\bjpmc\b[^"]*\bjpm\b[^"]*">(<svg.*?<\/svg>)?<a href="\/firms\/jp-morgan">/);
  assert.match(html, /data-also="gs">(<svg.*?<\/svg>)?<a href="\/firms\/goldman-sachs">/);
  assert.equal(firms.get("mbda").listings.length, 2);
  assert.ok(!firms.has("mbdacareers"));
});
