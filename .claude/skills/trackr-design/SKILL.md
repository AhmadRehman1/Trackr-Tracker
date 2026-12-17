---
name: trackr-design
description: Design rules for the Ahmad's Trackr website (site/public) and its emails. Use before changing any page, style, email layout, image or icon, so new work matches the existing look and doesn't drift into a generic template.
---

# Ahmad's Trackr design rules

The site should feel like Mercury turned up a notch: precise, airy and
confident, with boldness that comes from scale and weight (very large
headlines, heavy ink rules, big figures, one reversed-out band), never from
decoration. A real product, not a template. When in doubt, remove something.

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

- Never a pure grey (red, green and blue equal). Paper (`--bg`, `--surface`,
  `--border`) is a faintly warm off-white; ink (`--text`, `--muted`) is a
  faintly blue near-black, on purpose, like ink on paper. The dark theme is
  cool throughout. A new grey takes the temperature of the family it joins;
  don't start a third.
- A colour's shades (hover, pressed, its dark-theme value, tints mixed from it)
  keep its hue within a few degrees in OKLCH; only lightness and chroma change.
  Now: accent 265–268, alert 24, ok 156 in both themes.
- In the dark theme, every colour keeps its hue and loses chroma (the accent goes
  from 0.138 to 0.081). It's lighter so it reads as text on the dark page, and a
  light colour at full chroma glows. Change it in the dark tokens, never per component.
- Text and icons on a coloured fill are `--bg` (it flips with the theme) or a
  deeper shade of that fill's own colour, at 4.5:1 for text and 3:1 for icons;
  never `--muted` or black on a colour.

## Type
- UI and headings: **Schibsted Grotesk** (self-hosted, `fonts/schibsted-grotesk.woff2`).
- Body: Schibsted Grotesk too, 15.5px (one typeface for the whole site; only the wordmark differs).
- Typographer's punctuation in visible text: curly apostrophes and quotes (’ “ ”), en dashes for ranges, `hanging-punctuation: first`, `text-wrap: pretty` on paragraphs. Straight quotes only in code and attributes.
- Every number that can change (counts, dates, stats) uses `font-variant-numeric: tabular-nums` so it doesn't jitter.
- Links: underline 1px, offset 0.2em, 2px on hover. Selection is the accent at 22%.
- The wordmark only: Newsreader 600, "Ahmad's" in ink and "Trackr" in italic
  accent, struck through with one straight accent line (it isn't The Trackr).
  The icon is that struck italic T, light on the accent. `node scripts/brand.mjs`
  redraws the icons, email logo (brand.png) and link preview (og.png) from the
  site's CSS; run it after screenshots.mjs.
- Scale (px): 13, 15, 17, 20, 28, 40, 56, 72, 92. Headlines are weight 700, tracking -0.04em or tighter, line-height about 1, with `text-wrap: balance`.
- The front page headline runs the full width (up to 92px); the pitch and the product shot sit under it. Section titles up to 60px, page titles up to 72px.
- Live numbers are large figures (up to 84px) in a band under a 2px ink rule. Firm names are in ink at up to 34px.
- Labels: 12px small capitals, +0.06em, in a colour; never filled pills.
- Line height tightens as the type grows: the biggest headlines 0.95–1.05,
  stepping up to 1.2–1.3 for 20–28px headings, and a heading is never looser
  than a smaller one. Body text and labels 1.5; long reading (FAQ answers, How
  to apply) 1.6. A heading never inherits the body's line height.
- Weight: body text, descriptions, hints and table cells are 400. 600–700 is
  for headings, labels that name things (field labels, table headers, small
  capitals, buttons) and at most one value per block, the one that matters
  (an urgent closing date). Never bold a paragraph.
- Alignment: left-align anything that runs past two lines. Centre only headings
  and text of one or two lines (the closing band, a short empty state), and a
  heading takes the alignment of the text it introduces.
- Text of different sizes on one line (a figure and its unit, a stage name and
  its count, a title and its date) aligns on the baseline (`align-items:
  baseline`), never the centre. Text beside an icon, checkbox or toggle centres on it.
- Stacked figure and label: start with a gap equal to the label's font size (a
  13px label 13px under its figure). When the two sizes are within 1.25× of
  each other, they're lines of one block at the larger line height, no gap.

