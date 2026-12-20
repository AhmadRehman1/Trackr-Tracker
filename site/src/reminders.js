// The evening reminder (18:00 London): one short email to anyone with an
// online test or interview tomorrow (the date on their tracker), with the
// site's drills for the firm's test, and anything they follow that closes
// tomorrow. Sent by the Worker itself, from what the database holds, so it
// doesn't wait on the daily run. Everyone gets it whatever their email
// setting (as Settings says), unless their emails are off or they haven't
// opened their link yet; at most once a day each (reminder_emails).
import { FIRMS } from "../../src/firm-tests.js";
import { drillsForFirm } from "../app/src/lib/drills.js";
import { canSend, send } from "./mail.js";
import { C, FONT, button, card, cardRow, esc, layout, link, rowHead } from "../../src/email-kit.js";
const LONDON = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const londonDate = (date) => LONDON.format(date);
const londonHour = (date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(date));

/** True at 18:00-18:59 in London: when the evening reminders go (the 17:00 and 18:00 UTC crons). */
export function isLondonEveningTime(date) {
  return londonHour(date) === 18;
}

/** The firm's drills on this site, for a test: [{ slug, name }] (up to three), and its id on /practice. */
export function drillsFor(company) {
  const firm = FIRMS.find((f) => f.match.test(company ?? ""));
  const drills = firm ? drillsForFirm(firm) : [];
  if (!drills.length) return null;
  const slug = firm.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return { firm: firm.name, slug, count: drills.length, drills: drills.slice(0, 3).map((d) => ({ slug: d.slug, name: d.name })) };
}

const WHAT = { online_test: "Online test due tomorrow", interview: "Interview tomorrow", closes: "Closes tomorrow" };

/** One person's reminder: { subject, text, html }. `items` are { company, title, url, what, drills }. */
export function reminderEmail({ name, items, origin, token }) {
  const tests = items.filter((i) => i.what === "online_test");
  const subject =
    items.length === 1
      ? `Tomorrow: ${items[0].what === "closes" ? `${items[0].company} closes` : `your ${items[0].company} ${items[0].what === "interview" ? "interview" : "test"}`}`
      : `Tomorrow: ${items.length} things for your applications`;
  const tracker = `${origin}/#t=${token}`;
  const stop = `${tracker}&stop=1`;
  const hello = name ? `Hi ${name},` : "Hi,";
  const lede = tests.length ? "Here’s what’s on tomorrow, with practice for the test." : "Here’s what’s on tomorrow.";
  const text = [
    hello,
    "",
    lede,
    ...items.flatMap((i) => [
      "",
      `${i.company}: ${i.title}`,
      `  ${WHAT[i.what]}`,
      ...(i.drills ? [`  Practise: ${i.drills.drills.map((d) => `${d.name} (${origin}/practice/${d.slug})`).join(", ")}`, `  All ${i.drills.count} for ${i.drills.firm}: ${origin}/practice#firm-${i.drills.slug}`] : []),
      ...(i.what === "closes" && i.url ? [`  Apply: ${i.url}`] : []),
    ]),
    "",
    `Your tracker: ${tracker}`,
    `Change or stop these emails: ${stop}`,
    "",
  ].join("\n");
  const rows = items.map((i, n) => {
    const left = `<div class="t-ink" style="font-size:16px;line-height:22px;font-weight:700;color:${C.ink};">${esc(i.company)}</div>
<div style="margin-top:2px;font-size:15px;line-height:22px;">${i.url ? link(i.url, i.title) : `<span class="t-ink" style="color:${C.ink};">${esc(i.title)}</span>`}</div>`;
    const right = `<span class="t-alert" style="font-size:13px;line-height:22px;font-weight:700;color:${C.alert};">${esc(WHAT[i.what])}</span>`;
    // The drills go under the whole row, not squeezed beside the date.
    const drills = i.drills
      ? `<div class="t-muted" style="margin-top:8px;font-size:13px;line-height:20px;color:${C.muted};font-family:${FONT};">Practise here: ${i.drills.drills.map((d) => link(`${origin}/practice/${d.slug}`, d.name)).join(" &middot; ")} &middot; ${link(`${origin}/practice#firm-${i.drills.slug}`, `All ${i.drills.count} for ${i.drills.firm}`)}</div>`
      : "";
    return cardRow(rowHead(left, right) + drills, { first: n === 0 });
  });
  const html = layout({
    title: subject,
    preheader: items.map((i) => `${i.company}: ${WHAT[i.what].toLowerCase()}`).join(" · "),
    brandImage: `${origin}/brand.png`,
    masthead: { label: "Tomorrow", headline: subject.replace(/^Tomorrow: (.)/, (_, c) => c.toUpperCase()), lede: `${esc(hello.replace(/,$/, "."))} ${esc(lede)}` },
    body: `<tr><td style="padding:28px 0 0;"></td></tr>${card(rows)}<tr><td class="t-pad" style="padding:24px 2px 0;">${button(tracker, "Open your tracker")}</td></tr>`,
    footer: ["From the dates on your tracker.", link(stop, "Change or stop these emails", { tone: "muted", underline: true })],
  });
  return { subject, text, html };
}

