// The list's search and filters in the address (/opportunities?q=gold&type=spring&soon=1),
// so a filtered list can be bookmarked or shared, and comes back after Back.
// Only what differs from the defaults is written; anything else in the
// address (?ref=, utm_source) is left as it is.
import { DEFAULT_VIEW, TYPES } from "./constants.js";
import { CITIES } from "./dates.js";
import { SECTOR_IDS } from "./sectors.js";
import { TAGS } from "./tags.js";

// Switches: the view's name -> the address's.
const SWITCHES = {
  firstYears: "first-years",
  openNow: "open-now",
  soon: "soon",
  fresh: "new",
  early: "early",
  opening: "opening",
  myCampus: "my-campus",
  allCampuses: "all-campuses",
};
const STATUSES = ["all", "todo", "active", "finished", "applied", "online_test", "interview", "offer", "rejected", "not_interested"];
const SORTS = ["open", "date", "new", "firm"];
// Menus: the view's name -> the address's, and the tag group it picks from.
const MENUS = { area: ["area", "area"], firm: ["firm", "firm"], group: ["for", "group"] };

/** What's picked in one of these menus (or Location): several are kept as one text, with commas. */
export const picked = (text) => (text ? text.split(",") : []);
/** The names from `known` that an address asks for, in the order they're known, as that text. */
const among = (known, asked) => {
  const wanted = picked(asked).map((w) => w.trim());
  return known.filter((name) => wanted.some((w) => same(name, w))).join(",");
};

const PARAMS = ["q", "sector", "type", "status", "sort", "city", ...Object.values(MENUS).map(([p]) => p), ...Object.values(SWITCHES)];

const same = (a, b) => a.toLowerCase() === String(b ?? "").toLowerCase();

/** The filters an address asks for (only valid ones), as a part of the view. */
export function viewFromSearch(search) {
  const params = new URLSearchParams(search);
  const view = {};
  const q = params.get("q")?.slice(0, 80);
  if (q) view.q = q;
  const sector = [...SECTOR_IDS, "all"].find((s) => same(s, params.get("sector")));
  if (sector) view.sector = sector;
  const type = TYPES.find((t) => same(t.id, params.get("type")))?.id;
  if (type) view.type = type;
  const status = STATUSES.find((s) => same(s, params.get("status")));
  if (status) view.status = status;
  const sort = SORTS.find((s) => same(s, params.get("sort")));
  if (sort) view.sort = sort;
  const city = among([...CITIES, "Online"], params.get("city"));
  if (city) view.city = city;
  for (const [key, [param, group]] of Object.entries(MENUS)) {
    const tags = among(TAGS.filter((t) => t.group === group).map((t) => t.tag), params.get(param));
    if (tags) view[key] = tags;
  }
  for (const [key, param] of Object.entries(SWITCHES)) if (params.get(param) === "1") view[key] = true;
  return view;
}

/** `search` with the view's filters in place of any it had: "?ref=abc&q=gold&soon=1", or "". */
export function searchWithView(search, view) {
  const params = new URLSearchParams(search);
  for (const p of PARAMS) params.delete(p);
  if (view.q?.trim()) params.set("q", view.q.trim());
  if (view.sector) params.set("sector", view.sector);
  if (view.type && view.type !== DEFAULT_VIEW.type) params.set("type", view.type);
  if (view.status && view.status !== DEFAULT_VIEW.status) params.set("status", view.status);
  if (view.sort && view.sort !== DEFAULT_VIEW.sort) params.set("sort", view.sort);
  if (view.city) params.set("city", view.city);
  for (const [key, [param]] of Object.entries(MENUS)) if (view[key]) params.set(param, view[key]);
  for (const [key, param] of Object.entries(SWITCHES)) if (view[key]) params.set(param, "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}
