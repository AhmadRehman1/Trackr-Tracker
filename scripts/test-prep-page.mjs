// Builds site/public/test-prep.html (the "Test preparation" page) from what
// the tracker already knows: each firm's usual tests (src/firm-tests.js) and
// the test providers' free practice (src/practice.js). The site's header and
// footer come from faq.html, so the menu stays the same everywhere.
//
//   node scripts/test-prep-page.mjs
//
// test/pages.test.js fails if the page is out of date with the data.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIRMS } from "../src/firm-tests.js";
import { PROVIDERS } from "../src/practice.js";
import { slugOf } from "../site/app/src/lib/firms.js";

const PUBLIC = new URL("../site/public/", import.meta.url);

// The firms in the order they're listed, split where each kind of firm starts.
const GROUPS = [
  ["banks", "Banks and advisory firms", "Goldman Sachs"],
  ["consulting", "Consulting and accountancy", "PwC"],
  ["asset-managers", "Asset managers", "BlackRock"],
  ["trading", "Trading firms", "Jane Street"],
  ["others", "Other firms", "bp"],
];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

function firmsIn(group) {
  const at = (name) => FIRMS.findIndex((f) => f.name === name);
  const i = GROUPS.indexOf(group);
  const start = at(group[2]);
  const end = i + 1 < GROUPS.length ? at(GROUPS[i + 1][2]) : FIRMS.length;
  if (start < 0 || end < start) throw new Error(`test-prep page: can't find where "${group[1]}" starts`);
  return FIRMS.slice(start, end);
}

function firmRow(f) {
  const tests = f.tests.filter((t) => t !== "own");
  const practice = PROVIDERS.filter((p) => tests.includes(p.name) && p.url);
  const links = [...f.prep.map((p) => link(p.url, p.label)), ...practice.map((p) => link(p.url, p.label))];
  return `    <div id="${slug(f.name)}">
      <dt>${esc(f.name)}${tests.length ? ` <span class="tests">${tests.map(esc).join(" · ")}</span>` : ""}</dt>
      <dd><p>${esc(f.what)}</p>${links.length ? `<p class="prep-links">${links.join(" ")}</p>` : ""}<p class="prep-firm"><a href="/firms/${slugOf(f.name)}">${esc(f.name)}’s programmes and closing dates</a></p></dd>
    </div>`;
}

function providerRow(p) {
  // Providers with no official practice have a tip instead: "Pymetrics games: there's no..."
  const [title, tip] = p.url ? [p.name, null] : [p.name, p.label.split(": ").slice(1).join(": ")];
  return `    <div>
      <dt>${esc(title)} <span class="tests">${esc(p.stage)}</span></dt>
      <dd>${p.url ? `<p class="prep-links">${link(p.url, p.label)}</p>` : `<p>${esc(tip.charAt(0).toUpperCase() + tip.slice(1))}.</p>`}</dd>
    </div>`;
}

export function renderTestPrepPage() {
  const faq = readFileSync(new URL("faq.html", PUBLIC), "utf8");
  const title = "Test preparation: Ahmad's Trackr";
  const description = "What each firm's spring week and insight programme usually asks you to sit, and free official practice for every test.";
  const url = "https://ahmadstrackr.me/test-prep";
  const head = faq
    .slice(0, faq.indexOf('<main class="wrap" id="content">'))
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${description}">`);
  const foot = faq.slice(faq.indexOf('<section class="cta"'));
  const groups = GROUPS.map((g) => [g, firmsIn(g)]);
  return `${head}<main class="wrap" id="content">
<section class="page-head" aria-labelledby="page-title">
  <p class="kicker">Test preparation</p>
  <h1 id="page-title">Know the test before the invite arrives.</h1>
  <p class="lede">What ${FIRMS.length} firms usually ask spring week and insight applicants to sit, with their own advice and free official practice. Firms change their tests from year to year, so the invite always wins. Your tracker shows the same thing on each application.</p>
  <nav class="jump" aria-label="On this page">${groups.map(([[id, title]]) => `<a href="#${id}">${esc(title)}</a>`).join(" ")} <a href="#providers">Practice by test</a></nav>
</section>
${groups
  .map(
    ([[id, title], firms]) => `
<section class="prep-group" id="${id}" aria-labelledby="${id}-title">
  <h2 class="section-title" id="${id}-title">${esc(title)}</h2>
  <dl class="prep-list">
${firms.map(firmRow).join("\n")}
  </dl>
</section>`,
  )
  .join("\n")}

<section class="prep-group" id="providers" aria-labelledby="providers-title">
  <h2 class="section-title" id="providers-title">Practice by test</h2>
  <p class="section-lede">When you know which company runs the test, practise on its own site. When you don't, SHL and Cappfinity are the most common for spring weeks.</p>
  <dl class="prep-list">
${PROVIDERS.map(providerRow).join("\n")}
  </dl>
</section>

${foot}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("test-prep.html", PUBLIC), renderTestPrepPage());
  console.log("site/public/test-prep.html");
}
