#!/usr/bin/env bash
# Deploys the tracker website to Cloudflare (free plan): checks the setup,
# finds or creates the D1 database, applies migrations, deploys the Worker,
# sets its admin token, then checks the live site. Run from site/ by
# .github/workflows/deploy-site.yml; safe to re-run.
#
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. CF_API and WRANGLER
# can be overridden (the tests point them at a fake API and a stub).
set -euo pipefail

CF_API="${CF_API:-https://api.cloudflare.com/client/v4}"
RESEND_API="${RESEND_API:-https://api.resend.com}"
WRANGLER="${WRANGLER:-npx --yes wrangler@4.140.0}"
DB_NAME="first-year-tracker"
WORKER_NAME="first-year-tracker"
SMOKE_TRIES="${SMOKE_TRIES:-24}"
SMOKE_WAIT="${SMOKE_WAIT:-5}"

# Secrets pasted with a trailing newline break the API calls.
TOKEN="$(printf '%s' "${CLOUDFLARE_API_TOKEN:-}" | tr -d '[:space:]')"
ACCOUNT="$(printf '%s' "${CLOUDFLARE_ACCOUNT_ID:-}" | tr -d '[:space:]')"
export CLOUDFLARE_API_TOKEN="$TOKEN" CLOUDFLARE_ACCOUNT_ID="$ACCOUNT"

fail() {
  echo "::error::$1"
  exit 1
}

# cf METHOD PATH [JSON]: prints the response body; never fails on HTTP errors.
cf() {
  curl -sS -X "$1" "$CF_API$2" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" ${3:+--data "$3"} ||
    echo '{"success":false,"errors":[{"message":"network error"}]}'
}

ok() { jq -e '.success == true' >/dev/null 2>&1 <<<"$1"; }
errors() { jq -r '[.errors[]?.message] | join("; ")' <<<"$1" 2>/dev/null || echo "unexpected response"; }

[ -n "$TOKEN" ] || fail "CLOUDFLARE_API_TOKEN is empty."
[ -n "$ACCOUNT" ] || fail "CLOUDFLARE_ACCOUNT_ID is empty."

echo "Checking the API token..."
res="$(cf GET /user/tokens/verify)"
if ! ok "$res"; then
  # Account-owned tokens are verified per account.
  res="$(cf GET "/accounts/$ACCOUNT/tokens/verify")"
  ok "$res" || fail "The API token isn't valid ($(errors "$res")). Create a new one from the \"Edit Cloudflare Workers\" template and update the CLOUDFLARE_API_TOKEN secret."
fi

echo "Checking the account and its workers.dev subdomain..."
res="$(cf GET "/accounts/$ACCOUNT/workers/subdomain")"
if ! ok "$res"; then
  fail "Couldn't read the account's workers.dev subdomain ($(errors "$res")). Check CLOUDFLARE_ACCOUNT_ID is the Account ID from the Workers & Pages page, and that the token is for that account."
fi
SUBDOMAIN="$(jq -r '.result.subdomain // empty' <<<"$res")"
[ -n "$SUBDOMAIN" ] || fail "No workers.dev subdomain yet. In the Cloudflare dashboard, open Workers & Pages once and pick a subdomain, then run this again."
SITE="${SITE_URL:-https://$WORKER_NAME.$SUBDOMAIN.workers.dev}"

