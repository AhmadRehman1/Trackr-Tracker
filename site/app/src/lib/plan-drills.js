import { firmDrills } from "./firm-drills.js";

// Which drills a test plan is made from (lib/test-plan.js), and the scores
// on this device. The build fills in __PLAN_DRILLS__ (vite.config.js):
// { drills: [[slug, name, minutes, 1 for a whole test]], firms: { slug: [drill numbers] }, providers: { SHL: [drill numbers] } }
const BUILT = typeof __PLAN_DRILLS__ !== "undefined" ? __PLAN_DRILLS__ : { drills: [], firms: {}, providers: {} };

/** Every run kept on this device, by drill (site/public/practice/engine.js, "trackr-practice"). */
export function allRuns() {
  try {
    return JSON.parse(localStorage.getItem("trackr-practice")) ?? {};
  } catch {
    return {};
  }
}

/**
 * The drills for someone's test: { drills, by }. By the test their notes
 * name (reading an invite puts it there: "Cappfinity test"), else the one
 * the firm usually sends, else the two tests most firms send. Null for a
 * coding test, which these don't cover. `firm` is firmDrills(company).
 */
export function drillsForTest(company, note = "", { built = BUILT, firm = firmDrills(company) } = {}) {
  const drills = (numbers) => numbers.map((i) => built.drills[i]).map(([slug, name, mins, full]) => ({ slug, name, mins, full: !!full }));
  const named = Object.keys(built.providers).find((p) => new RegExp(`\\b${p.replace(/ /g, "[- ]?")}\\b`, "i").test(note));
  if (named) return { drills: drills(built.providers[named]), by: "note", test: named };
  if (/hacker ?rank|codility|codesignal|\bcoding\b/i.test(note)) return null;
  if (firm && built.firms[firm.slug]) return { drills: drills(built.firms[firm.slug]), by: "firm", firm: firm.name };
  const usual = drills([...new Set([...(built.providers.SHL ?? []), ...(built.providers.Cappfinity ?? [])])]);
  return usual.length ? { drills: usual, by: "usual" } : null;
}
