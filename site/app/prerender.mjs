// Renders the static pages (src/pages, written in JSX) into ../public as
// plain HTML: fast to load, readable without JavaScript, and nothing inline
// for the site's Content-Security-Policy to block. The Worker, the tests and
// the deploy use those files as they are.
//
//   npm run pages                 write them (npm run build does this first)
//   npm run pages -- --check      fail if any is out of date with its JSX (CI)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const PUBLIC = new URL("../public/", import.meta.url);
const ROOT = fileURLToPath(new URL(".", import.meta.url));

// Elements that start on their own line in the output. Only between two of
// these (tag after tag, no text) is a line break added, where it can't
// change what's shown: inline content stays exactly as written.
const BLOCK = new Set(
  "html head body header main section footer nav aside div p ul ol li dl dt dd h1 h2 h3 h4 h5 h6 details summary form figure table thead tbody tr th td blockquote meta link title script".split(" "),
);
const VOID = new Set(["meta", "link", "input", "img", "br", "hr", "source", "area", "base", "col", "embed", "track", "wbr"]);

/** One page's HTML, laid out a line per block so a change shows up as a readable diff. */
export function layout(html) {
  // `<meta ...>` rather than `<meta .../>`, as HTML writes them.
  html = html.replace(/<([a-z]+)\b([^>]*?)\/>/g, (m, tag, attrs) => (VOID.has(tag) ? `<${tag}${attrs}>` : m));
  let out = "";
  let depth = 0;
  let prev = null; // the tag just before this one, when there's nothing between them
  let last = 0;
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)\b[^>]*>/g)) {
    const [tag, closing, name] = m;
    const between = html.slice(last, m.index);
    const next = { name, closing: !!closing, block: BLOCK.has(name), empty: VOID.has(name) };
    // Whitespace beside the edge of a block is never drawn, but a line
    // break just inside one is left out anyway, so short ones stay on a line.
    const edge = (prev?.block && next.block) || (prev?.block && (prev.closing || prev.empty)) || (next.block && !next.closing && (prev?.closing || prev?.empty));
    const sameElement = prev && !prev.closing && next.closing && prev.name === name;
    if (!between && prev && edge && !sameElement) out += `\n${"  ".repeat(Math.max(0, depth - (next.closing ? 3 : 2)))}`;
    out += between + tag;
    if (next.closing) depth--;
    else if (!next.empty) depth++;
    prev = next;
    last = m.index + tag.length;
  }
  return out + html.slice(last);
}

/** { "faq.html": "<!doctype html>..." } for every page in src/pages. */
export async function renderPages() {
  // The pages and their components go through Vite's JSX transform, as in
  // the app; "react" is Preact, as vite.config.js sets for the browser.
  const { module } = await runnerImport(fileURLToPath(new URL("src/pages/index.js", import.meta.url)), {
    root: ROOT,
    mode: "production",
    logLevel: "error",
    oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
    // "react" is Preact's core and hooks here, not its React layer
    // (preact/compat, as in the browser): that layer moves each `class` to
    // the end of its tag, and the Worker finds faq.html's
    // `<main class="wrap" id="content">` by its text.
    plugins: [
      {
        name: "react-is-preact",
        enforce: "pre",
        resolveId: (id) => (id === "react" || id === "react-dom" ? "\0react-is-preact" : null),
        load: (id) => (id === "\0react-is-preact" ? 'export * from "preact"; export * from "preact/hooks";' : null),
      },
    ],
  });
  const { h } = await import("preact");
  const { renderToStaticMarkup } = await import("preact-render-to-string");
  const pages = {};
  for (const [file, Page] of Object.entries(module.PAGES)) {
    const html = renderToStaticMarkup(h(Page));
    // The Content-Security-Policy (style-src 'self') would block these: use a class.
    if (/<[^>]+\sstyle=/.test(html)) throw new Error(`${file}: a style attribute won't survive the Content-Security-Policy; use a class instead`);
    const source = `site/app/src/pages/${Page.name}.jsx`;
    pages[file] = `<!doctype html>\n<!-- Built from ${source} by \`npm run pages\` in site/app: edit that, not this file. -->\n${layout(html)}\n`;
  }
  return pages;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const pages = await renderPages();
  const stale = [];
  for (const [file, html] of Object.entries(pages)) {
    const path = new URL(file, PUBLIC);
    let current = null;
    try {
      current = readFileSync(path, "utf8");
    } catch {
      // not written yet
    }
    if (current === html) continue;
    stale.push(file);
    if (!check) {
      mkdirSync(new URL(".", path), { recursive: true });
      writeFileSync(path, html);
    }
  }
  if (check && stale.length) {
    console.error(`Out of date with their JSX: ${stale.join(", ")}. Run \`npm run pages\` in site/app and commit the result.`);
    process.exit(1);
  }
  console.log(check ? `${Object.keys(pages).length} pages up to date` : stale.length ? `Wrote ${stale.map((f) => `site/public/${f}`).join(", ")}` : "Pages already up to date");
}
