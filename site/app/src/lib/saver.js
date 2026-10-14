import { api } from "./api.js";

// Saving progress. One pending save per listing; notes wait until typing
// pauses. Only one request per listing is in flight at a time, so saves
// can't arrive out of order (tap Applied, then Online test, on bad signal).
// Failed saves are retried, and the latest value always wins.
export function createSaver({ getToken, onStatus, onUnauthorized }) {
  const pending = new Map();
  const sending = new Set();
  let inFlight = 0;

  function queue(key, change, delay = 0) {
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
    } catch (err) {
      if (err.status === 401 && getToken() !== token) {
        // Sent just before you made a new link: send it again with the new one.
        const newer = pending.get(key);
        clearTimeout(newer?.timer);
        pending.set(key, { change: { ...entry.change, ...newer?.change }, attempt: entry.attempt, timer: null });
        retryIn = 0;
      } else if (err.status === 401) {
        onUnauthorized();
      } else if (err.status >= 400 && err.status < 500) {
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

  return { queue, busy: () => pending.size > 0 || inFlight > 0 };
}
