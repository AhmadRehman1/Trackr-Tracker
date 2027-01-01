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

## Speed budgets (`e2e/perf.spec.js`)

1,500 listings, an emulated Pixel 7 with its CPU slowed 4 times, a first
visit each time. Each figure is the middle of five tries (three in the
earliest runs), timed in the page.

| | This container | CI (four runs) | Budget |
|---|---|---|---|
| First listing drawn, from the page's first byte | 1,300 to 1,393 ms | 1,542 to 2,887 ms | 3,000 ms |
| Search narrowing the full list to one firm | 69 to 90 ms | 57 to 108 ms | 150 ms |
| `/opportunities`, gzipped | 73 KB (1,067 KB unzipped) | same | reported only |

Each budget is the slowest middle figure, plus a quarter, rounded up
(A4). For the first listing that comes to about 3,600 ms, so the
3-second cap applies. The first listing is timed from the page's first
byte: before that, the local test server is building the page (10 to
20 ms), which says nothing about Cloudflare.

CI's machines vary a lot: single first-listing tries there ranged from
1,449 to 3,796 ms, against 1,180 to 1,612 ms here. A 2,500 ms budget
failed once on CI with no change to the app, which is why it's now the
cap and the middle of five. If the speed job fails with no change to the
app, re-run it once. If it fails on a change, the change made the list
slower.

