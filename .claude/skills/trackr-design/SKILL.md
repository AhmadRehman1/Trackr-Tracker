---
name: trackr-design
description: Design rules for the Ahmad's Trackr website (site/public) and its emails. Use before changing any page, style, email layout, image or icon, so new work matches the existing look and doesn't drift into a generic template.
---

# Ahmad's Trackr design rules

The site should feel like Mercury: calm, precise, airy, confident. A real
product, not a template. When in doubt, remove something.

## References
- **Mercury** (mercury.com): restraint, whitespace, crisp type, real product shots.
- **Simplify Jobs** (simplify.jobs): the header's Product / Resources dropdowns.

## Tokens (site/public/styles.css `:root`)
| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FAFAF8` (never pure white) | `#111214` |
| `--surface` | `#FFFFFE` | `#18191C` |
| `--border` | `#E6E6E1` | `#2A2C31` |
| `--text` / `--ink` | `#14161A` | `#ECEDEF` |
| `--muted` | `#5D616B` | `#A0A4AD` |
| `--accent` | `#1E3A8A` (hover `#172E6E`) | `#9DB2E8` |
| `--alert` | `#A1262B` | `#E7958F` |
| `--ok` | `#246B45` | `#8CC7A2` |

One accent colour. Red only for "closing soon", green only for offers.

## Type
- UI and headings: **Schibsted Grotesk** (self-hosted, `fonts/schibsted-grotesk.woff2`).
- Body: the device's system font.
- The wordmark only: Newsreader, with "Trackr" in italic and struck through.
- Scale (px): 13, 15, 17, 20, 28, 40, 56. Hero 56/1.05, -0.03em. Section titles 32 to 40.
- Labels: 12px small capitals, +0.06em, in a colour; never filled pills.

## Space and shape
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Sections 96px apart on desktop, 64px on phones. Hero top padding 96 to 128px.
- Corners 6px. 1px hairline borders. No shadows.

## Motion
- 120 to 200ms, ease-out, opacity and small translate (at most 4px) or scale 0.98 on press.
- Allowed: button press, dropdown and menu open, details expand, toast, one fade-in of the listing cards on first load.
- Everything off under `prefers-reduced-motion: reduce`.

## Never (the "looks vibecoded" list)
Gradients, radial orbs, dot grids, glass or blur, neon or pastel colours,
rainbow badges, purple-and-black, drop shadows, bubbly corners, icon sets
(Lucide etc.), sparkle icons, emojis, checkmark bullets, animated arrows,
fake terminal or window chrome, bento grids, three feature cards in a row,
fake testimonials, pricing tiers, Inter/Geist/Space Grotesk, em dashes,
"it's not X, it's Y" copy. Keep the Privacy and Terms pages, skeleton
loaders and real product screenshots.

## Pages
`/` (front page; your tracker with a personal link), `/opportunities` (the
live list, the same file as `/`), `/signup` (and `/signin`, the same file),
`/how-it-works`, `/faq`, `/privacy`,
`/terms`, `404.html`. Every page uses the same header markup (copy it from
index.html; `test/pages.test.js` fails if they differ) and loads `/nav.js`.
Keep the front page short: hero, firms, what's coming up, call to action.
Longer explanations belong on their own page.

## Product screenshots
`node scripts/screenshots.mjs` rebuilds `site/public/shots/` (app on desktop
and phone, the morning email; light and dark) from sample data. Re-run it
after visible UI changes.

## Before you ship: verify in a real browser
Use Playwright (`/opt/node22/lib/node_modules/playwright`, or the repo's own)
against a local copy of `site/public` with `/api/demo` stubbed:
1. Screenshot at 1280, 390 and 320px wide, light and dark.
2. Check `document.documentElement.scrollWidth - innerWidth === 0` (no sideways scroll).
3. No console errors; exactly one visible H1; fonts loaded (`document.fonts.check`).
4. Keyboard: the header dropdowns open with Enter, close with Esc (focus returns), and Tab moves through them.
5. Show before and after screenshots.
