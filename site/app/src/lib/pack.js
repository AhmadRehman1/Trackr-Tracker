// The listings a page is sent with (#boot-data, site/src/seo.js) are mostly
// the same few values over and over: about 1,100 listings share some 250
// "how to apply" notes, and the first-years line and tags repeat just as
// much. Each such value is written once in `pools` and a listing holds its
// place there, which takes about a third off the page. /api/demo is sent as
// it is; only the page's copy is packed, and the app unpacks it as it starts.

/** The listing fields written once in `pools`. Only objects, arrays and strings are pooled. */
export const POOLED = ["apply", "firstYearsWhy", "tags"];

const poolable = (value) => typeof value === "string" || (typeof value === "object" && value !== null);

/** `data` ({ listings, ... }) with each pooled field's values in `pools`. Doesn't change `data`. */
export function pack(data) {
  const pools = {};
  const seen = {};
  for (const field of POOLED) {
    pools[field] = [];
    seen[field] = new Map();
  }
  const listings = data.listings.map((listing) => {
    let out = listing;
    for (const field of POOLED) {
      const value = listing[field];
      if (!poolable(value)) continue;
      const text = JSON.stringify(value);
      let at = seen[field].get(text);
      if (at === undefined) {
        at = pools[field].push(value) - 1;
        seen[field].set(text, at);
      }
      if (out === listing) out = { ...listing };
      out[field] = at;
    }
    return out;
  });
  return { ...data, pools, listings };
}

/**
 * What pack made, back as it was; anything else (no `pools`) as it is.
 * Listings with the same value share it, so treat them as read-only.
 */
export function unpack(data) {
  if (!data || !data.pools || !Array.isArray(data.listings)) return data;
  const { pools, ...rest } = data;
  const fields = Object.keys(pools);
  const listings = data.listings.map((listing) => {
    const out = { ...listing };
    for (const field of fields) if (typeof out[field] === "number") out[field] = pools[field][out[field]];
    return out;
  });
  return { ...rest, listings };
}
