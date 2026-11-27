#!/usr/bin/env bash
# Starts the website for the browser tests (see playwright.config.js): builds
# the app, then runs the Worker locally against a fresh, throwaway
# database (site/.wrangler/e2e, or E2E_PERSIST), so every run starts from
# the same state.
set -euo pipefail
cd "$(dirname "$0")/../site"
WRANGLER="npx --yes wrangler@4.140.0"

(cd app && { [ -d node_modules ] || npm ci; } && npm run build)
PERSIST="${E2E_PERSIST:-.wrangler/e2e}"
rm -rf "$PERSIST"
$WRANGLER d1 migrations apply first-year-tracker --local --persist-to "$PERSIST"
# Sign-in emails go to the stand-in for Resend (e2e/fake-mail.js), where the
# tests read them; "Find programmes for you" asks the stand-in for OpenAI
# (e2e/fake-openai.js).
exec $WRANGLER dev --local --ip 127.0.0.1 --port "${E2E_PORT:-8788}" --persist-to "$PERSIST" --var ADMIN_TOKEN:e2e-admin \
  --var RESEND_API_KEY:e2e --var MAIL_DOMAIN:ahmadstrackr.me --var "RESEND_API_URL:http://127.0.0.1:${E2E_MAIL_PORT:-8790}" \
  --var OPENAI_API_KEY:e2e --var "OPENAI_API_URL:http://127.0.0.1:${E2E_OPENAI_PORT:-8791}/v1"
