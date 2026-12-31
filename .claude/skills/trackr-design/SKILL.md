---
name: trackr-design
description: Design rules for the Ahmad's Trackr website (site/public) and its emails. Use before changing any page, style, email layout, image or icon, so new work matches the existing look and doesn't drift into a generic template.
---

# Ahmad's Trackr design rules

**The City at 6am, drawn from live data.** Every tower is a firm and every
floor is one of its programmes. A lit floor is taking applications, a red one
closes within a week, a dark one isn't open yet. That one idea carries the
whole site: lit means open. Decoration has to say something true about the list.

## Night and day
- **Night** (`.night`, the same in both themes): the header, the top of every
  main page, the closing band and the footer. It redefines the tokens, so
  anything inside it needs no colours of its own.
- **Day** (light theme) or a lighter night (dark theme): where people read and
  work: the list, the board, FAQ answers, drills, the legal pages.
- Where a page opens with numbers (`.head-figures`, `.welcome-figures`), they
  are the river: a full-width dark band with the City standing on it. Never
  put text or numbers straight on lit windows.

## The City
- `site/public/skyline.js` draws it (WebGL 2, no library), loaded after the
  page is up by `components/Skyline.jsx`. Pointing at a tower names the firm
  and the programme. It stops off screen, and draws still frames with
  reduced motion or a software renderer.
- `site/public/sky/*.webp` are stills from the same code (`node
  scripts/skyline.mjs`): before the live one is ready, without WebGL, and
  along mastheads and the closing band.
- **Winter**, 1 December to 6 January by the date in London (`src/season.js`,
  the one rule; `vt.js` carries its text and a test keeps them the same): snow
  on the roofs and the river's bank, and a colder sky. `vt.js` puts
  `is-winter` on `<html>` before the page draws; the stills are swapped by the
  `--sky-*` properties in styles.css (name a picture through those, never by
  its address), the live City is told by `Skyline.jsx`, and emails pick
  theirs by the date they're made. Nothing needs deploying, and the rest of
  the year the City is drawn exactly as before.
  - Snow lies on roofs, steps, streets and the bank, never over a floor: amber,
    red and dark read the same as in July. Lit floors have none on their ledges.
  - It's winter, not Christmas: snow and cold light only. No hats, baubles,
    fairy lights, or red and green (red means "closes within a week").
  - Any change to how the City looks needs both sets of stills:
    `node scripts/skyline.mjs`, then the same with `--winter`.
- `Floors` is a firm as a tiny tower, beside its name in the list and the
  directory. `Closings` is the next six weeks as columns of floors.

## Tokens (site/public/styles.css `:root` and `.night`)
| Token | Light | Dark | Night |
|---|---|---|---|
| `--bg` | `#EFF4F4` | `#071A21` | `#05161C` |
| `--surface` | `#FFFFFF` | `#0D252E` | `#0B222B` |
| `--text` / `--ink` | `#06191F` | `#EAF2F2` | `#EAF2F2` |
| `--muted` | `#49606A` | `#A3B9BF` | `#A3B9BF` |
| `--accent` (links, focus) | `#005468` | `#FFC061` | `#FFC061` |
| `--alert` (text) | `#B8301A` | `#FF8A70` | `#FF8A70` |
| `--ok` | `#17694A` | `#86D9AE` | `#86D9AE` |

The lights are the same everywhere: `--lit #FFC061` (open, and the main
button, with `--on-lit #1F1200` text), `--hot #F0452B` (closes within a week),
`--dim` (not open yet). They mark things as small squares, bars and floors,
always beside words; they are never the colour of text on a light page.
Every grey leans to petrol. Text is 4.5:1 or better on what's behind it.

## Type
- **Mona Sans** (self-hosted, variable width and weight), one family for
  everything. Headlines are wide (`font-stretch: 112%`), weight 600, tracking
  -0.035em, line height about 1. Body is normal width, 16px.