# Your own domain (the TRACKER_DOMAIN GitHub variable, e.g. ahmadstrackr.me):
# it must already be an active domain on this Cloudflare account. The
# workers.dev address keeps working alongside it.
DOMAIN="$(printf '%s' "${TRACKER_DOMAIN:-}" | tr -d '[:space:]' | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##')"
if [ -n "$DOMAIN" ]; then
  echo "Checking $DOMAIN on Cloudflare..."
  res="$(cf GET "/zones?name=$DOMAIN&account.id=$ACCOUNT")"
  ok "$res" || fail "Couldn't look up $DOMAIN ($(errors "$res")). Edit the API token and add Zone → Zone → Read and Zone → DNS → Edit."
  STATUS="$(jq -r '.result[0].status // empty' <<<"$res")"
  [ -n "$STATUS" ] || fail "$DOMAIN isn't on this Cloudflare account yet. In Cloudflare: Add a domain → $DOMAIN → Free plan, then follow the nameserver steps."
  if [ "$STATUS" != "active" ]; then
    NS="$(jq -r '.result[0].name_servers // [] | join(" and ")' <<<"$res")"
    fail "$DOMAIN is added to Cloudflare but not active yet (status: $STATUS). At Namecheap, set the domain's nameservers (Custom DNS) to ${NS:-the two nameservers shown on its Cloudflare Overview page}. It can take up to 24 hours; run this again once Cloudflare says Active."
  fi
  # Top level of wrangler.toml, before the [assets] table, so it isn't read
  # as part of a table. For a whole domain, www.<domain> works too, since
  # phones and browsers often add it.
  ROUTES="{ pattern = \"$DOMAIN\", custom_domain = true }"
  ZONE_NAME="$(jq -r '.result[0].name // empty' <<<"$res")"
  ZONE_ID="$(jq -r '.result[0].id // empty' <<<"$res")"
  if [ "$DOMAIN" = "$ZONE_NAME" ]; then
    ROUTES="$ROUTES, { pattern = \"www.$DOMAIN\", custom_domain = true }"
  fi
  sed -i.bak "s#^workers_dev = true\$#workers_dev = true\nroutes = [ $ROUTES ]#" wrangler.toml && rm -f wrangler.toml.bak
  grep -q "pattern = \"$DOMAIN\"" wrangler.toml || fail "Couldn't add $DOMAIN to wrangler.toml."
  SITE="${SITE_URL:-https://$DOMAIN}"
fi

# Settings for the site, written to wrangler.toml as [vars] and [triggers].
VARS=""
# Sign-up emails come from noreply@<domain>.
[ -n "$DOMAIN" ] && VARS="${VARS}MAIL_DOMAIN = \"$DOMAIN\"\n"
# Amazon SES, the last email fallback: off unless the SES_ENABLED GitHub variable is "true".
SES_ON="$(printf '%s' "${SES_ENABLED:-}" | tr -d '[:space:]' | tr 'A-Z' 'a-z')"
[ "$SES_ON" = true ] || SES_ON=false
VARS="${VARS}SES_ENABLED = \"$SES_ON\"\n"
# Sign-in emails a day before "try again tomorrow", from the LOGIN_DAILY_LIMIT GitHub variable.
LIMIT="$(printf '%s' "${LOGIN_DAILY_LIMIT:-}" | tr -d '[:space:]')"
if [ -n "$LIMIT" ]; then
  [[ "$LIMIT" =~ ^[0-9]+$ ]] || fail "LOGIN_DAILY_LIMIT should be a whole number, not \"$LIMIT\"."
  VARS="${VARS}LOGIN_DAILY_LIMIT = \"$LIMIT\"\n"
fi
# 6am emails: with a DISPATCH_TOKEN (a GitHub token that can start
# workflows), Cloudflare's scheduler starts the daily run at 05:45 London
# time (two crons, 04:45 and 05:45 UTC; the Worker picks the right one),
# and checks at 06:15 that the emails went out, starting the run again if
# not (05:15 and 06:15 UTC). At 07:15 (06:15 and 07:15 UTC) it emails the
# owner if there are still none. At 18:00 (17:00 and 18:00 UTC) it sends the
# evening reminders for tomorrow's tests and interviews. At 10:15, 13:15 and
# 16:15 UTC on weekdays it has the listings read again. At quarter past every
# hour from 05:15 to 23:15 UTC it checks the site can read its database, and
# tells the owner if it can't (checkSite). Cloudflare's free
# plan allows 5 cron triggers per account, so the times share three
# triggers, one per job's hours; the Worker works out from London time what
# each firing is for (onSchedule). Written once here: the same list goes in
# wrangler.toml and is checked against Cloudflare after the deploy.
SCHEDULES='["45 4,5 * * *", "15 5-23 * * *", "0 17,18 * * *"]'
DISPATCH="$(printf '%s' "${DISPATCH_TOKEN:-}" | tr -d '[:space:]')"
REPO="${GITHUB_REPOSITORY:-}"
if [ -n "$DISPATCH" ] && [ -n "$REPO" ]; then
  VARS="${VARS}GITHUB_REPO = \"$REPO\"\n"
  printf '\n[triggers]\ncrons = %s\n' "$SCHEDULES" >> wrangler.toml
