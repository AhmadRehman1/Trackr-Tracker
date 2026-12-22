// Reads every firm's Workday careers board from this computer and saves what
// it found in data/workday.json, which the daily run uses instead of asking
// Workday itself: Workday shows cloud servers (GitHub's) a "Security Check"
// page, but not a person's own computer. See WORKDAY_SNAPSHOT in
// src/sources/firm-boards.js.
//
//   npm run workday             read the boards, save the file, commit and push it
//   npm run workday -- --no-push   only save the file
//
// Run it every week or two while programmes are opening (October to
// February). It asks one thing at a time with a pause between, so it takes
// 10 to 20 minutes. A board that can't be read today keeps what the last run found.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { readWorkdayBoards, WORKDAY_SNAPSHOT } from "../src/sources/firm-boards.js";

const path = WORKDAY_SNAPSHOT.path;
let previous = null;
try {
  previous = JSON.parse(readFileSync(path, "utf8"));
} catch {
  // first run
}

console.log("Reading the Workday careers boards, one at a time (10 to 20 minutes)…");
let ok = 0;
let failed = 0;
const snap = await readWorkdayBoards({
  onBoard: (board, result) => {
    if (result.entries) ok++;
    else failed++;
    console.log(`  ${result.entries ? `${String(result.entries.length).padStart(3)} listings` : "  couldn't read"}  ${board.company}${result.error ? ` (${result.error})` : ""}`);
  },
});

// Most boards turned away: this computer is being turned away too (as servers are), so keep the last file.
if (ok < (ok + failed) / 2) {
  console.error(`\nOnly ${ok} of ${ok + failed} boards could be read, so nothing was saved (the last file is kept). Workday is turning this connection away: are you on a VPN or a work or university network? Try from home.`);
  process.exit(1);
}
// A board that couldn't be read today keeps what the last run found.
let kept = 0;
for (const [key, result] of Object.entries(snap.boards)) {
  const before = previous?.boards?.[key];
  if (!result.entries && before?.entries) {
    snap.boards[key] = { ...before, keptFrom: before.keptFrom ?? previous.at };
    kept++;
  }
}
writeFileSync(path, `${JSON.stringify(snap, null, 1)}\n`);
const listings = Object.values(snap.boards).reduce((n, b) => n + (b.entries?.length ?? 0), 0);
console.log(`\nRead ${ok} of ${ok + failed} boards: ${listings} listings saved in data/workday.json.${kept ? ` ${kept} that couldn't be read kept the last run's.` : ""}`);

if (process.argv.includes("--no-push")) process.exit(0);
// Commit and push it, if this is main and nothing else has changed.
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const branch = git("rev-parse", "--abbrev-ref", "HEAD");
const others = git("status", "--porcelain")
  .split("\n")
  .filter((line) => line && !line.endsWith("data/workday.json"));
if (branch !== "main" || others.length) {
  console.log(`\nNot pushed: ${branch !== "main" ? `this is branch ${branch}, not main` : "other files have changed too"}. To send it:\n  git add data/workday.json && git commit -m "Workday boards read on my computer" && git pull --rebase && git push`);
  process.exit(0);
}
git("add", "data/workday.json");
git("commit", "-m", `Workday boards read on my computer (${snap.at.slice(0, 10)})`);
git("pull", "--rebase", "origin", "main");
git("push", "origin", "main");
console.log("Pushed: tomorrow's daily run uses it.");