## Space and shape
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Sections 96px apart on desktop, 64px on phones. Hero top padding 96 to 128px.
- A heading sits much closer to what it introduces than to what's above it: at
  least twice the space above as below (48px above and 8px below by default; a
  section title has the section spacing above it). Zero the top margin of the
  element after it (`h2 + p { margin-top: 0 }`) so the small gap survives margin
  collapse. A heading at the top of a box uses the box's padding as its space above.
- Buttons and fields: the text's line fills about half the control's height
  (15px text, 10px top and bottom, about 44px with the border). Buttons, fields,
  chips, tabs, menu items and the toast have twice as much padding at the sides
  as at the top (`10px 20px`), 2–3px less on the side of a leading icon. Cards,
  panels and bands never have less at the sides than at the top. On touch
  screens a control under 44px keeps its look and gets a 44px hit area from a
  pseudo-element. Not boxed, so exempt: text-only buttons (Add note, Share,
  How to apply), the underline tabs (the first lines up with the page edge)
  and the phone Menu button (its text lines up with the page edge).
  The sign-up button sets the boxes' 24px line height, so it's exactly as tall as them.
- Corners 6px. Something rounded inside a padded box: the box's radius is the
  inner radius plus the padding (the header dropdown 14px, the stage columns 18px),
  so the curves run parallel.
- Borders are ink at low opacity (`--border`), not a solid grey, so a hairline
  looks the same on the page, a card or a grey column.
- Paper: the page has a fine grain plus a soft, uneven mottle (two SVG noise data URIs on `body`; grain ink 6.5% and mottle 5% in light, white 4.5% and 3% in dark). The noise filters are pinned to their tile (`x=0 y=0 width=100% height=100%`) so tiles don't show seams. The ink band carries the same grain.
- Halftone: the closing ink band shows the brand mark (the struck italic T) printed in dots, at 12% in the band's reverse colour, off to the right (`.cta::before`, masked with `/halftone.svg`; `node scripts/halftone.mjs` redraws it and a test checks it's current). It is the only halftone on the site. Paper and halftone are the only textures allowed; still no dot grids or gradients.
- The header is the page colour with no rule until the page scrolls under it, then gets a hairline (`html.scrolled`, set by nav.js and main.jsx), and a 2px accent line along its foot fills with how far down the page you are (scroll timelines only). It never changes height: that would jolt the page. Menu links get a 2px ink underline growing from the middle on hover; on the front page the wordmark's strike draws across on load.
- First paint is the real page. The Worker sends the front page's hero in its HTML (site/src/seo.js `heroHtml`, the same markup as Landing.jsx), with the real numbers, the sign-up form and the proof under its button, and the app takes over without anything moving. Nothing in the hero or a sign-up form fades, rises or is hidden on load, and a number is never shown as 0 or counted up: it's the final figure from the start. Entrances elsewhere are fine only if they never hide content on first paint (below the first screen, or played on a change).
- The hero opens with a live line (free, and how many opened this week), underlines "in one place." with an accent rule that draws in (decoration only: the words are there from the start), and has a "New this week" card under the sign-up box (never on top of the product shot): it shows the first of up to six real listings that opened this week at first paint, then goes through the rest, each later one rising in, with a rail along its foot filling for 4 seconds until the next. It's the one thing that moves on its own, so it holds still under the pointer or focus, off screen, in a hidden tab and with reduced motion. The live numbers (listed, taking applications, firms) are plain figures under the 2px rule.
- Under the sign-up button (front page and /signup), one muted line of proof: "1,433 listed programmes, checked at 5:52am today", from the live count and the time of the last morning update in London (site/app/src/lib/live.js `proofLine`). It says "yesterday" or the date when the update wasn't today, never "today" when it's false, and is in the HTML the Worker sends. Never a number written into a page by hand.
- "Find programmes for you" is a quiet outlined block under the list's search (never floating over content); its panel slides in down the right-hand side on wide screens and rises as a sheet on phones. The site menu's link is `/opportunities#find`.
- The list's search has a magnifier, Clear once there's text (Esc clears too), "/" to jump to it on keyboards, and a live count of matches under it.
- Product screenshots sit in a mat: 10px of `--surface-2` inside a hairline, radius = inner radius + 10px.
- The footer: wordmark and one line on the left; Product, Help and Legal columns (12px small-capital titles, muted links); then a hairline and the disclaimer with © on the right. Same markup on every static page and in `Footer.jsx`. Every tap target is at least 24px (axe target-size).
- Rows that scroll sideways on phones fade out at the right edge (mask-image).
- Full-height things use `100dvh` (after a `100vh` fallback).
- 1px hairline borders, and a 2px ink rule above the things that
  matter most (the numbers band, a list's first row, the list's section heads). No shadows.