/**
 * At 18:00 London: everyone's reminders for tomorrow, each person claimed
 * once a day before sending. Returns { people, sent, failed } for the
 * scheduler's record.
 */
export async function eveningReminders(env, date, origin) {
  const db = env.DB;
  if (!db || !canSend(env, "digest")) return { people: 0, sent: 0, failed: 0, reason: "not set up" };
  const today = londonDate(date);
  const tomorrow = londonDate(new Date(date.getTime() + 24 * 60 * 60_000));
  const { results } = await db
    .prepare(
      `SELECT pe.id AS pid, pe.email, pe.name, pe.token, pr.status, pr.next_step, pr.follow, l.data
       FROM progress pr JOIN people pe ON pe.id = pr.person_id JOIN listings l ON l.key = pr.key
       WHERE pe.active = 1 AND pe.emails_off = 0 AND (pe.source != 'signup' OR pe.confirmed_at IS NOT NULL)
         AND ((pr.status IN ('online_test', 'interview') AND pr.next_step = ?1)
           OR (pr.follow = 1 AND pr.status = 'not_started' AND l.active = 1 AND json_extract(l.data, '$.deadline') = ?1))
       ORDER BY pe.id`,
    )
    .bind(tomorrow)
    .all();
  const byPerson = new Map();
  for (const r of results) {
    const l = JSON.parse(r.data);
    const what = r.next_step === tomorrow && ["online_test", "interview"].includes(r.status) ? r.status : "closes";
    if (!byPerson.has(r.pid)) byPerson.set(r.pid, { person: r, items: [] });
    byPerson.get(r.pid).items.push({ company: l.company, title: l.title, url: /^https:\/\//.test(l.url ?? "") ? l.url : null, what, drills: what === "online_test" ? drillsFor(l.company) : null });
  }
  let sent = 0;
  let failed = 0;
  for (const { person, items } of byPerson.values()) {
    // Tests and interviews first.
    items.sort((a, b) => (a.what === "closes") - (b.what === "closes"));
    const { meta } = await db.prepare("INSERT INTO reminder_emails (day, person_id) VALUES (?1, ?2) ON CONFLICT DO NOTHING").bind(today, person.pid).run();
    if (!meta?.changes) continue;
    try {
      await send(env, "digest", { to: person.email, ...reminderEmail({ name: person.name, items, origin, token: person.token }) });
      sent++;
    } catch (err) {
      failed++;
      console.error(`Evening reminder to ${person.email.replace(/^(.).*@/, "$1***@")} failed: ${err.message}`);
      // Not sent: free the day, so a retry can try again.
      await db.prepare("DELETE FROM reminder_emails WHERE day = ?1 AND person_id = ?2").bind(today, person.pid).run().catch(() => {});
    }
  }
  return { people: byPerson.size, sent, failed };
}
