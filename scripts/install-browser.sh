#!/usr/bin/env bash
# Installs a Playwright browser and its Ubuntu packages on a GitHub runner:
#   scripts/install-browser.sh chromium     (or webkit)
#
# Ubuntu's package servers sometimes fail outright for a few minutes (they did
# on 1 December), and sometimes just crawl: on 7 and 11 December they sent the
# 176 MB of packages at about 50 KB/s, so one try ran until the job's own time
# limit and the retries below never started. So each try gets a time limit
# (normally it takes under a minute), and a slow server counts as a failed
# try. The next try picks up the partly downloaded packages where it stopped,
# and may get a different server from the runner's mirror list.
set -uo pipefail

engine="${1:?which browser: chromium or webkit}"
tries=3
limit=3m

# Let apt itself retry a package that fails to download, before giving up the try.
echo 'Acquire::Retries "5";' | sudo tee /etc/apt/apt.conf.d/80-retries > /dev/null

for attempt in $(seq 1 "$tries"); do
  timeout --kill-after=30s "$limit" npx playwright install --with-deps "$engine" && exit 0
  status=$?
  if [ "$status" -ge 124 ]; then
    echo "::warning::Installing the browser took over $limit, so it was stopped (attempt $attempt of $tries)"
  else
    echo "::warning::Installing the browser failed (attempt $attempt of $tries)"
  fi
  # A try stopped part-way through can leave packages half set up.
  sudo dpkg --configure -a || true
  [ "$attempt" = "$tries" ] || sleep 30
done
echo "::error::Couldn't install the browser after $tries tries: Ubuntu's package servers are probably down or slow. Re-run the job in a few minutes."
exit 1
