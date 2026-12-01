// "Test the website's emails" (.github/workflows/test-emails.yml): sends
// one test sign-in email through each provider, to the owner (or
// TEST_EMAIL_TO), and prints what each said:
//   1. Resend, the usual way;
//   2. Brevo, the first backup (and first for the morning emails);
//   3. Amazon SES (skipped if its keys aren't set; works before
//      SES_ENABLED is on, so you can check it first);
//   4. the iCloud+ mailbox over SMTP, the last backup (skipped if not set);
//   5. the overflow: Resend acting full for the day, so Brevo sends it.
// None of them count against the day's sign-ups. Exits non-zero if any
// couldn't be sent.
//
//   node scripts/check-site-emails.mjs
import { siteConfig, testSiteEmail } from "../src/site.js";
import { maskAddress } from "../src/notify.js";

const site = await siteConfig();
if (!site) {
  console.error("The website isn't set up: add the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID secrets (see the README).");
  process.exit(1);
}
const to = process.env.TEST_EMAIL_TO?.trim() || undefined;
const routes = [
  ["resend", "Through Resend (the usual way)"],
  ["brevo", "Through Brevo (the first backup)"],
  ["ses", "Through Amazon SES"],
  ["smtp", "Through the iCloud+ mailbox (the last backup)"],
  ["overflow", "Overflow: Resend full for the day, so Brevo sends it"],
];
let failed = 0;
for (const [i, [route, label]] of routes.entries()) {
  const r = await testSiteEmail(site, route, to).catch((err) => ({ ok: false, error: err.message }));
  const who = r.to ? ` to ${maskAddress(r.to)}` : "";
  if (r.ok) console.log(`${i + 1}. ${label}: sent${who} by ${r.via}. The server said: ${r.detail}`);
  else if (/isn't set up/.test(r.error ?? "") && (route === "ses" || route === "smtp")) console.log(`${i + 1}. ${label}: skipped (not set up on the website).`);
  else {
    failed++;
    console.log(`${i + 1}. ${label}: NOT SENT${who}. ${r.error}`);
  }
}
console.log(
  failed
    ? `\n${failed} of ${routes.length} couldn't be sent: see above.`
    : `\nDone. Look for emails titled "[Test] Your Ahmad's Trackr link (resend / brevo / ses / smtp / overflow)", in Junk too.`,
);
if (failed) process.exitCode = 1;
