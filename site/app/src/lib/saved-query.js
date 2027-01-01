import { DEFAULT_VIEW, TOGGLES, TYPES } from "./constants.js";
import { SECTORS } from "./sectors.js";
import { picked, searchWithView, viewFromSearch } from "./viewUrl.js";

// Saved searches: shared by the list (Browse.jsx), the Worker, which keeps
// them (site/src/worker.js), and the morning email (src/personal.js), so
// all three agree on what a search is, what it's called and what it finds.

export const MAX_SAVED = 5;

/** A search as it's kept: its filters in a set order, and none of how it's sorted or what you've done. "" if there's nothing in it. */
export function searchOf(view) {
  return searchWithView("", { ...DEFAULT_VIEW, ...view, sort: DEFAULT_VIEW.sort, status: DEFAULT_VIEW.status, type: view.type === "auto" ? "all" : view.type });
}
/** Someone else's text made a search, or "" (the Worker keeps nothing it can't read). */
export const tidySearch = (query) => (typeof query === "string" && query.length < 600 ? searchOf({ type: "all", ...viewFromSearch(query) }) : "");
/** Whether there's more to it than "everything". */
export const worthSaving = (query) => !["", "?type=all"].includes(query);

/** What a search is called, from what's in it: "“quant”, spring weeks, London, open to first years". */
export function nameOf(query) {
  const v = { ...DEFAULT_VIEW, ...viewFromSearch(query) };
  const type = TYPES.find((t) => t.id === v.type && t.id !== "all");
  const sector = SECTORS.find((s) => s.id === v.sector)?.label;
  const [area, firm, group, city] = [v.area, v.firm, v.group, v.city].map((text) => picked(text).join(" or "));
  const parts = [v.q && `“${v.q}”`, sector, type?.label, area, firm, group && `for ${group}`, city, ...TOGGLES.filter((t) => v[t.id]).map((t) => t.label), v.allCampuses && "every campus’s events"].filter(Boolean);
  const name = parts.map((p, i) => (i && !/^(?:[A-Z]{2}|“)/.test(p) && ![area, firm, city].includes(p) && !p.startsWith("for ") ? p.charAt(0).toLowerCase() + p.slice(1) : p)).join(", ");
  return name || "Everything";
}