- One reversed-out band per page: the closing call to action, full width, in
  `--ink` with `--bg` type (so it flips in dark mode). Links and focus rings
  inside it use `--bg`, never the accent. Its button is the normal size: the
  band and its headline carry the emphasis, not an oversized button.
- Visitor pages grow to 1760px wide, with side margins that scale (24px to 80px), so
  big monitors aren't two-thirds empty. On the front page from 1200px the headline
  and sign-up sit on the left and the product shot fills the right, together
  filling the first screen, with the live numbers under both; from 960 to 1199px
  the headline runs across the top. Type and figures grow with the width.
- Use the width on computers (1024px and up): the list has a sticky filter
  sidebar and cards in a grid (equal heights per row, status controls along
  the bottom); My applications shows the stages side by side; Settings is two
  columns. Phones stay one column.
- The list's default sort is "Open first": "Taking applications", then
  "Opening later", each by closing date.

## Words, forms and states
- Sentence case for every UI string (buttons, labels, headings, menus, tabs,
  table headers, toasts, email subjects): capitalise the first word, names and
  acronyms, nothing else. "My applications", "Delete my tracker", never "My
  Applications". Small-capital labels are written in sentence case and set in
  capitals by CSS.
- Buttons, and links styled as buttons, start with a verb and say what happens:
  "Get my tracker", "Browse opportunities", "Save changes". Never a bare
  Submit, OK, Continue, Yes or Confirm.
- Every input, select and textarea has a visible label above it, tied with
  `for`/`id` or by wrapping it; checkboxes, radios and switches have theirs
  beside them. A placeholder is never the label: leave it empty or use it for
  an example (name@example.com). Sign-up email fields are labelled "Email
address", with the hint "Any email address works" under the label, tied to
the box with `aria-describedby` (any address can sign up, not just a
university one). The one exception is a lone search box with a
  visible magnifier, which still has an `aria-label`. The list's search has a
  visible "Search" label instead. A card's status select keeps a hidden
  "Status" label: the chosen stage is always showing and names it.
  When fields wrap onto rows, the rows are 16px apart, so each label sits
  with its own box.
- Sign-up forms say what happens after the tap: who the email comes from
  (Ahmad’s Trackr, noreply@ahmadstrackr.me, `MAIL_FROM` in lib/constants.js)
  and "Check your spam folder if it’s not there in a minute."
- Destructive actions (Delete, Remove, Discard, Leave) never sit beside Save or
  a confirm button and are never styled as the main button. In a row of
  buttons the destructive one comes first in the markup and is pushed to the
  far end with `margin-inline-end: auto` (never `order`, which breaks the tab
  order). Delete my tracker sits apart in its own danger zone under a hairline,
  behind a confirmation. When the confirm button is the destructive action
  ("Delete your tracker?"), Cancel and Delete sit together and Cancel takes the focus.
- Tables: columns of quantities people compare (counts, days left,
  percentages) are right-aligned, header included, with tabular figures and
  the same number of decimals down the column. Text, and numbers that are
  names (IDs, phone numbers), stay left.
- Every list, board, search and stats panel that can be empty shows three
  things: what's empty in plain words, one line on what goes there, and one
  button for the next step, chosen by why it's empty. Nothing there yet: it
  starts the first one (My applications → "Browse opportunities"). A search or
  filter found nothing: it clears it, and the text names the search. It failed
  to load: "Try again". One message per cause, never a bare "No items found."
- Not adopted, on purpose: layered drop shadows (there are no shadows) and an
  oversized call-to-action button (see the reversed-out band).

