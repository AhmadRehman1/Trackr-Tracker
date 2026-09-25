import { chromium } from "playwright";
import { existsSync, readdirSync } from "node:fs";

const TARGET_URL = "https://app.the-trackr.com/uk-finance/spring-weeks";

/**
 * Loads the Spring Weeks page in a headless browser (it's a client-rendered
 * app, so a plain HTTP fetch would return an empty shell) and pulls out one
 * entry per row/card found in the main listing.
 *
 * The exact CSS selectors below were written without being able to reach
 * the site from this sandbox (network egress was blocked at write time) and
 * MUST be verified/adjusted against the real DOM on first run — see
 * README.md "Adjusting the selectors" section.
 */
function findPreinstalledChromium() {
  const browsersDir = "/opt/pw-browsers";
  if (!existsSync(browsersDir)) return null;
  const dir = readdirSync(browsersDir).find((name) => /^chromium-\d+$/.test(name));
  if (!dir) return null;
  const execPath = `${browsersDir}/${dir}/chrome-linux/chrome`;
  return existsSync(execPath) ? execPath : null;
}

export async function scrapeSpringWeeks() {
  const launchOptions = { headless: true };
  const preinstalled = findPreinstalledChromium();
  if (preinstalled) {
    launchOptions.executablePath = preinstalled;
  }
  const proxyServer = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (proxyServer) {
    launchOptions.proxy = { server: proxyServer };
  }
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({
      userAgent:
        "Mozilla/5.0 (compatible; SpringWeekWatcher/1.0; +https://github.com/)",
    });
    await page.goto(TARGET_URL, { waitUntil: "networkidle", timeout: 60_000 });

    // Give the SPA a moment to finish any post-networkidle rendering/hydration.
    await page.waitForTimeout(1500);

    const entries = await page.evaluate(() => {
      const candidateSelectors = [
        "table tbody tr",
        "[role='row']",
        "[class*='row']",
        "[class*='card']",
        "li",
      ];

      let rows = [];
      for (const selector of candidateSelectors) {
        const found = Array.from(document.querySelectorAll(selector));
        if (found.length >= 3) {
          rows = found;
          break;
        }
      }

      return rows
        .map((el) => el.textContent.replace(/\s+/g, " ").trim())
        .filter((text) => text.length > 5);
    });

    // Dedupe while preserving order.
    const seen = new Set();
    const unique = [];
    for (const entry of entries) {
      if (!seen.has(entry)) {
        seen.add(entry);
        unique.push(entry);
      }
    }

    return unique;
  } finally {
    await browser.close();
  }
}