fi
# "Find programmes for you" (site/src/suggest.js): another Workers AI model
# than the Worker's default, from the AI_MODEL GitHub variable.
MODEL="$(printf '%s' "${AI_MODEL:-}" | tr -d '[:space:]')"
if [ -n "$MODEL" ]; then
  [[ "$MODEL" =~ ^@cf/[A-Za-z0-9._/-]+$ ]] || fail "AI_MODEL should be a Workers AI model such as @cf/meta/llama-3.3-70b-instruct-fp8-fast, not \"$MODEL\"."
  VARS="${VARS}AI_MODEL = \"$MODEL\"\n"
fi
[ -n "$VARS" ] && printf '\n[vars]\n%b' "$VARS" >> wrangler.toml
# Cloudflare's Workers AI, for "Find programmes for you": free up to 10,000
# neurons a day, which the Worker keeps within. No key or account needed.
printf '\n[ai]\nbinding = "AI"\n' >> wrangler.toml

echo "Finding the database..."
res="$(cf GET "/accounts/$ACCOUNT/d1/database?name=$DB_NAME")"
ok "$res" || fail "Couldn't list D1 databases ($(errors "$res")). Edit the API token and add the permission Account → D1 → Edit."
DB_ID="$(jq -r --arg n "$DB_NAME" '[.result[]? | select(.name == $n)][0].uuid // empty' <<<"$res")"
if [ -z "$DB_ID" ]; then
  echo "Creating the database..."
  res="$(cf POST "/accounts/$ACCOUNT/d1/database" "{\"name\":\"$DB_NAME\"}")"
  ok "$res" || fail "Couldn't create the D1 database ($(errors "$res")). Does the API token have Account → D1 → Edit?"
  DB_ID="$(jq -r '.result.uuid // empty' <<<"$res")"
fi
[ -n "$DB_ID" ] || fail "Couldn't find the database's id."
echo "Database: $DB_ID"
sed -i.bak "s/^database_id = .*/database_id = \"$DB_ID\"/" wrangler.toml && rm -f wrangler.toml.bak

echo "Applying database migrations..."
$WRANGLER d1 migrations apply "$DB_NAME" --remote

echo "Deploying..."
if ! $WRANGLER deploy 2>&1 | tee deploy.log; then
  # Over Cloudflare's cron limit: that's not the AI, so deploying without it
  # wouldn't help (it would only lose "Find programmes for you").
  if grep -q "cron triggers" deploy.log; then
    rm -f deploy.log
    echo "::error::Cloudflare refused the scheduler times: its free plan allows 5 cron triggers per account. Fit them into fewer cron lines in site/deploy.sh (one line can list several hours), then run this again."
    exit 1
  fi
  rm -f deploy.log
  # The site matters more than its AI: deploy without it, and say how to fix it.
  echo "::warning::Deploying with Workers AI failed, so deploying without it. \"Find programmes for you\" will match on words only. If the error above is about permissions, edit the Cloudflare API token, add Account → Workers AI → Read, and run this again."
  sed -i.bak '/^\[ai\]$/,/^binding = "AI"$/d' wrangler.toml && rm -f wrangler.toml.bak
  $WRANGLER deploy
fi
rm -f deploy.log

# The daily watcher run works out the same token from the API token
# (src/site.js, adminTokenFor), so there's no extra secret to manage.
echo "Setting the admin token..."
ADMIN_TOKEN="$(printf 'trackr-admin:%s' "$TOKEN" | sha256sum | cut -d' ' -f1)"
printf '%s' "$ADMIN_TOKEN" | $WRANGLER secret put ADMIN_TOKEN