## Motion
The site is written in JSX (`site/app`): React components built with
Preact (the build points `react` at it), with no animation library. The
front page, live list and tracker run as an app; the other pages are
rendered to static HTML, so they animate with the CSS classes alone.
Entrances are CSS animations, the `a-*` classes at the end
of `site/public/styles.css` (`--i` staggers a list; `stagger(i)` in
`site/app/src/lib/motion.jsx` sets it). That file also has the few helpers CSS
can't do alone: `Reveal` (a panel opening from its own height), `InView`
(reveal on scroll), `useGlide` (anything marked `data-flip` glides to its new
place) and `useLinger` (a card fades out where it was). Use these,
not new values or a library. There's no count-up: live numbers are shown as
they are.
Motion should be noticeable (people should see the page come alive) but calm:
no bounce, no overshoot, nothing that loops on its own.
- Durations: 200ms (presses, small fades, menus), 300ms (panels opening: How to apply, Details, Settings), 550ms (entrances), 700ms (the hero screenshot, scroll reveals). Exits are 20% shorter than their entrance (panels close in 240ms, menus in 160ms).
- Easing: only three curves, the same in CSS and motion.jsx. Ease-out `cubic-bezier(0.25, 1, 0.5, 1)` (`--ease-out`, `EASE`; `--ease` is an alias) for anything arriving, leaving, settling or tied to the scroll; emphasis `cubic-bezier(0.32, 0.72, 0, 1)` (`--ease-emph`, `EMPH`) for the story's bigger moves; ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)` (`--ease-move`, `MOVE`) for things travelling across the screen (cards gliding, the tab underline). No ease-in on screen, no bounce, overshoot or scale above 1.
- Rises: 24px for things arriving after load (never the hero, which is there at first paint), 32px for sections scrolling into view, 16px for cards. List rows are staggered 30ms apart. Firm names pop in (scale 0.9 to 1).
- Scroll-linked on the front page: where the browser has CSS scroll timelines (`animation-timeline: scroll()/view()`), sections move with the scroll itself, forwards and back, instead of playing once: the hero headline lifts 24px and dims as you leave it; the firm names pop in (the first five staggered), "What's coming up" rises, its rows slide in, and the closing band's headline grows in. Moves are 16 to 24px with the ease-out, and every reveal runs `entry 10%` to `cover 30%`, so it's done before it's a third of the way up the screen. No parallax: nothing moves at a different speed from the page. They use the separate `translate`/`scale` properties, so they add to entrance animations (`transform`) and hover or press. Elsewhere the play-once `a-view` reveals stay; with reduced motion nothing moves.
- Also with the scroll: the hero's product shot drifts up and settles back as you leave it; the closing band opens out from an inset rounded card to the full width; on the other pages, steps, questions, test groups and firm sections rise in; and the footer's brand and columns rise in one after another. Never on the list's own rows (a row still rising at the foot of the screen looks faded and takes a tap off target), and never on something already on the first screen (it would sit half-finished). FAQ answers open and close to their own height (`interpolate-size`).
- Section headlines on the front page reveal word by word (`Words` in motion.jsx): each word sits in a clipped box and rises from behind its edge, 45ms after the last, with the emphasis curve. The section titles and the closing band's play with the scroll (`words-scroll`); the hero's headline doesn't move at all. Only position moves, never opacity, so contrast never dips, and the heading still reads as one sentence.
- Between pages, a 220ms ease-out crossfade with the header staying put (`@view-transition`, Chrome and Safari 18.2+; a normal load elsewhere; off with reduced motion). `vt.js` loads before first paint on every page so a crossfade cut short by a redirect isn't reported as an error.
- What's inside a panel settles in piece by piece as it opens (30ms apart).
- Popovers (the header dropdowns, the phone menu) start at scale 0.95 and grow from the button that opened them, and shrink back into it when they close (`Presence`, `.is-exiting`).
- Cards glide to their new place over 450ms; switching tabs slides the content in 24px from the side; the toast rises 24px from 0.95.
- Presses scale to 0.97 (`.lift`, `.press`, chips). Main buttons lift 2px on hover; cards lift 3px with an accent edge. Use the CSS `translate` and `scale` properties for these, so they don't fight an entrance's `transform`.
- "Saved" pulses once to confirm. A status note under a form fades in only when it changes, never on load. Text that swaps for other text (Menu/Close) blurs in from 4px.
- No inline `<style>` tags or `style="..."` attributes in markup: the site's CSP (`style-src 'self'`) blocks them. The `style` prop on a component and `element.animate()` are fine.
- Reduced motion (the CSS media queries, and `reducedMotion()` in `motion.jsx`): nothing moves or fades.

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
`/how-it-works`, `/test-prep` (built from src/firm-tests.js and
src/practice.js), `/faq`, `/privacy`, `/terms`, `/accessibility`,
`404.html`. `/` and `/opportunities` are the app (`site/app`). The rest are
JSX components in `site/app/src/pages`, rendered to static HTML in
`site/public` by `npm run pages` (in site/app): edit the JSX, never the
HTML, and commit both. They share one frame (`components/Page.jsx`: head,
header, closing band, footer), the footer is the same component as the
app's (`FooterLinks.jsx`), and both headers draw their menus from
`site/app/src/lib/nav.js`. They load `/nav.js` for the menus. A rendered page
can't carry `style` props (the CSP); `npm run pages` fails if one does.
`test/pages.test.js` fails if a page is out of date with its JSX.
Firm pages (`/firms/<slug>`) and the A to Z (`/firms`) are drawn by the
Worker (site/src/firms.js) inside faq.html's header, closing band and footer,
so they never drift from the static pages. On wide screens a firm's
programmes sit on the left and "What the application involves" stays in view
on the right. Listing titles are ink, not accent; Share buttons are quiet
outlined buttons. A share link (`?l=<key>`) shows the listing first in a
"Shared with you" box and names it in the link preview.
The front page's "How it works" is a scroll story (Story.jsx): the section
pins under the header and the scroll scrubs one continuous animation of the
product, forwards and backwards (new listings slide in, a tap marks one
applied, the row becomes a card on the board and moves to Online test, the
board steps back as the email rises in), with the step text crossfading
beside it and a progress rail. Each part is a Web Animation whose keyframe
offsets are scroll points. Each step's moves finish in the first two thirds
of its quarter and the rest is a pause, so it settles before the next step;
on phones the track is 280svh (about 70svh per step), elsewhere 400svh. On
touch screens the browser drives the animations from the scroll (a
ViewTimeline over `.story-runway`, on the compositor, no script per frame);
elsewhere script sets them each frame, easing towards the scroll (110ms,
or 50ms after a big jump such as Page Down). Only transform and opacity
move; parts get their own layers (`will-change`) only while the story is on
or near the screen (`is-near`), and nothing is measured while scrolling. The picture is HTML on a
400 by 340 canvas scaled to fit. No screenshots or video; with reduced motion
it jumps between the four finished pictures.
Layout from 1024px wide: filters in a sticky sidebar, listings as a card
grid, and My applications as one row of stages read left to right (Applied,
Online test, Interview, Offer, then Rejected and Not interested), scrolling
sideways inside the board, never the page. Below 1024px the filters fold
behind a "Filters and sort" button. Listings open now come first, then
"Opening later", then "Closed".
A visit's `?ref=` (and utm_source) rides along in the address to every
page of ours, so it reaches whichever sign-up form is used: the Worker adds
it to the internal `<a href>`s in the HTML it serves, and `/carry.js` (on
every page) adds it to a link drawn by script as it's followed
(site/app/src/lib/carry.js has the rules). So link to our pages with plain
root-relative `<a href="/...">`, never by setting `location` in script, and
never keep the label in a cookie or storage (the privacy policy says so).
Keep the front page short: hero, firms, what's coming up, call to action.
Longer explanations belong on their own page.

