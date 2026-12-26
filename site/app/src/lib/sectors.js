// The four lists on the site: UK Finance (where it started), UK Tech, UK Law
// and UK Engineering, which has science and research too. Each listing says
// which it's in (`sectors`, worked out by the daily run: src/sectors.js), and
// each person says which they want (setting up, and Settings): their list and
// their emails only cover those. In a file of its own, with nothing that reads
// the page, so the app, the Worker and the daily run can all load it.
export const SECTORS = [
  { id: "finance", label: "UK Finance", note: "Banking, markets, investing, accounting, consulting and insurance" },
  { id: "tech", label: "UK Tech", note: "Software, data, AI and cyber, at tech firms and banks" },
  { id: "law", label: "UK Law", note: "Vacation schemes, insight days and legal placements" },
  { id: "engineering", label: "UK Engineering", note: "Every kind of engineering, plus science and research" },
];

export const SECTOR_IDS = SECTORS.map((s) => s.id);

// Everyone who joined before there were four, and anyone who hasn't said.
export const DEFAULT_SECTORS = ["finance"];

/** The lists a listing is in. One uploaded before listings said so is in UK Finance. */
export const sectorsOf = (l) => (Array.isArray(l?.sectors) && l.sectors.length ? l.sectors : DEFAULT_SECTORS);

/** Whether a listing is in any of these lists; null means every list. */
export const inSectors = (l, sectors) => !sectors || sectorsOf(l).some((s) => sectors.includes(s));

/**
 * The lists being shown: the one picked on the page, else the person's own.
 * null is all four: picked ("all"), or a visitor, who hasn't said.
 */
export function resolveSectors(view, me) {
  if (view?.sector === "all") return null;
  if (SECTOR_IDS.includes(view?.sector)) return [view.sector];
  return me?.sectors?.length ? me.sectors : null;
}
