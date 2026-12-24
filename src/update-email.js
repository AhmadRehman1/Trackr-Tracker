// The one-off email about what's changed on the site: the newest entry in
// site/app/src/lib/whats-new.js, once per person ever. It isn't part of the
// morning run: the owner starts it (.github/workflows/send-update.yml), to
// themselves first and then to everyone.
//
// It goes to people whose regular emails are on. Not to anyone who turned
// them off, who hasn't opened the link we emailed them (it may not be their
// address), or who asked to hear only about programmes they follow.
import { UPDATES } from "../site/app/src/lib/whats-new.js";
import { C, FONT, card, cardRow, esc, layout, link } from "./email-kit.js";
import { finishEmail } from "./link-email.js";
import { maskAddress, sendWithRetry, unsubscribeHeaders } from "./notify.js";
import { personLink } from "./site.js";

/** Why someone isn't sent it, or null if they are. `saidStop`: addresses that marked an email as spam or stopped them in Brevo. */
export function whyNotSent(person, saidStop = new Set()) {
  if (!person.active) return "removed";
  if (person.emailsOn === false) return "turned emails off";
  if (saidStop.has(person.email.toLowerCase())) return "marked an email as spam, or stopped them in Brevo";
  if (person.source === "signup" && person.confirmed === false) return "haven't opened the link we emailed them";
  if (person.frequency === "follows") return "only want what they follow";
  return null;
}

/**
 * The same email, only for those who chose to hear just about programmes
 * they follow. The owner has to ask for this one by name: it's never part of "everyone".
 */
export const whyNotFollower = (person, saidStop) => (person.frequency === "follows" ? whyNotSent({ ...person, frequency: "weekly" }, saidStop) : "not only following programmes");

/** The one reminder to someone who signed up and never opened their link: what it's recorded as, so nobody ever gets a second. */
export const FINISH_ID = "2026-12-finish-signup";
const DAY_MS = 86_400_000;

/** Why someone isn't sent that reminder, or null. `missed`: addresses that turned an email away, so probably mistyped. */
export function whyNotFinish(person, { saidStop = new Set(), missed = new Set(), now = Date.now() } = {}) {
  if (!person.active) return "removed";
  if (person.source !== "signup" || person.confirmed !== false) return "have opened their link";
  if (person.emailsOn === false) return "turned emails off";
  const address = person.email.toLowerCase();
  if (saidStop.has(address)) return "marked an email as spam, or stopped them in Brevo";
  if (missed.has(address)) return "their address turned an email away";
  if (now - Date.parse(person.welcomedAt ?? 0) < DAY_MS) return "signed up in the last day";
  return null;
}

export function renderFinish(person, site) {
  return { ...finishEmail(personLink(site, person), person.name, person.welcomedAt), ...(person.unsubscribeKey ? { headers: unsubscribeHeaders(`${site.url}/api/unsubscribe/${person.unsubscribeKey}`) } : {}) };
}

const LIGHTS = { lit: "#FFC061", hot: "#F0452B", dim: "#7E99A2" };

/** What the lights mean: a small square beside each line, as on the site. */
const keyRows = (key) =>
  `<tr><td class="t-pad" style="padding:0 4px 20px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${key
    .map(([light, words]) => `<tr><td valign="middle" style="padding:4px 10px 4px 0;"><div style="width:12px;height:12px;border-radius:2px;background:${LIGHTS[light]};font-size:0;line-height:0;">&nbsp;</div></td><td class="t-ink" style="padding:4px 0;font-family:${FONT};font-size:15px;line-height:22px;color:${C.ink};">${esc(words)}</td></tr>`)
    .join("")}</table></td></tr>
`;

// "2026-12-24", whatever the machine's own time zone.
const LONDON_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

const gap = (height) => `<tr><td style="font-size:0;line-height:0;height:${height}px;">&nbsp;</td></tr>\n`;

function itemHtml(site, item) {
  return `<div class="t-ink" style="font-size:${item.picture ? "20px;line-height:26px;letter-spacing:-0.02em" : "17px;line-height:24px"};font-weight:700;color:${C.ink};">${esc(item.title)}</div>
<p class="t-muted" style="margin:6px 0 0;font-size:15px;line-height:23px;color:${C.muted};">${esc(item.text)}${item.link ? ` ${link(site.url + item.link[0], item.link[1], { weight: 600 })}` : ""}</p>`;
}

/** One with a picture: a card of its own, the picture (a link too) across its top. */
function pictureCard(site, item) {
  const { src, alt, width, height } = item.picture;
  const shown = 600;
  const img = `<img src="${site.url}${src}" width="${shown}" height="${Math.round((height * shown) / width)}" alt="${esc(alt)}" border="0" style="display:block;width:100%;height:auto;border-radius:11px 11px 0 0;background:#05161c;color:#eaf2f2;font-family:${FONT};font-size:14px;line-height:20px;">`;
  // Not a cardRow(): phones give those a margin at the sides, and the picture goes to the edges.
  return card([`<tr><td style="padding:0;">${item.link ? `<a href="${site.url}${item.link[0]}" style="text-decoration:none;">${img}</a>` : img}</td></tr>`, cardRow(itemHtml(site, item), { first: true, pad: "18px 20px 20px" })]) + gap(16);
}

