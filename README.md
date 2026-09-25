# mobile-sandbox-1

Scratch repo for Claude Code mobile cloud sessions.

## Spring Week watcher

Watches [The Trackr's UK Finance Spring Weeks page](https://app.the-trackr.com/uk-finance/spring-weeks)
and emails a summary whenever new programmes appear.

### How it works

- `src/scrape.js` calls The Trackr's own JSON API directly
  (`api.the-trackr.com/programmes?region=UK&industry=Finance&season=2027&type=spring-weeks`
  — the same endpoint its Angular frontend calls), rather than rendering the
  page in a browser. Each programme has a stable `id`.
- `src/state.js` persists the last-seen set of `{id, label}` entries to
  `data/state.json`, which is committed to this repo so state survives across
  runs.
- `src/notify.js` sends an email via SMTP (nodemailer) when the diff finds
  new ids.
- `src/index.js` ties it together: fetch → diff against `data/state.json` by
  id → email if there's anything new → save the new state.

### One-time setup required

1. **Network access**: this sandbox's outbound network policy must allow
   both `app.the-trackr.com` and `api.the-trackr.com` (the API host is
   separate from the page's host — add both). Set this in the environment's
   settings (environment menu in the session title bar → Edit → Network
   access).
2. **SMTP credentials**: set these as environment variables/secrets on the
   environment (Edit → environment variables), not pasted into chat:
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
   - `NOTIFY_EMAIL_TO` — where to send alerts (e.g. ahmadrehman2@icloud.com)
   - `NOTIFY_EMAIL_FROM` — optional, defaults to `SMTP_USER`

   For an iCloud Mail account this is `smtp.mail.me.com:587` with an
   [app-specific password](https://support.apple.com/en-us/102654) as `SMTP_PASS`.
   Any other SMTP provider (Gmail app password, SendGrid, Resend SMTP, etc.) works too.

Both the scraper and the mailer route through this sandbox's outbound proxy
automatically when `HTTPS_PROXY`/`https_proxy` is set (see
`/root/.ccr/README.md` for how that proxy works) — no extra config needed
for that part.

### Running it

```bash
npm install
npm run check
```

First run only establishes a baseline (`data/state.json`, currently 116
programmes) and does not send an email, since there's nothing to compare
against yet. Every run after that emails only the entries that weren't in
the previous state, identified by The Trackr's own programme id (robust to
programmes being edited/reordered).

Verified end-to-end against the live API on 2026-09-25: baseline fetch works,
and the diff/email-trigger path was verified by temporarily removing entries
from `data/state.json` and confirming they were correctly detected as "new"
on the next run (email itself couldn't be sent in that test since SMTP
credentials weren't configured yet).

### Scheduling

This runs on demand, not on its own schedule. Set up a recurring Claude Code
Routine to fire `npm run check` in this repo periodically (e.g. every few
hours) and to `git commit` + push `data/state.json` whenever it changes.
