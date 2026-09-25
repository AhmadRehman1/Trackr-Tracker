# mobile-sandbox-1

Scratch repo for Claude Code mobile cloud sessions.

## Spring Week watcher

Watches [The Trackr's UK Finance Spring Weeks page](https://app.the-trackr.com/uk-finance/spring-weeks)
and emails a summary whenever new entries appear.

### How it works

- `src/scrape.js` opens the page in headless Chromium (Playwright) and pulls text
  out of whatever looks like the listing's rows/cards.
- `src/state.js` persists the last-seen set of entries to `data/state.json`, which
  is committed to this repo so state survives across runs.
- `src/notify.js` sends an email via SMTP (nodemailer) when new entries are found.
- `src/index.js` ties it together: scrape → diff against `data/state.json` →
  email if there's anything new → save the new state.

### One-time setup required

1. **Network access**: this sandbox's outbound network policy must allow
   `app.the-trackr.com`. Add it in the environment's settings (environment menu
   in the session title bar → Edit → Network access).
2. **SMTP credentials**: set these as environment variables/secrets on the
   environment (Edit → environment variables), not pasted into chat:
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
   - `NOTIFY_EMAIL_TO` — where to send alerts (e.g. ahmadrehman2@icloud.com)
   - `NOTIFY_EMAIL_FROM` — optional, defaults to `SMTP_USER`

   For an iCloud Mail account this is `smtp.mail.me.com:587` with an
   [app-specific password](https://support.apple.com/en-us/102654) as `SMTP_PASS`.
   Any other SMTP provider (Gmail app password, SendGrid, Resend SMTP, etc.) works too.

### Running it

```bash
npm install
npm run check
```

First run only establishes a baseline (`data/state.json`) and does not send an
email, since there's nothing to compare against yet. Every run after that
emails only the entries that weren't in the previous state.

### Adjusting the selectors

`src/scrape.js`'s row/card selectors were written without being able to reach
the site from this sandbox (network egress was blocked while building this).
Run `npm run check` once network access is enabled, and if it logs "Scrape
returned zero entries", inspect the live page's DOM and tighten the selector
list in `scrapeSpringWeeks()` accordingly.

### Scheduling

This runs on demand, not on its own schedule. Set up a recurring Claude Code
Routine to fire `npm run check` in this repo periodically (e.g. every few
hours) and to `git commit` + push `data/state.json` whenever it changes.
