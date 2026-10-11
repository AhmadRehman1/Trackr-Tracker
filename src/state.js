import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const STATE_PATH = new URL("../data/state.json", import.meta.url).pathname;

// Before multiple sources existed, ids were bare Trackr programme ids.
const LEGACY_SOURCE_ID = "trackr";

/**
 * Returns a Map<key, label> of previously-seen entries, keyed
 * "<source id>:<entry id>", or null on first run.
 */
export async function loadPreviousEntries() {
  try {
    const raw = await readFile(STATE_PATH, "utf8");
    const { entries } = JSON.parse(raw);
    return new Map(
      entries.map((e) => [e.id.includes(":") ? e.id : `${LEGACY_SOURCE_ID}:${e.id}`, e.label]),
    );
  } catch (err) {
    if (err.code === "ENOENT") return null; // first run
    throw err;
  }
}

/** Saves [{ id, label }] sorted by id, so the committed file diffs cleanly. */
export async function saveEntries(entries) {
  await mkdir(dirname(STATE_PATH), { recursive: true });
  const payload = {
    updatedAt: new Date().toISOString(),
    entries: [...entries].sort((a, b) => a.id.localeCompare(b.id)),
  };
  await writeFile(STATE_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
}