# "Email me my link" on the website sends through Resend, from
# noreply@<your domain>. Needs the RESEND_API_KEY secret and TRACKER_DOMAIN.
RESEND_KEY="$(printf '%s' "${RESEND_API_KEY:-}" | tr -d '[:space:]')"
if [ -n "$RESEND_KEY" ] && [ -n "$DOMAIN" ]; then
  echo "Setting the Resend key for sign-up emails..."
  printf '%s' "$RESEND_KEY" | $WRANGLER secret put RESEND_API_KEY
  # A DMARC record: with Resend's SPF and DKIM records it tells mail
  # providers (iCloud and Gmail especially) the emails really are from this
  # domain, so they reach the inbox. Only added if there isn't one already.
  res="$(cf GET "/zones/$ZONE_ID/dns_records?type=TXT&name=_dmarc.$DOMAIN")"
  if ! ok "$res"; then
    echo "::warning::Couldn't check the DMARC record ($(errors "$res")). Sign-in emails may land in spam; add a TXT record _dmarc.$DOMAIN = v=DMARC1; p=none;"
  elif [ "$(jq '.result | length' <<<"$res")" = 0 ]; then
    res="$(cf POST "/zones/$ZONE_ID/dns_records" "{\"type\":\"TXT\",\"name\":\"_dmarc.$DOMAIN\",\"content\":\"v=DMARC1; p=none;\",\"ttl\":1,\"comment\":\"Email authentication for Resend (site/deploy.sh)\"}")"
    if ok "$res"; then echo "Added a DMARC record for $DOMAIN."; else echo "::warning::Couldn't add the DMARC record ($(errors "$res")). Add a TXT record _dmarc.$DOMAIN = v=DMARC1; p=none;"; fi
  else
    echo "DMARC record: $(jq -r '.result[0].content' <<<"$res")"
  fi
  # What Resend says about the sending domain. If it isn't verified (its
  # DNS records are missing or changed), Resend can accept emails that then
  # never arrive, so this says so loudly.
  rs="$(curl -sS -m 20 "$RESEND_API/domains" -H "Authorization: Bearer $RESEND_KEY" 2>/dev/null || true)"
  rstatus="$(jq -r --arg d "$DOMAIN" '[.data[]? | select(.name == $d) | .status][0] // empty' <<<"$rs" 2>/dev/null || true)"
  if [ "$rstatus" = "verified" ]; then
    echo "Resend: $DOMAIN is verified."
  elif [ -n "$rstatus" ]; then
    echo "::warning::Resend says $DOMAIN is \"$rstatus\", so emails sent through Resend may never arrive. At resend.com/domains, check its DNS records (DKIM, and SPF and MX on send.$DOMAIN) are in Cloudflare and press Verify."
  elif jq -e '.data' >/dev/null 2>&1 <<<"$rs"; then
    echo "::warning::$DOMAIN isn't one of your Resend domains, so Resend can't send from noreply@$DOMAIN. Add it at resend.com/domains."
  else
    echo "::notice::Couldn't check $DOMAIN with Resend ($(jq -r '.message // .name // "no answer"' <<<"$rs" 2>/dev/null || echo "no answer")). A key that can only send can't read domains; that's fine."
  fi
elif [ -n "$RESEND_KEY" ]; then
  echo "::warning::RESEND_API_KEY is set but TRACKER_DOMAIN isn't, so sign-up emails stay off (they're sent from noreply@your-domain)."
else
  echo "No RESEND_API_KEY secret: sign-in links go through Brevo (or SES) if set up."
fi