## Product screenshots
`node scripts/screenshots.mjs` rebuilds `site/public/shots/` (app on desktop
and phone, the morning email; light and dark) from sample data. Re-run it
after visible UI changes. The shots leave out the paper grain: it's the
page's paper, not part of the screen, and noise makes each PNG about three
times bigger (keep the four app shots near 450 KB in all). Commit only the
images whose pixels changed; a re-run re-encodes untouched ones too.

## Before you ship: verify in a real browser
Use Playwright (`/opt/node22/lib/node_modules/playwright`, or the repo's own)
against a local copy of `site/public` with `/api/demo` stubbed:
1. Screenshot at 1280, 390 and 320px wide, light and dark.
2. Check `document.documentElement.scrollWidth - innerWidth === 0` (no sideways scroll).
3. No console errors; exactly one visible H1; fonts loaded (`document.fonts.check`).
4. Keyboard: the header dropdowns open with Enter, close with Esc (focus returns), and Tab moves through them.
5. Computed styles of what you changed: line-height ÷ font-size per text style
   (headings never looser than a smaller heading), body and cell weight 400,
   blocks of three or more lines left-aligned, controls' line ÷ height between
   0.4 and 0.6 with side padding twice the top, and at least twice the space
   above each heading as below it.
6. Type into every field you touched: its label is still there. Empty the data
   you touched (nothing tracked, a search with no results, a failed load): each
   empty state shows its three parts and its button works.
7. Search new strings for Title Case and for a bare Submit, OK, Continue, Yes or Confirm.
8. Show before and after screenshots.
