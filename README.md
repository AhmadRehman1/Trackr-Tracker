## First-year opportunity watcher

Started as a watcher for [The Trackr's UK Finance Spring Weeks page](https://app.the-trackr.com/uk-finance/spring-weeks).
It now also checks other sites for spring weeks, insight days and events open
to first years, so smaller firms that The Trackr doesn't cover still turn up.
It emails a digest whenever something new appears, and runs a free tracker
website where you (and friends you add) mark what you've applied to, track
each stage and keep notes.

### Morning setup: putting the website live (about 5 minutes, free)

> **Deploy through GitHub Actions, not Cloudflare's "Import a repository" /
> "Connect to Git".** Cloudflare's own builder runs from the repo's top
> folder and fails with "Could not detect a directory containing static
> files". It also can't create the database or admin token. If you already
> connected it, open that Worker in Workers & Pages → Settings → Builds and
> disconnect it (or delete the Worker: it never deployed, so nothing is lost).

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). In
   the left menu open **Workers & Pages** once; if it asks, pick a
   `workers.dev` subdomain (any name, e.g. `ahmad`).
2. Top right, your profile icon → **My Profile → API Tokens → Create Token**
   → **Edit Cloudflare Workers** → **Use template**. Under *Permissions* click
   **+ Add more** and choose **Account · D1 · Edit**. Then **Continue to
   summary → Create Token** and copy the token (it's only shown once).
3. Back on **Workers & Pages**, copy your **Account ID** (right-hand side).
4. In this GitHub repo: **Settings → Secrets and variables → Actions → New
   repository secret**, and add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 2;
   - `CLOUDFLARE_ACCOUNT_ID`: the ID from step 3;
   - `FRIENDS_EMAILS` (optional): e.g. `Sam <sam@gmail.com>, alex@uni.ac.uk`.
5. **Actions → Deploy tracker website → Run workflow.** When it works, the
   log ends with "Live: https://first-year-tracker.<subdomain>.workers.dev".
   If something's wrong, it stops before deploying and says what to fix
   (e.g. "No workers.dev subdomain yet", "add the permission Account → D1 →
   Edit").
6. **Actions → First-year opportunity watcher → Run workflow**, with **Send a
   test email** ticked. Your email now has an **Open your tracker** button.
   Friends get theirs (with a welcome) on the next daily run.

If the website can't be reached, the daily run emails you the plain list and
leaves the day open, so the scheduler's retry at 06:15 does the whole of it
again and everyone gets their email then. A hiccup while it's only tidying up
(taking closed listings off) never holds the emails up.

### Your own domain (e.g. ahmadstrackr.me)

The site works on its free `workers.dev` address. To use your own domain:

1. In Cloudflare: **Add a domain** → type it → **Free** plan. Cloudflare shows
   two nameservers.
2. At your registrar (Namecheap: **Domain List → Manage → Nameservers →
   Custom DNS**), paste those two nameservers and save. Wait until Cloudflare
   shows the domain as **Active** (often minutes, up to 24 hours).
3. Edit your Cloudflare API token and add **Zone · Zone · Read** and
   **Zone · DNS · Edit**.
4. In GitHub: **Settings → Secrets and variables → Actions → Variables** tab →
   **New repository variable** `TRACKER_DOMAIN` = your domain.
5. Run **Deploy tracker website**. It attaches the domain and ends with
   "Live: https://your-domain". Emails then use the domain in everyone's links.

If the domain isn't ready, the deploy stops before changing anything and says
what's missing (not added yet, nameservers not switched, or token permissions).
The `workers.dev` address keeps working alongside the domain.

### Getting found on Google ("ahmads trackr")

The site already tells search engines its name (including "Ahmads Trackr"
without the apostrophe), each page's address, title and description, and
sends `www.` and `http://` to `https://ahmadstrackr.me` for the front page
and live list. A few things only you can do:

1. **Google Search Console** ([search.google.com/search-console](https://search.google.com/search-console)):
   add a **Domain** property for `ahmadstrackr.me` (Cloudflare can add the
   TXT record for you). Then **Sitemaps** → submit `sitemap.xml`, and **URL
   inspection** → `https://ahmadstrackr.me/` → **Request indexing**. A new
   domain usually shows up for its own name within a few days to a few weeks.
   After changing the logo, name or title, **Request indexing** again: Google
   shows its old copy until it next reads the front page, and the logo can
   take a few weeks longer than the words.
2. **Bing Webmaster Tools** ([bing.com/webmasters](https://www.bing.com/webmasters)):
   **Import from Google Search Console**, which also covers DuckDuckGo and
   Yahoo.
3. **Cloudflare** (the domain → **SSL/TLS → Edge Certificates**): turn on
   **Always Use HTTPS**. Then **Rules → Redirect Rules → Create rule →
   Redirect from WWW to root** (the template), so the other pages on `www.`
   redirect too.
4. **Links to the site.** Google ranks a new site mostly on who links to
   it. Put `https://ahmadstrackr.me` on your LinkedIn, GitHub profile,
   university society pages and any student groups you post it in. If you
   make social accounts for it, link them from the site's footer.

Plain "trackr" is mostly searches for The Trackr (the-trackr.com), a much
older site, so expect to rank for "ahmads trackr" and "ahmad's trackr" first.

### Showing it to people, and sign-ups

Opening the site **without a personal link** (e.g. just `https://ahmadstrackr.me`)
shows the **front page**: what it does, live numbers, what's coming up, the
firms on it, how it works and an FAQ, around the **live tracker** with
today's real listings, where visitors can try everything. Their changes stay
in their own browser and never reach the database. Sharing the address in a
chat shows a preview card (`site/public/og.png`). A personal link opens
straight into the tracker, without the front page. The header has Product
and Resources menus (a Menu sheet on phones), and the product screenshots on
the page (`site/public/shots/`) are real, taken from sample data with
`node scripts/screenshots.mjs`; re-run it after visible changes. The City at
the top of the page is drawn in the browser from today's listings
(`site/public/skyline.js`); its stills (`site/public/sky/`) come from
`node scripts/skyline.mjs`. From 1 December to 6 January there's snow on it
(`src/season.js` has the dates; the snowy stills are `site/public/sky/winter/`,
from the same script with `--winter`): it comes and goes by itself, with
nothing to deploy. The icons, email logo and preview card come from
`node scripts/brand.mjs`. The design
rules (type, colours, spacing, motion, what to avoid, how to check in a real
browser) are in `.claude/skills/trackr-design/SKILL.md`. The footer links to the
**Privacy policy** (`/privacy`) and **Terms** (`/terms`), and anyone who
signed up on the site can **delete their tracker** in Settings (people listed
in `NOTIFY_EMAIL_TO`/`FRIENDS_EMAILS` are removed by taking them out of
those secrets instead). The sign-up box (and
**Sign in** in the header) lets anyone **email themselves their own link**:

- New addresses get their own tracker (and the weekly email), straight away.
- An address that already has one gets the same link again, so it doubles as
  "log in" on a new device or after losing the link.
- The answer never reveals whether an address was already signed up.
- Limits: one email per address every 2 minutes, 100 tries per network an hour
  (a hall of residence shares one address), and 1,000 sign-up emails a day
  (Resend's free plan sends the first 100, then Brevo, SES and the iCloud+
  mailbox take over; see [Email providers](#email-providers)). The
  `LOGIN_DAILY_LIMIT` repository variable changes the 1,000. Bots are caught by a hidden form field.
- Every daily email has a **Fewer emails?** link (weekly instead, only what
  you follow, or stop), and Settings has the same choices. Turning emails off
  keeps the tracker working.
- **Tell me when it opens**: anything listed but not open yet (on the list
  and on firm pages) can be followed. If a refresh sees it open on a
  weekday, the 6pm email says so that evening (`site/src/reminders.js`).
  Otherwise the next morning's email leads with it, whether they're on daily, weekly (a short
  email that day) or "only programmes I follow". Visitors without a tracker
  are taken to sign up, and opening the emailed link follows it.
- **Remind me before it closes**: the same follow, on anything open with a
  closing date two days away or more (`site/app/src/lib/follow.js`). Until
  it's marked as anything, "Yours, closing soon" leads the morning email from
  7 days to 2 days before (the subject names it at 3 days), or Monday's
  roundup if it closes in the next 9 days; "only programmes I follow" gets a
  short email 3 days before (`src/personal.js`). Everyone but people with
  emails off gets the 6pm reminder the day before. No migration: both buttons
  set `progress.follow`.
- **Remind me if it gets a closing date**: the same again, on anything open
  with no closing date found and not rolling. Nothing is sent until the
  morning update finds a date; then the reminders above come as usual.

### Email providers

Every email goes through one function, `send()` in `site/src/mail.js`, used by
both the website and the daily run. Each email has a type, and each type has
its providers in order:

| Type | Emails | Providers, in order |
|---|---|---|
| `auth` | sign-up and sign-in links | Resend → Brevo → SES → iCloud |
| `digest` | the morning emails (daily, weekly, friends', tests) | Brevo → SES → iCloud (never Resend) |
| `owner` | feedback and "the 6am run didn't start" alerts to you | Brevo → SES → iCloud |

The next provider is tried only when one says it's at its limit (a 429, or
a quota or credits error) or is down (a 5xx, or no answer). Anything else,
such as a bad address, isn't sent elsewhere: it's logged, and the sign-up page
asks the person to check their address. If every provider fails for a
sign-in link, the page says "We couldn't send your link right now. Try again
in a few minutes." Nothing counts sends, so there's no KV or database write
per email.

Brevo taking an email doesn't mean it arrived. Each morning the daily run
asks Brevo what became of its emails over the last week. Anyone whose last
email bounced, was blocked or was deferred with nothing delivered since
(university mail servers often turn Brevo away), or whom Brevo blocks after
a bounce, gets theirs through SES or the iCloud mailbox instead. Brevo gets
another try a week later. People who unsubscribed through Brevo or marked an
email as spam aren't sent it another way. The run's log lists who went
around Brevo, and so does your email.

To put another provider first for every morning email, add the repository
variable `MORNING_EMAIL_VIA` (Settings → Secrets and variables → Actions →
Variables): `smtp` (or `icloud`) for the iCloud mailbox, which sent the
morning emails until 2 December, or `ses`. Delete it to go back to Brevo
first.

Every provider sends as `Ahmad's Trackr <noreply@<your domain>>`, with
replies to `info@<your domain>`. Each send logs one line, such as
`mail type=auth to=a***@gmail.com via=resend`, and fallbacks add
`after=resend`. The website's lines are in **Workers & Pages →
first-year-tracker → Logs**. The morning emails' lines are in the watcher's
run log on GitHub, because that's where they're sent from. Resend says
afterwards whether each sign-in email was delivered or bounced; the daily
run's log and the owner's email report it.

Free allowances: Resend 100 a day (3,000 a month), Brevo 300 a day, SES
from your AWS account, and about 1,000 a day from the iCloud+ mailbox. All
but Resend are shared between sign-ins and the morning emails. New sign-ups
start on the weekly email, which keeps the morning send small. iCloud is
meant for personal mail, so it's only the overflow: a big burst through it
can get the mailbox paused for a while.

The keys are repository secrets (Settings → Secrets and variables → Actions).
**Deploy tracker website** copies them to the Worker as Wrangler secrets, and
the watcher reads them too. Surrounding whitespace is ignored.

1. **Resend** (sign-in links): make a free account. **Domains → Add domain**
   → `ahmadstrackr.me`. Add the DNS records it shows to the domain in
   Cloudflare (**DNS → Records → Add record**, one per row; leave them **DNS
   only**, grey cloud), or let Resend add them, and wait for **Verified**.
   **API Keys → Create API key**: **Full access** lets the site ask Resend
   whether each sign-in email was delivered; with sending access only, emails
   still go but that report says "unknown". Secret: `RESEND_API_KEY`.
2. **Brevo** (morning emails, and the first backup for links): make a free
   account. **Senders, Domains & Dedicated IPs → Domains → Add a domain** →
   `ahmadstrackr.me`, add its DNS records in Cloudflare the same way, and
   authenticate it. Add `noreply@ahmadstrackr.me` as a sender. **SMTP & API →
   API keys → Generate a new API key**. Secret: `BREVO_API_KEY`.
3. **Amazon SES** (the last backup, off by default): in the AWS console, SES
   → **Identities → Create identity → Domain** → `ahmadstrackr.me`, and add
   its DKIM records in Cloudflare. Make an IAM user with only the
   `ses:SendEmail` permission and an access key for it. Secrets:
   `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` (e.g.
   `eu-west-2`). While your account is in the SES sandbox it can only send
   to addresses you've verified, so leave it off. To check it works, run
   **Test the website's emails**: it sends one through SES even while SES is
   off. Once AWS lifts the sandbox, add the repository variable
   `SES_ENABLED` = `true` and run **Deploy tracker website**.
4. **iCloud+ mailbox** (the last backup): `noreply@ahmadstrackr.me` must be
   one of your iCloud+ custom-domain addresses. Secrets: `SMTP_HOST` =
   `smtp.mail.me.com`, `SMTP_PORT` = `587`, `SMTP_USER` = your Apple ID, and
   `SMTP_PASS` = an [app-specific password](https://support.apple.com/en-us/102654).
5. Run **Deploy tracker website**. Its log lists the providers it set up,
   e.g. "Sign-in emails: Resend, then Brevo, then SMTP.".

To check each provider, run **Test the website's emails** from the Actions
tab. It sends one test link through Resend, Brevo, SES and iCloud, plus one where
Resend acts full so Brevo sends it. Tests go to you, or to an address you
give, and don't count against the day's sign-ups.

Until at least one provider is set up, the sign-up box answers "Email
sign-up isn't switched on yet".

### Referral links for friends

To see which friends are bringing people in, give each one their own link.
On your tracker, open **Stats → Referral links**, type the friend's name and
press **Make a link**. You get a link like `https://ahmadstrackr.me/?ref=k7qm2xpa`:
the code is 8 random characters (lower case and digits, without the
look-alikes 0/o and 1/l/i), so nothing in it says whose it is. The name is
only shown to you.

- Someone who signs up after arriving on that link counts for that friend,
  whichever sign-up form they use, even after looking around other pages:
  the code travels in the address from page to page (every link to our own
  pages carries it; employers' links don't). The first label wins in the
  address, so a later link with another `?ref=` doesn't replace it there.
- The code (1 to 32 of `a-z 0-9 _ -`; anything else is ignored) and the
  other site that sent them are also kept on their device for 30 days
  (`trackr-arrival` in localStorage, by `site/public/carry.js`; privacy
  policy section 6.3), so a sign-up days later, or from a page whose address
  has no code, still counts. A code in the address wins over the saved one;
  a newer saved code replaces an older one.
- Any other `?ref=` (a society's post, `?ref=li-dec` on an ad) is carried
  the same way and shows under sign-up sources in Stats as "Link marked
  “li-dec”"; only generated 8-character codes count here.
- **For LinkedIn's Featured section** (and anywhere else that draws a
  link's preview from the page's canonical address), use the short link
  `https://ahmadstrackr.me/r/<code>`, e.g. `/r/li-featured`. A `/?ref=` link
  there loses its code, because LinkedIn swaps it for the front page's
  canonical `https://ahmadstrackr.me/`. `/r/<code>` is a page of its own
  (canonical and og:url are itself, the front page's title, text and image,
  `noindex`) that saves the code and goes on to the front page by script, not
  by a redirect LinkedIn would follow. For a post about another page, give its
  code a `to` in `trackr_ref_codes.json` (such as `/closing`): the short link
  goes there, with that page's own preview.
- `ignore` in the same file lists codes that aren't shown in Stats while nobody
  has signed up with them, such as someone who only clicked.
- They **count once they've opened the link we email them**, so made-up
  addresses don't. People who signed up but haven't opened it yet are shown
  underneath. Someone who already had a tracker and signs in again doesn't
  count.
- Links are listed most people brought in first, against a goal of 50
  (`REFERRAL_GOAL` in `site/src/worker.js`). "Where sign-ups came from"
  shows them as "Sam's referral link".
- **Remove** stops a link counting anyone new. The people it brought in
  keep their trackers.

### Settings, the app, stats and feedback

- **Setting up**: signing up only asks for an email. The first time someone
  opens their link, the tracker asks four things, one at a time: which
  lists they want (UK Finance, UK Tech, UK Law, UK Engineering), the year
  they're in (which ticks what that year usually applies for), what to email
  them about, and how often (every morning, weekly, only what they follow, or
  none), with their first name as an optional extra. "Skip for now" keeps the
  defaults. The owner's Stats tab counts people by year.
- **Your lists**: the tracker and the emails only cover the lists someone
  picked. Everyone who joined before there were four is on UK Finance, and
  so is anyone who skips. The row above the list looks at another without
  changing them, and offers to add it; Settings changes them. What someone's
  tracking stays, whichever list it's in. Visitors see all four;
  `?sector=law` opens one. `&lists=1` on someone's own link opens Settings
  there, as the morning email's note about the other three does.
- **Settings** (⚙ on your tracker): your first name, your year, your lists, emails **daily**,
  **weekly** (a Monday roundup of everything new that week) or **off**, and
  which types to hear about (spring weeks, insight, work experience, events).
  Each person's email follows their own settings. Reminders for your own test
  and interview dates still come on the day before and the day itself.
- **Saved searches**: "Save this search" on the list keeps up to five
  (`saved_searches`); new matches lead the morning email or Monday's roundup.
- **Reply times**: people who turn it on in Settings share the date each of
  their applications moved stage (`stage_dates`). A firm's page says how long
  it usually takes to reply once five people have one (`site/src/timings.js`).
- **Link previews**: `/card/<firm>.png` is the firm's tower as it is today
  (`site/src/card.js`). `node scripts/firm-card.mjs` remakes the night and the
  letters it's drawn from.
- **Calendar** (in Settings): **Apple Calendar**, **Google Calendar** or
  **Copy link** subscribes your calendar to a private feed of your test and
  interview dates (with a reminder at 6pm the evening before) and the dates of
  programmes you're tracking; tick "Also every open closing date" to add those
  too. Calendar apps refresh it by themselves. The feed has its own link that
  can only read dates; making a new tracker link stops it, so add it again.
- **Install as an app**: on iPhone, open your link, then Share → Add to Home
  Screen; on Android, ⋮ → Install app. It opens straight into your tracker
  (the install carries your link), works full-screen, and shows your last
  copy when there's no signal. Someone who installed from the demo can paste
  the link from their email into the app.
- **Stats** (you only, a tab on your tracker): sign-ups, people tracking,
  how many changed something on their tracker in the last 7 days ("active
  this week"), new people in each of the last eight weeks, weekly/off counts,
  applications by stage, the most-tracked programmes and every feedback
  message.
- **Feedback**: "Suggest something or report a problem" at the bottom of every
  page. Messages are saved for your stats tab and emailed to you (through
  Brevo, then SES), with the sender's address as reply-to if they gave one.

### Find programmes for you (free AI suggestions)

A **Find programmes** button sits in the bottom-right corner of the app's
pages (the front page, `/opportunities` and everyone's tracker). It opens a
panel in its place (`site/app/src/components/Assistant.jsx`) where someone
describes what they want in their own words ("M&A at a boutique in London,
I'm a first year") and gets up to 8 listings from today's list that fit,
each with a line on why. They're ordinary cards, so they can be marked
straight away. Picks leave out anything already on their tracker, and
campus events at other universities.

The panel is a native `<dialog>`: on wide screens a panel beside the list
(non-modal, so the list stays usable), and below 768px a sheet from the
bottom over a dimmed page that stays still behind it (modal). Esc, Close or
a tap on the dimmed page puts it away, and focus goes back to the button.
Closing it keeps the question and answer, and an answer still on its way:
the button says "Finding programmes…" with a rail filling along its foot,
then "See 3 picks" when they're in. The page scrolls a focused listing clear
of the button, and toasts and the footer leave it room. The layout and the
accessibility choices follow a research brief (desktop non-modal, phone
modal sheet, two status announcements for screen readers, focus to the
answer's heading).

It's free, and there's nothing to set up: it uses Cloudflare's **Workers
AI**, on the same free account as the site (`deploy.sh` adds the binding).
Workers AI is free up to 10,000 "neurons" a day, reset at midnight UTC.
To make that go far, the model (Meta's Llama 3.3 70B) never reads the whole
list (`site/src/suggest.js`). It's asked twice, briefly:

1. **The search.** It reads the question and the names of the firms on
   today's list, and answers with the firms that fit, words that titles in
   that area use ("investment banking", "M&A"), and whether only open ones
   will do. The database then finds the programmes that match, and the
   Worker ranks a shortlist of at most 20.
2. **The picks.** It reads that shortlist and the question, leaves out
   programmes in the wrong area (a technology or equity research week for
   someone after investment banking), and gives each pick its own reason.

So it can only ever choose real programmes from today's list. The page
leaves out anything already on someone's tracker, so that never leaves
their device. By our estimate (token counts at Workers AI's published
rates), a question costs about 115 to 175 neurons, so the allowance covers
roughly 50 to 80 AI answers a day. If Workers AI can't hold the model to
the JSON shape, it's asked once more without it before giving up.

Motion (the site's own; nothing moves with reduced motion): the button
rises into place as the page arrives; the panel grows from its corner and
shrinks back into it (the sheet slides up and down); its contents settle in
one after another; while it works it says what it's doing a step at a time
over a rail that fills in one slow run; the picks rise in one after another
and each reason writes itself in word by word.

The Worker keeps within the allowance itself, so it never costs anything,
even on a paid Cloudflare plan: each answer records the neurons it used,
and once the day's total reaches 9,000 (`AI_NEURONS_PER_DAY` on the Worker
overrides), or someone asks more than 20 an hour (40 for a network without
a tracker), questions are answered from their own words instead: firm names
they typed, and words such as "M&A" or "markets" in programme titles, with
plainer reasons. That also happens if the model fails, and on your own computer (`npm run
site:dev` and the browser tests have no Workers AI). When a limit or a
failure is the reason, the box says so.

What someone typed is never stored. A question the model answers keeps a
row of the time, the network, the tracker (if any) and the neurons, for two
days. The privacy policy (sections 3 and 8) says so.

If a deploy can't add Workers AI (an API token without its permission), it
deploys the site without it and warns: edit the token, add **Account →
Workers AI → Read**, and deploy again. To use another Workers AI model, set
the repository variable `AI_MODEL` (e.g. `@cf/meta/llama-3.1-8b-instruct-fp8`,
cheaper and less knowing about firms).

### Emails at 6am sharp

GitHub's own schedule often runs hours late, so Cloudflare's free scheduler
starts the daily run at **05:45 UK time** (BST or GMT) instead. At 06:15 it
checks the morning emails went out, and starts the run again if they didn't
(the start failed, or GitHub dropped the run). GitHub's own schedule (07:00
UTC) is only the last resort, for when Cloudflare's scheduler doesn't fire at
all. A run on a day whose emails have gone out does nothing, so no one gets
two emails. To switch it on:

1. GitHub: your profile picture → **Settings → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate new token**.
   Repository access: **Only select repositories** → Trackr-Tracker.
   Permissions: **Actions → Read and write**. Generate and copy it.
2. This repo: **Settings → Secrets and variables → Actions → New repository
   secret** `DISPATCH_TOKEN` with that token.
3. Run **Deploy tracker website**. Its log says "Daily emails will start at
   05:45 UK time from Cloudflare's scheduler (checked again at 06:15)."

Fine-grained tokens expire (you choose when, up to a year): make a new one and
update the secret before then. If it lapses, GitHub's backup schedule still
sends the emails, just later.

### Sources

| Source | What's checked |
|---|---|
| **The Trackr** (`src/sources/trackr.js`) | UK Finance spring weeks, plus first-year-relevant events (eligibility like "Class of 2028" or "Final Year" is filtered out). Also internship listings with spring/insight titles, because Trackr files some smaller firms' spring weeks there (e.g. Maven Securities, CD&R, Rede Partners, Dare). And first-year spring weeks and events from its Tech list (the banks' and trading firms' technology programmes). |
| **The Trackr: internships and placements** (same file) | Every summer internship, off-cycle internship and placement year on its Finance list, and on its Tech list when that can be read. The other sources below gather them too: firms' own boards (also searched for "internship", "summer analyst", "off-cycle" and "placement"), eFinancialCareers (extra searches), TargetJobs (its Internship and Placement types) and Higherin (its internships and placements sections). Titles are checked by `studentRoleKind` in `src/filters.js`, which leaves out graduate schemes, MBA, PhD and experienced roles. A source that can't read its internships or placements logs a warning and keeps its other listings. These are mostly for penultimate-year students. They have their own tabs on the site (Internships, Placements) and are their own choices when setting up and in Settings. Anyone who hasn't said what they're applying for gets spring weeks, insight days, work experience and events only, in the list's first tab and in their emails; the tracker asks them once, when they first open their link. The first run that lists internships and placements adds them without emailing anyone, and emails show at most 10 internships or placements per section and 15 "coming up" rows, then "and N more on your tracker". |
| **The four lists** (`src/sectors.js`, `site/app/src/lib/sectors.js`) | Every listing is in UK Finance, UK Tech, UK Law or UK Engineering (which has science and research too), or more than one. The Trackr's Law (vacation schemes, not training contracts) and Engineering lists are read as well, and the matching roles on Higherin and sectors on TargetJobs, where the title has to fit too, since employers tick everything. A firm's own board goes where the other sites put that firm. Tech roles at banks, trading firms, consultancies and the like are in UK Finance and UK Tech; at any other firm they're only in UK Tech, unless The Trackr's own Finance list has them. The first run that reads the new lists adds them quietly: no emails, and not "New this week". |
| **Research placements** (`src/science-schemes.js`) | Summer research placements at UK universities and institutes, checked by hand on each one's own page, as job sites hardly ever have them. Each drops off after its closing date: check them again every December. |
| **Found by the search** (`src/found-programmes.js`) | Twice a week Claude looks for programmes none of these sites has, mostly first-year schemes that only a firm's own page mentions. Each goes in with the firm's exact words for who can apply and every date, and `node scripts/firm-search.mjs check` looks for those words on the page. Nothing is added without a yes to its pull request. How it works: `docs/firm-search.md`; what else runs by itself: `docs/scheduled-checks.md`. |
| **The audit** (`src/audited.js`, `src/audited-dec-26.js`) | On 26 December 2026 every live listing's page was read and checked: is it real, open, in the UK and for undergraduates, does the link go to it, and is it in the right list. What was wrong is fixed there by the listing's own key, over what the sites say, until 31 March 2027. Every one taken down was confirmed by a second check. |
| **Firms' own careers pages** (`src/sources/firm-boards.js`) | About 100 firms' own job sites: Greenhouse, Lever, Ashby and SmartRecruiters boards of trading firms, hedge funds, boutiques and fintechs (GSA, Five Rings, XTX, Optiver, Monzo...), plus the Workday and Oracle sites of banks, asset managers and insurers (J.P. Morgan, Citi, Morgan Stanley, Barclays, Deutsche Bank, Lloyds, NatWest, Marsh, BlackRock, Fidelity, LSEG, Aviva...). These often list programmes before the aggregators do, with a direct application link. Add a firm with its board in `BOARDS`, with `sectors` if it isn't for UK Finance and no other site has it. |
| **Boards found from links** (`src/boards.js`, `data/boards.json`) | Whenever a listing from any source links to a firm's own job board, that board is remembered and read directly from the next run on, so its next programme is found without waiting for an aggregator, and a firm found one autumn is still watched the next. About 180 so far, on Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Pinpoint, Teamtailor, Recruitee, Personio, BambooHR, Oracle and Workday (Workday ones only by `npm run workday`). Only jobs that say they're in the UK are kept. The first time a board is read, its internships and placements are added without emailing anyone; first-year programmes are announced. A board that answers "not found" for a week is left alone and tried again each month. A recruiter's board (three unlike firms on it, or over 30 student roles) is left out; list others in `NOT_READ`. One that fails is only in the run's log, not your email. |
| **Higherin** (ex-RateMyPlacement) (`src/sources/higherin.js`) | "Insights" listings in banking, financial services, accountancy and business, where the employer marks them as for 1st years or the title says spring/insight. |
| **TargetJobs** (`src/sources/targetjobs.js`) | Insight programmes, work experience and upcoming employer events in finance-related sectors. |
| **eFinancialCareers** (`src/sources/efinancialcareers.js`) | Keyword searches ("spring week", "insight day", "first year"...), and everything filed as an internship whatever it's called, re-filtered by title, UK only, law firms excluded. Each is read to its end, so what closes there comes off the site. |

All sources call each site's own JSON API (the same one its frontend uses), not
rendered pages. Shared filtering lives in `src/filters.js`:
- First-year relevance from titles: spring week, insight day/programme, discovery, open day, work experience, "first year".
- Exclusions: penultimate/final year, graduate, senior roles, law, and listings dated to a month that's already over.
- Programmes for particular groups (women, Black Heritage) are kept and labelled in their details, so people can find them.
- Graduation-year eligibility, worked out from today's date.

#### Tags and first years

Every listing gets **tags** (`src/tags.js`), worked out each run from its
title, its firm's name and its details, never from a description (which
names every division a firm has):

- **Area**: investment banking, markets and trading, quant, asset
  management, hedge funds, private equity, venture capital, wealth
  management, corporate banking, research and economics, risk and
  compliance, audit and accounting, tax, deals, consulting, actuarial,
  insurance, technology, data and AI, operations, real estate,
  sustainability, marketing, engineering. When the title doesn't say, the
  firm's kind does: a boutique's "Summer Analyst" is investment banking.
- **Firm type**, from the firm's name: bank, boutique bank, trading firm,
  hedge fund, asset manager, private equity or VC, Big Four, accountancy
  firm, consultancy, insurer, fintech, tech company, exchange or data firm,
  public sector. The more particular one wins (the Bank of England is
  public sector, not a bank).
- **For**: women, Black heritage, ethnic minorities, social mobility,
  disability, LGBTQ+, from the title or The Trackr's eligibility.

The list (`site/app/src/lib/tags.js` has every tag) filters by them, the
search finds them by their other names too ("IB", "M&A", "PE", "S&T"), each
card shows its tags (tapping one narrows the list to it), and "Find
programmes for you" searches them. `data/opportunities.md` has a Tags
column. To tag a firm the rules miss, add its name to the right list in
`src/tags.js`.

**Whether first years can apply** is worked out for every internship
(`src/years.js`); placement years are always "no" (they're taken after
second year, whatever the listing says), and everything else on the list is
for first years unless its own words, or a hand check, say otherwise. Each one is "yes", "no" or "not stated", with the reason shown
on its card ("The listing says: “Open to first and second year
students.”"). In order:

1. Its title ("Penultimate Year Summer Internship").
2. What the site said: The Trackr's eligibility and notes ("Only open for
   first-year students"), Higherin's year groups (filled in by the
   employer), or the description TargetJobs, eFinancialCareers or the
   firm's own board sends. Phrases like "first and second year students",
   "any year of study" or "graduating in 2029" (a current first year's
   year, worked out from today's date) let first years in; "penultimate
   year", "final year", "graduating in 2028", "MSc students only", or
   "first years should apply to our Spring Week instead" rule them out.
3. Another site's copy of the same programme, if it said and this one didn't.
4. The listing's **own page**, for those no site described (most of The
   Trackr's): read through the job board's API where there is one (Workday,
   Oracle, Greenhouse, Lever, SmartRecruiters), else the page's job data
   or text. Each page is read once and the answer kept in
   `data/state.json` (`years`); a page that said nothing is read again
   after 30 days. At most 150 pages a run, so the first few runs catch up
   on the backlog.

With nothing said, an internship counts as "not
stated" (most are for penultimate-year students). The run's log says how
many are which, the report has a First years column, the emails say "Open
to first years" on internships that are, and so do the firm pages. On the
site, **Open to first years** shows those alongside every spring week,
insight day and event. "Find programmes for you" leaves out internships
first years can't apply to when someone says they're a first year.

**First years' emails** include them too. Anyone whose emails cover spring
weeks, insight days, work experience or events (everyone who hasn't said
otherwise) also gets the internships and placements that take first years,
even without choosing internships: new ones with the rest of what's new,
and, in their own "Internships that take first years" group, ones already
listed that were found to take first years that day (that week, in a
weekly roundup), since most are only found once their page has been read.
`data/state.json` keeps the day each was found (`firstYearsOpen`), so each
is announced once. Without the website everyone's email gets them.

#### Links

Every listing links to the programme itself where possible. The Trackr only
has an application link once a programme opens, so before then a listing
links to the firm's careers page (or another site's page for the same
programme, the firm's own first) and says **Not open yet**, with when it
opened last year. When it opens, emails flag it as **Applications just
opened**, and the site's **Open now** filter shows only what's taking
applications. Tracking parameters are stripped. Each run checks the
careers-page links and swaps a dead one (404) for the nearest working page
above it on the same site (`src/links.js`).

Each listing from the other sources is checked against every firm on The
Trackr (all programme types). Firms The Trackr doesn't list at all are marked
**★ not on The Trackr**: these are the smaller firms to look at. When the same
programme appears on several sites, it's only reported once, under the first
source in the order above.

### Workday firms: read them from your own computer

About 43 of the firms' careers pages (Barclays, Citi, Morgan Stanley, Lloyds,
NatWest, BlackRock, M&G, abrdn, Aviva...) run on Workday, which shows cloud
servers, GitHub's included, a "Security Check" page instead of the jobs. Your
own computer isn't turned away, so read them from there:

```bash
npm run workday
```

It reads each Workday board in turn, the 46 found from links too (10 to 20
minutes), saves what it found in
`data/workday.json`, and commits and pushes that file (on `main`, with
nothing else changed; otherwise it prints the commands). The daily run then
uses the file instead of asking Workday. Run it every week or two while
programmes are opening (October to February); after 10 days the morning email
reminds you, and a board read more than 45 days ago isn't used. Not on a VPN or a
university network: those can be turned away too, and then nothing is saved.

### Tracker website

`site/` is a small website on Cloudflare's free plan (a Worker plus a D1
database, no subscription). Its pages:
- `/`: the front page for visitors (sign-up, firms, what's coming up); with a
  personal link, your tracker.
- `/opportunities`: every listing, live, to try without signing up.
- `/signup`: get your tracker (name and email); `/signin` is the same page for
  sending your link again. The front page's hero form still signs you up in one step.
- `/how-it-works`, `/faq`, `/privacy`, `/terms`, and a 404 page for anything else.

Every page shares one header (`site/public/nav.js` runs its menus; a test
checks the menus match and that links between pages all exist).

The whole website is written in JSX, in `site/app`. The front page, the
live list and the tracker are a small app written as React components but
built with Preact, a much smaller library with the same API, and animated
with plain CSS, so the whole script is about 27 KB compressed (it was 135 KB
with React and Framer Motion). The other pages (`/how-it-works`, `/faq`,
`/signup`, `/test-prep`, `/privacy`, `/terms`, `/accessibility` and the 404
page) are components in `site/app/src/pages`, sharing one header, closing
band and footer (`site/app/src/components/Page.jsx`). `npm run pages` in
`site/app` renders them to plain HTML in `site/public`, so they load fast
and read without JavaScript; edit the JSX, not the HTML (a test and CI fail
if the two differ). The deploy builds the app (`cd site/app && npm ci && npm
run build`, which renders the pages first) into `site/dist`, together with
everything in `site/public`, and Cloudflare serves that folder.

Everyone gets their own private link; there's no login. On it you can:
- **Browse** every open listing, with search, type filters (spring weeks,
  insight, work experience, events), **Open to first years**, ★ not on The
  Trackr, closing within 7 days and new this week, **Area** and **Firm
  type** menus (see "Tags and first years" below), sorted by deadline,
  newest or firm.
- **Track stages**: set each listing to To do, Applied, Online test,
  Interview, Offer, Rejected or Not interested. **My applications** groups
  everything you're tracking by stage, including listings that have since
  closed. Drag a card to its next stage, or use the menu on it.
- **Keep notes** on each listing (saved as you type).
- See **How to apply** for each listing, with **practice links** for its
  online test or video interview (see below). They're also shown right on
  the card while it's at the online test or interview stage.
- Ask **Find programmes for you** for listings that fit what you describe
  (see "Find programmes for you" above; free, with Cloudflare's Workers AI).
- Set a **next step date** on anything you're tracking ("Test due 17 Oct",
  "Interview on 21 Oct"). Your email reminds you the day before and on the
  day, with the practice links, and tells you what you've got in progress.

Each person's progress is their own, and their daily email skips whatever
they've marked. The page works on phones and has a dark mode. Listings are
only shown to people with a link, so nothing is public.

The daily run uploads the listings and reads everyone's progress
(`src/site.js`). Once the website is set up, it:
- copies your GitHub checklist ticks across as "Applied" and closes that issue;
- emails each person their link, the first time;
- emails each person from their own progress after that.

Without the Cloudflare secrets, everything works as before (GitHub checklist,
plus the friends' version of the email).

**If the site goes down:** it checks itself every hour (05:15 to 23:15 UTC). If
it can't read its database, it emails the first address in `NOTIFY_EMAIL_TO`,
once that day, and starts **Live site checks**, which opens an issue until the
site is back. The usual cause is Cloudflare's free daily allowance, which comes
back at midnight UTC; the dashboard's **D1 → Metrics** shows what used it.

**Telling everyone what's new:** add an entry at the top of
`site/app/src/lib/whats-new.js` (with pictures, if it has any, in
`site/public/news/`). It shows on `/whats-new` once merged. To email
it as well, run **Actions → Email people what's new**: count first, then
"only me", then "everyone" (`scripts/send-update.mjs`). It goes to people whose
regular emails are on, and the site records each one before it's sent, so
running it again never sends anyone a second copy. It never runs by itself.
Keep clear of the 05:45 and 18:00 emails, and keep it to changes in the
service: the privacy policy says we don't send marketing.
"Only those who just follow programmes" sends it to people "everyone" leaves
out, as they asked to hear only about what they follow: use it sparingly.

**Someone signed up and never opened their link?** The same workflow, with
**Which email** set to "reminder to finish signing up", sends each of them one
short email with their link, once ever. It leaves out anyone who signed up in
the last day, turned emails off, or whose address turned an email away.

**Lost link?** Run the workflow from the Actions tab with **"Email someone a
new tracker link"** set to their address. Their old link stops working; their
progress is kept.

**Practice links** (`src/practice.js`): when a listing or The Trackr's notes
name the test provider (HireVue, SHL, Cappfinity, Watson Glaser, Arctic
Shores, Sova, Saville, Criteria, Clevry, Codility, HackerRank), you get that
provider's official free practice page. Otherwise, a listing with an online
test gets SHL's and Cappfinity's free practice tests, and one with a video
interview gets HireVue's interview tips. For providers with no official
practice (Pymetrics, Aon, Korn Ferry) it gives a short tip instead. They're
shown in the email and on the website. `npm run check:links` checks every
link still loads; a weekly workflow runs it and opens an issue if one breaks.

### Output

- **Tracker issue** (until the website is set up) (`src/tracker.js`): a GitHub issue titled "First-year opportunities: tick what you've done", which the watcher creates and keeps up to date.
  - It's a checklist of every open listing, rebuilt each run: new listings are added, closed ones removed, and your ticks kept.
  - It's in sections, each sorted soonest first: **Coming up** (closing in the next 2 weeks, or events this week), then **Spring weeks**, **Insight days & programmes**, **Work experience**, **Events**, and **Done**.
  - Tick anything you've applied to or aren't interested in, from the GitHub app or website (issue checklists are clickable there).
  - Ticks are also saved in `data/state.json`, so they survive the issue being closed; a new one is then created.
- **Email** (`src/email.js`): sent when there's something new, or when something you haven't ticked closes within 3 days. It's built with tables and inline styles so it renders properly in iCloud Mail, Gmail and phone apps.
  - It only lists what needs attention, so it stays short:
    1. **New** listings, in full. Firms not on The Trackr come first, in their own highlighted group; the rest are grouped by type (spring weeks, insight days & programmes, work experience, events).
    2. **Coming up**: earlier listings you haven't ticked off that close in the next 2 weeks, or events this week, as a compact list. A firm's series of campus events ("Meet PwC at University of Manchester", "…at Durham University") is merged into one row.
    3. **Everything else**: just counts by type ("85 spring weeks · 32 insight days & programmes · …") and a link to the checklist, which has the full list.
  - The subject and header show the number of new listings, how many are coming up, how many are at firms not on The Trackr, and how many close within 7 days.
  - Within each group, listings are sorted by closing date (or event date), soonest first. A red badge marks deadlines within 7 days and an amber badge marks events within 7 days.
  - Each listing shows a type tag (Spring week, Insight day, Insight programme, Work experience, Event) and details such as eligibility or location.
  - Each listing also has a **How to apply** panel (`src/application.js`):
    - what to submit: CV, cover letter (or "optional"), written answers;
    - the stages that follow, e.g. "Online test → Video interview → 2 interviews";
    - flags such as "Rolling – apply early", fast-track/conversion rates and acceptance rates, plus The Trackr's notes (e.g. which tests are used).

    For The Trackr's listings this comes from The Trackr's own data. For other sites it's inferred from the listing's description (Higherin's job pages, TargetJobs, eFinancialCareers, Greenhouse/Lever), ignoring negated wording ("no cover letter required") and descriptions of what the programme teaches. It's marked "From the listing text, so double-check". When nothing is found, the card says "Requirements not listed".
  - The first time a source is checked, its section lists everything it currently has ("first check").
  - A plain-text version is included for clients that don't show HTML.
- **`data/opportunities.md`**: the full current list from every source, regenerated each run. Browse it on GitHub.
- **`data/boards.json`**: the firms' job boards listings have linked to, and how reading each has gone (`src/boards.js`). Fix a firm's name here if a source got it wrong.
- **`data/state.json`**: ids of everything seen so far, keyed `<source>:<id>`, used for the diff, plus the ids you've ticked off and the tracker issue's number. Entries from before the multi-source change were bare Trackr ids and are migrated automatically.

If one source fails (for example a site changes its API), the others still run
and are saved. The failed source's previous state is kept, so nothing gets
re-emailed. The run then exits non-zero, so GitHub shows it as failed.

### Setup

1. **Sending**: through the shared providers (see
   [Email providers](#email-providers)): Brevo, then SES when
   `SES_ENABLED` is `true`, then the iCloud+ mailbox (over one connection
   for the whole run), never Resend, so Resend's allowance is kept for
   sign-in links. A new link from `send_link_to` goes through Resend first,
   like any sign-in link. Emails come from
   `Ahmad's Trackr <noreply@your-domain>` (the `TRACKER_DOMAIN` variable,
   required), and replies go to `info@your-domain` (`REPLY_TO` overrides),
   so that needs to be a real inbox.
   Repository secrets (Settings → Secrets and variables → Actions):
   - `BREVO_API_KEY`, and optionally `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: optional, the iCloud+ overflow
   - `RESEND_API_KEY`: for `send_link_to` links
   - `NOTIFY_EMAIL_TO`: where to send alerts
   - `FRIENDS_EMAILS`: optional, friends who should get the email too (see below)

   Surrounding whitespace in the secrets is ignored. To check one provider,
   run the watcher with **Send a test email** and pick it under **With a
   test email: send it through one provider only**.
2. **Network access** (only when running inside a Claude Code sandbox): the
   environment's network policy must allow `api.the-trackr.com`, `higherin.com`,
   `targetjobs.co.uk`, `job-search-api.efinancialcareers.com`,
   `boards-api.greenhouse.io`, `api.lever.co`, `api.ashbyhq.com`,
   `careers.smartrecruiters.com`, `jobs.smartrecruiters.com`, `*.myworkdayjobs.com`, `*.oraclecloud.com` and
   the firms' careers sites (for the link check) (plus `api.cloudflare.com`
   and your `workers.dev` address for the tracker website). GitHub Actions
   runners need no setup.

### Setting up the tracker website (free, about 5 minutes)

1. Make a free [Cloudflare](https://dash.cloudflare.com/sign-up) account. Open
   **Workers & Pages** once and pick your `workers.dev` subdomain (the site
   will be `https://first-year-tracker.<subdomain>.workers.dev`).
2. Create an API token: **My Profile → API Tokens → Create Token**, using the
   **Edit Cloudflare Workers** template, and add the permission
   **Account → D1 → Edit**. Copy the token, and your **Account ID** (shown on
   the Workers & Pages overview page).
3. Add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Run **Deploy tracker website** from the Actions tab (it also runs after
   every merge to main, once that merge's tests have passed). `site/deploy.sh` checks the setup first, creates
   the database, applies migrations, deploys the site, sets its admin token
   (derived from the API token, so there's no extra secret) and checks the
   live site.
5. Run the watcher with **"Send a test email"** ticked. Your email now has
   your personal link. Friends get theirs on the next scheduled run.

Locally, `npm run site:dev` runs the site at http://localhost:8787 with a
local database. Put `ADMIN_TOKEN=anything` in `site/.dev.vars`, then run the
watcher with `TRACKER_URL=http://localhost:8787 TRACKER_ADMIN_TOKEN=anything`.

### If the database goes wrong: restoring it

Everyone's progress and notes live in the website's Cloudflare database (D1).
Cloudflare keeps its history automatically ("Time Travel", always on, no
cost), and on the free plan it can be put back to any minute in the **last
7 days** (30 days on the paid Workers plan). Nothing is copied anywhere else,
so there's no second place holding people's email addresses. Past 7 days
there is nothing to restore from, so act as soon as you notice a problem.

A restore replaces the whole database with how it was at the time you pick:
everything anyone saved after that time is lost, and sign-ups after it will
need to sign up again. Only do it for real damage (a bad deploy that wiped
or corrupted data), not to undo one person's change.

On a computer with Node installed, in the `site/` folder of this repo, with
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set to the same values as
the repository secrets:

1. See where the database is now, and note the **bookmark** it prints. This
   is your way back if the restore turns out to be a mistake.

   ```bash
   npx wrangler@4.140.0 d1 time-travel info first-year-tracker
   ```

2. Restore to a time just before the problem. The time is in UTC (London
   time in winter; one hour behind London in summer).

   ```bash
   npx wrangler@4.140.0 d1 time-travel restore first-year-tracker --timestamp=2026-11-15T05:30:00Z
   ```

   It asks you to confirm, then prints the bookmark it replaced.

3. Open your tracker and check it looks right. To undo the restore, run the
   restore again with the bookmark from step 1:

   ```bash
   npx wrangler@4.140.0 d1 time-travel restore first-year-tracker --bookmark=<bookmark from step 1>
   ```

If the problem came from a change to the site, fix or revert that change
before restoring, or the next deploy will break it again.

### Adding friends

Put their addresses in a repository secret called `FRIENDS_EMAILS`
(Settings → Secrets and variables → Actions → New repository secret),
separated by commas or new lines, e.g. `Sam <sam@gmail.com>, alex@uni.ac.uk`.
The name, if given, is used to say hello on their tracker. To add or remove
someone later, update the secret. Someone removed loses access, but their
progress is kept in case they're added back.

**With the tracker website**, each friend gets their own link and their own
progress, exactly like you. Their emails come on the same days as yours,
and skip what they've marked. Their emails don't show your run's warnings
or the link to your private repo.

**Without the website**, friends get their own version of the email:
- the same new listings;
- "Coming up" isn't filtered by your ticks, because they haven't applied to what you have;
- no links to your checklist, since it's in your private repo;
- a footer saying a friend added them.

Each friend gets a separate email, so nobody sees anyone else's address, and
it comes from noreply@ your domain. They're sent on the same days as yours: when
something is new or closes within 3 days. Test emails never go to friends.
Without the website, if `FRIENDS_EMAILS` is set, a test also sends you a
"[Test: friends' version]" copy so you can see what they'd get.

### Running it

```bash
npm install
npm test            # unit tests, including the website's API (on node:sqlite)
npm run test:e2e    # the website in real browsers (Playwright; first run: npx playwright install chromium webkit)
npx playwright test --project android                    # just one browser: desktop, android or iphone
npx playwright test -c playwright.perf.config.js         # speed with a full-size list (1,500 listings, slowed phone)
SMOKE_URL=https://ahmadstrackr.me npx playwright test -c playwright.smoke.config.js   # read-only checks of the live site
npm run check:dry   # fetch everything and print what would be emailed; doesn't email or touch data/
npm run preview     # like check:dry, but treats everything as new; open email-preview.html to see the full email
npm run check       # the real thing
npm run site:dev    # the tracker website, locally
```

The browser tests (`e2e/`) start their own copy of the site with sample
listings and a throwaway database (`e2e/server.sh`), then check every page,
accessibility (WCAG 2.2 AA, light and dark), keyboard use, saving
progress, sharing, and opening with no signal. They run in three browsers:
Chrome on a laptop (`desktop`), Chrome on an Android phone at 360 px
(`android`) and Safari's engine on an iPhone (`iphone`, WebKit). Every page
fails its test on an uncaught error or anything the Content-Security-Policy
blocks.

Three more checks, each with its own config:

- **Speed** (`playwright.perf.config.js`): 2,200 listings
  (`e2e/seed-large.js`) in their own database, on an emulated Pixel 7 with
  its CPU slowed 4 times. The first listing and a search must stay within
  the budgets in `e2e/perf.spec.js`; the full list must not scroll sideways
  or have accessibility violations.
- **App size** (`test/bundle-size.test.js`, in `npm test` once the app is
  built): the app's JavaScript, gzipped, may grow by a tenth over its size
  in November 2026.
- **Live site** (`playwright.smoke.config.js`, `.github/workflows/smoke.yml`):
  read-only checks of the real site after every deploy and at 09:23 UTC
  each day. The main pages load with their security headers and one
  heading, `/opportunities` has at least 200 listings, and nothing errors.
  They never send a form or use the admin API, and block the analytics
  script so they aren't counted as visitors.

`QA-REPORT.md` has what these found when they were added, and the
measurements the budgets come from.

The Trackr season (e.g. `2027`) rolls over automatically each August. To
override it, set `TRACKR_SEASON`.

### Scheduling

`.github/workflows/spring-week-check.yml` runs the check each morning
(started by the website's scheduler at 05:45 UK time, see "Emails at 6am
sharp", and on demand from the Actions tab). It commits `data/` back to the
repo whenever anything changed.

`.github/workflows/refresh-listings.yml` reads every source again at 10:15,
13:15 and 16:15 UTC on weekdays and updates the website, so what opens in the
morning is on the site the same day and what closes comes off. It has no
email keys, so it can't email anyone, and it doesn't touch `data/`, so the
next morning's emails still announce whatever it found. It does tell the
website what has opened since the morning (`/api/admin/listings/opened`), for
the 6pm email to people who follow it. The website's
scheduler starts it too: GitHub's own schedule has been running 6 to 16 hours
late. `/api/admin/cron-runs` says when each one started.

If the morning run fails, it opens an issue titled "The morning watcher is
failing" (or comments on it if it's already open), and closes it once a run
works again. The daytime refresh does the same with "The daytime refresh is
failing", and the live-site checks with "The live site is failing its checks". Watch the repository's issues (or turn on GitHub's issue
notifications) to hear about them.

To see the email now, run the workflow from the Actions tab with **"Send a
test email"** ticked. It sends what a run would send (new listings plus
what's coming up), even if a normal run wouldn't email today, with
"[Test]" in the subject, and doesn't change the saved state. (Locally:
`npm run check -- --test-email`.)

The workflow needs `issues: write` permission for the tracker issue and those alerts. It has
that through its built-in `GITHUB_TOKEN`, so there's nothing to set up.
