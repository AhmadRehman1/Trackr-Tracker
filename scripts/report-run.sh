#!/usr/bin/env bash
# Keeps one GitHub issue per scheduled job that's failing, so a broken
# morning run or live site doesn't go unnoticed (GitHub's own failure
# notice is easy to miss):
#   scripts/report-run.sh failed "Title" "What to check"
#     opens the issue, or comments on it if it's already open (one issue,
#     however many days it fails);
#   scripts/report-run.sh passed "Title"
#     closes it again, if it's open, saying which run worked.
# Needs GH_TOKEN with issues: write. Never fails the job itself.
set -uo pipefail

outcome="${1:?failed or passed}"
title="${2:?the title of the issue}"
detail="${3:-}"
run="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"

open="$(gh issue list --state open --search "in:title \"$title\"" --json number,title \
  --jq "[.[] | select(.title == \"$title\")][0].number // empty" 2>/dev/null)" || {
  echo "::warning::Couldn't look for an open \"$title\" issue."
  exit 0
}

if [ "$outcome" = failed ]; then
  body="$(printf 'Failed on %s: %s\n\n%s' "$(date -u '+%-d %b %Y %H:%M UTC')" "$run" "$detail")"
  if [ -n "$open" ]; then
    gh issue comment "$open" --body "$body" >/dev/null || echo "::warning::Couldn't comment on issue #$open."
  else
    gh issue create --title "$title" --body "$body" >/dev/null || echo "::warning::Couldn't open an issue for this failure."
  fi
elif [ -n "$open" ]; then
  gh issue close "$open" --comment "Working again: $run" >/dev/null || echo "::warning::Couldn't close issue #$open."
fi
exit 0
