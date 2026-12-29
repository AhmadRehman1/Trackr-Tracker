// The evening email (18:00 London): one short email to anyone with an
// online test or interview tomorrow (the date on their tracker), with the
// site's drills for the firm's test, anything they follow that closes
// tomorrow, and anything they follow that a refresh saw open today ("Tell me
// when it opens": some close within days, so it doesn't wait for the morning).
// Sent by the Worker itself, from what the database holds, so it
// doesn't wait on the daily run. Everyone gets it whatever their email
// setting (as Settings says), unless their emails are off or they haven't
// opened their link yet; at most once a day each (reminder_emails).
import { drillsFor } from "../../src/firm-drills.js";
import { canSend, send } from "./mail.js";
import { C, FONT, card, cardRow, esc, firmName, layout, link, rowHead, sectionHead, urgentText } from "../../src/email-kit.js";
import { day } from "./seo.js";
const LONDON = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const londonDate = (date) => LONDON.format(date);
const londonHour = (date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(date));

/** True at 18:00-18:59 in London: when the evening reminders go (the 17:00 and 18:00 UTC crons). */
export function isLondonEveningTime(date) {
  return londonHour(date) === 18;
}

export { drillsFor };

const WHAT = { online_test: "Online test due tomorrow", interview: "Interview tomorrow", closes: "Closes tomorrow" };
/** What's said beside one: for one that's just opened, when it closes, if it says. */
const said = (i) => WHAT[i.what] ?? (i.closes ? `Closes ${i.closes}` : "Open now");

