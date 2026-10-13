// Checks that every practice link in src/practice.js still loads, since
// test providers move their candidate pages around. Exits non-zero (and
// lists what broke) if any don't. Run weekly by check-links.yml.
import { PROVIDERS } from "../src/practice.js";
import { fetchText } from "../src/http.js";

const links = PROVIDERS.filter((p) => p.url);
const results = await Promise.all(
  links.map(async (p) => {
    try {
      await fetchText(p.url);
      return { ...p, ok: true };
    } catch (err) {
      return { ...p, ok: false, error: err.message };
    }
  }),
);

for (const r of results) console.log(`${r.ok ? "ok    " : "BROKEN"} ${r.name}: ${r.url}${r.ok ? "" : ` (${r.error})`}`);
const broken = results.filter((r) => !r.ok);
if (broken.length > 0) {
  console.error(`\n${broken.length} practice link${broken.length === 1 ? "" : "s"} broken. Update the url in src/practice.js.`);
  process.exitCode = 1;
}
