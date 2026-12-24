// "Email everyone what's new" (.github/workflows/send-update.yml): the
// newest entry in site/app/src/lib/whats-new.js, by email.
//
//   node scripts/send-update.mjs            who it would go to; sends nothing
//   node scripts/send-update.mjs --test     to the owner only
//   node scripts/send-update.mjs --everyone to everyone who should have it, once each
import { brevoMisses, readBrevo } from "../src/brevo-report.js";
import { closeSmtp } from "../src/notify.js";
import { claimUpdateEmail, fetchPeople, releaseUpdateEmail, siteConfig } from "../src/site.js";
import { sendUpdate, whyNotSent } from "../src/update-email.js";
import { UPDATES } from "../site/app/src/lib/whats-new.js";

const test = process.argv.includes("--test");
const everyone = process.argv.includes("--everyone");
if (test && everyone) throw new Error("Pick --test or --everyone, not both");
const site = await siteConfig();
if (!site) throw new Error("The website isn't set up: add the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID secrets (see the README).");
const people = await fetchPeople(site);
const update = UPDATES[0];
console.log(`"${update.subject}" (${update.id})`);

if (!test && !everyone) {
  console.log(`Would go to ${people.filter((p) => !whyNotSent(p)).length} of ${people.length}, less anyone who's had it. Nothing sent.`);
} else {
  // Whoever Brevo has stopped reaching gets it another way, as in the morning.
  let avoid = new Set();
  let saidStop = new Set();
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (everyone && apiKey) {
    const base = `${process.env.BREVO_API_URL?.trim().replace(/\/+$/, "") || "https://api.brevo.com"}/v3`;
    await readBrevo({ apiKey, base }).then(
      (seen) => ({ missed: avoid, optedOut: saidStop } = brevoMisses(seen)),
      (err) => console.log(`Brevo: couldn't read who it isn't reaching (${err.message})`),
    );
  }
  const { failed } = await sendUpdate({
    people,
    site,
    update,
    avoid,
    saidStop,
    onlyOwner: test,
    claim: (person) => claimUpdateEmail(site, update.id, person),
    release: (person) => releaseUpdateEmail(site, update.id, person),
  }).finally(closeSmtp);
  if (failed) process.exitCode = 1;
}
