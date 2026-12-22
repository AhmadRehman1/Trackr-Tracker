// The kinds of question someone gets wrong most, from the runs kept on
// this device (engine.js, "trackr-practice"). Used by /practice, by a
// drill's results, by "Your weak spots" (weak-spots.js) and by the tracker's
// test plan (site/app/src/lib/test-plan.js). No imports: the app and the
// tests load it too.

export const WEAK_ID = "weak-spots";
// Your last dozen answers to a kind of question say how it's going now: an
// old bad run stops counting once you've got it right for a while.
const LAST = 12;
const ENOUGH = 3;
const GOOD = 0.8;

/**
 * [{ drill, topic, right, of }], weakest first: kinds you've answered at
 * least three of lately and get fewer than four in five right. `all` is
 * what loadAll() returns. Answers from "Your weak spots" count towards the
 * drill each question came from (kept as "drill/topic").
 */
export function weakTopics(all) {
  const runs = Object.entries(all ?? {})
    .flatMap(([drill, list]) => (Array.isArray(list) ? list : []).map((run) => ({ drill, run })))
    .filter(({ run }) => run?.topics)
    .sort((a, b) => b.run.t - a.run.t);
  const seen = new Map();
  for (const { drill, run } of runs) {
    for (const [name, [right, of]] of Object.entries(run.topics)) {
      if (!of) continue;
      const cut = name.indexOf("/");
      const key = drill === WEAK_ID ? name : `${drill}/${name}`;
      if (drill === WEAK_ID && cut < 1) continue;
      const t = seen.get(key) ?? { right: 0, of: 0 };
      if (t.of < LAST) seen.set(key, { right: t.right + right, of: t.of + of });
    }
  }
  return [...seen]
    .map(([key, t]) => ({ drill: key.slice(0, key.indexOf("/")), topic: key.slice(key.indexOf("/") + 1), ...t }))
    .filter((t) => t.of >= ENOUGH && t.right / t.of < GOOD)
    .sort((a, b) => a.right / a.of - b.right / b.of || b.of - a.of);
}
