/**
 * What `make` works out, kept in `kept` (a WeakMap) with what it was worked
 * out from, under `key`. A page, its title and its picture all ask for the
 * same lists, and working them out is most of what a page costs to draw:
 * Cloudflare's free plan cuts off one that costs too much. Today's firms stay
 * in memory between visits (worker.js firmsToday), so the next page has them too.
 */
export function keep(kept, from, key, make) {
  if (!kept.has(from)) kept.set(from, new Map());
  const of = kept.get(from);
  if (!of.has(key)) of.set(key, make());
  return of.get(key);
}
