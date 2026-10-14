// Checks that every practice link (src/practice.js) and firm preparation
// page (src/firm-tests.js) still loads, since firms and test providers move
// their candidate pages around. Exits non-zero (and lists what broke) if
// any don't. Run weekly by check-links.yml.
import { PROVIDERS } from "../src/practice.js";
import { FIRMS } from "../src/firm-tests.js";
import { fetchStatus, fetchText } from "../src/http.js";

const providers = PROVIDERS.filter((p) => p.url).map((p) => ({ name: p.name, url: p.url, strict: true }));
// Firms' careers sites often turn away scripts (403), which people get past,
// so only "gone" (404/410) or no answer counts as broken for them.
const firmPages = FIRMS.flatMap((f) => f.prep.map((p) => ({ name: p.label, url: p.url, strict: false })));
const results = await Promise.all(
  [...providers, ...firmPages].map(async (p) => {
    try {
      if (p.strict) {
        await fetchText(p.url);
        return { ...p, ok: true };
      }
      const status = await fetchStatus(p.url);
      return { ...p, ok: status !== null && status !== 404 && status !== 410, error: `status ${status}` };
    } catch (err) {
      return { ...p, ok: false, error: err.message };
    }
  }),
);

for (const r of results) console.log(`${r.ok ? "ok    " : "BROKEN"} ${r.name}: ${r.url}${r.ok ? "" : ` (${r.error})`}`);
const broken = results.filter((r) => !r.ok);
if (broken.length > 0) {
  console.error(`\n${broken.length} practice link${broken.length === 1 ? "" : "s"} broken. Update the url in src/practice.js or src/firm-tests.js.`);
  process.exitCode = 1;
}