export function renderUpdate(person, site, update = UPDATES[0], now = new Date()) {
  const greeting = update.greeting && LONDON_DAY.format(now) <= update.greeting.until ? update.greeting : null;
  const tracker = personLink(site, person);
  const all = `${site.url}/whats-new`;
  const stop = `${tracker}&stop=1`;
  const hello = person.name ? `Hi ${person.name}. ` : "";
  const [to, words] = update.button ? [site.url + update.button[0], update.button[1]] : [tracker, "Open your tracker"];
  const once = "This is a one-off email about changes to the site. Your usual emails carry on as they were.";
  const why = `You’re getting this because you have a tracker at ${new URL(site.url).host} with emails switched on.`;
  const pictured = update.items.filter((item) => item.picture);
  const rest = update.items.filter((item) => !item.picture);
  return {
    subject: update.subject,
    text: [
      ...(greeting ? [`${greeting.top}.`] : []),
      `${hello}${update.lede}`,
      ...(update.key ? [update.key.map(([, line]) => `${line}.`).join("\n")] : []),
      ...(update.button ? [`${words}: ${to}`] : []),
      ...update.items.map((item) => `${item.title.toUpperCase()}\n${item.text}${item.link ? `\n${site.url}${item.link[0]}` : ""}`),
      `Open your tracker: ${tracker}`,
      `This list on the site: ${all}`,
      `Something not working, or missing? Reply to this email.`,
      ...(greeting ? [greeting.end] : []),
      `${once} ${why}`,
      `Stop these emails: ${stop}`,
    ].join("\n\n") + "\n",
    html: layout({
      title: update.title,
      preheader: update.lede,
      brandImage: `${site.url}/brand.png`,
      masthead: { label: greeting ? greeting.top : "What’s new", headline: update.title, lede: `${esc(hello)}${esc(update.lede)}`, button: [to, words] },
      body: `${gap(24)}${update.key ? keyRows(update.key) : ""}${pictured.map((item) => pictureCard(site, item)).join("")}${rest.length ? card(rest.map((item, i) => cardRow(itemHtml(site, item), { first: i === 0 }))) : ""}<tr><td class="t-pad" style="padding:20px 4px 0;"><p class="t-muted" style="margin:0;font-size:15px;line-height:23px;color:${C.muted};">Something not working, or missing? Reply to this email. ${link(tracker, "Open your tracker", { weight: 600 })} or ${link(all, "see this list on the site", { weight: 600 })}.</p>${greeting ? `<p class="t-ink" style="margin:20px 0 0;font-size:17px;line-height:25px;font-weight:700;color:${C.ink};">${esc(greeting.end)}</p>` : ""}</td></tr>
`,
      footer: [esc(once), esc(why), link(stop, "Stop these emails", { tone: "muted", underline: true })],
    }),
    ...(person.unsubscribeKey ? { headers: unsubscribeHeaders(`${site.url}/api/unsubscribe/${person.unsubscribeKey}`) } : {}),
  };
}

/**
 * Sends it to `people`: everyone who should have it, or with `onlyOwner`
 * just the owner, as a test that doesn't count. `whyNot` and `render` are for
 * the reminder and the followers above; the rest is the same for all three. `claim(person)` says
 * whether they're still to be sent it, and records that they have been;
 * `release(person)` takes that back if it couldn't be sent. If a claim can't
 * be made nobody is emailed on a guess: a second copy is worse than none.
 */
export async function sendUpdate({ people, site, onlyOwner = false, claim, release, avoid = new Set(), saidStop = new Set(), send = sendWithRetry, log = console.log, update = UPDATES[0], whyNot = (p) => whyNotSent(p, saidStop), render = (p) => renderUpdate(p, site, update) }) {
  const result = { sent: 0, already: 0, failed: 0 };
  if (onlyOwner) {
    const owner = people.find((p) => p.owner);
    if (!owner) throw new Error("There's no owner to send the test to");
    const email = render(owner);
    await send({ ...email, subject: `[Test] ${email.subject}` }, owner.email);
    log(`Sent the test to ${maskAddress(owner.email)}.`);
    return { ...result, sent: 1 };
  }
  const left = new Map();
  for (const person of people) {
    const why = whyNot(person);
    if (why) {
      left.set(why, (left.get(why) ?? 0) + 1);
      continue;
    }
    if (!(await claim(person))) {
      result.already++;
      continue;
    }
    try {
      await send(render(person), person.email, avoid.has(person.email.toLowerCase()) ? ["brevo"] : []);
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