- Labels are sentence case at 13 to 15px; no capitals, no tracking.
- Numbers are proportional. `tabular-nums` only in tables and running clocks:
  Mona Sans's fixed-width figures have slab 1s and slashed 0s.
- The wordmark is the mark (a T built like a tower, one floor lit), then
  "Ahmad's Trackr". `node scripts/brand.mjs` draws the icons, email logo and
  link preview; run it after skyline.mjs.
- Typographer's punctuation in visible text: curly apostrophes and quotes (’ “ ”), en dashes for ranges, `hanging-punctuation: first`, `text-wrap: pretty` on paragraphs. Straight quotes only in code and attributes.
- Links: underline 1px, offset 0.2em, 2px on hover. Selection is the accent at 22%.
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
- Fixed-width figures (`tabular-nums`) have a slashed zero in this face: tables only. Clocks, counts and money in running text use the ordinary figures.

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
- Corners 4px on controls, 8 to 12px on cards and panels. Something rounded inside a padded box: the box's radius is the inner radius plus the padding, so the curves run parallel.
- Borders are ink at low opacity (`--border`), not a solid grey, so a hairline
  looks the same on the page, a card or a grey column.
- The header is night on every page (clear over the front page's hero until you scroll), then gets a hairline (`html.scrolled`, set by nav.js and main.jsx), and a 2px lit line along its foot fills with how far down the page you are (scroll timelines only). It never changes height: that would jolt the page. Menu links get a 2px ink underline growing from the middle on hover.
- First paint is the real page. The Worker sends the front page's hero in its HTML (site/src/seo.js `heroHtml`, the same markup as Landing.jsx), with the real numbers, the sign-up form and the proof under its button, and the app takes over without anything moving. Nothing in the hero or a sign-up form fades, rises or is hidden on load, and a number is never shown as 0 or counted up: it's the final figure from the start. Entrances elsewhere are fine only if they never hide content on first paint (below the first screen, or played on a change).
- The hero opens with a live line (free, and how many opened this week), sets "in one place." in the lit colour, and has a "New this week" card on the river with the live numbers: it shows the first of up to six real listings that opened this week at first paint, then goes through the rest, each later one rising in, with a rail along its foot filling for 4 seconds until the next. It's the one thing that moves on its own, so it holds still under the pointer or focus, off screen, in a hidden tab and with reduced motion. The live numbers (listed, taking applications, firms) are plain figures beside it.
- Under the sign-up button (front page and /signup), one muted line of proof: "1,433 listed programmes, checked at 5:52am today", from the live count and the time of the last morning update in London (site/app/src/lib/live.js `proofLine`). It says "yesterday" or the date when the update wasn't today, never "today" when it's false, and is in the HTML the Worker sends. Never a number written into a page by hand.
- "Find programmes for you" is a quiet outlined block under the list's search (never floating over content); its panel slides in down the right-hand side on wide screens and rises as a sheet on phones. The site menu's link is `/opportunities#find`.
- The list's search has a magnifier, Clear once there's text (Esc clears too), "/" to jump to it on keyboards, and a live count of matches under it.
- Product screenshots have no frame or window chrome: rounded corners and a soft shadow.
- The footer: wordmark and one line on the left; Product, Help and Legal columns (14px titles, muted links); then a hairline and the disclaimer with © on the right. Same markup on every static page and in `Footer.jsx`. Every tap target is at least 24px (axe target-size).
- Rows that scroll sideways on phones fade out at the right edge (mask-image).
- Full-height things use `100dvh` (after a `100vh` fallback).
- One shadow (`--shadow`), for things that float or lift. Rows in the list are white cards on the page; the board's stages have towers (My applications, below).
- The closing band is the City at night with one lit button of the normal size.
- Visitor pages grow to 1760px wide, with side margins that scale (24px to 80px), so
  big monitors aren't two-thirds empty. On the front page from 960px the words sit on the left over the dark side of the City; below that the City stands under them. Type and figures grow with the width.
- Use the width on computers (1024px and up): the list has a sticky filter
  sidebar and cards in a grid (equal heights per row, status controls along
  the bottom); My applications shows the stages side by side; Settings is two
  columns. Phones stay one column.
- The list's default sort is "Open first": "Taking applications"
  by closing date, then "Opening later", by when each is expected to open.
- Finding your place in the list (Finder.jsx): from 1200px a rail beside it has
  a row for each week of closing dates and month of openings, with a floor for
  each firm; below 1024px a slim bar stays under the header with the search,
  the type, where you are (it opens the same contents) and the filters. Back
  and reload return to the same place (the history entry, never storage).
- My applications: a card has the firm, the programme, what's next and one
  control, and the rest behind Details. On a computer a card can be dragged to
  another stage; the button, the menu and the drag share one `move`. On phones
  the stages with their counts stay under the header and follow the scroll.
- "Paste an invite email" (Invite.jsx, lib/invite.js) reads the email on the
  device: never send it, log it or keep it, and never fill in what it doesn't
  say. Each thing found shows the email's own words beside it. A new shape of
  email goes in test/invite.test.js first.
- Over the board, at most one thing asks for attention: the plan for the next
  online test (TestPlan.jsx, a night panel). Applications gone quiet
  (Quiet.jsx) stay folded under one line, and what's only nice to have
  ("Share your season", sharing reply times) goes below the board.
- Anything made to be shared (Recap.jsx, a firm's link preview in
  site/src/card.js) is the City with real figures, and a season's picture
  never names a firm.
- The owner's Stats tab (OwnerStats.jsx) is white cards on one 16px grid. A
  headline number always says what it's worth (against last week by the same
  moment, or as a share of everyone). New people are towers, a floor each,
  with the busiest lit; shares are a row of 20 windows.
