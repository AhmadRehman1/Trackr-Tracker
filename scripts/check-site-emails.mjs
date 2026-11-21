// "Test the website's emails" (.github/workflows/test-emails.yml): sends
// one test sign-in email down each route the website uses, to the owner (or
// TEST_EMAIL_TO), and prints what each mail server said:
//   1. through Resend, the usual way;
//   2. through the iCloud mailbox, the backup;
//   3. the overflow: Resend refusing as it does once its 100 a day are used,
//      so the iCloud mailbox has to send it.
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
  ["smtp", "Through the iCloud mailbox (the backup)"],
  ["overflow", "Overflow: Resend full for the day, so iCloud sends it"],
];
let failed = 0;
for (const [i, [route, label]] of routes.entries()) {
  const r = await testSiteEmail(site, route, to).catch((err) => ({ ok: false, error: err.message }));
  const who = r.to ? ` to ${maskAddress(r.to)}` : "";
  if (r.ok) console.log(`${i + 1}. ${label}: sent${who} by ${r.via}. The server said: ${r.detail}`);
  else {
    failed++;
    console.log(`${i + 1}. ${label}: NOT SENT${who}. ${r.error}`);
  }
}
console.log(
  failed
    ? `\n${failed} of ${routes.length} couldn't be sent: see above.`
    : `\nAll ${routes.length} sent. Look for three emails titled "[Test] Your Ahmad's Trackr link (resend / smtp / overflow)", in Junk too.`,
);
if (failed) process.exitCode = 1;
