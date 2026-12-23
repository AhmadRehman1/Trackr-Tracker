// The one-off email about what's changed on the site: the newest entry in
// site/app/src/lib/whats-new.js, once per person ever. It isn't part of the
// morning run: the owner starts it (.github/workflows/send-update.yml), to
// themselves first and then to everyone.
//
// It goes to people whose regular emails are on. Not to anyone who turned
// them off, who hasn't opened the link we emailed them (it may not be their
// address), or who asked to hear only about programmes they follow.
import { UPDATES } from "../site/app/src/lib/whats-new.js";
import { C, card, cardRow, esc, layout, link } from "./email-kit.js";
import { maskAddress, sendWithRetry, unsubscribeHeaders } from "./notify.js";
import { personLink } from "./site.js";

/** Why someone isn't sent it, or null if they are. */
export function whyNotSent(person) {
  if (!person.active) return "removed";
  if (person.emailsOn === false) return "turned emails off";
  if (person.source === "signup" && person.confirmed === false) return "haven't opened the link we emailed them";
  if (person.frequency === "follows") return "only want what they follow";
  return null;
}

export function renderUpdate(person, site, update = UPDATES[0]) {
  const tracker = personLink(site, person);
  const all = `${site.url}/whats-new`;
  const stop = `${tracker}&stop=1`;
  const hello = person.name ? `Hi ${person.name}. ` : "";
  const once = "This is a one-off email about changes to the site. Your usual emails carry on as they were.";
  const why = `You’re getting this because you have a tracker at ${new URL(site.url).host} with emails switched on.`;
  const rows = update.items.map((item, i) =>
    cardRow(
      `<div class="t-ink" style="font-size:17px;line-height:24px;font-weight:700;color:${C.ink};">${esc(item.title)}</div>
<p class="t-muted" style="margin:6px 0 0;font-size:15px;line-height:23px;color:${C.muted};">${esc(item.text)}${item.link ? ` ${link(site.url + item.link[0], item.link[1], { weight: 600 })}` : ""}</p>`,
      { first: i === 0 },
    ),
  );
  return {
    subject: update.subject,
    text: [
      `${hello}${update.lede}`,
      ...update.items.map((item) => `${item.title.toUpperCase()}\n${item.text}${item.link ? `\n${site.url}${item.link[0]}` : ""}`),
      `Open your tracker: ${tracker}`,
      `This list on the site: ${all}`,
      `Something not working, or missing? Reply to this email.`,
      `${once} ${why}`,
      `Stop these emails: ${stop}`,
    ].join("\n\n") + "\n",
    html: layout({
      title: update.title,
      preheader: update.lede,
      brandImage: `${site.url}/brand.png`,
      masthead: { label: "What’s new", headline: update.title, lede: `${esc(hello)}${esc(update.lede)}`, button: [tracker, "Open your tracker"] },
      body: `<tr><td style="font-size:0;line-height:0;height:24px;">&nbsp;</td></tr>
${card(rows)}<tr><td class="t-pad" style="padding:20px 4px 0;"><p class="t-muted" style="margin:0;font-size:15px;line-height:23px;color:${C.muted};">Something not working, or missing? Reply to this email. ${link(all, "See this list on the site", { weight: 600 })}</p></td></tr>
`,
      footer: [esc(once), esc(why), link(stop, "Stop these emails", { tone: "muted", underline: true })],
    }),
    ...(person.unsubscribeKey ? { headers: unsubscribeHeaders(`${site.url}/api/unsubscribe/${person.unsubscribeKey}`) } : {}),
  };
}

/**
 * Sends it to `people`: everyone who should have it, or with `onlyOwner`
 * just the owner, as a test that doesn't count. `claim(person)` says
 * whether they're still to be sent it, and records that they have been;
 * `release(person)` takes that back if it couldn't be sent. If a claim can't
 * be made nobody is emailed on a guess: a second copy is worse than none.
 */
export async function sendUpdate({ people, site, onlyOwner = false, claim, release, avoid = new Set(), send = sendWithRetry, log = console.log, update = UPDATES[0] }) {
  const result = { sent: 0, already: 0, failed: 0 };
  if (onlyOwner) {
    const owner = people.find((p) => p.owner);
    if (!owner) throw new Error("There's no owner to send the test to");
    const email = renderUpdate(owner, site, update);
    await send({ ...email, subject: `[Test] ${email.subject}` }, owner.email);
    log(`Sent the test to ${maskAddress(owner.email)}.`);
    return { ...result, sent: 1 };
  }
  const left = new Map();
  for (const person of people) {
    const why = whyNotSent(person);
    if (why) {
      left.set(why, (left.get(why) ?? 0) + 1);
      continue;
    }
    if (!(await claim(person))) {
      result.already++;
      continue;
    }
    try {
      await send(renderUpdate(person, site, update), person.email, avoid.has(person.email.toLowerCase()) ? ["brevo"] : []);
      result.sent++;
    } catch (err) {
      result.failed++;
      log(`Warning: couldn't email ${maskAddress(person.email)}: ${err.message}`);
      await release(person).catch((e) => log(`Warning: and couldn't take back the record that they'd been sent it: ${e.message}`));
    }
  }
  log(`Sent to ${result.sent}. ${result.already} had it already, ${result.failed} couldn't be sent.`);
  for (const [why, n] of left) log(`  Not sent to ${n}: ${why}.`);
  return result;
}