The app's JavaScript budget (`test/bundle-size.test.js`) is a tenth over
its baseline: 34,234 bytes gzipped as measured, plus 1,549 bytes added on
29 November 2026 for tags and first years (the Area and Firm type menus,
the "Open to first years" filter, the tags and first-year line on each
card, and the list of tags with the words people search for them by), and
729 bytes added the same day for the "Find programmes for you" corner
button (the button, the panel or phone sheet it opens, and their motion;
measured as the app with it, 39,471 bytes, less the app without it,
38,742), so 36,512 and a budget of 40,163. The app was already 37,128
bytes, within 529 of the old budget, and this is new code, not growth in
old code. Code the panel no longer needs (it stays mounted when closed, so
it doesn't hold its state elsewhere) was removed first. Splitting the panel
into a chunk loaded on first open would cut what a phone downloads up
front, but the check counts every chunk, so it wouldn't change this number.

Setting up after sign-up (`Onboarding.jsx`: the year someone's in, what to
email them about and how often, asked once they first open their link, in
place of the "What are you applying for?" box) adds 1,129 bytes the same
day: the app with it is 40,600 bytes, against 39,471 without it. So the
baseline is 37,641 and the budget 41,405.

The livelier hero, the search box and the finder moved under it (#104)
added 754 bytes (41,382 against 40,628), which went in without the
baseline being raised, leaving 23 bytes of room. The hero's "New this
week" card going through this week's listings, and the figures rising as
they count, add 344 more (41,726). The baseline is now 38,739 and the
budget 42,613. Six raises in a week: the next growth should be paid for by
trimming something.

The My applications board (#119) went 72 bytes over and was paid for by
trimming its own code (#123), as asked above. Its "Up next" strip (what's
overdue or due this week), the "Move to" next-stage button, undo after a
status change, the test-window hint and the phone stage links then add 373
bytes (45,914 against 45,541 measured the same way): new features rather
than growth in old code, so the baseline rises by that much.

## Issues found

Each one had a failing test before it was fixed.

### 1. With no signal, every page tried to run the front page as a script (fixed)

- **What was wrong:** the site keeps its own files on the phone so it
  opens offline. Every page also loads a small script, `vt.js`, which
  smooths the fade between pages and stops a cut-short fade being reported
  as an error. It wasn't in the list of files kept. So offline, the site
  handed out the front page's HTML in its place, which the browser refused
  to run.
- **Who it affected:** anyone opening the site with no signal, for example
  from the home-screen icon on the Tube. The pages still showed, but every
  page logged an error and the page-change handling was missing.
- **What fixed it:** `vt.js` is now kept, and a file that wasn't kept
  fails as it normally would offline instead of getting the front page.
  The cache is renamed (`trackr-v8`), so phones that already have the site
  fetch the new list.
- **Tests:** `e2e/offline.spec.js`: the list and the FAQ open offline with
  no errors, every kept file exists, and every file the kept pages load
  is kept.

### 2. The list page set up offline mode on its way out (fixed)

- **What was wrong:** someone with a tracker who opens `/opportunities`
  is sent straight on to their tracker at `/`. The app still started
  setting up offline mode on the page it was leaving, which the browser
  then cancelled. Safari logs that as an error.
- **Who it affected:** nobody noticeably. People with a tracker who opened
  the list page got a wasted request and, in Safari, a line in the
  developer console. It showed up because Playwright's WebKit reports any
  console error as a page error, so on the first iPhone CI run two tests
  failed on it and only passed on a retry. (That run's two outright
  failures were the Share tests, issue 3.) The fix is in the product rather than
  the tests because it's harmless and saves the wasted work.
- **What fixed it:** offline mode is only set up on a page that's staying
  (`site/app/src/main.jsx`); the page they land on sets it up as usual.
- **Tests:** `e2e/offline.spec.js` records which pages set up offline
  mode, opens the list with a personal link, and expects only `/`. It
  failed against the old `main.jsx` (it saw `/opportunities` too) and
  passes now, in every browser.

### 3. The Share tests couldn't run in Safari's engine (test-only, fixed)

- **What was wrong:** the tests asked the browser for clipboard
  permission, which Playwright's WebKit doesn't have. The site itself was
  fine.
- **What fixed it:** in WebKit the tests record what the site copies
  instead of reading the clipboard. A new test covers what phones
  actually do: the share sheet, with the listing's own link, from the app
  and from a firm's page.

### 4. A job site that quietly lists nothing went unnoticed (fixed)

- **What was wrong:** if a job site changes its address or format, it can
  answer normally with an empty list. The daily run only warned when a
  site failed outright, so an empty answer looked like a quiet day and its
  listings would have dropped out of the emails unannounced.
- **Who it affected:** nobody yet. Every site had listings in every report
  in the last fortnight, so this is a guard for next time.
- **What fixed it:** a site that lists nothing without failing is named in
  the owner's email ("found no listings today"). The run carries on, and
  nothing about what's listed changes. A site that was only partly
  checked isn't counted, since its own warning already says which pages
  failed.
- **Tests:** `test/daily-run.test.js`: a run where four sites answer
  empty names each of them in the email, still emails, and saves as usual.

## Checked and fine

- **Security policy (CSP):** no page breaks it, on desktop or either
  phone. Every browser test now fails if one does. A test inline script
  planted in `faq.html` made its test fail, as it should, and was removed.
- **Android at 360 px:** every test passed at the narrowest common
  Android width, with Chrome's mobile user agent, touch and pixel density.
- **iPhone (WebKit):** apart from issues 2 and 3, everything passed:
  pages, accessibility in light and dark mode, sign-up, tracker, search
  and the scroll-driven front page. WebKit runs about 2.5 times slower
  than Chromium on CI's machines. Twice a test passed only on a retry
  because it ran out of time: an accessibility scan over 5 seconds, and a
  sign-up click at the 30-second limit. The scan now has 15 seconds and
  the iPhone tests a minute each. If an iPhone test goes flaky again, the
  CI log now shows the page as it was at each failed try.
- **Accessibility with the full list:** no WCAG 2.2 AA violations, and
  no sideways scroll, with 1,500 listings, 80 firms drawn and one firm open.
- **App size:** within budget (see below).

## Results at the end

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 296 pass (295 on CI, where the app-size test runs in `build-site` instead) |
| Browser, `desktop` | 72 pass |
| Browser, `android` (360 px) | 68 pass, 4 skipped (Chromium-only and desktop-only checks) |
| Browser, `iphone` (WebKit) | 67 pass, 5 skipped (offline needs Chromium; keyboard menus are desktop only) |
| Speed (CI) | first listing 1,782 ms (budget 3,000), search 57 ms (budget 150) |
| App size (CI) | within 37,657 bytes gzipped |
| Live site, ahmadstrackr.me | 16 of 16, every run on the pull request |

No test passed only on a retry in the final CI run.

## Listings you can trust (30 November 2026)

After a check of the live site on 30 November 2026 found closed roles still
listed, the FCA under three names and duplicates:

- **Checks on every morning update** (`checkListings` in src/pipeline.js),
  after every other step and before the upload. It fixes what's safe: a
  listing past its closing date (or, with none, its event date) is left out,
  and HTML codes ("&amp;") in names and titles are decoded. It warns the
  owner, in the owner's email under "To look at", about a firm under more than one
  name, the same job listed twice, and a job title used as the firm's name.
- **One row per programme.** The same job on a firm's careers site and its
  job board now counts as one (Goldman's higher.gs.com and Oracle board,
  Marsh McLennan's careers site and Workday, Workday reposts like
  `R_363208-2`). The row kept says which other sites list it ("Also on
  TargetJobs"). `SAME_FIRM` in src/filters.js lists other spellings of a
  firm ("Financial Conduct Authority (FCA)" is "FCA").
- **Each listing** says when the morning update last found it ("Checked
  today") and has "Report a problem", which opens the feedback form with
  the listing named.
- **Filters:** "Programmes for" (Women, Black heritage, Social mobility and
  the other group tags, which used to be hidden inside the Area menu), Location,
  "Apply early (rolling)" and "Opening in 2 weeks" (from last year's opening
  date). Links can set them: `/opportunities?for=Women`, `?city=Leeds`,
  `?opening=1`, `?early=1`.
- **Weekly roundups** have "Expected to open in the next 2 weeks".

The app's JavaScript grew by 1,344 bytes gzipped for these (42,237 to
43,581), added to the baseline in test/bundle-size.test.js.

## Reviews and the header (1 December 2026)

- **Reviews** (`/reviews`): anyone can leave one. It waits until the owner
  shows it from the Stats tab (Reviews), so nothing appears unread; a
  message someone sent the owner can be added there by hand and is shown
  straight away. A phrase in each can be underlined on the page. Limited
  to 3 an hour from one network, with a hidden trap field for bots.
- **Header**: the site's sections (Product, Resources, Firms, Reviews) sit
  in the middle, muted until hovered, with a search button
  (`/opportunities#search` focuses the list's search), Sign in and Get
  started on the right.

The app's JavaScript grew by 1,290 bytes gzipped for these (43,582 to
44,872), mostly the owner's Reviews panel, added to the baseline in
test/bundle-size.test.js.

## Campaign links (6 December 2026)

- **Capture**: a `?ref=` code on any page is trimmed, lowercased and kept on
  the device for 30 days (`site/public/carry.js`); the first code wins, and
  both sign-up forms send the saved code first. Each code is also counted
  once per device as a visit (`POST /api/ref-visit`: the code and the page,
  nothing about the visitor; no third-party analytics).
- **Report**: the owner's Stats tab (Campaign links) and
  `scripts/ref-report.mjs` show visits, sign-ups, sign-up rate and paid or
  organic per code in `trackr_ref_codes.json`, week by week from Monday 7
  December 2026, then friends' invite codes and codes the file doesn't know.
  The test code is left out.

The app's JavaScript grew by 856 bytes gzipped for the report (45,841 to
46,697), added to the baseline in test/bundle-size.test.js.

Later the same day the report and "Where sign-ups came from" became one
"Where people come from" table (your LinkedIn links, friends' links,
everyone else by site, unknown codes), covering every sign-up: older
sign-ups' codes are read from where they came from, and tags sites add to
their own links (ChatGPT's utm_source=chatgpt.com) are counted with that
site. 218 bytes more (46,697 to 46,915), added to the baseline too.

## Where each listing stands (7 December 2026)

The QA pass on 7 December found 1,184 of 1,424 listings with no closing
date, all shown as if open. Now:

- **Status** (`deadlineStatus` in site/app/src/lib/dates.js): open, open
  but may close early, rolling, closing date not confirmed, opening soon
  (with its opening date or last year's), or closed. A listing with no date
  and nothing saying it's rolling is "Closing date not confirmed": the list
  puts those in their own section after "Taking applications", and "Open
  now" and the live "taking applications" count leave them out.
- **On each card**: a countdown with the closing date ("Closes 14 Jan ·
  38 days left"), when it opened where the firm says, and who last checked
  the date ("Date checked on the firm's page 7 Dec", or "Date from other
  trackers, not yet confirmed by the firm"). "Checked today" is now "Last
  seen today", since it only means the morning update still found it.
- **Dates checked by hand** go in src/checked-dates.js (deadline, opened,
  opens, mayCloseEarly, verified, closed), and win over any site's date.

The app's JavaScript grew by 672 bytes gzipped (46,827 to 47,499), added
to the baseline in test/bundle-size.test.js.

## Search and filters you can share (7 December 2026)

From Ahmad's check of the live site the same day:

- **Search**: "M&G", "m and g" and "P & G" are one name, not the letters m
  and g plus every "and" (98 results down to M&G's 13). A search matches a
  listing's type as its tab does ("spring week" finds every spring week,
  whatever the title says), old names ("price waterhouse", "credit suisse",
  "gunvor"), and a typo with no results tries the nearest word the listings
  use, saying so under the box ("1 match for “kpmg”").
- **Filters in the address** (site/app/src/lib/viewUrl.js): the search,
  tab, switches and menus are written to /opportunities?q=...&type=...,
  so a filtered list can be bookmarked or shared and Back brings it back.
  The search box's placeholder fits the sidebar (it was cut off).
- **Firms**: one name each for J.P. Morgan, Aon, Quadrature, Paragon, TD
  Securities, MUFG and Amazon (its AWS adverts); legal endings dropped
  ("Ltd.", ", Inc", "GmbH", "(UK Branch)"); CrowdStrike, BP and HubSpot as
  they write them. Old pages for Gunvor, Siemens Energy and General
  Electric go to Centalion, Omterra and GE Vernova.
- **Unchecked figures**: The Trackr's conversion and acceptance figures
  ("100% fast-tracked", "50% offer") and its notes are no longer shown.
- **Search engines**: firm pages with nothing listed are noindex and out of
  the sitemap; Reviews is out of the menus (still in the footer) and out of
  search results until there's a review.

The app's JavaScript grew by 1,271 bytes gzipped (47,715 to 48,986), added
to the baseline in test/bundle-size.test.js.

## A calmer My applications board (11 December 2026)

- **Firm names stay whole**: on the board the closing date goes under the
  firm, so a narrow column no longer breaks "AlphaSights" or "Citadel"
  mid-word.
- **Said once, not on every card**: "Tests usually expire 2–7 days after
  the invite" sits under the Online test heading. The date field waits
  behind "Add test date" (or "Add next step", "Add interview date") until
  there's a date, and practice links behind "Practice".
- **The summary is a figures band**: large figures over their labels under
  a 2px ink rule, as on the front page (My applications only; the list
  keeps the one-line summary).
- **Empty stages say what goes there** ("No interviews yet. Move a card
  here when you’re invited."), not "None yet."

The app's JavaScript grew by 389 bytes gzipped (48,946 to 49,335), added
to the baseline in test/bundle-size.test.js.

### Fuller first screens

- **Front page shot**: the laptop picture is 720 by 720 (was 720 by 530),
  so it shows whole cards under the summary and Up next. The same picture
  replaces the small phone shot on /signup and sits beside How it works'
  heading, each in the screenshot mat.
- **Live figures beside headings**: a firm's page (listed, taking
  applications, days to the next closing date), the A to Z (firms with
  programmes, taking applications now) and Test preparation (firms, test
  providers, free practice links), as large figures under a 2px ink rule,
  so the right half of the first screen isn't empty on a computer.
- **Questions** in two columns from 1024px: the heading stays in view on
  the left, the questions run down the right.
- **Phones**: the My applications figures share one row, labels wrapping
  under them, instead of spilling onto a second row.

## Catching mistyped email addresses (11 December 2026)

The morning run's log listed people who signed up as …@gmail.con and
…@icloud.coml and never opened their link: an address like that passes the
form's check but can't receive mail, so the sign-up is lost.

- **"Did you mean …?"** on all three sign-up forms (the front page,
  /signup and /signin). A mistyped ending on any address (.con, .cmo,
  .co.ul, .ac.ul) or a misspelt big provider (gmial, hotmial, outlok,
  icould) gets "Did you mean sam@gmail.com?" with a "Send to
  sam@gmail.com" button that sends it there. Sending again sends the
  address as typed: the person knows best.
- **Left alone**: real providers a letter away from a big one (mail.com,
  gmx.com, ymail.com, me.com), other real endings (hotmail.fr) and
  university addresses. test/email-typo.test.js lists them.
- **One list of slips**: site/public/email-typo.js, which /signup.js loads
  when a form is sent and the front page's app bundles.

The app's JavaScript grew by 759 bytes gzipped (49,248 to 50,007), added
to the baseline in test/bundle-size.test.js. Loading it only when a form
is sent came out bigger (921 bytes), because the build wraps any dynamic
import in a preloading helper.

## Past the front page, and your tracker once signed in (17 December 2026)

- **Your tracker's own top**: once you open your link, the page starts with
  today's date, a greeting ("Good evening, Sam."), one line on what matters
  this week (your next test or interview, what closes, what's new), "This
  week" (dated next steps, then what you haven't applied to that closes,
  each taking you to its card) and your figures under a 2px ink rule, every stage shown even at 0. The
  same on both tabs; the tabs now sit right under it, above what they
  switch, and "Up next" moved up into "This week".
- **A header like the rest of the site**: no rule until the page scrolls,
  Firms, Test prep and Help beside Settings on computers, and the same
  width and margins as the visitor pages (up to 1760px).
- **Your emails and feedback** on one ruled row above the footer.
- **Menus** draw their own chevron and are as tall as a field; disclosure
  carets are a drawn chevron rather than a text triangle.
- **The list**: a larger title, "6 taking applications now." without the
  stray gap before the full stop (tabular figures had widened the stop),
  more room per firm, and each firm's page link quieter.
- **/signup**: the page title matches the others (700, up to 72px), and
  "What you get" runs in four ruled columns under the form and the shot,
  so the left half isn't empty under the form.
- **Test preparation**: firm names larger, practice links at normal
  weight, each firm's programmes link quieter, and link underlines a
  little lighter than the words site-wide (full colour on hover).

- **Product screenshots** retaken (scripts/screenshots.mjs): the laptop
  shot is now 1040 by 1171 (the new top, then the board), and the phone
  shot 390 by 662, ending at a row of "This week". Their width and height
  match on the front page (Landing.jsx and the Worker's hero), How it
  works and /signup.

The app's JavaScript grew by 849 bytes gzipped (50,437 to 51,286), added
to the baseline in test/bundle-size.test.js.

## Settings as a panel, and live numbers on the list (18 December 2026)

- **Settings** opens as a panel of its own at the top of the page (above
  the greeting), clear of the header, with a large title, "Close settings"
  (focus goes back to the Settings button), fields on the page colour and
  the right-hand sections one under the other. The button says "Save
  changes".
- **The filters** stick just under the signed-in header (it's one row
  now), so they no longer stop short, and fade at their foot when there's
  more below.
- **The public list** has its live numbers (taking applications, firms,
  new this week) beside its title on computers, as large figures under a
  2px ink rule, and under it on phones.

## Held back (not fixed here)

- **The list page is heavy with a full list.** With 1,500 listings,
  `/opportunities` is about 1 MB of HTML, because the list goes in twice:
  as plain HTML for search engines, and as the app's data. It still meets
  the speed budget on a slowed phone. Halving it would mean changing what
  search engines see, which is a bigger decision than this work.
- **The empty-source warning only arrives on days an email goes out.**
  On a quiet day (nothing new, nothing closing soon) it's only in the
  run's log. Changing when the owner is emailed is a separate decision.
- **Offline mode on a real iPhone isn't covered by the tests.**
  Playwright's WebKit can't be taken offline with a service worker in
  charge. The manual iPhone check below covers it.

## For you: a five-minute check on your own iPhone

The iPhone tests run Safari's engine (WebKit) on Linux, which is close to
an iPhone but not the same, and can't test offline mode. Once this is
live, on your iPhone in Safari:

1. Open ahmadstrackr.me/opportunities and search for a firm.
2. Mark a listing "Applied", and tap Share on another: the share sheet
   should open with the listing's link.
3. Add the site to your home screen (Share, then Add to Home Screen).
4. Open it once from the home screen icon, then close it fully (swipe it
   away in the app switcher). Turn on Airplane Mode and open it from the
   icon again. The list should still show, as last seen.

If any step doesn't work, say which and what you saw.

## The My applications board, polished (18 December 2026)

- Each card on the board has more room and a larger firm name. The stage and "Move to …" now sit side by side and fill the row, with "Move to …" as a quiet outlined button.
- "Add next step", "Practice" and "Add note" moved to the foot of the card under a hairline, so a date you've set sits straight under the stage, in its own small panel with a small-caps label.
- An empty stage is a dashed space saying what goes there; stage counts are in figures.
- Product screenshots regenerated; the app shots are now 1040×1318 (desktop) and 390×702 (phone), and the sizes on the front page, How it works and sign-up pages match.
- Checked: `npm test` 484 passing; Playwright desktop and Android 200 passing; no sideways scrolling at 390 or 1280, light or dark.

## The list redrawn, and Settings organised (18 December 2026)

- **Insight days under Spring weeks.** The list has no Insight tab: insight days and programmes are under Spring weeks, and only those rows say what they are. A saved or linked Insight view opens Spring weeks. In setting up and Settings, "Spring weeks and insight days" is one choice that ticks both. Emails, the Worker and "Find programmes for you" still know the two ids apart, so nothing anyone saved changes.
- **Search.** A filled field with no shouting label (still read out to screen readers), a quiet "/" hint, and the field lifting to white with an accent edge while you type. "Find programmes for you" is a calm white card under it.
- **Filters.** Three sections under small-caps headings (Show only, Narrow down, Order). "Show only" is a checklist with a box that ticks, not a heap of chips. The sidebar scrolls with no scrollbar beside it.
- **Firms.** The type tabs are one segmented control. Each firm is a white card with its programmes as rows inside.
- **Settings.** Three groups (About you, Emails, What you're applying for), each named on the left with a line about it. The choices are option cards with the one-line description that was there but never shown. Home screen, calendar and a new link are three cards; deleting stays on its own line at the foot.
- Tests changed on purpose: second years now get Spring weeks and insight days ticked (insight days are what they usually apply for), and the Spring weeks tab counts insight programmes too.
- JavaScript budget raised by 175 bytes (test/bundle-size.test.js).
- Checked: `npm test` 484 passing; Playwright desktop and Android passing; no sideways scrolling at 390 or 1280, light or dark.

## No university picker on the list (18 December 2026)

- The "Your university" picker is gone from the list's filters. Your university is set in Settings (and when setting up), and campus events still follow it; with it set, "Show every university's events" stays under Narrow down.
- A filter section with nothing to offer that day hides its heading too.
- Checked: `npm test` 484 passing; Playwright desktop and Android 200 passing.

## Firm pages and the front page, finished (18 December 2026)

- **Firms A to Z.** The letters sit in a sticky track (one swipeable row on phones). On computers each letter has its own column with its firms beside it as cells. Firms taking applications have a green edge; firms with nothing listed are dashed and quieter.
- **A firm's page.** Its programmes are in a white card with rows inside, and "What the application involves" is a card of its own beside them.
- **Front page.** The firms listed today are small white cards that go to each firm's page, and "What's coming up" is a white card with rows inside.
- **Readability.** A firm's programmes no longer fade in as you scroll: on a phone they started out see-through, and on the white card that text failed contrast (found by the accessibility check on Android).
- Checked: `npm test` 484 passing; Playwright desktop and Android passing (accessibility 58 of 58 after the fix); no sideways scrolling at 390 or 1280, light or dark.

## Sign up, finished (18 December 2026)

- The form is in one white card: a filled email field and the button at the same height, what happens next under them, and "Already signed up?" with the terms at its foot under a hairline. "Check your inbox" appears in the same card.
- Sign in is that card alone, in the middle of the page on computers.
- "What you get" is numbered 01 to 04, like the front page's story.
- Checked: `npm test` passing; Playwright desktop and Android 200 passing; no sideways scrolling at 390 or 1280, light or dark.

## Apprenticeship removed, test prep, tracker tabs and emails (18 Dec 2026)

- Currie & Brown's "Finance Assistant - Year in Industry placement" is an apprenticeship. TargetJobs lists it as work experience and neither its text nor the firm's advert says apprenticeship, so it's dropped by name in src/corrections.js. Both copies go (one is under "Currie & Brown Holdings"), tested in test/trust-fixes.test.js. It leaves the live list at the next daily run.
- Test prep: each firm is a white card; practice links are rows that name the site they open; the kinds of firm are a sticky track that stops at the end of the list; providers go three across. Its cards don't fade in (faint text on white fails contrast, as on the firm pages).
- Tracker: Opportunities and My applications are heading-sized tabs, the inactive one muted.
- Emails: the morning email's highlights are a ruled row of figures, with an "Open your tracker" button under the headline. Section headings have a 2px ink rule above, cards are rounder, and the footer is ruled off. The sign-in email matches. Checked at 640 and 375 wide.
- Shots regenerated: the desktop shot is now 1040x1310, updated in Landing, HowItWorks, Signup and seo.js.
- npm test 490 passing; Playwright desktop and Android 200 passing (6 skipped).

## Settings polish (18 Dec 2026)

- Save is in a bar that sticks to the foot of the screen while the form is in view. It says "Unsaved changes", with an ink rule above, once anything is edited. It listens for `input`: Preact's `onChange` is the browser's change event, which a text box only fires when it loses focus. Covered by a new browser test (a "settings" test person per browser in e2e/seed.js).
- The home screen, calendar and new link tools are rows of one white card under "Your tracker, elsewhere", in the same two-column layout as the other groups, instead of three grey boxes of uneven height.
- npm test 490 passing; Playwright desktop and Android 202 passing (6 skipped). CI could not run: the account's GitHub Actions minutes are used up.

## Online test practice made findable (18 Dec 2026)

- The signed-in header had no way to the practice drills. It now links Practice (beside Test prep), and so do the footer and the front page's nav (seo.js).
- A test due this week shows a "Practise" link beside it, and the Online test column on My applications says "Practise with timed drills".
- Bundle BASELINE + 130: the settings save bar and these links took the app 65 bytes over its budget.
- npm test 490 passing; Playwright desktop and Android 202 passing.
- Practice page: the 52 firms are one grid of tiles (logo, or name where there's no logo) instead of a long list. A tile opens only that firm, in a popover panel (centred on computers, a sheet from the bottom on phones): its tests, what it sends, the drills that train it with your best score, and links to its programmes and its own advice. Search filters the tiles and Enter opens the first; /practice#firm-<name> opens that firm. The old list's links had also broken (commas and wrapped links) since the test prep restyle shared its styles; the list is gone. The test-type links moved below the firms. New browser test in e2e/pages.spec.js; Playwright desktop and Android 204 passing.

## Fixes from testing the live site in Chrome (18 Dec 2026)

1. Text swap: `a-swap` is an opacity-only fade (was opacity plus blur(4px)); the two `animation-fill-mode: backwards` workarounds for the blur and their comment are gone. The Menu/Close swap was checked mid-animation: filter none throughout. Also removed: the backdrop blur on the settings save bar (added in PR 171), against the no-blur rule; it's a solid surface now.
2. /signup (and /signin, the same form): while "Enter your email address" or "That email address doesn't look right" shows, the field has aria-invalid="true" and aria-describedby="signup-email-hint signup-note"; both go once the field is edited or the note changes to anything else. Wording and focus unchanged. The front page's hero form is a separate component (Landing.jsx, #join-email) and was not changed.
3. "Taking applications": the Worker's isOpen (site/src/seo.js) counted any listing without a past closing date as open, unlike the app's isOpenNow. It now uses isOpenNow: a closing date ahead, or rolling. Firm pages say "N listed, N taking applications now, N dates not confirmed"; the A to Z says "Dates not confirmed" for a firm with only undated listings; the server-rendered list gets a "Closing date not confirmed" group; the owner's "most followed, still waiting" counts only listings marked not open yet. Live data on 18 Dec: 325 of 1,154 current listings move from open to date not confirmed (728 → 403 open), now matching the app and the front page's 403. Goldman Sachs: 20 listed, 1 open, 19 not confirmed. New test: test/firm-open-counts.test.js.
4. displayTitle (site/app/src/lib/dates.js) tidies pipe-separated titles: year after the programme, region (EMEA, APAC…) dropped, place last, "Seasonal/Off-Cycle" read as "Off-cycle Internship". Firm pages and the server-rendered list now use displayTitle too. Stored titles and search are unchanged. 26 of 1,154 live titles have pipes; titles without pipes are untouched.
5. The footer's Reviews link starts hidden and is shown once /api/reviews/any (new, cached five minutes) says a review is shown; nav.js does this on static pages and Footer.jsx in the app, once a visit. /signup's header has no Get started (Sign in stays), and its phone menu doesn't copy one.
- Bundle BASELINE + 540 for the title tidy-up and the reviews check. npm test 492 passing; Playwright desktop and Android 204 passing.
- Practice page: a firm now opens as a dropdown in the page, not a pop-up. Its details appear as a full-width panel straight after the last tile on its row (moved there by practice/hub.js, and again on resize or search), one firm at a time; tapping the tile again, another firm, Close or Esc shuts it. Tiles are buttons with aria-expanded and aria-controls. The browser test now covers the placement, one-at-a-time, Close returning focus, search and #firm- links. Playwright desktop and Android 204 passing.

## One-time note about online test practice (18 Dec 2026)

- src/email.js gains NOTES: one-off notes, each shown only in the emails sent on its own London date. The first, for 19 Dec 2026, introduces the online test practice and links to /practice (on the site's own domain, taken from the tracker link, else ahmadstrackr.me). It's a quiet panel under the masthead, and a short section in the plain-text email. Weekly emails only go out on Mondays, so weekly readers won't see it. Tested: present on 19 Dec, absent on 18 and 20 Dec. npm test 493 passing.

## Daily run report, 18 Dec 2026

- Dead links: checked in a browser and recorded in src/hand-checked.js (CHECKED_18_DEC, newest first).
  - Moved: Citi's two insight programmes (now on jobs.citi.com and Citi's events site; the 5 Dec first-years note moved with it), Baker Hughes, Kraft Heinz, Knight Frank (internships open 11 Jan 2027).
  - Closed on the firm's own page: Rede Partners (all three), Gneiss Energy, bet365's technology placement.
  - Left as dropped: RSM's 19 (its own search still lists other offices, not these), the 410s and "expired / filled / no longer accepting" pages, Astorg and Menzies (gone from their boards), and firm pages that block us or that couldn't be found (PIMCO, Barings, Goldman Sachs' Get Set for GS, Hamilton Lane, Alpha FMC, BGF, BTG Pactual, Enstar, Red Bull, HP, Lidl, Deloitte). Pictet's listing links to PIMCO's page: a source error, not fixed here.
- Closed and open: PwC's summer internships still open are audit in Aberdeen, Bristol, Cardiff and Newcastle; advisory and consulting in Belfast, Cardiff, Leeds and Bristol; strategy in Belfast. Audit & Assurance in Cambridge, East Midlands, Leeds, Southampton, Reading and Watford are marked closed. The generic PwC listings stay (some locations are open). Energia's trading placement is open in a browser (Apply, December job description); it stays.
- J.P. Morgan's Oracle feed answered 302 with Oracle's "x-oracle-rats-data: unplanned-outage" header; BNY's and Lazard's Oracle feeds answered normally. Oracle's outage, no change.
- Duplicates: the same site's undated reposts are now one listing when they're plainly the same office (same place in the details, or a title saying "Multiple Locations"); undated copies in different places are still kept. On 18 Dec's data that merges 8: TJX, PA Consulting, Burns & McDonnell (4), Blackstone. Test in test/trust-fixes.test.js. npm test 493 passing.

## Practice drills on applications at the online test stage (18 Dec 2026)

- An application at Online test, at a firm we have drills for (28 firms, from src/firm-tests.js and lib/drills.js), shows "Practise here": its first three drills by name and a link to that firm on /practice ("All 15 for Optiver", or "More on J.P. Morgan's test"). The test provider's own practice stays beneath, as "From the test provider". On the board, moving a card to Online test opens this straight away; the Practice button still closes it.
- The firm-to-drills map is built in by vite.config.js (__FIRM_DRILLS__, read by lib/firm-drills.js), so the app doesn't carry every drill and firm. BY_PROVIDER, drillsForFirm and firmSlug moved from pages/Practice.jsx to lib/drills.js for this.
- Bundle BASELINE + 1,500: the map is about 1.25 KB gzipped (28 firms, 39 drills), plus the card's code.
- New browser test: Lazard moved to Online test on the board shows its drills and "All 4 for Lazard" (a "practice" test person per browser). npm test 493 passing; Playwright desktop and Android 206 passing.

## Six improvements: reliability, reminders, phones, practice (19 Dec 2026)

1. Missed emails and failing sources: at 07:15 London (a new cron, "15 7 * * *" in site/deploy.sh; 06:15 UTC already covers summer) the Worker emails the owner if no morning emails have gone out, with what the scheduler tried and a link to the run. The daily run reports each source as loaded, partly loaded, empty or failed (POST /api/admin/run-health, table run_health, migration 0023); the owner's Stats tab shows the last run's ("Sources on the last run").
2. Dead links: a firm's general careers page that's gone (404, 410, sent to the home page) now stands in with the nearest page above it that's still up and still about careers, and the run reports it as moved ("Careers pages that moved"). A job's advert is still never swapped for the pages above it. On 18 Dec's 58 dead links this would have kept 2 (Hamilton Lane, Goldman's Get Set for GS); Barings stays dead (only /about/ above it).
3. Evening reminders: at 18:00 London (crons "0 17" and "0 18") the Worker emails anyone with an online test or interview tomorrow, with the firm's drills for a test, plus anything they follow that closes tomorrow. Not to people with emails off or who haven't opened their link; once a day each (reminder_emails, migration 0024; a failed send gives its claim back).
4. Phones: the signed-in header gets a Menu (Firms, Test prep, Practice, Help); fits at 360px; Esc closes it and returns to the button.
5. Cards at Online test show your best score on each drill done on this device ("best 31 / 50"), by percentage where saved.
6. The front page's sign-up field gets aria-invalid and aria-describedby="join-email-hint join-note" while its own errors show, as /signup does. The practice note goes in Monday 21 Dec's weekly roundups only (the daily readers had it on 19 Dec).
- Bundle BASELINE + 500 (the Menu, best scores and field state). npm test 497 passing; Playwright desktop and Android 207 passing. One run had "where there's a share sheet (phones)" fail on Android under the full parallel load; it passed 3 of 3 alone and nothing here touches sharing.

## Hotfix: the deploy failed on Cloudflare's cron limit (19 Dec 2026)

- PR 178's deploy failed: Cloudflare's free plan allows 5 cron triggers per account, and site/deploy.sh asked for 7. The Worker's code and both migrations went out; the scheduler times were "only partially updated", and the deploy's fallback then redeployed without Workers AI, taking it for an AI permission error.
- The seven times now share three cron lines (`45 4,5`, `15 5,6,7`, `0 17,18`); the Worker already works out each firing's job from London time. A new test checks the run, retry, alarm and evening reminders each start exactly once a day in both summer and winter time, from the lines deploy.sh sets, and that there are at most 5.
- deploy.sh now fails with a clear message on the cron limit instead of retrying without Workers AI (tested with a stand-in wrangler). npm test 499 passing.
- Its own deploy then went live with Workers AI and the three cron lines, but the run still failed at the check after it, which looked for the four old single-hour schedules. deploy.sh now writes the list once (`SCHEDULES`), puts it in wrangler.toml and checks Cloudflare against the same list; the tests' fake Cloudflare answers with that list, so they can't drift apart again.

## Every student email on one layout, with dark mode (19 Dec 2026)

- src/email-kit.js is the look of every email a student gets: the morning email (and weekly roundup, opening alerts, first update, friends' version), the sign-in and new-link emails, and the evening reminder. Header with the wordmark, a 2px ink rule, a small-capital label, a 38px headline (30px on phones), a bulletproof button (a coloured table cell, so Outlook on Windows draws it), white cards of rows, and a ruled-off footer.
- Dark mode for the mail apps that follow it (Apple Mail, Outlook for Mac): `color-scheme: light dark`, and every coloured element has a class the dark styles recolour to the site's dark tokens. The wordmark has a dark version (site/public/brand-dark.png, drawn by scripts/brand.mjs from the site's dark theme) that Apple Mail swaps in; Gmail keeps the light colours inline. The sign-in email still loads no images: its wordmark is text.
- Morning email, from 19 Dec's live data: "Coming up" groups a firm's programmes closing the same day into one row ("Lloyds Banking Group · 8 programmes", three titles and a count), in the HTML and the text, and shows 10 rows, not 15. It still comes first when something closes within a week. Each new listing's application steps are one quiet line with a hairline beside it, not a grey box; where the steps came from is said once, in the footer, not on every row. "Everything else" is a table of counts by type, with thousands separators. The figures are up to four (most telling first: closing, next steps, new), two to a row on phones; one alone is a line of words.
- Weight and words per the design rules: the firm is the row's one bold name and an urgent date its one bold value; titles are regular links. Curly apostrophes in visible text.
- Practice under a next step (the morning email) and the drills under a test (the evening reminder) run the full width of the row, not squeezed beside the date.
- The product shot (site/public/shots/email.png) is regenerated without the day's one-off note (renderEmail's new `notes` option).
- The app shots were behind: they now show the header's Practice link (Menu on the phone) and the Practise links from PR 177. scripts/screenshots.mjs sets the browser's clock to the morning, so they always say "Good morning" whenever they're taken. The phone shots are 390x729 (Landing.jsx, seo.js).
- scripts/brand.mjs drew the site's dark paper grain into brand-dark.png, a faint box behind the logo; the page's background is now kept clear. The other brand images are unchanged.
- Tests: grouping by firm and day, dark-mode support in the morning and sign-in emails, no images in the sign-in email, one figure as words. npm test 502 passing; Playwright desktop and Android 208 passing. Checked in Chromium at 640 and 375 wide, light and dark, for every email.

## Listings the 20 Dec run flagged, two checker bugs, and Gmail's size limit (20 Dec 2026)

- 14 listings were hidden as "past their date" though their own pages are still taking applications: RSM's 13 tax internships (the pages said 18 Dec on 7 Dec; now "reviewed on a rolling basis", with Apply) and Deloitte's tax Summer Vacation Scheme ("There is no specific deadline for this role"; a site had 10 Dec). src/checked-dates.js has a new `rolling` check that clears a site's date. The three still left out (Tesco, Sky, a Lloyds placement) really have closed, or Tesco's page turns automated visitors away.
- The run log now lists every listing left out as past its date, with its link and date (the warning only named five).
- EY's Tax Technology & Transformation internship was dropped as "redirects to the site's home page": its ad link lands on EY's job search (`/?jobs=...&program[]=41`). A home page with a real query (not just ad tags) is no longer a dead end (src/links.js, tested).
- Balyasny's Quantitative Researcher - Risk internship went to a 404 because the 5 Dec hand check saved its link as "https://bambusdev.my.site.com/s/ (REQ8478)"; REQ8477 was the same. Both now use the job-page form the other Balyasny checks use, and a test refuses a hand-checked link with a space in it.
- Pictet's Equities Business Management internship had PIMCO's students page as its link: it now goes to Pictet's internships page. Hamilton Lane's Summer Intern goes to the page it moved to. Goldman's Get Set for GS has no page at all now (its UK & Europe programmes page lists no spring insight), so it shows as "Not open yet" with no date, not rolling (a new `notOpenNow` check).
- Energia's Trading Placement is open (closes in a month); "no longer available" is template text on the page. PwC's are as the 18 Dec check found.
- Not found anywhere for 2027: PIMCO Prep, Barings' See the Possibilities, Alpha FMC's diversity internship, BTG Pactual, Enstar, BGF; their listings stay dropped.
- Gmail clips an email past 102 KB of HTML, hiding the footer and its stop links. On a very big day the morning email now shows fewer rows per group ("and N more") until it's under 95 KB; 80 new listings had made 103 KB, now 74 KB. Tested with 400.
- Workday: not changed. Its "Security Check" turns away cloud servers on purpose, so reading it through the website's server instead would be getting around it; the boards (last read 7 Dec) need `npm run workday` on Ahmad's computer, or the Chrome check.
- npm test 505 passing.

## The Chrome check, and four small fixes (20 Dec 2026)

- Workday boards read again in Chrome (Claude for Chrome, docs/chrome-workday-check-prompt.md): data/workday.json now holds 34 open programmes from 43 boards, read 20 Dec (was 7 Dec), via scripts/workday-from-csv.mjs. 10 are new (Brevan Howard, Houlihan Lokey's Black Heritage M&A Insight Day, MUFG's Work Experience Programme, TD's Belfast placement, G-Research and others); 18 have gone, nine of them Citi's UK summer and placement analyst programmes, which Citi's own job site (jobs.citi.com) doesn't list either.
- PwC (jobs.pwc.co.uk, 20 Dec): 9 summer internships open, each with Apply. Open listings go to their own job page or PwC's search; business areas PwC no longer lists are closed. The "applications are closed" the checker read is hidden template text on the page every listing linked to.
- Tesco's Finance Internship isn't on Tesco's internships search any more (9 internships, none in finance): closed.
- Goldman's Get Set for GS was under "New at smaller firms" ("firms the big trackers miss"): the hand-kept programme pages were all marked as off The Trackr, whatever the firm. That's now decided by firm, as for every other listing.
- A careers site's title given as the firm ("Candidate Experience Site", Oracle's default) becomes the firm where the site is known (Tradeweb's).
- Brevo's delivery report gave up on a "429 Too Many Requests" (20 Dec's run); each request now waits and asks again, up to three times.
- The morning email's "Your next steps" links the site's own drills for an online test at a firm that has them, as the evening reminder does; other next steps keep the provider's practice.
- npm test 509 passing; a dry run of the daily check: 2 listings past their date (Sky, Lloyds: both closed), no PwC "closed and open", no Workday "last read" warning.

## Straight to the firm's page, not through an ad tracker (20 Dec 2026)

- Some job-site listings (EY's on TargetJobs) link through an ad server (ad.doubleclick.net) before reaching the firm. The morning check already follows each link; now, for a link on an ad server, the listing keeps the firm's page it lands on, without the ad and campaign tags (dclid, gad_*, AA_tsrc, utm_*...). Students go straight to EY's own page, and the ad server isn't told who clicked. The run log says how many ("Linked N listings straight to the firm's page"). Tested.

## The City at 6am: the whole site redrawn (22 Dec 2026)

- The front page's hero is today's list drawn as the City before dawn: each tower a firm, each floor a programme, lit when it's taking applications and red in its last week. WebGL 2 with no library (`site/public/skyline.js`, 8.4 KB gzipped, loaded after the page is up); one still frame with reduced motion or a software renderer, a picture without WebGL. Pointing at a tower names the firm and programme.
- New on the front page: a directory of firms with each one's floors, and a chart of how many programmes close on each of the next 42 days.
- One typeface (Mona Sans, 98 KB) in place of three files (169 KB). New mark, icons, email logo, link preview and product shots; emails take the new colours.
- The product shots are WebP now: 0.66 MB for all five, from 1.19 MB.
- Baseline for the app's JavaScript raised by 2,100 bytes (54,298 to 56,398 as built): the hero's loader and tooltip, the directory and the chart.
- The halftone and its script and test are gone with the band it was drawn for.

### The City at 6am: the rooms inside (22 December 2026, second pass)

The screens past the front door, looked at one by one (setting up, an empty tracker, drills mid-run, the finder, Stats) and finished:

- Setting up has the 6am email beside it on wide screens, made from today's list and changing with each answer. It's a picture of the answers, so it's hidden from screen readers.
- An empty My applications shows the climb from Applied to Offer as four towers.
- Drills: a night masthead, a clock with the time left as a rail, sums as large as they fit, larger figures, balloons over the City, and the result lit up. "Ink" balloons are "Amber" now, as ink can't be seen at night. On phones, only the chosen format explains itself, so Start is close.
- Fixed-width figures have a slashed zero in Mona Sans, so they're kept to tables.
- Stats: the main figures first, then every count with a bar. Applications by stage is in stage order.
- Baseline for the app's JavaScript raised by 745 bytes (56,381 to 57,126 as built) for the example email, the finder's starting points and the Stats bars.

### The City at 6am: the emails (22 December 2026)

- Every email (morning, weekly, opening alert, first update, evening reminder, sign-in) opens with a night masthead and the City, with its figures in the river under it.
- New in the morning email: the next 14 days as towers, a floor for each programme closing. Left out when there's no shape to show (under 4 programmes or under 3 dates).
- Found while checking: the towers first counted programmes sharing one web page as one, so the red ones didn't add up to "closing within 7 days" (10 against 13). They count the same way now, with a test.
- Someone's own next steps come before the towers, which head the "Coming up" list they draw.
- The picture of the email on How it works is taller, so it still shows the new spring weeks it describes; the words beside it stay in view.
- "All 1 for Morgan Stanley" no longer follows a single drill, in the morning email or the evening reminder.
- The sign-in email still loads nothing when opened. Its skyline is table cells.
- `/fonts/*` may be fetched from other origins, so Apple Mail can use the site's typeface.
- Looked at in Chromium at 700 and 390 px, light and dark, with styles stripped and with pictures off. Not seen in real Gmail, Outlook or Apple Mail.

### Finding your place in the list (22 December 2026)

The live list is 1,137 programmes at 563 firms: about 60 phone screens. Tested as a visitor on today's data at 390 and 1440 px, then:

- On phones, once the search and types have scrolled away, a slim bar stays under the header: search, the type, where you are ("Closes 3 Jan, Taking applications", which opens the list's contents) and Filters with how many are on.
- From 1200 px the contents are a rail beside the list: a row for each week of closing dates, then no set date, then each month of openings, with a floor for each firm. A row goes there. Section headings and an open firm's name hold under the header.
- The list stays where it is when a firm opens or closes, and Back from a firm's page (or a reload) returns to the same place with the same firms open. The place is kept in the browser's own history entry, not a cookie or storage.
- Fixed: "Taking applications" said 596 when 390 were (it counted every programme at those firms); Back lost your place (563 firms became 12); marking a status sent the keyboard to the top of the page; every firm below one that left was rebuilt; rows slid 16px the first time anything changed after they arrived (`useGlide` measured them mid-entrance); shared text said "closes 3 jan"; empty lists had no button.
- "Opening later" is in the order firms are expected to open, and a folded firm says when. It was alphabetical, with no dates.
- Baseline for the app's JavaScript raised by 4,158 bytes (56,904 to 61,062 as built) for the bar, the rail and keeping your place. The room above it is the same as before.
- Tests: `e2e/list-place.spec.js` and two in `test/app-listings.test.js`. Checked in Chromium only, not in Safari or on a real phone.

## Finding opportunities (22 December 2026)

Measured with a dry run of the whole watcher from a cloud container, against
that morning's real run.

| | Before | After |
|---|---|---|
| Listings on the site | 1,076 | 1,151 |
| From firms' own careers pages | 62 | 158 |
| Careers boards read each run (43 Workday ones from a saved file) | about 100 | 224 of 238 |
| Times a weekday the listings are read | 1 | 4 |
| Time for a full run | about 6 minutes | about 5 minutes |

- **Boards nobody was reading.** Listings had linked to about 95 readable job
  boards that were never read themselves. They, and 44 more of well-known
  firms, had 140 open UK student roles: 68 weren't on the site at all, and 72
  only came from job sites. New ones are now added by themselves
  (`src/boards.js`).
- **GitHub's own schedule runs 6 to 16 hours late.** Jobs set for 07:00 UTC
  started between 12:54 and 23:43 over the last 25 runs. The new daytime
  refresh is started by the website's scheduler instead.
- **eFinancialCareers was never read to the end** (three searches stopped at
  10 pages), so none of its closed listings could be taken off. They run out
  on pages 11 to 14; the limit is now 20. Its own internships list adds 14
  that no search found.
- **One firm's page being down kept every firm's closed listings up.** Only
  that firm's are kept now. A test caught a mistake in the first version of
  this, which would have closed a firm's listings whenever its page was down.
- **Junk kept out.** One outfit posts the same internship dozens of times
  under four names (63 listings here); it's left out, and so is any board with
  over 30 student roles or three unlike firms.
- **Not read:** Workday turns cloud servers away, so its 46 newly found boards
  need `npm run workday`; Workable was limiting this container, so its 13
  were counted as not read; TAL.net's robots.txt says no.

## Finding a firm (22 December 2026)

Two pages were long lists with no way to look anything up.

| | Before | After |
|---|---|---|
| `/firms` on a computer | 14,114px | 10,948px |
| `/test-prep` on a computer | 11,701px | about 9,100px |
| Find a firm by typing | no | yes, both (names, initials, no accents or full stops needed) |
| See who's open now | read all 548 | first on the page, soonest to close first |
| See which firms use a test | read all 52 | one tap |

- **The A to Z was hard to read while scrolling.** Each letter faded in over
  its whole height, so the long ones sat at about 40% opacity well up the
  screen. They don't fade now.
- **Without scripts** both pages are still the full list: the search boxes and
  buttons only appear once their script runs.
- `e2e/firms.spec.js` and `e2e/prep.spec.js` cover the searches, the buttons
  and their counts, on a computer and a phone.

## A picture for every drill (22 December 2026)

The practice page listed 54 drills as plain text. Each now has a small picture
of what the test looks like, on the page, on its own page and in "More" lists.

- They're drawn in the page (no image files): `practice.html` is 173 KB, 26 KB
  as sent. A test checks that every drill has one, that no two are the same,
  and that pictures showing a question count show the real one.
- The bar of test kinds was cut off on a computer; every name fits now.

## My applications, for someone with 25 of them (22 December 2026)

Used with 25 applications across every stage, on a laptop, a tablet and phones down to 320 px, as someone new, as the owner, in two tabs and offline.

The board:

- Cards are about half the height on a computer: the firm, the programme, what's next and when, and one control (the next stage, and an arrow for any stage). The rest is behind "Details". 25 applications went from 5,160 to 3,630 px of page at 1440 wide.
- Drag a card to another stage with a mouse. Rejected and Not interested wait at the foot of the screen while it's held; Escape puts it back. The menu, the button and the drag share one function, so saving, Undo and "Offline, will retry" are the same.
- On phones and tablets a bar of stages with counts stays under the header and shows which one you're in.
- Each stage has a tower, a floor per application: red has a date within a week.
- "This week" puts today before anything that has passed, folds a firm's programmes closing the same day into one row, says how many more there are, and "Practise" goes to that firm's drills.

Bugs found and fixed (tests in test/board.test.js and e2e/board.spec.js; the last one was only looked at):

- Moving on from a test carried its date over as the interview's, so it said "Interview: overdue" at once, in the greeting too. A test's or interview's date now goes when you move on, and comes back with Undo.
- Typing a date saved the years 0002, 0020 and 0202 on the way to 2026, and the card jumped about the stage while you typed.
- A tab left open never fetched again: it showed yesterday's list, and a change made in another tab or on a phone could be undone from it. It now catches up when you come back to it, and when another tab saves.
- Two tabs shared one list of unsaved changes and overwrote each other's, so a change made offline in one could be lost by saving in the other.
- Back online, a waiting change took up to 30 seconds to be sent. It goes straight away.
- Opening the email's "See them" link, then a firm, then Back landed on Opportunities, not My applications.
- A closing row under "This week" did nothing when pressed on the Opportunities tab. It searches the list for the firm.
- The figures at the top changed with whatever the list was searching for.
- With the keyboard, moving a card dropped the focus, and arrowing past a stage in its menu saved that stage on the way.
- Deleting a tracker left unsaved notes and an older link on the device.
- A message with Undo went away while the mouse was on its way to it. It waits now.
- A visitor's own My applications had its text over lit windows with no space under it.

Also caught while building it: tabbing backwards, 12 of 30 stops on a phone were hidden under the header and stage bar. They stop below them now.

Speed: the owner's Stats tab (5.3 KB gzipped) is its own file now, fetched when it's opened, so every visitor downloads slightly less than before even with the drag, towers and stage bar. The size check counts the scripts the page loads.

Not checked: real iPhones and Safari (dragging isn't used on touch), and screen readers by ear.

## The scroll flies through the City, and a tab icon browsers can't keep (22 Dec 2026)

- The tab kept showing the old blue T: the new mark had gone out at the same address (/icon.svg), and browsers keep a tab icon by its address. It's /favicon.svg now, redrawn on a 16px grid so its floors stay sharp, with a /favicon.ico (a 404 before).
- The front page's "How it works" was a white picture that pinned for 3,780px. It's now the hero's own City: the scroll flies the camera from the whole of it to the floors closing within a week, up one firm's tower, over the floors you're going for, and into a 6am sunrise that becomes the page (Flight.jsx, lib/flight.js, `shots` in public/skyline.js). Story.jsx and its styles are gone.
- Every count, firm and date in it is from the day's list. Checked against the list's own filter on a copy of the live data: 41 closing within a week in both.
- The words are ordinary sections over the picture, so they read, tab and select as before. Reduced motion, or a computer drawing without a graphics chip: one still per part. No WebGL: the still picture.
- Looked at frame by frame at 320, 390, 1280, 1440 and 2560 wide, light and dark. **Not measured on a real phone's graphics chip**: this was drawn by the processor. It lowers its own resolution if frames are slow.
- skyline.js is about 12.2 KB gzipped (8.4 before), loaded after the page is up.
- In the list, a date being typed was saved with the years 0002, 0020 and 0202 on the way, as the board did. Only a whole date is saved now.
- Two searches for the A to Z were built the same day on two branches; one is left, with the best of both.
- Found by the iPhone tests on GitHub, and fixed: "Find your firm's test" marked the search box but took no typing; the list's bar hid itself when the list was at its top (after picking a filter); "Practise" beside a test due this week was under 24px. There the type buttons end exactly at the header's foot, and Safari rounds the other way, so their last 16px count as gone.

## Paste an invite email (22 Dec 2026)

- My applications has "Paste an invite email": the email goes in a box and the page finds the application, the stage (online test, interview, offer, rejected), the date and a line for the notes ("HireVue interview, by 11:59pm"), each with the email's own words beside it. Nothing changes until it's saved, and Undo puts back the stage, the date and the notes. On a computer, pasting anywhere on the board opens it.
- **The email is read on the device and never sent** (lib/invite.js: plain pattern matching, no AI). e2e/invite.spec.js checks that nothing from it is in any request. The privacy policy says so (6.4).
- It would rather say nothing than guess. Of 18 emails written after the first 36 were passing, it read 15 right first time and said nothing for the other three; of 11 more, 8 were right, one said nothing and two gave the wrong stage. All 65 pass now (test/invite.test.js). Also 1,200 dates in ten formats, and 561 of the 563 firms on the list by name (the other two are one firm listed under two spellings).
- **Not tried on real invite emails**: these were written for the test, in the shapes firms use. The first real ones that go wrong should be added to the test, with the names taken out.
- Its code (10.3 KB gzipped) loads on its own once the board is up, so the list doesn't carry it.
- On the board, a card's open date and notes boxes now follow a change made elsewhere (Undo, another tab): typing in one that was out of date would have saved over it.

## EY's placement, and the Chrome check for 30 Dec (22 Dec 2026)

- EY's Audit Industrial Placement (July 2027) says "Applications for this role are closed" on EY's own search; only the Northern Ireland intake is open, and that's its own listing (closes 3 Jan 2027). The main one is closed by hand; the Belfast one stays. Tested.
- docs/chrome-workday-check-prompt.md now lists the 46 Workday boards the tracker found on 22 Dec (data/boards.json), 89 in all, asks for today's date instead of 7 Dec, and adds StoneX (whose site turns away automated checks; its two metals internships couldn't be checked on 21 Dec). StoneX's rows aren't Workday, so scripts/workday-from-csv.mjs leaves them for a hand check.

## CD&R Spring Insight Programme 2027 (22 Dec 2026)

- Added from CD&R's own application page (https://apptrkr.io/cdr/cdr-spring-insight-programme-2027), at Ahmad's request: a private equity spring insight in London, 7–9 April 2027, with travel and accommodation covered. Open now; the page gives no closing date, so the site says "Closing date not confirmed".
- Not for first years: "Students completing their studies (Bachelor’s and Masters’) between 2027 and 2028 with availability for internships in 2028" (a current first year finishes in 2029). Kept until the event, 7 April 2027.

## Seven more (22 Dec 2026)

- **A plan for the next online test** sits over the board: what to practise today and each day until it, from the test the notes name, else the one the firm usually sends, else the usual ones. "Add your dates to your calendar" opens the calendar feed, which was a long way down Settings.
- **Practise your weak spots** makes a paper from the topics that went wrong: at least 3 of the last 12 answers of a kind, under 80% right. Scores stay on the device.
- **Applications gone quiet**: no news for 3 weeks after applying, 2 after a test, 10 days after an interview. "Still waiting" starts the count again.
- **Share your season**: the applications as a skyline, drawn on the device, no firms named.
- **A firm's tower as its link preview** (/card/<firm>.png, site/src/card.js), drawn by the Worker with no library and kept at the edge until the list changes. About 65 KB. If it can't be drawn, the site's own picture. **Not measured on Cloudflare**: on this machine it takes about 5 ms of processor time once warm (12 before the compression was made lighter), and the free plan allows about 10 ms a request. That needed Node compatibility turned on in wrangler.toml. Look at the Worker's logs for "exceeded CPU" on /card/ after it's live. **Not tried in WhatsApp itself.**
- **Saved searches**, five at most: new matches lead the morning email, or Monday's roundup, even outside the types picked. A misspelt search matches nothing by email, rather than the nearest word.
- **How long firms take to reply**: off unless someone turns it on. From then on, the date each application moves stage is noted. A firm's figure is the middle one, one voice a person, shown once five people have one. Programmes for particular groups are never noted. Turning it off, or deleting the tracker, deletes the dates. It shows nothing at first, by design.
- Two new tables (0025, 0026) and one new column. The deploy applies them before the new code goes up.
- The privacy policy covers saved searches (contract) and shared dates (consent). Its section 16.2 promises an email before data is used for a new purpose.
- Caught by its own tests before it went anywhere: the quiet panel's class was the outlined button's; and "Add your dates to your calendar" stopped short on a phone, as Settings was still opening.

## A firm's own page: what's open first (22 December 2026)

Each firm's page listed its programmes by kind, so what was open could be
anywhere, and "Closing date not confirmed" and a Share button were on every
line (16 of Goldman Sachs's 18).

- **What's open comes first**, soonest to close at the top, with what to send
  and what happens next where we know it. Then the list's own order: no date,
  may be open, opening later.
- **The tower follows the list.** Its floors are in the new order, stepped in
  at each heading. All 558 pages were drawn from the live listings and checked:
  each programme on its page once, and one floor for each.
- **Words over the picture.** Every line at the top of four firms' pages, at
  six widths, was measured against the brightest pixel behind it, as axe can't
  judge text on a picture. The summary line dropped under 4 to 1 where it
  crossed the dawn (4.5 is the rule); it's lighter and wraps sooner now, and
  the lowest anywhere is 5.6.
- **Buttons on the edge.** On a tablet, a firm with nothing listed (HSBC) had
  its buttons sitting on the bottom edge of the picture. They have room now.
- **Dates that had gone.** 106 programmes hadn't opened by the day they did
  last year. Grouped by "likely" date, they'd have shown one in the past; they
  say "Later than last year" instead.
- **Events keep their day.** An event with no closing date (KPMG's three) is
  under the day it's on, not under "no date".
- **A year of 1025.** One programme's "last year it opened" date was mistyped
  on the site we read. A year that far out is now ignored (`src/sources/trackr.js`).
- **Without scripts** the page is still the full list: the buttons for each
  kind only appear once their script runs, and the folded part opens anyway.
- `test/site-worker.test.js` covers the order, the floors and the firms at the
  end; `e2e/firms.spec.js` the buttons, folded programmes and accessibility.

## The seven more, checked on the live site (22 Dec 2026)

- **One check was red.** PR #193 was merged 11 seconds before its iPhone tests finished with one failure: pressing a closing row in "This week" didn't bring the firm into view in the list. Every other check, the deploy and the live site checks passed. The fix is in its own pull request.
- **Deployed.** The deploy log shows 0025_saved_searches.sql and 0026_reply_times.sql both applied, before the new code went up.
- **Pages.** The front page, /opportunities, four firm pages and /practice/weak-spots at desktop and phone size: all 200, no page errors, no sideways scroll. The only failed request was Cloudflare's visit counter, which the check itself blocked. The front page's City drew at every point looked at down the scroll.
- **Link previews.** Ten firm pages, including CD&R, J.P. Morgan and Moody's, point to their own picture. 105 firms' pictures fetched: every one a complete PNG. The 45 measured were 800x420 and 61 to 67 KB. A made-up firm gives a 404.
- **Wording.** Every line #193 added to /privacy and /faq is live, and the lines it replaced are gone.
- **Processor time for the pictures: still not measured on Cloudflare**, which needs the dashboard. From outside, 150 picture requests had no "exceeded CPU" error (1102) and never fell back to the site's own picture. Those are waiting times, not processor time. On the test machine a picture takes about 3.6 ms once warm (95% under about 5.7), but the first in a fresh process takes 19 to 24, plus about 35 to 45 to read and group the listings, which firm pages need too. Cloudflare allows 10 ms and tolerates going over now and then. No change made. If "Exceeded CPU limit" shows up in Metrics, save each firm's picture details with the listings snapshot first, then lighten the compression.
- **Not checked:** real iPhones and Safari, WhatsApp itself, the share sheet, pasting a real invite email, and anything behind sign-in.

## Pressing a closing programme on a phone (22 Dec 2026)

The iPhone check that finished red just after #193 was merged.

- **A real fault on phones, older than #193.** Pressing a closing programme under This week scrolled to the search box, with the programme itself off the bottom of the screen. It now goes straight to the programme, with the search in the bar above. The same for "N more closing this week". Wide screens are as they were.
- **A smaller one, from #193.** Pressing one of your own dates before My applications had loaded switched tab but didn't go to the card. It waits for it now.
- **Why it wasn't caught.** The test was looking at the row just pressed, so it passed whenever the machine was quick. It checks the list now, and failed on a phone screen before the fix. A second test covers the late-loading board.
- **The tabbing test** asks for up to 5 seconds, as Safari scrolls a moment after focus moves. With the page's spacing taken away on purpose it still fails.
- The "Content Security Policy" lines in failed iPhone runs come from the test tool's own screenshot, not the site.
- npm test 708 passing. Browser tests, desktop and Android: 353 passing, 16 skipped, 1 failing (e2e/referral.spec.js:64, which then passed 12 times out of 12 alone; being looked at with the other unreliable test in that file).
- Not checked: a real iPhone. "N more closing this week" has no test of its own.
## CD&R's spring insight, listed once (22 Dec 2026)

- The CD&R programme added by hand and The Trackr's "Private Equity Spring Insight 2027" are the same one: CD&R's application page uses that exact name as its heading, and The Trackr now links to the same form. The site keeps one entry, The Trackr's, so anyone already following it keeps their place.
- It shows as open (since 18 December) with the application link, the dates (London, 7–9 April 2027), travel and accommodation covered, and who it's for: students finishing in 2027 or 2028 with 8 weeks of internships done or lined up.
- It no longer says "Rolling": The Trackr says so, but CD&R's page doesn't. The page gives no closing date, so it still says "Closing date not confirmed".
- A practice run on 22 December had it once in the email, under "Just opened". Only this programme was changed; how other firms' titles are matched is the same as before, and tested.
- **To check on 23 January 2027:** the form is set to stop taking applications after 22 January, which the page doesn't tell students. The entry kept by hand goes then (it was to stay until 7 April).
- npm test: 708 passing, 1 skipped (the app-size check, which needs the site built).

## A scheme for school pupils, left out (22 Dec 2026)

- PKF Smith Cooper's "Work Experience 2027" is for "a motivated school or college student", in its own page's words. It came in on 22 December from the newly read job boards and would have been emailed as new on 23 December. It's left out by hand; the firm's summer internship stays. A general rule for schemes like this comes with the first-year labels work.

## Closing dates we weren't reading (23 Dec 2026)

- **What was looked at.** The pages behind all 321 listings that said "Closing date not confirmed" on 22 December, except 42 on Workday, which we don't open. 229 could be read. Only 7 gave a clear closing date still ahead, and 49 said rolling or no deadline; most of the rest say nothing.
- **What was wrong.** All 7 dates, and most of the rolling notes, were in text the morning run already fetches. "There is no deadline, we recruit on a rolling basis" was being read as *not* rolling (Cambridge Consultants' 17, TTP's 2). Oracle job boards' dates were missed when written with the requirements (WTW, Cummins). "Closing date - 31st Jan", "will close at 12pm (noon) on" and others weren't recognised.
- **Never a guess.** A date is left out when the text gives two, when figures can be read two ways (04/01/2027), or when the weekday doesn't fit a date with no year.
- **The result**, from two practice runs on the same saved pages, before and after: 7 now have a date, 37 say rolling, 1 opens on 11 January (Knight Frank, closes 22 February), 9 are dropped (6 closed, 2 past their date, 1 in the US), 1 had already gone (PKF), and 266 still say "Closing date not confirmed", because that's the truth.
- **Three dates corrected, with Ahmad's agreement**, where the firm's own page disagreed with the site we read: Five Rings QT Connect closes on 4 January (we had 18 January), and QinetiQ's two placements on 29 January (we had 21 January; they may close early).
- **Also by hand:** Scotiabank's three internships have closed; PwC's five summer internships and Talos's are not for first years. PA Consulting's three undated programmes say rolling, from its early careers questions page.
- **The expiry date hidden in job pages (validThrough) isn't used.** Of 25 pages that had one, 20 were a placeholder (1 January 2050) and 3 more looked automatic.
- Closed pages: more wordings are recognised, and a page that closes a programme by name only closes that programme.
- npm test: 721 passing, 1 skipped (the app-size check, which needs the site built). Browser tests not run here: the site loads none of these files.

## Who can apply: first years, school pupils and US jobs (23 Dec 2026)

- **What was looked at.** The 133 programmes counted as open to first years on 22 December. 58 were checked against their adverts: 12 right, 8 wrong, 21 where the page doesn't say, and 17 that couldn't be read. The other 75 weren't checked.
- **Labels put right (8).** PwC's five summer internships and one at Talos no longer say first years can apply: PwC's "open to all undergraduates, no matter the subject" is about the subject, not the year. Citi's HR internship in Belfast and Point72's Macro Data Analyst now say first years can't, where the site said "not stated".
- **School pupils' programmes are left out**, as Ahmad decided. Rothschild's UK Pioneer and UK Horizon Women's go. University adverts that only mention A-levels, a business school or outreach to schools stay, with tests for each.
- **A US job is gone:** Oliver Wyman's actuarial internship, listed under "Lenox", asks everyone for permission to work in the US.
- **No invented quotes.** Some cards showed our own note, "open to first-year students", in quote marks as if the firm had written it, with one fixed date for every hand check. They now say "Checked by hand on the firm's advert: first years can apply". Six long quotes were cut off before the part that mattered, and now show it.
- **Measured** with two practice runs on the same saved pages, before and after: 3 listings dropped and 8 labels changed, out of 1,130. The number whose advert says first years can apply goes from 26 to 19.
- **Known, not fixed here:** six spring weeks and insight programmes still count as for first years although their adverts or notes say otherwise (G-Research, SIG, CD&R, GP Bullhound's two, AlphaSights). That fix also changes the cards and emails, so it comes after the deadline-reminder work.
- npm test: 722 passing. Browser tests, desktop and Android: 354 passing, 16 skipped (the ones that only apply to one of the two).

## Referral tests that failed now and then (23 Dec 2026)

- **Two causes, both in the tests, not the site.** (1) To check where a sign-up came from, the tests opened the local test database with a second program while the site was using it, and each could lock the other out: the read failed, or the site answered with an error. They now ask the running site for the same row. (2) The links on a firm's page were counted as soon as the address changed, before the page had arrived, so the count could be 0.
- The tests now also wait for the sign-up form's script, and for a campaign visit to be counted. Nothing was loosened, skipped or retried.
- **Repeated under heavy load:** the old li-dec test failed 6 times in 80, and the whole file 2 in 96. The fixed tests failed 0 in 80 and 0 in 96. The original failure's own message is lost, so it can't be proved to be the same one, but this is the only cause that made it fail.
- npm test: 712 passing. Browser tests, desktop and Android: 354 passing, 16 skipped.
- **Still open, a fault on the site:** on the sign-up page, pressing "Get my tracker" before the page's script has loaded does nothing and shows no message. Seen with the script slowed on purpose; not tried on a real slow connection. The sign-in page uses the same form.

## SmartRecruiters: the ordinary pages, not its data feed (23 Dec 2026)

- **Why.** SmartRecruiters' robots.txt for its data feed (api.smartrecruiters.com) asks every automated visitor but LinkedIn to stay away, and we were reading it. Ahmad agreed to stop. The watcher now reads the job pages anyone can open, one at a time with a second's pause, and stops for the day if asked to slow down. About 100 page requests a run.
- **What's lost: nothing today.** Of the 19 listings that came from it, 15 are found the same way as before, with the same dates. Bosch's 4 can't be: its list sends you to its own site, and SmartRecruiters' main robots.txt names Bosch. They stay up, but nothing will notice when they close, so they need checking by hand.
- **"Show more jobs".** Long lists are cut short, so it also asks for what that button would load (careers.smartrecruiters.com/<firm>/api/more). No robots.txt covers that address: careers. and jobs. have none.
- **Closed jobs.** An expired job still has a page, so the watcher reads its "Sorry, this job has expired" notice. It spotted a closed TTP internship.
- **Hand checks show their day.** Cards about who can apply now say, for example, "checked by hand, 22 Dec 2026". BDO's Black Heritage programme shows BDO's own words; no such sentence was found for the other 23 that had our note in quote marks.
- **Other job boards' robots.txt, looked at and not changed:** Greenhouse, Lever, Workable, Teamtailor, Pinpoint, Recruitee, Personio, BambooHR, The Trackr, TargetJobs and Higherin don't object to the addresses we use. Goldman's (api-higher.gs.com) has none, J.P. Morgan's (jpmc.fa.oraclecloud.com) answers 403 for its robots.txt, and Ashby's API answers 401.
- npm test: 745 passing, 1 skipped (the app-size check, which needs the site built). Browser tests not run here: the site loads none of these files.

## Reminders before a programme closes (23 Dec 2026)

- **What was wrong.** Someone who followed a programme was only told by name at 6pm the evening before it closed. Following was only possible before it opened, so of the 229 programmes closing by 31 January, one could be followed.
- **What changed.** Open programmes with a closing date have a "Remind me before it closes" button, on the list and on firm pages. Daily emails start with "Yours, closing soon" from 7 days to 2 days before, and the subject names it at 3 days. Weekly emails show it on Monday if it closes in the next 9 days. "Only what I follow" gets one short email 3 days before. The 6pm email the day before stays as it was. Marking a programme as anything stops the reminders. When more closes this week than the email can list, its last line is a link: "See everything closing within 7 days".
- **Only true promises.** The button isn't offered once the last reminder can't be sent. Someone with emails off is told so. Signing up from the button says the right thing.
- **Privacy page, one sentence.** Before: "the programmes you've asked us to tell you about when they open". After: "the programmes you follow, so we can email you when they open and before they close". Nothing new is collected. People who already tapped "Tell me when it opens" get the closing reminders too.
- **Checked.** Emails made from real listings for every day to 31 January, for every email setting, stayed under the 95,000-byte limit (the largest was 94,966), with their stop links and nothing listed twice. The button was looked at on phone and computer sizes, in light and dark. The app is 59,761 bytes against its cap of 62,269. No emails were sent.
- **Not checked:** a real iPhone, real mail apps, and a screen reader by ear.
- **Known.** "Coming up" counts one more day than the towers picture.
- npm test: 754 passing. Browser tests, desktop and Android: 362 passed, 16 skipped (the ones that only apply to one of the two).

## Not for first years, everywhere (23 Dec 2026)

- **What was wrong.** Seven spring weeks and insight programmes ask for students who finish in 2027 or 2028, or are in their second year, but looked like they were for first years: G-Research, SIG, CD&R, GP Bullhound (two), AlphaSights and GIC INSPIRES. Their cards, firm pages and emails now say "Not for first years", and the "Open to first years" filter leaves them out.
- **Emails.** People who told us they're a first year, or still at school, aren't sent these unless they follow one or it matches a search they saved. Everyone else still gets them, with the label. The privacy page now says someone's year is used "to leave out programmes that aren't for your year" too.
- **"Register your interest" at the end of a title** (UHY twice, Dixon Wilson, Knight Frank) is recognised like titles that start with it. The first three no longer look open. Knight Frank still says it opens on 11 January, and its "Tell me when it opens" emails go out that day.
- **Measured** on pages saved on 22 December, before and after: exactly those 7 labels and 4 titles changed, out of 1,116 listings. Nothing appeared or disappeared.
- Lookalike titles are left alone, with tests: "Interest Rate Derivatives", "Conflicts of Interest", "Register of Interests".
- npm test: 761 passing. Browser tests, desktop and Android: 366 passing, 16 skipped. App size 59,777 bytes of 62,269.

## Sign-up buttons on a slow connection (23 Dec 2026)

- **What was wrong.** On the front page, /signup and /signin, pressing the button before the page had finished loading did nothing, and it stayed dead until a reload: the browser's own attempt to send the form was blocked by the site's security rule, and that also stopped the page's script loading. On the front page, an email typed early was wiped as well.
- **Now** an early press (or Enter) is held, the page says "Still loading", and it's sent once when ready. Typed emails stay put. Changing the address after pressing lets go of the press, so a half-typed address is never sent. If the script fails to load, or JavaScript is off, the page says so. Nothing typed is stored.
- **Tests.** 34 new browser test runs (17 each on desktop and Android); 32 of them failed before the fix. The other 2, opening a personal link, should pass either way. The cause and the fix were also seen with a slow local server.
- npm test: 743 passing. Browser tests, desktop and Android: 396 passing, 16 skipped. App size 59,919 bytes of 62,269.
- **Check on a real iPhone:** the keyboard stays up if you're typing in the front page's email box as it finishes loading.
- **Known:** error notes on the /signup card show in bold grey, not red, as before.

## The morning email of 23 December, and what it showed (23 Dec 2026)

- **What was looked at.** The log of the 05:45 run, which finished at 05:51, and the live list against the day before's. 88 emails went out, with 1 to 12 new listings each (4 to 38 the day before). Everything merged overnight did what it should: the corrected dates, the first-year labels, the closed listings, and CD&R once.
- **Open internships dropped as "filled".** Cambridge Consultants' adverts say "Once the position is filled, we will close the advert", and that was read as "position is filled". "Once", "when", "until", "if" and the like straight before such words now mean it hasn't happened yet.
- **Copies paired with the wrong listing.** A firm's own advert was matched to the first title like it, not to its own: "Software Engineering Internship" was filed under "Cloud Software Engineering Internship", so it vanished. Its own title now comes first, and two jobs on a firm's own board stay two. This is stricter matching, not looser.
- **The same job listed twice.** Eight programmes were on the site twice under different titles, with the same job number: Figma, GSA Capital, Hudson River Trading, Squarepoint, Qube (three) and Cummins (which TargetJobs lists under KPIT). Greenhouse and Oracle job numbers are now matched, as Workday's already were.
- **Measured** on the morning's 1,447 listings, before and after: 27 matches change. Three listings hidden as copies come back (Palantir's Infrastructure internship, G-Research's Machine Learning Engineer, M&G's Risk & Compliance in Stirling), as well as Cambridge Consultants' two.
- **Couldn't be seen:** the log doesn't record how big each email was. Natixis's "Intern - SPG Sales" is probably also there under its parent, Groupe BPCE, but neither page could be opened to be sure, so both stay.
- npm test: 737 passing. The new tests fail on the old code.

## Esc straight after opening the filters on a phone (23 Dec 2026)

- **Found by** a browser test that failed once. The filters were on the screen a moment before they listened for Esc, so a press in that instant was missed: 1 time in 60 when repeated by a test. A person is very unlikely to manage it. It was on the site already.
- **Fixed:** they listen before they're on the screen. The same goes for the list's "jump to" panel.
- **Tests:** a new one presses Esc in that instant. It failed 5 times in 5 before the fix and passes now, and the repeated check missed 0 of 240.
- npm test: 734 passing. Browser tests, desktop and Android: 355 passed, 17 skipped.

## How big the morning emails are (23 Dec 2026)

- **Why.** Gmail hides the end of an email over 102 KB, where the links to change or stop it are. We keep each one under 95 KB, but the run's log never said how close they get, so it couldn't be checked afterwards.
- **Now** the log has one line, for example "Biggest email: 61.0 KB of the 95.0 KB we allow.", and a warning if any went over. It names nobody. Nothing in the emails, or who gets them, changes.
- **Tests:** one runs the whole morning against a stand-in for the website, which no test did before, and checks the line against the emails it sent.
- npm test: 777 passing, 1 skipped (the app-size check, which needs the site built). Browser tests, desktop and Android: 401 passed, 17 skipped.

## Errors on the sign-up and sign-in pages (23 Dec 2026)

- **What was wrong.** "Enter your email address." and other errors under the form showed in the same grey as the notes. A rule for the card's notes was overriding the red one. On the front page they were red already.
- **Fixed** by taking the colour out of that rule. Checked by eye at phone size.
- **Tests:** a new one checks the colour, and that it's easy to read, on both pages. It fails without the fix.
- npm test: 778 passing. Browser tests, desktop and Android: 403 passed, 17 skipped.

## A reminder for programmes with no closing date (23 Dec 2026)

- **Why.** On 23 December, 262 of the 695 open programmes had no closing date and weren't rolling, so they had no reminder button. If a firm published a date later, nobody waiting for it could be told.
- **Now** those have "Remind me if it gets a closing date", on the list and on firm pages. When the morning update finds a date, the reminders added earlier today take over. Nothing is sent before then.
- **Only what's true.** It says "if", and adds "Some close without one, so don't wait." If a date turns up with less than two days to go, there may be no time to remind anyone, so it says "in time". Rolling programmes and events with their own day don't have the button.
- **Nothing new on the server:** it's the same "follow" as the other two buttons, with no migration, no new email and nothing new collected. The FAQ has one more sentence.
- **Tests:** following something undated sends nothing for daily, weekly and "only what I follow" people, and the reminders start the morning a date is found. The browser tests turn it on and off on the list and a firm page, and add the date in between.
- npm test: 777 passing, counting the app-size check, which is run once the site is built. Browser tests, desktop and Android: 405 passed, 17 skipped.

## What's new, as a page and an email (23 Dec 2026)

- **Why.** Ahmad asked to email everyone about what's changed on the site. There was no way to send one email to everybody, and nowhere on the site that said what's new.
- **Now** `/whats-new` lists the changes, and one email says the same: both come from `site/app/src/lib/whats-new.js`. It's in the footer, under Help.
- **Sending is always by hand**, from Actions → "Email people what's new": count, "only me", or "everyone". Nothing sends it on a schedule, and merging doesn't send it.
- **Nobody gets it twice.** The site records each person before they're sent it (migration 0027, `update_emails`), and takes that back if it couldn't be sent. If the site can't be asked, it stops. The record goes when someone deletes their tracker.
- **Who doesn't get it:** anyone who turned emails off, hasn't opened the link we emailed them, or only wants what they follow. Brevo's misses go another way, as in the morning.
- **Not marketing.** The privacy policy allows "important changes to the service" and rules marketing out, so it only says what changed, with the usual link to stop. No opens or clicks are tracked.
- **Tests:** the whole script runs against a stand-in for the website and Brevo: counting sends nothing, a test goes to the owner only, and "everyone" run twice sends once each.
- npm test: 791 passing. Browser tests, desktop and Android: 413 passed, 17 skipped.

## What's closing, day by day (23 Dec 2026)

- **Why.** On 23 December, 232 programmes were due to close by the end of January. The list can be sorted by date, but there was no page to send to a group chat, or for a search like "spring weeks closing in January" to find.
- **Now** `/closing` has everything with a closing date up to the Sunday five weeks after this one, by week, day and firm. At the top is a tower for each day, a floor for each programme, and pressing one goes to that day. It can be narrowed to one kind of programme, or to what first years can apply for (33 of the 232).
- **The firm pages' own parts.** Programmes are described, linked and followed as they are there, so the two can't disagree. Something with no closing date isn't listed, and the page says so.
- **Quick to draw:** about 7 to 12 ms for the 232 on this machine, down from about 16, by making the date formatter once. That helps the firm pages too. It's kept in Cloudflare's cache like them.
- **Where it's linked:** Resources, the footer, the front page's "What's coming up", the sitemap, and the What's new list and email.
- **Tests:** the weeks and days, across a month's end, an empty list, a very busy day, the filters, reminders, the narrowest phone, and readability in light and dark.
- npm test: 801 passing. Browser tests, desktop and Android: 430 passed, 17 skipped, 1 failed. The failure was the Share button on the list (`e2e/pages.spec.js`), which this doesn't touch, while the machine was also drawing screenshots. It then passed 112 times in a row, 16 as it is and 96 slowed down or overloaded, so there's nothing found to fix. One to watch.

## The What's new email, about the City (23 Dec 2026)

- **Why.** Ahmad read the test email and wanted it to be about the redesign: the City and its towers.
- **Now** it leads with that. It says what the lights mean, then has four pictures, each with a link: flying through the City, your own lights, a tower for every firm, and a tower for every day. The rest is three short lines. `/whats-new` says the same. The version before it only ever went to Ahmad as a test, so it's replaced.
- **A problem it turned up:** people with a tracker couldn't see the City, as `/` is their tracker. `/city` shows it to anyone. With a tracker on the device, the part where everything else goes dark lights the programmes they've really applied to, with their stages. Nothing new is stored or sent: it reads the tracker the way the tracker page does, and shows the example if it can't.
- **The pictures** are the live site's own, taken on 23 December: under 100 KB each, JPEG or PNG so Outlook shows them, with words for when pictures are off. The two firms named in one are the front page's example, not anyone's tracker. PwC's tower is drawn on the day it's opened.
- **Tests:** whose lights they are and in what order, one application being enough, a tracker that can't be read, that `/city` leaves the tracker signed in, and that every picture in the email exists.
- npm test: 803 passing. Browser tests, desktop and Android: 433 passed, 17 skipped, 2 failed, neither from this change. Both are found and fixed here:
  - **A lost press, on the live site too.** "See all" on the front page, and the buttons in its closing band, slid up 24px as they scrolled into view. Pressed on a busy machine, one could move out from under the pointer before it was let go, and nothing happened. Links and buttons no longer move by themselves; the headings and rows still do. Caught by recording 120 presses: on the version live today, one landed beside the link.
  - **A test in too much of a hurry.** Setting up by keyboard looked for "Good morning, Kai.", which the sample email in the last question also says, so it could check the server before the answers were saved. It now waits for the tracker's own greeting.
  - After both fixes: 437 passed, 17 skipped, none failed.

## How the site looks in Google's results (23 Dec 2026)

- **Why.** Ahmad sent a picture of the front page's result: the old blue logo, the bare address instead of the site's name, and "Ahmad's Trackr" as the whole title.
- **The logo and the name** are already right here. The new logo has been at `/favicon.ico` and `/favicon.svg` since 22 December, and the name is in the page's structured data. Google is showing its older copy, and changes when it next reads the front page.
- **The title** said nothing about what the site is. It's now "Ahmad's Trackr: UK spring weeks, internships and placements", and the description says it's a free list, checked through the day, with reminders. Both fit without being cut off, and a test keeps them that way. Someone's own tracker still has just the name on its tab.
- npm test: 801 passing. Browser tests, desktop and Android: 430 passed, 17 skipped, 1 failed: the keyboard set-up test that checked too early, which the City email's pull request (#212) fixes.

## The day the database allowance ran out (23 Dec 2026)

- **What happened.** Some time between 8:55pm and 9:03pm, the site passed Cloudflare's free limit of 5 million database rows read in a day. Until midnight, firm pages, `/closing` and the public list gave errors, trackers and sign-ups couldn't be relied on, and the deploys of #212 and #213 failed.
- **Why.** Measured with the live list and 1,900 closed programmes. Opening a tracker read every closed programme there has been, 1,908 rows each time, to find the few that person tracks. A firm page, `/closing`, a firm's picture or the sitemap, drawn by a Worker that had just started, read every programme ever listed, about 3,037 rows, to collect the firms' names. Every deploy empties the page cache, and there were 16 that day.
- **Now** a tracker reads 8 rows and those pages 5 or 6. The names are kept with the ready-made list. Saving the list after an update reads far less too: 8,935 rows for a morning's upload, down from 39,430.
- **If it ever happens again,** visitors get the last good copy of a page instead of an error. Someone's tracker shows the last copy on their device, says the site is having trouble, and keeps their changes to send later.
- **Not known:** Cloudflare's own count by page, which needs its dashboard. These two are the only big readers found, and both are measured, not guessed.
- **Tests:** every public page and the tracker are opened by a Worker that has just started, and the test fails if any of them reads the whole list. Others cover the last good copies, firms keeping their pages, and the tracker's own copy.

## Merry Christmas in the What's new email (23 Dec 2026)

- **Why.** Ahmad asked for it. The email opens with "Merry Christmas from Ahmad's Trackr" and ends with "Merry Christmas, and good luck with your applications in the new year."
- **Only when it's true:** it leaves itself out of anything sent after 26 December, London time, and it isn't on `/whats-new`, which stays up for months.
- npm test: 801 passing, 1 skipped (the app-size check, which needs the app built). Browser tests, desktop and Android: 437 passed, 17 skipped. The email was looked at on a phone and a computer, light and dark.

## Snow on the City (23 Dec 2026)

- **Why.** Ahmad asked for the City to be snowy for Christmas.
- **Now** there's snow on the roofs, the pavements and the riverbank, under a colder sky, on every page and in the emails. It comes on by itself on 1 December and goes after 6 January, every year, by the date in London. The rest of the year the live City is drawn exactly as before: 14 frames matched the old code byte for byte.
- **The lights still say the same.** Snow never lies on a floor, so amber, red and dark mean what they did. It's winter only: no Christmas decorations, and no red and green.
- **Falling snow stops.** It falls as the page opens and while someone scrolls or moves the pointer over the City, then stops within five seconds, so nothing keeps moving beside what they're reading. With reduced motion it lies but doesn't fall.
- **Order matters once:** the emails use `/sky/winter/email.jpg`, so this has to be deployed, not just merged, before the next morning email.
- **Tests:** the first and last days, every hour of a year against London's date, the picture in the emails, and that each page picks the right pictures on four dates.
- npm test: 810 passing. Browser tests, desktop and Android: 445 passed, 17 skipped. The speed check's search budget (150 ms) failed on this busy machine with and without this change (150 to 171 ms with it, 162 to 182 without), so GitHub's run decides.
- **Not checked by hand:** a real phone or graphics chip.

## The owner's email isn't a to-do list (24 Dec 2026)

- **Why.** Ahmad's morning email ended with six paragraphs of things to look at, most of which needed nothing from them, and asked not to see them again.
- **Now** that box only has what needs the owner: a whole source down or suddenly flooded, the 6am start or the website failing, sign-in emails failing, our domain not set up for email, or many of a day's emails lost at once (at least five, and a tenth of them). Everything else is in the run's log, under "To check when there's time".
- **People who mark an email as spam aren't emailed again,** in the morning or by the What's new email. They were still being sent to Brevo, which dropped them.
- **What the six were, checked today.** J.P. Morgan's careers site was showing "Unplanned Outage". EY's page lists closed and open roles together, and the ones we list are open. Energia's trading placement has closed, so it's gone; its treasury one is open until 29 December. The ten dead links were already left out of the list. Workday turning the checker away can't be helped from here.
- **Four closing dates we were missing:** Energia (29 December), Broadstone (7 January) and Lidl's two placements (15 January), from the details their own adverts publish. Looked for on 516 pages; only 16 give one, and it agreed with every date we already had. Four were just 180 days or a year or so after posting, so those weren't used.
- **Tests:** a whole morning with a spam complaint and a chore in it, when lost emails are and aren't worth telling the owner, and the new checks.
- npm test: 818 passing. Browser tests, desktop and Android: 447 passed, 17 skipped.

## A picture for the closing page's link (24 Dec 2026)

- **Why.** Ahmad's LinkedIn page and group chats link to `/closing`, and it showed the site's general picture.
- **Now** it shows the day's own towers and figures: how many close within a week, how many by the end of the page, a tower for each day, red within a week. It's `/card/closing.png`, drawn like the firms' pictures and remade each day.
- **Cheap:** about 7 ms on this machine and 73 KB, with no extra database reads: it uses the list the page already has.
- **LinkedIn and WhatsApp keep a link's old picture** for a while. LinkedIn's Post Inspector fetches it again.
- **Tests:** towers to scale, days with none, a day with hundreds, an empty list, that it says what the page says, and that the page points to it.
- npm test: 816 passing. Browser tests, desktop and Android: 448 passed, 17 skipped, 1 failed: "deleting a tracker leaves nothing of it on the device", while other work ran beside it. The "has been deleted" message didn't show within 5 seconds. It then passed 28 times in a row, and nothing here touches it. Cause not found: slowing the delete and the reload in turn, the message still showed. If it happens again, look at the failure's screenshot before re-running, as that replaces it.

## An alarm when the site is down (24 Dec 2026)

- **Why.** On 23 December the database allowance ran out just before 9:03pm, and nothing said so. Ahmad found out from their own tracker.
- **Now** the site checks itself at quarter past every hour, 05:15 to 23:15 UTC, and at its other scheduled times. If it can't read its database twice, 20 seconds apart, it emails the owner once that day, saying why in plain words, and has GitHub run the live site checks. Those open an issue, and close it when the site is back.
- **The owner's address is kept outside the database,** as that's what's down: a Worker secret set from `NOTIFY_EMAIL_TO` on each deploy, and never in a log.
- **No new schedule line.** The free plan allows five and we use three: the quarter-past line has more hours. The listings are still refreshed three times each weekday and each job still starts once a day, in summer and winter, which the test checks.
- **Cost:** one small row an hour.
- **It can't notice** a problem that stops the whole site running, at Cloudflare or with the domain. GitHub's own check each morning covers that.
- **Tests:** down twice, down once, still down an hour later, down the next day, back up, and the secret set from the first address.
- npm test: 816 passing. Browser tests, desktop and Android: 447 passed, 17 skipped.

## No line across the front page's sky (24 Dec 2026)

- **Found** while recording the scroll for LinkedIn, on the live site: the shading at the foot of the hero stopped dead, so a hard line crossed the sky as the first part of the flight scrolled up, on computers and phones.
- **Fixed:** the flight carries the same shade on and fades it out. It's part of the flight, so a front page without one doesn't get it.
- **Test:** the shade the hero ends on is the one the flight starts with, with no gap between them, and it ends clear.
- npm test: 822 passing. Browser tests, desktop and Android: 451 passed, 17 skipped. Looked at on the live page with this stylesheet, at 1440 and 390 wide.

## One reminder to finish signing up (24 Dec 2026)

- **Why.** 34 people signed up and never opened their link. Nothing ever reminded them.
- **Now** the owner can send each of them one short email with their link and the day they signed up, from "Email people what's new". It's once ever: the site records it, as with the update. It never runs by itself.
- **Left out:** anyone who signed up in the last day, turned emails off, marked one as spam, or whose address turned an email away.
- **It loads nothing**, like the sign-in email, as the address may not be theirs. It says to ignore it if they didn't sign up.
- **Also:** the What's new email can be sent, by name, to people who only hear about programmes they follow. "Everyone" still leaves them out.
- **Privacy policy** 7.1 now says there's one reminder, and its date is today's.
- **Tests:** who gets each, once each, the day-old limit, what the email says, and the script from end to end.
- npm test: 825 passing. Browser tests, desktop and Android: 451 passed, 17 skipped. Looked at in a browser.

## Optiver and PwC, from Ahmad's check (24 Dec 2026)

- **Optiver, FutureFocus: Quants 2027:** taken down. Optiver's page says "Applications for UK and Republic of Ireland university applicants are now closed." The 1 February deadline on it is for everyone else, which is why it still looked open.
- **PwC, Women in Business (8 listings):** the date stays 15 January. PwC's adverts and programme page say they're open and give no closing date. TargetJobs says 15 January and Higherin 31 December. Each listing now says another job site gives 31 December, so students can play it safe. If PwC confirms a date, put it in src/checked-dates.js and take the note out.
- **Test:** both, with every PwC listing's date left as found.
- npm test: 826 passing. Browser tests, desktop and Android: 451 passed, 17 skipped.

## Three tests that failed now and then, and Vite's security fix (25 Dec 2026)

- **"Deleting a tracker leaves nothing of it on the device"**, noted above with no cause found, failed again on 24 December and the screenshot was kept. Settings was still open, with no error, and the Delete button was off the screen. Pressing Settings unfolds it while the page scrolls to it, and the test clicked Delete before that finished: in 4 of 114 more tries a click first landed on something else. The whole failure didn't come back in those tries, so this is the likely cause, not a proven one. The test now waits until the button has stopped moving.
- **"When the site can't be reached…"** (Find programmes for you): the answer's heading takes the focus 4 to 39 ms after it shows, and the test was clearing the box just then, so the old words stayed. Forcing that order failed the same way 15 times out of 15. It now waits for the heading to have the focus.
- **"The first code wins…"** failed on CI's iPhone: the test left the page while the footer was still asking whether there are reviews to show, which WebKit reports as an error. The tests in that file that leave the first page straight away now wait for the answer. WebKit isn't on this machine, so only CI can check it.
- **Vite 8.3.4 to 8.4.6,** for a critical fix to its development server. The live site never runs that. The app's scripts now come as one file instead of three, about 3% smaller gzipped (60,680 to 58,823 bytes).
- **Left:** six npm audit warnings (2 high, 4 moderate) under @preact/preset-vite, used only to build. npm's only fix is an older version of it.
- npm test: 826 passing. Browser tests, desktop and Android: 451 passed, 17 skipped. The changed tests: 12 times each on both, all passing. Speed: first listing 1,461 ms, search 80 ms.

## The two mistakes Ahmad found by hand, caught by the morning run (25 Dec 2026)

- **Closed to UK applicants.** Optiver's page said so, and still invited everyone else, so the check didn't take it as closed. It does now: "Applications for UK ... applicants are now closed", "closed to UK students", "UK applications are closed". On a general careers page, or about another year, it's listed for a person instead.
- **Tried on the live list:** 647 of the pages it links to (no Workday). None was wrongly taken as closed, and no other listing had Optiver's problem.
- **Two closing dates.** Where another job site gives an earlier date than ours, or the only one, the listing now says "Another job site gives 31 December, so apply by then if you can". Our date isn't changed. It's left alone where the firm has settled it (a date or "rolling" from its own page or board), where the copy is about another stream, where it isn't open yet, and where the date is over 60 days off.
- **Today that's five:** AlphaSights' placement (31 December), BDO's Explore Insight (14 January), and three at G-Research. RSM's 13 tax internships are left alone: a site gives 31 December, and RSM's own pages say they're read "on a rolling basis" (read again today).
- **The log** lists them, for the Monday check to settle on the firms' own pages.
- **Tests:** each wording, the ones that mustn't count, and every reason a date is left alone.
- npm test: 828 passing. Browser tests, desktop and Android: 451 passed, 17 skipped.

## Pages for what students search for (28 Dec 2026)

- **Why.** Ahmad's LinkedIn post was shown 20 times in five hours. The site had 1,023 pages for search engines, but none for "spring weeks 2027" or "law vacation schemes 2027", which is what students type. Another tracker's page of that kind came up for it.
- **Eleven pages:** spring weeks, summer internships, industrial placements, law vacation schemes, first-year internships, and internships and placements in finance, tech and engineering. `site/src/lists.js`, drawn by the Worker like `/closing`.
- **Each has** the day towers, what's open by the day it closes, what gives no date, the firms that aren't open yet (a link to each one's page), three short answers, and links to the others. Every figure is worked out from the day's list. Eight are in the footer of every page, and all are in the sitemap unless there's nothing on them.
- **Shared links** show that page's own towers.
- **Size and speed:** 29 to 271 KB before compression, 2 to 13 ms to draw here, then kept at the edge. No extra database reads.
- **The list's own title** said "Spring weeks and insight days open now", from before the four lists. It names all three kinds now.
- **Tests:** what each page takes, the order, the sentences against the figures, nothing open, nothing at all, lengths that fit a search result, that each opens the same list in the app, and that the site serves them.
- npm test: 869 passing. Browser tests, desktop and Android: 473 passed, 17 skipped, two of the new pages among those checked for accessibility.

## The twice-weekly firm search works again (28 Dec 2026)

- **Why.** Ahmad asked for it to be fixed and improved. It hadn't searched since 30 November: the chat its schedule woke had no access to this project, so all ten runs since then stopped within seconds (one of them at a usage limit). Its instructions had also gone with a deleted chat. The Monday dead-link check had the same fault this morning, and the Workday refresh would have had it on 30 December.
- **Now** each schedule wakes one chat that has the project, and that opens a fresh chat with the project attached for each run (`docs/scheduled-checks.md`). The instructions are in the project: `docs/firm-search.md` and `docs/dead-link-check.md`.
- **All four lists,** in turn. It was only ever told about finance. On the live site today, firms with anything for first years: 67 of 403 in UK Finance, 20 of 300 in UK Tech, 8 of 402 in UK Engineering and 5 of 90 in UK Law.
- **A memory** (branch `claude/firm-search-log`, never merged): who's been looked at, what each firm's page said, the day to look again, and about 670 names still to look at.
- **`scripts/firm-search.mjs`** says who's next, whether the site has a firm, what a page says about who and when, and what a job board would give. It won't open a Workday page, or one robots.txt or a security check says no to.
- **No guessed dates:** a found programme (`src/found-programmes.js`) needs the firm's own words for every date and for who can apply, or the tests fail. `check` looks for each quote on the firm's page. Last year's date doesn't count as this year's.
- **A new firm's board** can say which list it's for. Before, one no other site has always went in UK Finance.
- **Tests:** whose turn it is, who's looked at and who's skipped, the record, robots.txt, quotes, dates in every spelling, and law titles on a law firm's board.
- npm test: 877 passing, 1 skipped (the app-size check, which needs the app built). No page of the site changes, so the browser tests are left to GitHub.

## Monday's dead links and dates (28 Dec 2026)

- **From that morning's run,** read on the firms' own pages in the evening, as the morning's check couldn't reach the project.
- **Two open schemes were missing:** Addleshaw Goddard's Easter and summer placement schemes. The page The Trackr links to now goes to a home page, so they were dropped. Its new early careers site says applications "close 12pm midday 5th January 2027". Both are back, with the date, who can apply and when they run.
- **Energia's Positive Energy Hub placement** closes on 31 January 2027, from the details in its own advert. It may close early.
- **Moved, and back as "Not open yet":** Aston Martin's manufacturing placement, Pell Frischmann's placement and Baker Hughes' intern programme.
- **Closed, in the firms' own words:** McLaren Automotive's placements and A&O Shearman's summer vacation scheme.
- **Left:** the nine dates job sites disagree on, as the firms' own pages gave none that morning, and the links to single jobs that have been taken down.
- **Tests:** all eight listings, taken through the checks as the run does it.
- npm test: 877 passing, 2 skipped (they need the app's own packages installed). No page of the site changes, so the browser tests are left to GitHub.

## Two closed Bosch adverts were still showing (29 Dec 2026)

- **Why.** Ahmad read Bosch's Fleet & Field advert and sent its closing date, "04/01/2027". Putting it in showed that no correction could reach Bosch's listings: the job site asks automated visitors not to read Bosch's pages, so those four are never in a run, and the site keeps what a run doesn't read. Two that the 26 December audit found closed were still up.
- **Now** what the audit found closed is taken off by its key, whether or not a run has it. Of its 159, only those two were still showing.
- **Fleet & Field** closes on 4 January, under the listing's own id, so anyone tracking it keeps it. Read as 4 January, not 1 April: the job is in Worcester, and the advert beside it for the same site says "January 2027".
- **Bosch's pages are never opened,** whichever site links to one, by the run or by the search's page reader. Before, only its list of jobs was left alone.
- **Still to look at by hand:** Customer Logistics, which has no date yet.
- **Tests:** taking one off by key, and not a new programme with the same key; a whole run telling the site; that no request goes to Bosch's pages; and the date, up to and after 4 January.
- npm test: 882 passing. No page of the site changes, so the browser tests are left to GitHub.

## Nobody got a morning email (29 Dec 2026)

- **What happened.** At 05:52 the website answered 503 to one of the run's requests, so the run gave up on it and sent only the owner a plain email. It then marked the day as done, so the 06:15 retry had nothing to do. 67 people got nothing until the run at 10:33.
- **Why the 503.** It isn't an answer the site itself gives there (its own errors are 500): Cloudflare gives it when a request asks for more than the free plan allows. After each of a run's 52 parts, the site read all 1,900 open listings and saved its copy of the whole list again, even after steps that change no listing. That was fine at 1,400 listings. Not confirmed on Cloudflare's own dashboard.
- **Now** the copy is saved once a run, by its last step. Progress is only moved for copies somebody tracks, a few of the 556 pairs a run finds.
- **Tidying up can't stop the emails:** moving progress and taking closed listings off are tried four times, then left for the next run.
- **A day is only done once people's emails have gone.** If the website is down, nothing counts as seen and the 06:15 retry does it all.
- **Asking twice is safe:** a run whose claim on the day's emails got no answer is told the day is still its own, not that somebody has already sent them.
- **29 December's news** (33 programmes, 26 of them the law ones) is back to unsent in `data/state.json`, so the next run tells everyone.
- **Tests:** the morning as it happened, which fails with the old code; a website that can't tidy up; how many times the list is saved; which copies are moved; and the claim asked for twice.
- npm test: 883 passing. No page of the site changes, so the browser tests are left to GitHub.

## Telling people the other three lists exist (29 Dec 2026)

- **Why.** 26 law programmes went out in that morning's emails, and 2 of the 67 people emailed heard about them. The other lists arrived on 26 December, everyone who had already joined is on UK Finance alone, and nothing had told them there was more.
- **In the morning email, once:** a short card for people on UK Finance and nothing else, on 30 December, and in the Monday roundup of 4 January for people who get that instead. Not for anyone on another list, or who only hears about what they follow. It's the email's own one-off note (`NOTES` in `src/email.js`), which can now be for some people only (`only`) and open part of their tracker (`opens`). It says more than 20 law firms have a first-year scheme: 27 do today, and 26 will on 4 January.
- **Its link** opens Settings at "Your lists", that once: coming back is just your tracker. Someone who hasn't set up yet is asked for their lists anyway, so they get that.
- **In Settings,** "Your lists" says to tick as many as you like.
- **On the list,** looking at one that isn't yours says so, with "Add UK Law" (or whichever) beside it. It doesn't mention emails to someone who has them off.
- **`?ref=exchange`** counts sign-ups from Ahmad's article for The Exchange, which links to the site twice.
- **The app's size:** 62,238 bytes of 62,269, so 31 to spare, from 243. The next thing added to it needs room made first. Settings is the one to move out of the first download, except the part that waits for the browser to offer the app, which has to be there from the start.
- **Put right above:** 67 people had no email that morning, not about 120.
- **Tests:** who gets the note, on which days, and where it leads; adding a list from the list itself; and the link opening Settings at the lists, then not again.
- npm test: 891 passing. Browser tests, desktop and Android: 477 passing, 17 skipped.

## A lighter first load (29 Dec 2026)

- **Why.** The app was 31 bytes under its size limit, so nothing more could go in it. Settings and the setting-up questions were in the file every visitor downloads, and only someone with a tracker ever sees them.
- **Now** they're a file of their own (`Own.jsx`), asked for at the same time as the tracker's listings, so it's there when they are. No visitor downloads it. The first load goes from 62,238 bytes to 57,868, which leaves 4,401 under the limit. The limit itself hasn't moved.
- **Someone new** gets the questions straight away, not the list and then the questions.
- **With no signal,** Settings says it couldn't open if its file wasn't kept. Everything in it needs a connection anyway.
- **The browser's offer to install the app** comes once, as the page starts, so it's caught then (`lib/install.js`) and kept for the button in Settings.
- **"Fewer emails?" stays in the first file:** stopping the emails shouldn't depend on a second one arriving.
- **A test that looked too early.** Picking UK Law and UK Engineering while setting up failed once on Android: it waited for a greeting that's already in the header while setting up, so it could read the answers before they'd saved. With saving slowed down it fails on the live version too. It now waits for the tracker's own greeting, and passes with saving slowed.
- **Tests:** a visitor never asks for the file, and someone with a tracker does once; what happens when it can't be fetched; and the install offer, made before Settings is there, still in it.
- npm test: 891 passing. Browser tests, desktop and Android: 482 passing and 17 skipped, and one failing: the new one about the file not being fetched, as offline mode's service worker could still fetch it. With that blocked in the test, it passes 30 times out of 30.

## What opens next, and first-year law schemes (29 Dec 2026)

- **Why.** Ahmad's article for The Exchange is about the half of the season still to come, and sends readers to `/spring-weeks` for dates. That page had none for what isn't open yet: 59 programmes, as a list of their firms' names at the foot. Nothing on the site showed what opens next across firms, though the list has known since each programme's last opening.
- **`/opening`:** 241 programmes likely to open by 28 March, a week at a time, each with the day it opened last time (or the day the firm itself gives, for 11 of them) and "Tell me when it opens". Its towers are a week each and dark, as none is open yet.
- **Later than last time:** 93 that had opened by now, the most recently due first (Barclays, Citi). Another 52 are more than ten weeks late, so the page says they may not be running rather than naming them.
- **It never promises a day.** Every date is said to be last time's, and the page says to start checking a week or two before. In Ahmad's article, half of the firms that could be compared opened within a week of their last date.
- **Each search page** shows the same weeks under what's open: all of them, or whole weeks until there are about 60 on a long one. The rest are named after, as before.
- **`/first-year-law-schemes`:** 23 open now, 27 firms. UK Law's insight days and schemes were split between the spring weeks page and vacation schemes, and "first year law schemes 2027" had no page.
- **Fixed on the way:**
  - The buttons that narrow a search page to one kind did nothing on the live site: all 55 on `/spring-weeks` stayed, whichever was pressed. The script looks for a part of the page by name, and that part had none.
  - `/closing`'s title for search results said "December 2026 and February 2027", skipping January.
  - The small counts beside firms' names on the search pages were too faint on a light page. The page's own accessibility check now covers them.
  - A programme whose firm gives its opening day said it twice.
  - "Programe" (BCG's insight programme) and "Reseacher" (GSA Capital's internship), as The Trackr and the firm spell them, are put right where they're shown. The run still knows both by the misspelling.
- **No heavier to draw.** Cloudflare cut off heavy requests on the morning of 29 December, so each page was timed, drawn once by a fresh process: `/opening` takes 41 ms of processor time here, `/closing` 45 (44 before) and `/summer-internships` 37 (42 before, though it now shows more). A page, its title and its picture each worked out the same list; now it's done once (`site/src/keep.js`).
- **Links to it** from the site's menu, the footer, the front page's "What's coming up", `/closing` and every search page. It's in the sitemap, and has a picture of its own when shared.
- **Tests:** which weeks and in what order, what's late and very late, that each programme and day is said once, the towers, the picture's words and dates, what a search result says and that it fits, an empty list, and the site serving it. In a browser: a week's tower, the buttons on both kinds of page, and light and dark at 320 pixels with an accessibility check.
- npm test: 904 passing. Browser tests, desktop and Android: 507 passing, 17 skipped.

## Ten more pages for what students search for (29 Dec 2026)

- **Why.** Google is the site's best way to reach new people, and the pages made on 28 December are what Ahmad is asking it to index. The list had enough for ten more searches people really make, and no page for them.
- **New,** with what's open today: insight days and programmes (44), investment banking (11), consulting (30), Big Four (41), accounting internships (51) and placements (58), quant (20), hedge fund (19), asset management (12) and off-cycle internships (14). Each also shows what's likely to open next.
- **What each takes** comes from the tags the daily run gives (an area of work or a kind of firm). Consulting leaves out engineering and technology roles at consultancies. Data science was left out: its tag takes in too much else.
- **Each has its own short answer** ("Who are the Big Four?", "What does a quant intern do?"), in general terms and with no figures that could go out of date.
- **"Search and filter the full list"** at the foot, was "this list": a page can take in slightly more than one filter shows.
- **A tag put right:** "Quantitative Strategy Developer" at a trading firm counted as consulting. It takes the next run to show.
- **No slower:** `/spring-weeks` takes 17 ms of processor time to draw here (15 before) and `/summer-internships` 36, the same as before.
- **Tests:** what each page takes and leaves out, that every title and description fits a search result, and that each link opens a list the app understands.
- npm test: 905 passing. Browser tests, desktop and Android: 513 passing, 17 skipped.

## Hearing the same day something opens (29 Dec 2026)

- **Why.** "Tell me when it opens" waited for the next morning's email, though the site is refreshed three times on weekdays and often knows by lunchtime. In Ahmad's article Piper Sandler's spring week opened on 1 December and shut within two days.
- **Now** a refresh tells the website what has opened since that morning (`/api/admin/listings/opened`), and the 6pm email, which already went to people with a test, an interview or a closing date tomorrow, also goes to whoever follows one. It uses the morning email's own rules for "just opened", so nothing a hand check found open counts as news.
- **What it says:** "BCG has just opened", when it closes, and one button to apply. With something tomorrow as well, that leads and what's opened has a part of its own.
- **Said once.** The next morning's email leaves it out of "Opened, as you asked", so nobody who only hears about what they follow gets a second email for it. If the evening's couldn't be sent, the morning's says it as before.
- **Not sent** to someone who has marked it as applied or anything else, has their emails off, or hasn't opened their link yet, nor for a listing that has closed since.
- **What opens later than the last refresh** (about 16:15), or at a weekend, still comes the next morning. The site, the sign-up page and How it works say "the day it opens, or the next morning".
- **The privacy page** says the site notes when it told someone a programme had opened, and the days it sends some emails (it already did, so nobody gets one twice). Its date is now 30 December 2026.
- **The database:** migration 0029 adds `listings.opened_on` and `progress.opened_told`. Both start empty, so nothing already open is announced.
- **Tests:** what opened, once and never twice; the next morning with and without it; who isn't told; both kinds of news in one email; and a whole refresh telling the website and emailing nobody. The 6pm email's earlier test, from the scheduler to the inbox, passes with only the words of its log line changed.
- npm test: 911 passing. Browser tests, desktop and Android: 507 passing, 17 skipped.

## The Workday check, first sitting (31 Dec 2026)

- **What came.** Ahmad read 11 of the 89 Workday boards in Chrome (Marsh McLennan, MUFG's two, Citi, Morgan Stanley, Barclays, Deutsche Bank, Santander, Lloyds' two and NatWest). StoneX couldn't be checked: iCIMS, which runs its job site, has an outage, so its two internships stay off the list until their pages work again.
- **It adds to the file now.** `scripts/workday-from-csv.mjs` used to replace `data/workday.json`, so a part-finished check lost the other boards' programmes. The 34 it didn't reach keep what was found on 20 December (23 programmes), with that day noted, for up to 45 days.
- **New on the list:** five Lloyds placements (Wealth & Insurance in Edinburgh; Product & Partnerships in Leeds, Cardiff, Chester and Manchester), closing 10 January, and Barclays' data science internships in London (26 February) and Glasgow (15 January).
- **Dates put right.** Lloyds' software placements in Bristol and Edinburgh close on 10 January, not 3 January: its own page says so, and the site had taken TargetJobs' earlier date. Citi's Belfast technology placement closes on 8 January; it had no date.
- **Not closed after all.** The check had seven Barclays internships (Knutsford, Northampton and Manchester) as closed on 27 November, from the words on their pages. Barclays' own careers site has them live again from 30 November, and TargetJobs gives 31 December, so the five on the list stayed. Manchester's retail one had been taken off on 7 December for the same reason, by mistake. Their real end date still needs a look in a browser.
- **The two data science ones** say 25 September in their text, and went up again on 8 and 15 December with new end dates. Each listing says so, or their pages would put people off.
- **Taken off:** Barclays' Quantitative Finance Associate internship (a master's or higher). Lloyds' two Imperial placements (its MSc students only) weren't added.
- **NERA's internship** says it's for final-year economics students and postgraduates, not second years. The listing does too now.
- **Not announced twice.** When a firm's own advert takes the place of a job site's copy, it had counted as new. Six would have been in the next morning's emails again. They're added quietly now, unless the old copy wasn't open yet.
- **How it was tested:** the day's real listings from the four job sites, put through the run's own steps before and after, with nothing sent. Before, it matched the live site, apart from four listings only the link check takes off.
- **Only the firm's words are shown.** The site shows a quote for who each programme is for, from the check's evidence column, and this time that had notes after the quote ("Page conflict: End Date field says…"). Those are left out now.
- **Tests:** a check in parts, boards by the day they were read, the quotes, what's listed and what isn't with each date, and a run that moves a programme to another site's listing without emailing anyone.
- npm test: 917 passing. Browser tests, desktop and Android: 513 passing, 17 skipped.

## The owner's Stats, redrawn (31 Dec 2026)

- **Why.** Ahmad sent a video about redesigning a dashboard and asked for its ideas on the Stats tab. Its main point is that a number alone doesn't say whether it's good.
- **Four headline numbers,** each with what it's worth. This week's sign-ups are compared with last week's up to the same moment, not with the whole of it.
- **New people as towers,** by day (14) or week (8): a floor each, or several to a floor when there are many, with the busiest lit. Every tower has its number.
- **What year they're in** is a ring, with the numbers beside it. The four shares (tracking, following, weekly emails, only what they follow) are rows of windows.
- **Everything else** is as it was, in cards on one grid. The video's bubbles and AI chat were left out: bars are easier to compare beside long programme names.
- **Counted right:** "tracking" and "updated this week" could include someone no longer on the site, though they're given as a share of those who are.
- **Tests:** the comparison and the fourteen days on the server; the towers, notes, an empty site, and light and dark in a browser.
- npm test: 918 passing. Browser tests, desktop and Android: 523 passing, 17 skipped.

## Several areas at once (1 Jan 2027)

- **Why.** Someone using the site wanted asset management and investment banking together, and "Narrow down" took one at a time.
- **Now** Area, Firm type, Programmes for and Location each take as many as you like. What's picked sits under its menu, to take off one by one. Within a menu any will do; the menus still narrow each other.
- **Links and saved searches** keep them all ("Investment banking or Asset management"), and older ones work as before.
- **A test that broke at midnight.** One took "last year" to be the calendar year, when the run goes by the recruiting round, so it failed on main from 1 January. The run itself was right.
- npm test: 919 passing. Browser tests, desktop and Android: 523 passing, 17 skipped.
