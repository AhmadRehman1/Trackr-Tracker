import { fetch, ProxyAgent } from "undici";

// Node's built-in fetch doesn't read HTTPS_PROXY/https_proxy on its own; the
// Claude Code sandbox's outbound network only goes through a local proxy at
// that address (see /root/.ccr/README.md), so route through it explicitly.
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
const dispatcher = proxyUrl ? new ProxyAgent(proxyUrl) : undefined;

// Some of the job sites serve different (or no) content to obviously
// non-browser clients.
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

/** Fetches a URL and parses the JSON response, throwing on non-2xx. */
export async function fetchJson(url, { method = "GET", headers = {}, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    dispatcher,
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`${method} ${url} failed: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

/** Runs `fn` over `items` with at most `limit` calls in flight. */
export async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
