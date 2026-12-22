import { DEFAULT_VIEW } from "./constants.js";
import { isNew, matchingListings } from "./listings.js";
import { viewFromSearch } from "./viewUrl.js";

// What a saved search (saved-query.js) finds, for the list and for the morning email (src/personal.js).

/** Every listing that matches, whatever you've done with it. A guess at a misspelt word isn't a match. */
export function found(query, { listings, firstUpload = null, me = null }) {
  const all = matchingListings({ listings, progress: {}, firstUpload, me }, { ...DEFAULT_VIEW, type: "all", ...viewFromSearch(query), status: "all" });
  return all.respelt ? [] : all;
}
/** How many of those are new this week. */
export const newIn = (query, data) => found(query, data).filter((l) => isNew(l, data.firstUpload)).length;
