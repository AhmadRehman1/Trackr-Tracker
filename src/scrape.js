import { fetch, ProxyAgent } from "undici";

const API_URL =
  "https://api.the-trackr.com/programmes?region=UK&industry=Finance&season=2027&type=spring-weeks";

// Node's built-in fetch doesn't read HTTPS_PROXY/https_proxy on its own; this
// sandbox's outbound network only goes through a local proxy at that address
// (see /root/.ccr/README.md), so route through it explicitly.
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
const dispatcher = proxyUrl ? new ProxyAgent(proxyUrl) : undefined;

/**
 * Fetches the current list of UK Finance Spring Week programmes directly
 * from The Trackr's API (the same endpoint its Angular frontend calls),
 * rather than scraping the rendered page.
 *
 * Returns one entry per programme: { id, label } where `id` is Trackr's
 * stable programme id and `label` is a human-readable summary used in
 * notification emails.
 */
export async function scrapeSpringWeeks() {
  const response = await fetch(API_URL, {
    headers: { Accept: "application/json" },
    dispatcher,
  });

  if (!response.ok) {
    throw new Error(`Trackr API request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const programmes = data.programmes ?? [];

  return programmes.map((p) => ({
    id: p.id,
    label: `${p.company?.name ?? p.companyId ?? "Unknown company"} — ${p.name}`,
  }));
}
