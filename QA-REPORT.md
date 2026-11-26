# QA report: filling the test gaps (November 2026)

What was checked, what was found, and what was done about it. The
"Issues found" section is written for anyone, not just developers.

## Baseline (before any change)

Measured on 26 November 2026, at `main` after PR #91, in a Linux cloud
container (Chromium only: WebKit couldn't be downloaded there).

| What | Result |
|---|---|
| Unit tests (`npm test`) | 294 pass, 0 fail, about 30 s |
| Browser tests (`npm run test:e2e`) | 132 pass, 2 skipped (keyboard menus, desktop only), 0 fail, 1.7 min, Chromium: `desktop` 1280 px and `phone` (Desktop Chrome at 375 px) |
| App JavaScript, gzipped (`site/dist/assets/*.js`) | 34,234 bytes (one file, `index-*.js`, 100,736 bytes before gzip) |
| `/opportunities` with 1,500 listings | 1,067 KB of HTML: the list is in it twice, as plain HTML for search engines and as the app's data |
| First listing drawn, 1,500 listings, Pixel 7, CPU slowed 4x | 1,459 to 1,763 ms over 6 runs (459 ms with no slowdown, so the slowdown works) |
| Search narrowing all 1,500 to one firm, same phone | 84 to 165 ms over 6 runs |
| A1: does the local site send the security headers? | Yes. `wrangler dev` serves `site/public/_headers`: the Content-Security-Policy is on `/`, `/opportunities`, `/faq`, `/firms` and `/styles.css`, so CSP checks can run in the normal browser tests |
| Service worker files (`SHELL` in `site/public/sw.js`) | All 13 return 200 locally. But every page also loads `/vt.js`, which isn't in the list (see the issues below) |

