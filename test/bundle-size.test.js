import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

// What a phone downloads to run the app: its JavaScript, gzipped, as built
// by `npm run build` in site/app (into site/dist/assets). It may grow by a
// tenth over its size when this check was added before it fails; then make
// the new code smaller, or raise BASELINE here and say why in QA-REPORT.md.
// Runs once the app is built (CI's build-site job, after the browser
// tests locally); REQUIRE_BUILD=1 makes a missing build a failure.

/**
 * Bytes, gzipped: 34,234 on 26 November 2026 (QA-REPORT.md, Baseline),
 * plus 1,549 on 29 November 2026 for tags and first years, 729 the same
 * day for the "Find programmes for you" corner button and its panel, and
 * 1,129 the same day for setting up after sign-up, 754 for the hero, search
 * and finder changes, and 344 for the hero's live card and counting
 * figures (QA-REPORT.md, Speed budgets). Plus 1,344 on 30 November 2026
 * for the "Programmes for", Location, "Apply early" and "Opening in 2
 * weeks" filters and each listing's "Also on", "Checked" and "Report a
 * problem" (QA-REPORT.md, Listings you can trust). Plus 1,290 on 1
 * December 2026 for the header's search button and the owner's Reviews
 * panel (QA-REPORT.md, Reviews and the header). Plus 373 on 5 December
 * 2026 for My applications' "Up next" strip, "Move to" buttons, undo and
 * stage links (QA-REPORT.md, Speed budgets). Plus 856 on 6 December 2026
 * for the Stats tab's campaign links report, and 218 the same day for
 * merging it with where sign-ups came from (QA-REPORT.md, Campaign links).
 * Plus 672 on 7 December 2026 for each listing's status, countdown and who
 * checked its date (QA-REPORT.md, Where each listing stands), and 1,271 the
 * same day for the filters in the address and search that copes with "M&G",
 * typos and old names (QA-REPORT.md, Search and filters you can share).
 * Plus 389 on 11 December 2026 for the calmer My applications board: its
 * "Add test date" and "Practice" buttons, stage notes and figures band
 * (QA-REPORT.md, A calmer My applications board), and 759 the same day
 * for "Did you mean …?" on the sign-up form (QA-REPORT.md, Catching
 * mistyped email addresses). Plus 849 on 17 December 2026 for the top of
 * your tracker once signed in (QA-REPORT.md, Past the front page).
 * Plus 175 on 18 December 2026 for the filters in three sections, insight
 * days under Spring weeks and Settings in groups with option cards
 * (QA-REPORT.md, The list redrawn, and Settings organised).
 * Plus 2,100 on 22 December 2026 for the City: the hero's tooltip and
 * loader, the firms directory and the closing-dates chart (QA-REPORT.md,
 * The City at 6am). The drawing itself, /skyline.js (8.4 KB), is a file of
 * its own, loaded after the page is up, and isn't counted here. Plus 745
 * the same day for the example email beside setting up, the finder's
 * starting points and the bars on the Stats tab (QA-REPORT.md, The City at
 * 6am: the rooms inside). Plus 4,158 the same day for finding your place in
 * the live list: the bar that stays on phones, the rail of closing weeks,
 * and coming back to where you were (QA-REPORT.md, Finding your place in
 * the list).
 */
// The scripts the page itself loads. The owner's Stats tab is fetched when
// it's opened (App.jsx, OwnerPanel), so no visitor downloads it (5.3 KB as
// split out on 22 December 2026, which paid for the board's drag, stage bar
// and towers: 56,904 bytes before both, 56,513 after). So are Settings and
// setting up (Own.jsx), for people with a tracker, since 29 December 2026:
// 62,238 bytes before, 57,868 after.
export const BASELINE = 34_234 + 1_549 + 729 + 1_129 + 754 + 344 + 1_344 + 1_290 + 373 + 856 + 218 + 672 + 1_271 + 389 + 759 + 849 + 175 + 130 + 540 + 1_500 + 500 + 2_100 + 745 + 4_158;
export const BUDGET = Math.round(BASELINE * 1.1);

const assets = new URL("../site/dist/assets/", import.meta.url);
const built = existsSync(assets);

/** The gzipped size of each built script the app's page loads as it opens. */
export function gzippedScripts(dir = assets) {
  const page = readFileSync(new URL("../index.html", dir), "utf8");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".js") && page.includes(`/assets/${f}`))
    .map((f) => ({ file: f, bytes: gzipSync(readFileSync(new URL(f, dir)), { level: 9 }).length }));
}

test(
  `the app's JavaScript stays within ${BUDGET.toLocaleString("en-GB")} bytes gzipped (10% over ${BASELINE.toLocaleString("en-GB")})`,
  { skip: !built && !process.env.REQUIRE_BUILD && "the app isn't built (npm run build in site/app)" },
  () => {
    assert.ok(built, "site/dist/assets is missing: build the app first (npm run build in site/app)");
    const scripts = gzippedScripts();
    assert.ok(scripts.length > 0, "no scripts in site/dist/assets");
    const total = scripts.reduce((n, s) => n + s.bytes, 0);
    const detail = scripts.map((s) => `${s.file} ${s.bytes}`).join(", ");
    assert.ok(total <= BUDGET, `${total} bytes gzipped (${detail}), over the budget of ${BUDGET}`);
  },
);
