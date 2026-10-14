/** localStorage, which can be unavailable (private mode, blocked storage): get with one argument, set with two, remove with null. */
export function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return null;
  }
  return null;
}

export function storeJson(key, fallback) {
  try {
    return JSON.parse(store(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
