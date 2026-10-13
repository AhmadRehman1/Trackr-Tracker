## First-year opportunity watcher

Started as a watcher for [The Trackr's UK Finance Spring Weeks page](https://app.the-trackr.com/uk-finance/spring-weeks).
It now also checks other sites for spring weeks, insight days and events open
to first years, so smaller firms that The Trackr doesn't cover still turn up.
It emails a digest whenever something new appears.

### Sources

| Source | What's checked |
|---|---|
| **The Trackr** (`src/sources/trackr.js`) | UK Finance spring weeks, plus first-year-relevant events (eligibility like "Class of 2028" or "Final Year" is filtered out). Also internship listings with spring/insight titles, because Trackr files some smaller firms' spring weeks there (e.g. Maven Securities, CD&R, Rede Partners, Dare). |
| **Firms' own careers pages** (`src/sources/firm-boards.js`) | Greenhouse/Lever boards of ~30 trading firms, hedge funds and boutiques (GSA, Five Rings, Mako, XTX, Squarepoint, Lincoln International...). These often list programmes before the aggregators do. Add a firm by putting its board slug in `BOARDS`. |
| **Higherin** (ex-RateMyPlacement) (`src/sources/higherin.js`) | "Insights" listings in banking, financial services, accountancy and business, where the employer marks them as for 1st years or the title says spring/insight. |
| **TargetJobs** (`src/sources/targetjobs.js`) | Insight programmes, work experience and upcoming employer events in finance-related sectors. |
| **eFinancialCareers** (`src/sources/efinancialcareers.js`) | Keyword searches ("spring week", "insight day", "first year"...), re-filtered by title, UK only, law firms excluded. |

All sources call each site's own JSON API (the same one its frontend uses), not
rendered pages. Shared filtering lives in `src/filters.js`:
- First-year relevance from titles: spring week, insight day/programme, discovery, open day, work experience, "first year".
- Exclusions: penultimate/final year, graduate, senior roles, law, women-only programmes, and listings dated to a month that's already over.
- Graduation-year eligibility, worked out from today's date.

Each listing from the other sources is checked against every firm on The
Trackr (all programme types). Firms The Trackr doesn't list at all are marked
**★ not on The Trackr**: these are the smaller firms to look at. When the same
programme appears on several sites, it's only reported once, under the first
source in the order above.

### Output

- **Tracker issue** (`src/tracker.js`): a GitHub issue titled "First-year opportunities: tick what you've done", which the watcher creates and keeps up to date.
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
- **`data/state.json`**: ids of everything seen so far, keyed `<source>:<id>`, used for the diff, plus the ids you've ticked off and the tracker issue's number. Entries from before the multi-source change were bare Trackr ids and are migrated automatically.

If one source fails (for example a site changes its API), the others still run
and are saved. The failed source's previous state is kept, so nothing gets
re-emailed. The run then exits non-zero, so GitHub shows it as failed.

### Setup

1. **SMTP credentials** as repository secrets (Settings → Secrets and variables → Actions):
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
   - `NOTIFY_EMAIL_TO`: where to send alerts
   - `NOTIFY_EMAIL_FROM`: optional, defaults to `SMTP_USER`
   - `FRIENDS_EMAILS`: optional, friends who should get the email too (see below)

   For an iCloud Mail account this is `smtp.mail.me.com:587`, with an
   [app-specific password](https://support.apple.com/en-us/102654) as `SMTP_PASS`.
   Any other SMTP provider works too. Surrounding whitespace in the secrets is
   ignored. A trailing newline in `SMTP_HOST` used to make every run fail with
   `getaddrinfo ENOTFOUND`.
2. **Network access** (only when running inside a Claude Code sandbox): the
   environment's network policy must allow `api.the-trackr.com`, `higherin.com`,
   `targetjobs.co.uk`, `job-search-api.efinancialcareers.com`,
   `boards-api.greenhouse.io` and `api.lever.co`. GitHub Actions runners need
   no setup.

### Adding friends

Put their addresses in a repository secret called `FRIENDS_EMAILS`
(Settings → Secrets and variables → Actions → New repository secret),
separated by commas or new lines, e.g. `sam@gmail.com, alex@uni.ac.uk`. To
add or remove someone later, update the secret.

Friends get their own version of the email:
- the same new listings;
- "Coming up" isn't filtered by your ticks, because they haven't applied to what you have;
- no links to your checklist, since it's in your private repo;
- a footer saying a friend added them.

Each friend gets a separate email, so nobody sees anyone else's address, and
it comes from your SMTP account. They're sent on the same days as yours: when
something is new or closes within 3 days. Test emails never go to friends.
If `FRIENDS_EMAILS` is set, a test also sends you a "[Test: friends' version]"
copy so you can see what they'd get.

### Running it

```bash
npm install
npm test            # filter heuristics
npm run check:dry   # fetch everything and print what would be emailed; doesn't email or touch data/
npm run preview     # like check:dry, but treats everything as new; open email-preview.html to see the full email
npm run check       # the real thing
```

The Trackr season (e.g. `2027`) rolls over automatically each August. To
override it, set `TRACKR_SEASON`.

### Scheduling

`.github/workflows/spring-week-check.yml` runs the check daily at 06:00 UTC
(and on demand from the Actions tab). It commits `data/` back to the repo
whenever anything changed.

To see the email now, run the workflow from the Actions tab with **"Send a
test email"** ticked. It sends what a run would send (new listings plus
what's coming up), even if a normal run wouldn't email today, with
"[Test]" in the subject, and doesn't change the saved state. (Locally:
`npm run check -- --test-email`.)

The workflow needs `issues: write` permission for the tracker issue. It has
that through its built-in `GITHUB_TOKEN`, so there's nothing to set up.
