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
#
# The Ubuntu packages are installed as root (install-deps runs apt-get through
# sudo), so the time limit must run as root too: run as the runner's user, it
# can't stop a root apt-get, which then kept the package lock and failed every
# later try at once ("dpkg frontend lock was locked", 11 December). The
# browser itself is downloaded as the runner's user, into its own cache.
set -uo pipefail

engine="${1:?which browser: chromium or webkit}"
tries=3
limit=3m

# Let apt itself retry a package that fails to download, before giving up the
# try, and wait for the package lock rather than failing if a stopped try's
# apt-get is still letting go of it.
printf 'Acquire::Retries "5";\nDPkg::Lock::Timeout "120";\n' | sudo tee /etc/apt/apt.conf.d/80-retries > /dev/null

npx_bin="$(command -v npx)"
install_once() {
  sudo env "PATH=$PATH" timeout --kill-after=30s "$limit" "$npx_bin" playwright install-deps "$engine" &&
    timeout --kill-after=30s "$limit" npx playwright install "$engine"
}

for attempt in $(seq 1 "$tries"); do
  install_once && exit 0
  status=$?
  if [ "$status" -ge 124 ]; then
    echo "::warning::Installing the browser took over $limit, so it was stopped (attempt $attempt of $tries)"
  else
    echo "::warning::Installing the browser failed (attempt $attempt of $tries)"
  fi
  # Anything a stopped try left running, then any packages it left half set up.
  sudo pkill -x apt-get 2>/dev/null || true
  sudo pkill -x dpkg 2>/dev/null || true
  sudo dpkg --configure -a || true
  [ "$attempt" = "$tries" ] || sleep 30
done
echo "::error::Couldn't install the browser after $tries tries: Ubuntu's package servers are probably down or slow. Re-run the job in a few minutes."
exit 1
