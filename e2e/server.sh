#!/usr/bin/env bash
# Starts the website for the browser tests (see playwright.config.js): builds
# the app, then runs the Worker locally against a fresh, throwaway
# database in site/.wrangler/e2e, so every run starts from the same state.
set -euo pipefail
cd "$(dirname "$0")/../site"
WRANGLER="npx --yes wrangler@4.140.0"

(cd app && { [ -d node_modules ] || npm ci; } && npm run build)
rm -rf .wrangler/e2e
$WRANGLER d1 migrations apply first-year-tracker --local --persist-to .wrangler/e2e
# Sign-in emails go to the stand-in for Resend (e2e/fake-mail.js), where the tests read them.
exec $WRANGLER dev --local --ip 127.0.0.1 --port "${E2E_PORT:-8788}" --persist-to .wrangler/e2e --var ADMIN_TOKEN:e2e-admin \
  --var RESEND_API_KEY:e2e --var MAIL_DOMAIN:ahmadstrackr.me --var "RESEND_API_URL:http://127.0.0.1:${E2E_MAIL_PORT:-8790}"
