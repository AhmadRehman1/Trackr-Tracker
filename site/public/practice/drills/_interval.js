import { fmt, parseIn } from "../engine.js";

/**
 * An interval question: { stem, answer, unit } -> a question that scores
 * low ÷ high × `points` when the range contains the answer, else 0.
 */
export function intervalQuestion({ stem, stemText, answer, unit, explain, topic, context }, points) {
  return {
    kind: "interval",
    stem,
    stemText,
    answer,
    context,
    unit,
    points,
    okAt: 0.0001,
    score(resp) {
      let lo = parseIn(resp?.[0], unit), hi = parseIn(resp?.[1], unit);
      if (isNaN(lo) || isNaN(hi)) return 0;
      if (lo > hi) [lo, hi] = [hi, lo];
      if (answer < lo || answer > hi) return 0;
      if (hi <= 0 || lo <= 0) return lo === hi ? points : 0;
      return +((points * lo) / hi).toFixed(2);
    },
    rightText: `${fmt(Number.isInteger(answer) ? answer : +answer.toFixed(Math.abs(answer) < 100 ? 3 : 1))}${unit ? ` ${unit}` : ""}`,
    explain,
    topic,
  };
}

export const intervalResult = ({ answers }) => {
  const hits = answers.filter((a) => a && !a.skipped && a.pts > 0).length;
  const tried = answers.filter((a) => a && !a.skipped).length;
  return {
    showPct: true,
    lines: [
      ["Ranges that held the answer", `${hits} of ${tried}`],
      ["Calibration", tried ? (hits / tried >= 0.85 ? "About right for 90% ranges" : "Too narrow: widen your ranges") : "No answers"],
    ],
  };
};