- `.quiet` is the outlined button's class. Nothing else may use it.
- How long a firm takes to reply (site/src/timings.js) is opt-in, needs five
  different people, and never shows how many or who. Don't lower that, and
  don't note programmes for particular groups.

## Words, forms and states
- Sentence case for every UI string (buttons, labels, headings, menus, tabs,
  table headers, toasts, email subjects): capitalise the first word, names and
  acronyms, nothing else. "My applications", "Delete my tracker", never "My
  Applications".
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
  "Status" label: the chosen stage is always showing and names it (on the
  board, as the heading of the column it's in).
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
The one exception, asked for by the owner, is falling snow in winter (above),
and it doesn't loop for long: it falls when the page opens and while you
scroll or move the pointer over the City, then thins out and has stopped
within five seconds (`snowfall` in skyline.js). That's what WCAG 2.2.2 asks
of anything moving by itself without a pause button, so don't lengthen it.
With reduced motion or no graphics chip, snow lies but none falls. It falls
behind the page's words, thinly there and not at all behind the menu.
- Durations: 200ms (presses, small fades, menus), 300ms (panels opening: How to apply, Details, Settings), 550ms (entrances), 700ms (the hero screenshot, scroll reveals). Exits are 20% shorter than their entrance (panels close in 240ms, menus in 160ms).
- Easing: only three curves, the same in CSS and motion.jsx. Ease-out `cubic-bezier(0.25, 1, 0.5, 1)` (`--ease-out`, `EASE`; `--ease` is an alias) for anything arriving, leaving, settling or tied to the scroll; emphasis `cubic-bezier(0.32, 0.72, 0, 1)` (`--ease-emph`, `EMPH`) for the bigger moves; ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)` (`--ease-move`, `MOVE`) for things travelling across the screen (cards gliding, the tab underline). No ease-in on screen, no bounce, overshoot or scale above 1.
- Rises: 24px for things arriving after load (never the hero, which is there at first paint), 32px for sections scrolling into view, 16px for cards. List rows are staggered 30ms apart. Firm names pop in (scale 0.9 to 1).
- Scroll-linked on the front page: where the browser has CSS scroll timelines (`animation-timeline: scroll()/view()`), sections move with the scroll itself, forwards and back, instead of playing once: the hero headline lifts 24px and dims as you leave it; the firm names pop in (the first five staggered), "What's coming up" rises, its rows slide in, and the closing band's headline grows in. Moves are 16 to 24px with the ease-out, and every reveal runs `entry 10%` to `cover 30%`, so it's done before it's a third of the way up the screen. No parallax: nothing on the page moves at a different speed from it (the City behind the flight is the one exception: it holds still and the camera moves). They use the separate `translate`/`scale` properties, so they add to entrance animations (`transform`) and hover or press. Elsewhere the play-once `a-view` reveals stay; with reduced motion nothing moves.
- Also with the scroll: the hero's product shot drifts up and settles back as you leave it; the closing band opens out from an inset rounded card to the full width; on the other pages, steps, questions, test groups and firm sections rise in; and the footer's brand and columns rise in one after another. Never on the list's own rows (a row still rising at the foot of the screen looks faded and takes a tap off target), never on a link or button by itself (it can move out from under the pointer between press and release, and the press is lost), and never on something already on the first screen (it would sit half-finished). FAQ answers open and close to their own height (`interpolate-size`).
- Section headlines on the front page reveal word by word (`Words` in motion.jsx): each word sits in a clipped box and rises from behind its edge, 45ms after the last, with the emphasis curve. The section titles and the closing band's play with the scroll (`words-scroll`); the hero's headline doesn't move at all. Only position moves, never opacity, so contrast never dips, and the heading still reads as one sentence.
- Between pages, a 220ms ease-out crossfade with the header staying put (`@view-transition`, Chrome and Safari 18.2+; a normal load elsewhere; off with reduced motion). `vt.js` loads before first paint on every page so a crossfade cut short by a redirect isn't reported as an error.
- What's inside a panel settles in piece by piece as it opens (30ms apart).
- Popovers (the header dropdowns, the phone menu) start at scale 0.95 and grow from the button that opened them, and shrink back into it when they close (`Presence`, `.is-exiting`).
- Cards glide to their new place over 450ms; switching tabs slides the content in 24px from the side; the toast rises 24px from 0.95.
- Presses scale to 0.97 (`.lift`, `.press`, chips). Main buttons lift 2px on hover; cards lift 3px with an accent edge. Use the CSS `translate` and `scale` properties for these, so they don't fight an entrance's `transform`.
- "Saved" pulses once to confirm. A status note under a form fades in only when it changes, never on load. Text that swaps for other text (Menu/Close) blurs in from 4px.
- No inline `<style>` tags or `style="..."` attributes in markup: the site's CSP (`style-src 'self'`) blocks them. The `style` prop on a component and `element.animate()` are fine.
- Reduced motion (the CSS media queries, and `reducedMotion()` in `motion.jsx`): nothing moves or fades.

## Never
Decoration that says nothing (orbs, dot grids, stock gradients), rainbow
badges, purple-and-black, icon sets, sparkle icons, emojis, checkmark bullets,
fake terminal or window chrome, bento grids, three feature cards in a row,
fake testimonials, pricing tiers, em dashes, "it's not X, it's Y" copy. Keep
the Privacy and Terms pages, skeleton loaders and real product screenshots.
The only gradients are the sky and the scrims that keep words readable on it;
the only blur is glass over the City.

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
Pages for what students search for (`/spring-weeks`, `/law-vacation-schemes` and the
others in `site/src/lists.js`) are drawn by the Worker like `/closing`: the day towers,
then what's open by the day it closes, then short answers. Their figures and sentences
come from the day's list. Add one only for a search people really make, with enough
open to be worth landing on.
`/opening` is `/closing` the other way round: what's likely to open, a tower a week,
going by the day each opened last time. Its floors are dark, as none is open yet, and
it always says the date is last time's (or the firm's own): never a promise. The same
weeks are on each search page, under what's open.
Firm pages (`/firms/<slug>`) and the A to Z (`/firms`) are drawn by the
Worker (site/src/firms.js) inside faq.html's header, closing band and footer,
so they never drift from the static pages. The A to Z leads with the firms
taking applications now, soonest to close first, as white cards; the list
itself is plain lines, never boxes (548 of them), each beside its own tiny
tower (`floors()`: one floor a programme, red, amber or dark, with a key and
the count in words). Searching hides the
cards, so the matches come straight under the box. Test prep has the same kind of
search (`public/prep.js`), by firm or by test. The controls of both stay
`hidden` until their script runs: without it, each page is still the whole
list. The masthead of a firm's page is that firm's own tower (site/src/tower.js, an SVG
the Worker writes): a floor for each programme, top to bottom in the page's
order, a step in the building for each section, over `sky/quay.webp` (the City's
low roofs only, so the one tower standing is that firm's). One floor is named
beside it: the next to close, or the shared one. `/firms.js` names the floor
you point at, marks its row, and keeps a small tower beside the list with your
place in it. The tower is a picture of the list, so it's hidden from screen
readers and skipped by Tab.
Below it, programmes are grouped by where they stand, not by kind, under the
list's own headings (OPEN_SECTIONS in dates.js): taking applications, events by
their day, closing date not confirmed, may be open now, opening later. Each
section gives its rows to the tower, so the two never disagree. A date or a
caveat is said once, as the group's heading, never on every line. What's open
is white cards beside its date; what has no date is plain lines, folded after
six. The whole line opens the programme, with "Apply" on what's open (an arrow
on a phone); Share is an icon until it has something to say. Kinds are buttons
that narrow the list, from eight programmes. On wide screens "What the
application involves" stays in view on the right. A share link (`?l=<key>`)
shows the listing first in a "Shared with you" box and names it in the link
preview. The page ends with four more firms of the same kind taking
applications now.
On the A to Z the letters stay in view and mark where you are; "Find a firm"
(any word of its name, or a short or old one: `CALLED` in firms.js) and "Open
now" are added by `/firms.js`, and hidden without it.
The long pages (practice, test prep, privacy, terms) have a contents list
that says where you are (`components/Contents.jsx`, `public/toc.js`): from
1100px a rail in view on the left, below that a strip flush under the header
(the legal pages keep theirs in the text). The section you're in has a lit
square. A click glides there, a jump with reduced motion, and headings land
clear of whatever is stuck to the top. Don't add a second jump bar. Practice
opens with "Where you left off" for someone with scores on the device; `vt.js`
makes room for it before the page draws.
In the drills, "blue" is `--drill-blue`, never the accent (petrol by day,
amber by night), and the other colour is named as it looks (`toneName` in
practice/drills/_shapes.js). Every kind of question is worked out again by
`test/helpers/practice-check.js`: a new one needs adding there.
Every practice drill has a picture of itself (`components/DrillPicture.jsx`):
a night window in either theme, 320 by 180, showing what's on screen in that
test, with few, large marks so it reads at 120px on a phone. A new drill needs
one (the build fails without it). Where windows or floors are counted, they
are the test's real numbers (`test/pages.test.js` checks), and a sum shown is
right. Amber is the answer or the part you're on, red the wrong one or the
opposite. They're decoration: the name and what it is are always beside them.
The front page's "How it works" is a flight through the City (Flight.jsx,
Skyline.jsx, public/skyline.js, lib/flight.js). One canvas sits behind the
hero and everything up to the product shot: it scrolls with the hero, then
stays while the scroll moves the camera. The parts, in order: only the floors
closing within a week; up one well-known firm's tower, stopping at the floors
in the list beside it; from high up, only your own floors lit; then 6am, the
email, and the sun coming up until the river runs out into the page's own
colour (a dark page gets first light only). Every firm, count and date in it
is from today's list (`flightPlan`), and a part with nothing true to show is
left out. The words are ordinary sections (`.leg`) that scroll over the
picture and hold for a while (`position: sticky`), each bringing its own dark
scrim: never pin or crossfade text by script. `routeAt` turns the scroll into
a place on the camera's route (even steps rest on a shot, odd ones travel);
add a shot in `shots` in skyline.js and a `.leg` for it. Nothing is measured
while scrolling. The camera glides after the scroll (130ms), the picture
drops resolution when a device can't keep up, and only the part on screen is
drawn. `/city` is the same page for people with a tracker (who get their
tracker at `/`): their own applications are the lit floors, and "Open your
tracker" stands where the sign-up form was. With reduced motion, or no graphics chip, the picture changes once per
part and nothing flies; without WebGL the still picture stays.
The tab icon is `/favicon.svg` (its own cut on a 16px grid, from brand.mjs)
with `/favicon.ico`. Browsers keep a tab icon by its address, so a new
picture needs a new file name.
Layout from 1024px wide: filters in a sticky sidebar, listings as a card
grid, and My applications as four stages read left to right (Applied, Online
test, Interview, Offer), Rejected and Not interested behind one quiet button
under them. Below 1024px the filters fold
behind a "Filters and sort" button. Listings open now come first, then
"Opening later", then "Closed".
My applications (Pipeline.jsx, BoardCard.jsx): a card shows the firm, the
programme, what's next and when, and one control in two parts (the next stage,
and an arrow for every stage); the date, practice, notes and closing date are
behind "Details". A stage's tower has a floor for each application: red has a
date within a week, lit a later one (or it's an offer), dim none yet. With a
mouse, cards are dragged between stages (lib/drag.js, no library), with
Rejected and Not interested at the foot of the screen while one is held; on
touch and keyboards the card's own control does it. Every way in calls the
same `move`, so saving, undo and failures are the same. Below 1024px a bar of
stages with their counts stays under the header and follows the scroll. A date
belongs to its stage: moving on from a test takes its date off
(lib/board.js), and moving back puts it back.
A visit's `?ref=` (and utm_source) rides along in the address to every
page of ours, so it reaches whichever sign-up form is used: the Worker adds
it to the internal `<a href>`s in the HTML it serves, and `/carry.js` (on
every page) adds it to a link drawn by script as it's followed
(site/app/src/lib/carry.js has the rules). So link to our pages with plain
root-relative `<a href="/...">`, never by setting `location` in script, and
never keep the label in a cookie or storage (the privacy policy says so).
Keep the front page to: hero, the flight, the product shot, firms, what's coming up, call to action.
Longer explanations belong on their own page.

## Emails
All of them are built from `src/email-kit.js`: a night masthead with the City
along its foot (`/sky/email.jpg`, a JPEG as Outlook shows no WebP), then
daylight for the lists. The masthead's colours (`NIGHT`) are the same in light
and dark mode; everything below it carries a `t-*` class for dark mode.
- The sign-in email loads nothing (no picture, no typeface), so opening it
  tells no server anything. Its City is table cells (`towers`).
- The morning email draws the next 14 days the same way: a floor for each
  programme closing that day, red within 7 days, to scale when a day has more
  than 14. The red towers must add up to "closing within 7 days".
- It has to read with styles stripped, pictures off and in Outlook, and stay
  under `HTML_BUDGET`, or Gmail cuts off the links to stop the emails.
- Redraw the picture with `node scripts/skyline.mjs <address> email`, and the
  snowy one with `--winter` after it.

## Product screenshots
`node scripts/screenshots.mjs` rebuilds `site/public/shots/` (app on desktop
and phone, the morning email; light and dark) from sample data. Re-run it
after visible UI changes. They are WebP, about 200 KB each on desktop. Commit only the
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