/** One person's evening email: { subject, text, html }. `items` are { company, title, url, what, drills, closes }. */
export function reminderEmail({ name, items, origin, token }) {
  const opened = items.filter((i) => i.what === "opened");
  const due = items.filter((i) => i.what !== "opened");
  const tests = items.filter((i) => i.what === "online_test");
  const tomorrow = due.length === 1 ? (due[0].what === "closes" ? `${due[0].company} closes` : `your ${due[0].company} ${due[0].what === "interview" ? "interview" : "test"}`) : `${due.length} things for your applications`;
  const firms = [...new Set(opened.map((i) => i.company))];
  const news = firms.length === 1 ? `${firms[0]} has just opened` : `${opened.length} programmes you follow have just opened`;
  const subject = !due.length ? news : `Tomorrow: ${tomorrow}${opened.length ? `, and ${news}` : ""}`;
  const tracker = `${origin}/#t=${token}`;
  const stop = `${tracker}&stop=1`;
  const hello = name ? `Hi ${name},` : "Hi,";
  const soon = "You asked us to tell you. Many firms read applications as they arrive, so it’s worth applying soon.";
  const lede = !due.length ? soon : tests.length ? "Here’s what’s on tomorrow, with practice for the test." : "Here’s what’s on tomorrow.";
  // A link to them all only when there are more than the ones named.
  const more = (d) => d.count > d.drills.length;
  const text = [
    hello,
    "",
    lede,
    ...[...due, ...opened].flatMap((i, n) => [
      ...(due.length && n === due.length ? ["", "Just opened", soon] : []),
      "",
      `${i.company}: ${i.title}`,
      `  ${said(i)}`,
      ...(i.drills ? [`  Practise: ${i.drills.drills.map((d) => `${d.name} (${origin}/practice/${d.slug})`).join(", ")}`, ...(more(i.drills) ? [`  All ${i.drills.count} for ${i.drills.firm}: ${origin}/practice#firm-${i.drills.slug}`] : [])] : []),
      ...(["closes", "opened"].includes(i.what) && i.url ? [`  Apply: ${i.url}`] : []),
    ]),
    "",
    `Your tracker: ${tracker}`,
    `Change or stop these emails: ${stop}`,
    "",
  ].join("\n");
  const row = (i, n) => {
    const left = `${firmName(i.company)}
<div style="margin-top:2px;font-size:15px;line-height:22px;">${i.url ? link(i.url, i.title) : `<span class="t-ink" style="color:${C.ink};">${esc(i.title)}</span>`}</div>`;
    const right = i.what === "opened" && !["today", "tomorrow"].includes(i.closes) ? `<span class="t-muted" style="color:${C.muted};">${esc(said(i))}</span>` : urgentText(said(i));
    // The drills go under the whole row, not squeezed beside the date.
    const drills = i.drills
      ? `<div class="t-muted" style="margin-top:8px;font-size:13px;line-height:20px;color:${C.muted};font-family:${FONT};">Practise here: ${i.drills.drills.map((d) => link(`${origin}/practice/${d.slug}`, d.name)).join(" &middot; ")}${more(i.drills) ? ` &middot; ${link(`${origin}/practice#firm-${i.drills.slug}`, `All ${i.drills.count} for ${i.drills.firm}`)}` : ""}</div>`
      : "";
    return cardRow(rowHead(left, right) + drills, { first: n === 0 });
  };
  const gap = `<tr><td style="padding:20px 0 0;"></td></tr>`;
  // One thing, just opened: the button goes to it, and the tracker's link to the foot.
  const apply = !due.length && opened.length === 1 ? opened[0].url : null;
  const html = layout({
    title: subject,
    preheader: items.map((i) => `${i.company}: ${i.what === "opened" ? "just opened" : said(i).toLowerCase()}`).join(" · "),
    brandImage: `${origin}/brand.png`,
    masthead: { label: due.length ? "Tomorrow" : "Just opened", headline: subject.replace(/^Tomorrow: (.)/, (_, c) => c.toUpperCase()), lede: `${esc(hello.replace(/,$/, "."))} ${esc(lede)}`, button: apply ? [apply, "Apply now"] : [tracker, "Open your tracker"] },
    body: (due.length ? gap + card(due.map(row)) + (opened.length ? sectionHead({ title: "Just opened", count: opened.length, note: soon }) : "") : gap) + (opened.length ? card(opened.map(row)) : ""),
    footer: [apply && link(tracker, "Open your tracker", { weight: 600 }), due.length ? "From the dates on your tracker." : "From what you follow on your tracker.", link(stop, "Change or stop these emails", { tone: "muted", underline: true })].filter(Boolean),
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
  // Told it had opened less than two months ago: not again, should a site's listing go to and fro.
  const again = londonDate(new Date(date.getTime() - 60 * 24 * 60 * 60_000));
  const { results } = await db
    .prepare(
      `SELECT pe.id AS pid, pe.email, pe.name, pe.token, pr.key, pr.status, pr.next_step, pr.follow, l.data,
              (l.opened_on = ?2 AND COALESCE(pr.opened_told, '') < ?3) AS just_opened
       FROM progress pr JOIN people pe ON pe.id = pr.person_id JOIN listings l ON l.key = pr.key
       WHERE pe.active = 1 AND pe.emails_off = 0 AND (pe.source != 'signup' OR pe.confirmed_at IS NOT NULL)
         AND ((pr.status IN ('online_test', 'interview') AND pr.next_step = ?1)
           OR (pr.follow = 1 AND pr.status = 'not_started' AND l.active = 1
             AND (json_extract(l.data, '$.deadline') = ?1 OR (l.opened_on = ?2 AND COALESCE(pr.opened_told, '') < ?3))))
       ORDER BY pe.id`,
    )
    .bind(tomorrow, today, again)
    .all();
  const byPerson = new Map();
  for (const r of results) {
    const l = JSON.parse(r.data);
    const what = r.next_step === tomorrow && ["online_test", "interview"].includes(r.status) ? r.status : r.just_opened ? "opened" : "closes";
    const closes = !l.deadline ? null : l.deadline <= today ? "today" : l.deadline === tomorrow ? "tomorrow" : day(l.deadline).replace(/ \d{4}$/, "");
    if (!byPerson.has(r.pid)) byPerson.set(r.pid, { person: r, items: [] });
    byPerson.get(r.pid).items.push({ company: l.company, title: l.title, url: /^https:\/\//.test(l.url ?? "") ? l.url : null, what, closes, key: r.key, drills: what === "online_test" ? drillsFor(l.company) : null });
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
      const told = items.filter((i) => i.what === "opened").map((i) => i.key);
      // Sent either way: at worst the morning's email says it again.
      if (told.length)
        await db
          .prepare("UPDATE progress SET opened_told = ?1 WHERE person_id = ?2 AND key IN (SELECT value FROM json_each(?3))")
          .bind(today, person.pid, JSON.stringify(told))
          .run()
          .catch((err) => console.error("opened_told", err));
    } catch (err) {
      failed++;
      console.error(`Evening reminder to ${person.email.replace(/^(.).*@/, "$1***@")} failed: ${err.message}`);
      // Not sent: free the day, so a retry can try again.
      await db.prepare("DELETE FROM reminder_emails WHERE day = ?1 AND person_id = ?2").bind(today, person.pid).run().catch(() => {});
    }
  }
  return { people: byPerson.size, sent, failed };
}
