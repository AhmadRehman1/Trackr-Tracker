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

/**
 * Fetches a URL and parses the JSON response, throwing on non-2xx. Network
 * errors and 5xx responses are retried once (`retries` for more, each after a
 * longer wait), since a single blip otherwise shows up as "couldn't check" in
 * the email. "Too many requests" (429) is
 * retried up to three times, waiting as long as the site asks (or longer
 * each time), since that's the site asking us to slow down.
 */
export function fetchJson(url, options = {}) {
  return withRetry(() => request(url, options, (response) => response.json()), options);
}

/** Like fetchJson, for HTML pages. */
export function fetchText(url, options = {}) {
  return withRetry(() => request(url, { accept: "text/html", ...options }, (response) => response.text()), options);
}

// How long to wait before retrying (tests set these lower).
export const RETRY = { delayMs: Number(process.env.RETRY_DELAY_MS ?? 2000), slowDownMs: 5000, maxWaitMs: 60_000 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// `slowDownRetries`: how many times a 429 is retried (3 unless a caller,
// like Workday, knows retrying doesn't help).
async function withRetry(attempt, { slowDownRetries = 3, retries = 1 }) {
  for (let tries = 1; ; tries++) {
    try {
      return await attempt();
    } catch (err) {
      if (err.slowDown && tries <= slowDownRetries) {
        // Retry-After in seconds, else 5s, 10s, 20s.
        await sleep(Math.min(err.retryAfterMs ?? RETRY.slowDownMs * 2 ** (tries - 1), RETRY.maxWaitMs));
        continue;
      }
      if (!err.retryable || tries > retries) throw err;
      await sleep(RETRY.delayMs * 2 ** (tries - 1));
    }
  }
}

async function request(url, { method = "GET", headers = {}, body, accept = "application/json" }, parse) {
  let response;
  try {
    response = await fetchRaw(url, method, { Accept: accept, ...headers }, body);
  } catch (err) {
    throw Object.assign(new Error(`${method} ${url} failed: ${err.cause?.code ?? err.message}`), { retryable: true });
  }

  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    throw Object.assign(new Error(`${method} ${url} failed: ${response.status} ${response.statusText}`), {
      status: response.status,
      retryable: response.status >= 500,
      slowDown: response.status === 429,
      retryAfterMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null,
    });
  }
  return parse(response);
}

function fetchRaw(url, method, headers, body) {
  return fetch(url, {
    method,
    headers: {
      "User-Agent": USER_AGENT,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    // The proxy can't reach local servers (used by the tests).
    dispatcher: /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) ? undefined : dispatcher,
    signal: AbortSignal.timeout(30_000),
  });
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

/**
 * The HTTP status a page answers with (redirects followed), or null if the
 * site doesn't answer; "timeout" if it's just slow. For checking links.
 */
export async function fetchStatus(url, timeoutMs = 15_000) {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      redirect: "follow",
      dispatcher: /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) ? undefined : dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
    });
    response.body?.cancel().catch(() => {});
    return response.status;
  } catch (err) {
    return err?.name === "TimeoutError" ? "timeout" : null;
  }
}

/**
 * A page for checking a listing's link: { status, finalUrl, text, failure }.
 * `status` is the HTTP status after redirects (null if the site didn't
 * answer), `finalUrl` where the redirects ended, and `text` the start of an
 * HTML or text page that loaded (2xx), up to `maxBytes`, else "". `failure`
 * is "timeout" for a slow site, "network" for one that didn't answer at all,
 * else null. Never throws.
 */
export async function fetchPage(url, { timeoutMs = 15_000, maxBytes = 1_500_000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      dispatcher: /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) ? undefined : dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return { status: null, finalUrl: null, text: "", failure: err?.name === "TimeoutError" ? "timeout" : "network" };
  }
  const page = { status: response.status, finalUrl: response.url || url, text: "", failure: null };
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !/text\/html|application\/xhtml|text\/plain/i.test(type) || !response.body) {
    response.body?.cancel().catch(() => {});
    return page;
  }
  // Only the first `maxBytes`: enough for a job page's text, without
  // downloading a huge page in full.
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
  } catch (err) {
    // Cut off part-way: a slow page is judged on what arrived, if anything did.
    if (chunks.length === 0) return { ...page, failure: err?.name === "TimeoutError" ? "timeout" : "network" };
  } finally {
    reader.cancel().catch(() => {});
  }
  page.text = new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c)))).slice(0, maxBytes);
  return page;
}

/**
 * Where a page ends up after its redirects, or null if the site doesn't
 * answer. For job boards that send a taken-down job to an error page.
 */
export async function fetchFinalUrl(url, timeoutMs = 15_000) {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      redirect: "follow",
      dispatcher: /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) ? undefined : dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
    });
    response.body?.cancel().catch(() => {});
    return response.url;
  } catch {
    return null;
  }
}

/**
 * A JSON API's status and parsed body (or null), without throwing on an
 * error status: some APIs say why in the body of a 403 or 404 (Workday's
 * error codes). Status null if the site doesn't answer.
 */
export async function fetchJsonStatus(url, timeoutMs = 20_000) {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      redirect: "follow",
      dispatcher: /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) ? undefined : dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // not JSON (an error page)
    }
    return { status: response.status, body };
  } catch {
    return { status: null, body: null };
  }
}