# The backup email providers (site/src/mail.js): Brevo, first for the
# morning emails and next after Resend for sign-in links, then Amazon SES.
trim() { sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' <<<"$1"; }
BREVO_KEY="$(trim "${BREVO_API_KEY:-}")"
if [ -n "$BREVO_KEY" ]; then
  echo "Setting the Brevo key..."
  printf '%s' "$BREVO_KEY" | $WRANGLER secret put BREVO_API_KEY
fi
AWS_ID="$(trim "${AWS_ACCESS_KEY_ID:-}")"
AWS_SECRET="$(trim "${AWS_SECRET_ACCESS_KEY:-}")"
AWS_REG="$(trim "${AWS_REGION:-}")"
if [ -n "$AWS_ID" ] && [ -n "$AWS_SECRET" ] && [ -n "$AWS_REG" ]; then
  echo "Setting the Amazon SES keys..."
  printf '%s' "$AWS_ID" | $WRANGLER secret put AWS_ACCESS_KEY_ID
  printf '%s' "$AWS_SECRET" | $WRANGLER secret put AWS_SECRET_ACCESS_KEY
  printf '%s' "$AWS_REG" | $WRANGLER secret put AWS_REGION
elif [ -n "$AWS_ID$AWS_SECRET$AWS_REG" ]; then
  echo "::warning::SES needs all three of AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and AWS_REGION; it stays off."
fi
# The iCloud+ mailbox over SMTP: the last fallback for every email.
SMTP_H="$(trim "${SMTP_HOST:-}")"
SMTP_U="$(trim "${SMTP_USER:-}")"
SMTP_P="$(trim "${SMTP_PASS:-}")"
if [ -n "$SMTP_H" ] && [ -n "$SMTP_U" ] && [ -n "$SMTP_P" ]; then
  echo "Setting the SMTP mailbox..."
  printf '%s' "$SMTP_H" | $WRANGLER secret put SMTP_HOST
  printf '%s' "$SMTP_U" | $WRANGLER secret put SMTP_USER
  printf '%s' "$SMTP_P" | $WRANGLER secret put SMTP_PASS
  SMTP_PT="$(trim "${SMTP_PORT:-}")"
  if [ -n "$SMTP_PT" ]; then printf '%s' "$SMTP_PT" | $WRANGLER secret put SMTP_PORT; fi
fi
# Where to say the site is down: the owner's address is in the database, which
# is what's down. The first of NOTIFY_EMAIL_TO, as the morning run's own.
OWNER="$(trim "${NOTIFY_EMAIL_TO:-}")"
OWNER="$(trim "${OWNER%%[,;]*}")"
if [ -n "$OWNER" ]; then
  echo "Setting where to say the site is down..."
  printf '%s' "$OWNER" | $WRANGLER secret put OWNER_EMAIL
fi
ORDER=""
[ -n "$RESEND_KEY" ] && ORDER="Resend"
[ -n "$BREVO_KEY" ] && ORDER="${ORDER:+$ORDER, then }Brevo"
[ "$SES_ON" = true ] && [ -n "$AWS_ID" ] && ORDER="${ORDER:+$ORDER, then }SES"
[ -n "$SMTP_P" ] && ORDER="${ORDER:+$ORDER, then }SMTP"
echo "Sign-in emails: ${ORDER:-no provider set up}. Morning emails: the same without Resend."

if [ -n "$DISPATCH" ] && [ -n "$REPO" ]; then
  echo "Setting the GitHub token for 6am emails..."
  printf '%s' "$DISPATCH" | $WRANGLER secret put DISPATCH_TOKEN
  # Check Cloudflare actually holds every schedule: a missing one means a
  # daily job never starts, and nothing else would say so.
  res="$(cf GET "/accounts/$ACCOUNT/workers/scripts/$WORKER_NAME/schedules")"
  if ok "$res"; then
    CRONS="$(jq -r '[.result.schedules[]?.cron] | join(", ")' <<<"$res")"
    while IFS= read -r c; do
      jq -e --arg c "$c" '[.result.schedules[]?.cron] | index($c) != null' >/dev/null <<<"$res" ||
        fail "Cloudflare's scheduler doesn't have the \"$c\" schedule (it has: ${CRONS:-none}), so some daily jobs (the 6am emails, the 06:15 check, the 07:15 alarm or the 6pm reminders) wouldn't start. Re-run this workflow; if it happens again, check Workers & Pages → $WORKER_NAME → Settings → Trigger events."
    done < <(jq -r '.[]' <<<"$SCHEDULES")
    echo "Scheduler: $CRONS"
  else
    echo "::warning::Couldn't read the Worker's schedules to check them ($(errors "$res"))."
  fi
  echo "Daily emails will start at 05:45 UK time from Cloudflare's scheduler (checked again at 06:15)."
else
  echo "6am scheduler is off (no DISPATCH_TOKEN secret): GitHub's own schedule runs the daily emails, sometimes late."
fi

# A new workers.dev address can take a minute or two to start answering.
echo "Checking the live site at $SITE ..."
page="" admin=""
for _ in $(seq 1 "$SMOKE_TRIES"); do
  page="$(curl -s -o /dev/null -w '%{http_code}' "$SITE/" || true)"
  admin="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $ADMIN_TOKEN" "$SITE/api/admin/people" || true)"
  [ "$page" = 200 ] && [ "$admin" = 200 ] && break
  sleep "$SMOKE_WAIT"
done
if [ "$page" = 200 ] && [ "$admin" = 200 ]; then
  echo "Live: $SITE"
  echo "::notice::Tracker website is live at $SITE. Run the watcher with \"Send a test email\" to get your personal link."
elif [ "$page" = 200 ]; then
  fail "The site is up but rejected the admin token (HTTP $admin). Re-run this workflow; if it keeps happening, the CLOUDFLARE_API_TOKEN secret may have changed since the last deploy."
else
  echo "::warning::Deployed, but $SITE isn't answering yet (HTTP ${page:-none}). New workers.dev addresses can take a few minutes; try opening it shortly."
fi
