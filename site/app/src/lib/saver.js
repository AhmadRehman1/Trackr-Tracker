import { api } from "./api.js";

// Saving progress. One pending save per listing; notes wait until typing
// pauses. Only one request per listing is in flight at a time, so saves
// can't arrive out of order (tap Applied, then Online test, on bad signal).
// Failed saves are retried, and the latest value always wins. Every change
// not yet confirmed by the server is also handed to `persist`, so it can be
// kept on the device and sent again if the app is closed before it's saved
// (offline on a phone, the page is often killed rather than closed).
export function createSaver({ getToken, onStatus, onUnauthorized, persist = () => {}, linkChanging = () => false }) {
  const pending = new Map();
  const sending = new Set();
  const unsaved = new Map();
  let inFlight = 0;

  function remember(key, change) {
    if (change) unsaved.set(key, { ...unsaved.get(key), ...change });
    else unsaved.delete(key);
    persist(Object.fromEntries(unsaved));
  }

  function queue(key, change, delay = 0) {
    remember(key, change);
    const entry = pending.get(key) ?? { change: {}, timer: null, attempt: 0 };
    Object.assign(entry.change, change);
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => flush(key), delay);
    pending.set(key, entry);
    onStatus("Saving…");
  }

  async function flush(key) {
    // Still sending an earlier change: this one goes as soon as that finishes.
    if (sending.has(key)) return;
    const entry = pending.get(key);
    if (!entry) return;
    pending.delete(key);
    sending.add(key);
    inFlight++;
    let retryIn = null;
    let saved = false;
    const token = getToken();
    try {
      await api(token, "PUT", `/api/progress/${encodeURIComponent(key)}`, entry.change);
      saved = true;
      // Saved: only what came in meanwhile is still unsaved.
      remember(key, null);
      if (pending.has(key)) remember(key, pending.get(key).change);
    } catch (err) {
      if (err.status === 401 && (getToken() !== token || linkChanging())) {
        // Sent just before you made a new link: send it again with the new
        // one (waiting a moment if the new link hasn't arrived yet).
        const newer = pending.get(key);
        clearTimeout(newer?.timer);
        pending.set(key, { change: { ...entry.change, ...newer?.change }, attempt: entry.attempt, timer: null });
        retryIn = getToken() !== token ? 0 : 500;
      } else if (err.status === 401) {
        onUnauthorized();
      } else if (err.status >= 400 && err.status < 500) {
        // Refused (e.g. the listing has gone): don't keep sending it.
        remember(key, null);
        onStatus("Couldn't save that", true);
      } else {
        // Offline or a server blip: try again, merged with anything newer.
        const newer = pending.get(key);
        clearTimeout(newer?.timer);
        pending.set(key, { change: { ...entry.change, ...newer?.change }, attempt: entry.attempt + 1, timer: null });
        retryIn = Math.min(30_000, 1000 * 2 ** (entry.attempt + 1));
        onStatus("Offline, will retry…", true);
      }
    } finally {
      inFlight--;
      sending.delete(key);
    }
    if (retryIn !== null) {
      pending.get(key).timer = setTimeout(() => flush(key), retryIn);
    } else if (pending.has(key)) {
      // A newer change came in while this one was sending.
      clearTimeout(pending.get(key).timer);
      flush(key);
    } else if (saved && pending.size === 0 && inFlight === 0) {
      onStatus("Saved");
    }
  }

  /** Back online, or back on the page: whatever was waiting to try again goes now. */
  function retry() {
    for (const [key, entry] of [...pending]) {
      if (!entry.attempt || sending.has(key)) continue;
      clearTimeout(entry.timer);
      flush(key);
    }
  }

  return { queue, retry, busy: () => pending.size > 0 || inFlight > 0 };
}

/**
 * The device's one list of unsaved changes, with this page's put in. Two tabs
 * share it: writing only this page's own would drop what the other tab
 * couldn't send yet, and closing that tab would lose it. `before` is the
 * keys this page had in the list last time, so the ones now saved come out.
 */
export function mergeOutbox(saved, before, mine) {
  const merged = { ...saved };
  for (const key of before) delete merged[key];
  return { ...merged, ...mine };
}
