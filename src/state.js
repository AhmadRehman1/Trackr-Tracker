import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const STATE_PATH = new URL("../data/state.json", import.meta.url).pathname;

// Before multiple sources existed, ids were bare Trackr programme ids.
const LEGACY_SOURCE_ID = "trackr";

/**
 * Returns
 *   entries: Map<key, label> of previously-seen listings, keyed
 *            "<source id>:<entry id>", or null on first run
 *   done: Set<key> of listings ticked off in the tracker issue
 *   trackerIssue: the tracker issue's number, if one was created
 */
export async function loadState() {
  let raw;
  try {
    raw = await readFile(STATE_PATH, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return { entries: null, done: new Set(), trackerIssue: null }; // first run
    throw err;
  }
  const { entries, done = [], trackerIssue = null } = JSON.parse(raw);
  return {
    entries: new Map(entries.map((e) => [e.id.includes(":") ? e.id : `${LEGACY_SOURCE_ID}:${e.id}`, e.label])),
    done: new Set(done),
    trackerIssue,
  };
}

/** Saves state, sorted so the committed file diffs cleanly. */
export async function saveState({ entries, done, trackerIssue }) {
  await mkdir(dirname(STATE_PATH), { recursive: true });
  const payload = {
    updatedAt: new Date().toISOString(),
    trackerIssue: trackerIssue ?? null,
    done: [...done].sort(),
    entries: [...entries].sort((a, b) => a.id.localeCompare(b.id)),
  };
  await writeFile(STATE_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
}
