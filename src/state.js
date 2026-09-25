import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const STATE_PATH = new URL("../data/state.json", import.meta.url).pathname;

/** Returns a Map<id, label> of previously-seen programmes, or null on first run. */
export async function loadPreviousEntries() {
  try {
    const raw = await readFile(STATE_PATH, "utf8");
    const { entries } = JSON.parse(raw);
    return new Map(entries.map((e) => [e.id, e.label]));
  } catch (err) {
    if (err.code === "ENOENT") return null; // first run
    throw err;
  }
}

export async function saveEntries(entries) {
  await mkdir(dirname(STATE_PATH), { recursive: true });
  const payload = {
    updatedAt: new Date().toISOString(),
    entries,
  };
  await writeFile(STATE_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
}
