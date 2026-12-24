// "Email everyone what's new" (.github/workflows/send-update.yml): the
// newest entry in site/app/src/lib/whats-new.js, by email.
//
//   node scripts/send-update.mjs            who it would go to; sends nothing
//   node scripts/send-update.mjs --test     to the owner only
//   node scripts/send-update.mjs --everyone to everyone who should have it, once each
//   node scripts/send-update.mjs --follows  only to those who just hear about programmes they follow
//
// With --finish as well (or alone, to count) it's the other email: one
// reminder to those who signed up and never opened their link.
import { brevoMisses, readBrevo } from "../src/brevo-report.js";
import { closeSmtp } from "../src/notify.js";
import { UPDATES } from "../site/app/src/lib/whats-new.js";
import { claimUpdateEmail, fetchPeople, releaseUpdateEmail, siteConfig } from "../src/site.js";
import { FINISH_ID, renderFinish, sendUpdate, whyNotFinish, whyNotFollower, whyNotSent } from "../src/update-email.js";

const test = process.argv.includes("--test");
const everyone = process.argv.includes("--everyone");
const follows = process.argv.includes("--follows");
const finish = process.argv.includes("--finish");
if (test + everyone + follows > 1) throw new Error("Pick one of --test, --everyone and --follows");
if (finish && follows) throw new Error("--finish goes to people who haven't opened their link, so they can't be following anything yet");
const site = await siteConfig();
if (!site) throw new Error("The website isn't set up: add the CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID secrets (see the README).");
const people = await fetchPeople(site);
const update = UPDATES[0];
const id = finish ? FINISH_ID : update.id;
console.log(finish ? `The reminder to finish signing up (${id})` : `"${update.subject}" (${id})`);

if (!test && !everyone && !follows) {
  console.log(`Would go to ${people.filter((p) => !(finish ? whyNotFinish(p) : whyNotSent(p))).length} of ${people.length}, less anyone who's had it. Nothing sent.`);
} else {
  // Whoever Brevo has stopped reaching gets it another way, as in the morning.
  let avoid = new Set();
  let saidStop = new Set();
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!test && apiKey) {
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
    ...(follows ? { whyNot: (p) => whyNotFollower(p, saidStop) } : {}),
    ...(finish ? { whyNot: (p) => whyNotFinish(p, { saidStop, missed: avoid }), render: (p) => renderFinish(p, site) } : {}),
    claim: (person) => claimUpdateEmail(site, id, person),
    release: (person) => releaseUpdateEmail(site, id, person),
  }).finally(closeSmtp);
  if (failed) process.exitCode = 1;
}
