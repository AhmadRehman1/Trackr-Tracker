import { NUDGE_DAYS } from "./personal.js";
import { linkEmail } from "./link-email.js";
import { daysUntil, formatDate, today } from "./dates.js";
import { describeApplication } from "./application.js";
import { drillsFor } from "./firm-drills.js";
import { WIDE_KINDS } from "../site/app/src/lib/tags.js";
import { C, FONT, NIGHT, card, cardRow, esc, firmName, label, layout, link, rowHead, sectionHead, towers, urgentText } from "./email-kit.js";

export { BRAND } from "./email-kit.js";

// Renders the morning email (and the weekly roundup, the opening alerts and
// the first update), in the layout every email shares (src/email-kit.js).

const SOON_DAYS = 7;

/**
 * One-off notes: each goes in the emails sent on its own day (London time)
 * and in no others. `path` is a page on the site, linked from the note.
 * `weekly: true` puts it in that day's weekly roundups only (for the readers
 * the daily emails' note didn't reach). `only: "finance"` is for people whose
 * emails cover just that list, and `opens: "lists"` links to their own
 * tracker with Settings open at "Your lists" (site/app/src/App.jsx).
 */
const MORE_LISTS = {
  only: "finance",
  title: "New: UK Tech, UK Law and UK Engineering",
  text: "You’re on UK Finance, so that’s all your emails cover. Add any of the other three lists and you’ll get those too, including first-year schemes at more than 20 law firms.",
  opens: "lists",
  linkText: "Choose your lists",
};
export const NOTES = [
  // On 29 Dec 2026, three days after the other lists arrived, 2 of the 67 people emailed had UK Law.
  { on: "2026-12-30", ...MORE_LISTS },
  { on: "2027-01-04", weekly: true, ...MORE_LISTS },
  {
    on: "2026-12-19",
    title: "New: online test practice",
    text: "Free timed drills for the tests firms send: numerical, verbal and logical reasoning, situational judgement, trading maths and games. Pick your firm to see which test it usually sends, and the drills that train it. Your scores stay on your device.",
    path: "/practice",
    linkText: "Practise your firm’s test",
  },
  {
    on: "2026-12-21",
    weekly: true,
    title: "New: online test practice",
    text: "Free timed drills for the tests firms send: numerical, verbal and logical reasoning, situational judgement, trading maths and games. Pick your firm to see which test it usually sends, and the drills that train it. Your scores stay on your device.",
    path: "/practice",
    linkText: "Practise your firm’s test",
  },
];

/** Today's one-off note, if there is one, with its full link. `sectors`: the person's lists, when it's their own email. */
export function noteFor(now, trackerUrl, notes = NOTES, { weekly = false, sectors = null } = {}) {
  const note = notes.find((n) => n.on === today(now) && (!n.weekly || weekly) && (!n.only || sectors?.join() === n.only));
  if (!note) return null;
  if (note.opens) return { ...note, url: `${trackerUrl}&${note.opens}=1` };
  const site = /^https:\/\/(?!github\.com)/.test(trackerUrl ?? "") ? new URL(trackerUrl).origin : "https://ahmadstrackr.me";
  return { ...note, url: `${site}${note.path}` };
}

// Listing types, in the order they're shown, with the kinds each covers.
// The ids match the website's type filters and each person's email settings.
export const TYPE_GROUPS = [
  { id: "spring", title: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", title: "Insight days & programmes", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "work", title: "Work experience & internships", kinds: ["Work experience", "Internship"] },
  { id: "events", title: "Events", kinds: ["Event"] },
  // Mostly for penultimate-year students: each person chooses whether to hear about them.
  { id: "internships", title: "Summer & off-cycle internships", kinds: ["Summer internship", "Off-cycle internship", "Vacation scheme"] },
  { id: "placements", title: "Placement years", kinds: ["Placement"] },
];

export function typeGroupOf(entry) {
  return TYPE_GROUPS.find((g) => g.kinds.includes(entry.kind)) ?? TYPE_GROUPS[1];
}

// "Coming up": applications closing within two weeks, or events this week.
// How many rows an email shows before "and N more on your tracker": there
// are hundreds of internships and placements, and an email isn't the place
// to read them all.
const MAX_WIDE_GROUP = 10;
// Every other section too, as a safety net: no section is ever a wall of listings.
const MAX_GROUP = 15;
// A firm's same programme in several towns ("Placement - Torquay", "... - Poole"),
// shown once with how many places, if there are at least this many.
const SAME_IN_MANY_PLACES = 3;
const MAX_COMING_UP = 10;
const WIDE_TYPES = ["internships", "placements"];

const COMING_UP_DEADLINE_DAYS = 14;
const COMING_UP_EVENT_DAYS = 7;

export function isComingUp(entry, now = new Date()) {
  if (entry.deadline) return daysUntil(entry.deadline, now) <= COMING_UP_DEADLINE_DAYS;
  if (entry.eventDate) return daysUntil(entry.eventDate, now) <= COMING_UP_EVENT_DAYS;
  return false;
}

/**
 * The email only shows what needs attention: new listings (in full), and
 * of the earlier ones not yet ticked off, those coming up soon (compact).
 * Everything else is summarised as counts, with a link to the checklist.
 *
 * `sections` is [{ name, sourceId, firstScan, entries }] of new listings,
 * each entry { company, title, url, kind, deadline, eventDate, details,
 * notOnTrackr, application }. `outstanding` is earlier listings that are
 * still open and not ticked off in the tracker issue (`trackerUrl`).
 * `trackerKind` is "issue" (the GitHub checklist) or "site" (the tracker
 * website, where everyone has their own link). `personal: false` is the
 * version for friends: it says who added them, and without a tracker link
 * of their own it doesn't mention ticking off. `welcome` is an optional
 * intro for someone's first email. `closing` is what this person follows
 * that closes soon (src/personal.js), shown first and nowhere else.
 * Returns { subject, text, html }.
 */
export function renderEmail({
  sections,
  outstanding = [],
  closing = [],
  trackerUrl = null,
  trackerKind = "issue",
  warnings = [],
  reportUrl = null,
  personal = true,
  welcome = null,
  weekly = false,
  alertsOnly = false,
  brandImage = null,
  applications = null,
  stopUrl = null,
  sectors = null,
  whyNote = null,
  // The one-off notes to consider (NOTES); [] for none, as the product screenshot asks.
  notes = NOTES,
  now = new Date(),
}) {
  const fresh = sections.flatMap((s) =>
    s.entries.map((e) => ({
      ...e,
      sourceName: ["trackr", "opened", "followed", "saved", "first-years", "opening-soon"].includes(s.sourceId) ? null : s.name,
      // "Tell me when it opens": the person asked about these.
      ...(s.sourceId === "followed" ? { followed: true } : {}),
      // New, and matches a search they saved on the list.
      ...(s.sourceId === "saved" ? { saved: true } : {}),
      // Already listed, and just found to take first years (src/personal.js).
      ...(s.sourceId === "first-years" ? { firstYearNews: true } : {}),
      // Not open yet, and due to open within two weeks (weekly roundups, src/personal.js).
      ...(s.sourceId === "opening-soon" ? { openingSoon: true } : {}),
    })),
  );
  const followed = fresh.filter((e) => e.followed);
  const openingSoon = fresh.filter((e) => e.openingSoon).length;
  const others = fresh.length - followed.length - openingSoon;
  const groups = groupNew(fresh);
  const comingUp = outstanding.filter((e) => isComingUp(e, now)).sort(byDate);
  const later = outstanding.filter((e) => !isComingUp(e, now));
  // Three days before something they follow closes, the subject leads with it
  // (unless something else they follow has just opened). Not in a roundup,
  // where it's one of the week's figures.
  const inThree = weekly ? [] : closing.filter((e) => daysUntil(e.deadline, now) === NUDGE_DAYS);
  const nudge = inThree.length > 0 && followed.length === 0;
  const closingFirms = [...new Set(inThree.map((e) => e.company))];
  const ahead = comingUp.length + closing.length;
  const flagged = fresh.filter((e) => e.notOnTrackr).length;
  const urgent = [...fresh, ...closing, ...comingUp].filter((e) => isClosingSoon(e, now)).length;
  const firstChecks = sections.filter((s) => s.firstScan).map((s) => s.name);

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const reminders = applications?.reminders ?? [];
  const firmsFollowed = [...new Set(followed.map((e) => e.company))];
  const headline =
    firmsFollowed.length === 1
      ? `${firmsFollowed[0]} just opened`
      : firmsFollowed.length === 2
        ? `${firmsFollowed[0]} and ${firmsFollowed[1]} just opened`
        : firmsFollowed.length > 2
          ? `${firmsFollowed[0]}, ${firmsFollowed[1]} and ${firmsFollowed.length - 2} more you follow just opened`
        : nudge
      ? closingFirms.length === 1
        ? `${closingFirms[0]} closes in ${NUDGE_DAYS} days`
        : `${inThree.length} programmes you follow close in ${NUDGE_DAYS} days`
        : fresh.length - openingSoon > 0
      ? `${plural(fresh.length - openingSoon, "new opportunity", "new opportunities")}`
        : openingSoon > 0
      ? `${plural(openingSoon, "programme", "programmes")} expected to open in the next 2 weeks`
      : reminders.length === 1
        ? `${reminderLabel(reminders[0])}: ${reminders[0].company}`
        : reminders.length > 1
          ? `${reminders.length} next steps due soon`
          : ahead > 0
        ? `${ahead} coming up in the next 2 weeks`
        : `${plural(later.length, "opportunity", "opportunities")} still to do`;
  const highlights = [
    weekly && closing.length > 0 && `${closing.length} you follow closing soon`,
    followed.length > 0 && inThree.length > 0 && `${inThree.length} you follow closing in ${NUDGE_DAYS} days`,
    (followed.length > 0 || nudge) && others > 0 && plural(others, "new opportunity", "new opportunities"),
    openingSoon > 0 && fresh.length > openingSoon && `${openingSoon} expected to open soon`,
    (fresh.length > 0 || nudge) && reminders.length > 0 && plural(reminders.length, "next step due", "next steps due"),
    (fresh.length > 0 || nudge) && ahead > 0 && !alertsOnly && `${ahead} coming up`,
    flagged > 0 && `${flagged} at smaller firms`,
    // Not when the headline has already said it.
    urgent > 0 && !(nudge && urgent === inThree.length) && `${urgent} closing within ${SOON_DAYS} days`,
  ].filter(Boolean);
  // Nothing else in the email: the note goes under the headline, not in the section.
  const alone = alertsOnly && nudge && fresh.length === 0;
  const intro =
    alone
    ? yoursNote(closing)
    : alertsOnly && followed.length === 0 && fresh.length > 0
    ? "New, and a match for a search you saved."
    : alertsOnly && followed.length > 0
    ? `You asked us to tell you when ${followed.length === 1 ? "this" : "these"} opened.`
    : alertsOnly
    ? null
    : weekly
    ? "Your weekly roundup: everything new in the last 7 days, and what’s coming up."
    : firstChecks.length > 0
      ? `First check of ${firstChecks.join(", ")}, so this includes everything currently listed there.`
      : null;

  const words = trackerWords(trackerKind, personal || !!trackerUrl);
  const view = {
    edition: alertsOnly ? (followed.length ? "Opening alert" : fresh.length ? "Saved search" : "Tracker reminder") : welcome ? "Your first update" : weekly ? "Weekly roundup" : "Morning update",
    groups,
    closings: [...fresh, ...closing, ...comingUp],
    closing,
    closingNote: alone ? null : yoursNote(closing),
    comingUp,
    later,
    trackerUrl,
    words,
    headline,
    highlights,
    intro,
    welcome,
    brandImage,
    applications,
    warnings,
    reportUrl,
    personal,
    stopUrl,
    stopText: alertsOnly ? "Change or stop these emails" : weekly ? "Stop these weekly emails" : "Fewer emails? Switch to weekly, or stop them",
    whyNote,
    // Someone who only hears about what they follow isn't on a list to add to.
    note: noteFor(now, trackerUrl, notes, { weekly, sectors: alertsOnly ? null : sectors }),
    now,
  };
  return {
    subject: [headline, ...highlights].join(" · "),
    text: renderText(view),
    html: withinGmailLimit(view),
  };
}

// Gmail cuts an email off past 102 KB of HTML ("[Message clipped]"), hiding
// the bottom: the footer, with the links to change or stop these emails.
export const HTML_BUDGET = 95_000;

/** For the run's log: how big the day's emails were, and any Gmail would cut short. */
export function sizeLine(sizes) {
  const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;
  const over = sizes.filter((bytes) => bytes > HTML_BUDGET).length;
  const line = `Biggest email: ${kb(Math.max(...sizes))} of the ${kb(HTML_BUDGET)} we allow.`;
  return over ? `Warning: ${line} ${over} went over, so Gmail may have hidden the end of ${over === 1 ? "it" : "them"}.` : line;
}

/**
 * The HTML, shown in full if it fits; on a very big day, each group shows
 * fewer rows (the rest are "and N more on your tracker") until it does.
 */
function withinGmailLimit(view) {
  let html = renderHtml(view);
  for (let limit = 8; Buffer.byteLength(html) > HTML_BUDGET && limit >= 2; limit = Math.floor(limit / 2)) {
    html = renderHtml({ ...view, groups: view.groups.map((g) => ({ ...g, limit: Math.min(g.limit ?? g.entries.length, limit) })) });
  }
  return html;
}

/**
 * Human label for an entry's date: the application deadline if known
 * ("Closes in 3 days", "Closes 1 Nov"), else the event date ("Tomorrow",
 * "On 13 Oct").
 */
export function describeWhen(entry, now = new Date()) {
  if (entry.deadline) {
    const days = daysUntil(entry.deadline, now);
    if (days <= 0) return { label: "Closes today", urgent: true };
    if (days === 1) return { label: "Closes tomorrow", urgent: true };
    if (days <= SOON_DAYS) return { label: `Closes in ${days} days`, urgent: true };
    return { label: `Closes ${formatDate(entry.deadline, now)}`, urgent: false };
  }
  if (entry.eventDate) {
    const days = daysUntil(entry.eventDate, now);
    if (days <= 0) return { label: "Today", soon: true };
    if (days === 1) return { label: "Tomorrow", soon: true };
    if (days <= SOON_DAYS) return { label: `In ${days} days`, soon: true };
    return { label: `On ${formatDate(entry.eventDate, now)}` };
  }
  return null;
}

/** Soonest date first, undated last, then by firm. */
export function byDate(a, b) {
  const da = a.deadline ?? a.eventDate ?? "9999";
  const db = b.deadline ?? b.eventDate ?? "9999";
  return da.localeCompare(db) || a.company.localeCompare(b.company);
}

function isClosingSoon(entry, now) {
  return Boolean(entry.deadline) && daysUntil(entry.deadline, now) <= SOON_DAYS;
}

// New listings: firms not on The Trackr first (finding those is the point of
// the extra sources), then by type.
function groupNew(all) {
  const groups = [];
  // "Tell me when it opens": what they asked about comes first, on its own.
  const followed = all.filter((e) => e.followed).sort(byDate);
  if (followed.length > 0) {
    groups.push({ title: "Opened, as you asked", highlight: true, entries: followed });
  }
  // Then what matches the searches they saved.
  const saved = all.filter((e) => e.saved && !e.followed).sort(byDate);
  if (saved.length > 0) {
    const names = [...new Set(saved.map((e) => e.savedSearch))];
    groups.push({ title: "New for your saved searches", note: `${names.join("; ")}. Remove a search on the list to stop these`, highlight: true, entries: saved });
  }
  // Internships already listed that we've just found take first years: news to a first year.
  const firstYears = all.filter((e) => e.firstYearNews && !e.followed && !e.saved).sort(byDate);
  if (firstYears.length > 0) {
    groups.push({ title: "Internships that take first years", note: "Already listed; we’ve just found that first years can apply", highlight: true, entries: firstYears, limit: MAX_WIDE_GROUP });
  }
  // Weekly: not open yet, but last year's dates say within two weeks. Get ready, or follow it.
  const soon = all.filter((e) => e.openingSoon && !e.followed);
  const fresh = all.filter((e) => !e.followed && !e.saved && !e.firstYearNews && !e.openingSoon);
  const flagged = fresh.filter((e) => e.notOnTrackr).sort(byDate);
  if (flagged.length > 0) {
    groups.push({
      title: "New at smaller firms",
      note: "Firms the big trackers miss, worth a look",
      highlight: true,
      entries: samePlacesOnce(flagged),
      limit: MAX_GROUP,
    });
  }
  for (const type of TYPE_GROUPS) {
    const entries = samePlacesOnce(fresh.filter((e) => !e.notOnTrackr && typeGroupOf(e) === type).sort(byDate));
    if (entries.length > 0) groups.push({ title: `New ${type.title.toLowerCase()}`, entries, limit: WIDE_TYPES.includes(type.id) ? MAX_WIDE_GROUP : MAX_GROUP });
  }
  if (soon.length > 0) {
    groups.push({ title: "Expected to open in the next 2 weeks", note: "Not open yet; going by when they opened last year", entries: soon, limit: MAX_GROUP });
  }
  return groups;
}

/**
 * A firm's same programme listed once per town ("One Year Management
 * Placement - Torquay", "... - Poole") becomes one row naming how many
 * places, so one firm can't fill a section.
 */
function samePlacesOnce(entries) {
  const byProgramme = new Map();
  for (const e of entries) {
    const m = /^(.{6,}?)\s+[-–]\s+([^-–]+)$/.exec(e.title);
    const key = m ? `${e.company}|${m[1].toLowerCase()}` : `${e.key}`;
    if (!byProgramme.has(key)) byProgramme.set(key, { base: m?.[1] ?? null, list: [] });
    byProgramme.get(key).list.push(e);
  }
  return [...byProgramme.values()].flatMap(({ base, list }) =>
    base && list.length >= SAME_IN_MANY_PLACES ? [{ ...list[0], title: `${base} (${list.length} places)` }] : list,
  );
}

/** "45 spring weeks · 30 insight days & programmes · …" for the rest of the list. */
function countByType(entries) {
  return TYPE_GROUPS.map((type) => [type, entries.filter((e) => typeGroupOf(e) === type).length])
    .filter(([, n]) => n > 0)
    .map(([type, n]) => `${n} ${n === 1 ? singular(type.title) : type.title.toLowerCase()}`)
    .join(" · ");
}

function singular(title) {
  return { "Spring weeks": "spring week", "Insight days & programmes": "insight day or programme", Events: "event", "Summer & off-cycle internships": "summer or off-cycle internship", "Placement years": "placement year" }[title] ??
    title.toLowerCase();
}

function metaParts(entry) {
  // An internship or placement that first years can apply to says so, and a spring week or insight day they can't (src/years.js).
  const firstYears = !entry.firstYearsWhy ? null : entry.firstYears === "yes" ? "Open to first years" : entry.firstYears === "no" && !WIDE_KINDS.includes(entry.kind) ? "Not for first years" : null;
  return [firstYears, entry.details, entry.sourceName && `via ${entry.sourceName}`].filter(Boolean);
}

/**
 * Merges a firm's series of events that differ only by place ("Meet PwC at
 * University of Manchester", "Meet PwC at Durham University", ...) into one
 * row: { ...first, title: "Meet PwC at…", places: [{ place, when, url }] }.
 */
export function collapseSeries(entries, now = new Date()) {
  const rows = [];
  const series = new Map();
  for (const e of entries) {
    const m = e.kind === "Event" ? /^(.*?\bat)\s+(.+)$/i.exec(e.title) : null;
    if (!m) {
      rows.push(e);
      continue;
    }
    const key = `${e.company}|${m[1].toLowerCase()}`;
    const place = { place: m[2].replace(/^the\s+/i, ""), when: describeWhen(e, now)?.label, url: e.url };
    if (series.has(key)) {
      series.get(key).places.push(place);
    } else {
      const row = { ...e, title: `${m[1]}…`, places: [place], original: e };
      series.set(key, row);
      rows.push(row);
    }
  }
  // A "series" of one is just the original listing.
  return rows.map((row) => (row.places?.length === 1 ? row.original : row));
}

function seriesSummary(row) {
  return row.places.map((p) => `${p.place}${p.when ? ` (${p.when.toLowerCase()})` : ""}`).join(", ");
}

// ---------------------------------------------------------------- text

const NOT_LISTED = "Requirements not listed, so check the listing";

function renderText({ groups, closing, closingNote, comingUp, later, trackerUrl, words, headline, highlights, intro, welcome, applications, warnings, reportUrl, personal, stopUrl, stopText, whyNote, note, now }) {
  const out = [headline];
  if (highlights.length > 0) out.push(highlights.join(" · "));
  if (welcome) out.push("", welcome, ...(trackerUrl ? [`Your tracker: ${trackerUrl}`, LINK_IS_PRIVATE] : []));
  if (intro) out.push("", intro);
  if (note) out.push("", "", note.title.toUpperCase(), note.text, `${note.linkText}: ${note.url}`);
  const reminders = applications?.reminders ?? [];
  if (reminders.length > 0) {
    out.push("", "", `YOUR NEXT STEPS (${reminders.length})`);
    for (const r of reminders) {
      out.push("", `${r.company}: ${r.title}`, `  ${reminderLabel(r)}`, ...practiceFor(r, trackerUrl).map((line) => `  ${line}`), ...(r.url ? [`  ${r.url}`] : []));
    }
  }

  if (closing.length > 0) {
    out.push("", "", `YOURS, CLOSING SOON (${closing.length})`, ...(closingNote ? [closingNote] : []));
    for (const e of closing.slice(0, MAX_YOURS)) out.push("", `${e.company}: ${e.title}`, `  ${[describeWhen(e, now).label, ...yoursMeta(e)].join(" · ")}`, `  ${e.url}`);
    const more = moreLine(closing.length - MAX_YOURS, trackerUrl);
    if (more) out.push("", more);
  }

  for (const g of groups) {
    out.push("", "", `${g.title.toUpperCase()} (${g.entries.length})`);
    if (g.note) out.push(g.note);
    for (const e of g.entries.slice(0, g.limit ?? g.entries.length)) {
      const when = describeWhen(e, now);
      const app = describeApplication(e.application);
      out.push(
        "",
        `${e.company}: ${e.title}`,
        `  ${[e.kind, when?.label, ...metaParts(e)].filter(Boolean).join(" · ")}`,
        ...applicationLines(app).map((line) => `  ${line}`),
        `  ${e.url}`,
      );
    }
    const more = moreLine(g.entries.length - (g.limit ?? g.entries.length), trackerUrl);
    if (more) out.push("", more);
  }

  if (comingUp.length > 0) {
    out.push("", "", `COMING UP (${comingUp.length})`, comingUpNote(words));
    const rows = groupByFirmAndDay(collapseSeries(comingUp, now), now);
    for (const e of rows.slice(0, MAX_COMING_UP)) {
      // A firm's programmes closing the same day: one entry, each programme under it.
      if (e.items) {
        out.push("", `${e.company}: ${e.items.length} programmes`, `  ${describeWhen(e, now)?.label ?? ""}`.trimEnd(), ...e.items.slice(0, 5).map((x) => `  - ${x.title}: ${x.url}`), ...(e.items.length > 5 ? [`  - and ${e.items.length - 5} more`] : []));
        continue;
      }
      if (e.places) {
        out.push("", `${e.company}: ${e.title}`, `  Event · ${seriesSummary(e)}`, `  ${e.url}`);
        continue;
      }
      const when = describeWhen(e, now);
      const applyWith = describeApplication(e.application)?.applyWith;
      out.push(
        "",
        `${e.company}: ${e.title}`,
        `  ${[e.kind, when?.label, applyWith && `Apply with: ${applyWith}`].filter(Boolean).join(" · ")}`,
        `  ${e.url}`,
      );
    }
    const week = thisWeekUrl(rows, trackerUrl, now);
    const more = week ? `${THIS_WEEK}: ${week}` : moreLine(rows.length - MAX_COMING_UP, trackerUrl);
    if (more) out.push("", more);
  }

  if (later.length > 0) {
    out.push("", "", `EVERYTHING ELSE (${later.length})`, laterNote(later, words));
  }
  const summary = applicationsSummary(applications);
  if (summary) out.push("", "", `YOUR APPLICATIONS`, summary, ...(trackerUrl ? [`See them: ${myApplicationsUrl(trackerUrl)}`] : []));

  out.push("", "");
  if (trackerUrl) out.push(`${words.footer}: ${trackerUrl}`);
  if (reportUrl) out.push(`Every open opportunity: ${reportUrl}`);
  if (warnings.length > 0) out.push("", "To look at (only you see this):", ...warnings.map((w) => `- ${w}`));
  if (!personal) out.push("", whyNote ?? FRIEND_NOTE);
  out.push("Questions? Reply to this email.");
  if (stopUrl) out.push(`${stopText}: ${stopUrl}`);
  return out.join("\n") + "\n";
}

// "Yours, closing soon": what they follow and haven't applied to. Never cut to fit; the new listings are.
const MAX_YOURS = 8;
const yoursNote = (closing) => `You follow ${closing.length === 1 ? "this and haven’t marked it" : "these and haven’t marked them"} as applied. Once you do, the reminders stop.`;

function yoursMeta(e) {
  const app = describeApplication(e.application);
  const early = e.mayCloseEarly || app?.flags.some((f) => f.tone === "rolling");
  return [e.kind, app?.applyWith && `Apply with ${app.applyWith}`, early && "May close early"].filter(Boolean);
}

// When some of this week's closing dates are past the end of "Coming up": the list on the site, filtered to them.
const THIS_WEEK = "See everything closing within 7 days";

function thisWeekUrl(rows, trackerUrl, now) {
  if (!siteOrigin(trackerUrl) || !rows.slice(MAX_COMING_UP).some((e) => isClosingSoon(e, now))) return null;
  return trackerUrl.replace(/\/#/, "/?soon=1#");
}

/**
 * Wording for the tracker: the GitHub checklist ("ticked off") or the
 * website ("marked on your tracker"). Without one, nothing about ticking.
 */
/** "and 14 more on your tracker", when a section was cut short. */
function moreLine(hidden, trackerUrl) {
  if (hidden <= 0) return null;
  return trackerUrl ? `and ${hidden} more on your tracker: ${trackerUrl}` : `and ${hidden} more`;
}

function trackerWords(kind, tracking) {
  if (!tracking) return null;
  return kind === "site"
    ? {
        notDone: "not marked on your tracker",
        place: "your tracker",
        update: "Update your tracker",
        open: "Open your tracker",
        footer: "Your tracker (statuses, stages and notes)",
      }
    : {
        notDone: "not ticked off",
        place: "your checklist",
        update: "Tick off what you’ve done",
        open: "Open your checklist",
        footer: "Your checklist (tick off what you’ve done)",
      };
}

function comingUpNote(words) {
  return words
    ? `${capitalise(words.notDone)} yet, and closing in the next 2 weeks or happening this week.`
    : "Closing in the next 2 weeks or happening this week.";
}

function laterNote(later, words) {
  return words
    ? `Still open and ${words.notDone}, with later or rolling deadlines: ${countByType(later)}. They’re all in ${words.place}, soonest first.`
    : `Also open, with later or rolling deadlines: ${countByType(later)}.`;
}

// "Online test due tomorrow", "Interview today", "Next step tomorrow".
const REMINDER_LABELS = { online_test: "Online test due", interview: "Interview", applied: "Next step" };

function reminderLabel(r) {
  return `${REMINDER_LABELS[r.status] ?? "Next step"} ${r.days === 0 ? "today" : "tomorrow"}`;
}

/**
 * Practice for a next step: [{ label, url }]. For an online test at a firm
 * the site has drills for, those (as the evening reminder has); else the test
 * provider's own practice, or general practice.
 */
function practiceLinks(r, trackerUrl) {
  if (r.status !== "online_test" && r.status !== "interview") return [];
  const origin = siteOrigin(trackerUrl);
  const drills = r.status === "online_test" && origin ? drillsFor(r.company) : null;
  if (drills) {
    const named = drills.drills.map((d) => ({ label: d.name, url: `${origin}/practice/${d.slug}` }));
    return drills.count > named.length ? [...named, { label: `All ${drills.count} for ${drills.firm}`, url: `${origin}/practice#firm-${drills.slug}` }] : named;
  }
  return describeApplication(r.application)?.practice ?? [];
}

// The site's address, from a personal tracker link (".../#t=..."); null for the GitHub checklist.
function siteOrigin(trackerUrl) {
  if (!trackerUrl || !/#t=/.test(trackerUrl)) return null;
  try {
    return new URL(trackerUrl).origin;
  } catch {
    return null;
  }
}

function practiceFor(r, trackerUrl) {
  const practice = practiceLinks(r, trackerUrl);
  return practice.length > 0 ? [`Practice: ${practice.map((p) => (p.url ? `${p.label} ${p.url}` : p.label)).join(" · ")}`] : [];
}

const STAGE_COUNT_LABELS = [
  ["applied", "applied", "applied"],
  ["online_test", "online test", "online tests"],
  ["interview", "interview", "interviews"],
  ["offer", "offer", "offers"],
];

/** "2 applied · 1 online test · 1 interview", or null when there's nothing in progress. */
function applicationsSummary(applications) {
  const counts = applications?.counts ?? {};
  const parts = STAGE_COUNT_LABELS.filter(([status]) => counts[status]).map(
    ([status, one, many]) => `${counts[status]} ${counts[status] === 1 ? one : many}`,
  );
  return parts.length > 0 ? parts.join(" · ") : null;
}

function myApplicationsUrl(trackerUrl) {
  return trackerUrl.includes("#") ? `${trackerUrl}&tab=mine` : trackerUrl;
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const FRIEND_NOTE =
  "You’re getting this because a friend added you to their opportunity tracker. Ask them if you’d rather not get it.";
const LINK_IS_PRIVATE = "This link is just for you: anyone with it can see and change your tracker, so don’t share it.";

function applicationLines(app) {
  if (!app) return [NOT_LISTED];
  const source = app.inferred ? " (from the listing text, so double-check)" : "";
  return [
    app.applyWith && `Apply with: ${app.applyWith}${source}`,
    app.then && `Then: ${app.then}${app.applyWith ? "" : source}`,
    !app.applyWith && !app.then && app.flags.length > 0 && app.inferred && `From the listing text:`,
    app.flags.length > 0 && app.flags.map((f) => f.text).join(" · "),
    app.note && `Note: ${app.note}`,
    app.practice.length > 0 && `${practiceHeading(app.practice)}: ${app.practice.map((p) => (p.url ? `${p.label} ${p.url}` : p.label)).join(" · ")}`,
  ].filter(Boolean);
}

/** "Practice for the tests it uses" when the listing names every provider, "Free practice" when none. */
function practiceHeading(practice) {
  const named = practice.filter((p) => p.named).length;
  return named === practice.length ? "Practice for the tests it uses" : named === 0 ? "General practice (the firm’s test provider isn’t confirmed)" : "Practice";
}

// ---------------------------------------------------------------- html

function renderHtml({ edition, groups, closings, closing, closingNote, comingUp, later, trackerUrl, words, headline, highlights, intro, welcome, brandImage, applications, warnings, reportUrl, personal, stopUrl, stopText, whyNote, note, now }) {
  const firms = [...new Set([...closing, ...groups.flatMap((g) => g.entries), ...comingUp].map((e) => e.company))];
  const preheader = [...highlights, firms.slice(0, 6).join(", ")].filter(Boolean).join(" · ");

  // Give imminent deadlines priority without duplicating any rows.
  const upcoming = renderComingUp(comingUp, trackerUrl, words, now);
  const urgent = comingUp.some((entry) => describeWhen(entry, now)?.urgent);
  // The picture of the fortnight heads the list it's of, and never comes before someone's own next steps.
  const own = (note ? renderNote(note) : "") + renderReminders(applications?.reminders ?? [], trackerUrl) + renderYours(closing, closingNote, trackerUrl, now);
  const newOnes = groups.map((g) => renderGroup(g, now, trackerUrl)).join("");
  const fortnight = renderFortnight(closings, now, { first: !own && (urgent || !newOnes) });
  const body =
    own +
    (urgent ? fortnight + upcoming : "") +
    newOnes +
    (urgent ? "" : fortnight + upcoming) +
    renderLater(later, trackerUrl, words) +
    renderApplicationsSummary(applications, trackerUrl);

  // Where the application steps came from, once for the whole email, not on every row.
  const credits = [...new Set(groups.flatMap((g) => g.entries.slice(0, g.limit ?? g.entries.length)).map((e) => describeApplication(e.application)?.credit).filter(Boolean))];
  const footer = [
    trackerUrl && words && link(trackerUrl, words.footer, { weight: 600 }),
    reportUrl && link(reportUrl, "See every open opportunity", { weight: 600 }),
    warnings.length > 0 &&
      `<span class="t-alert" style="color:${C.alert};">To look at (only you see this):</span></p><ul class="t-alert" style="margin:4px 0 0;padding-left:18px;color:${C.alert};">${warnings.map((w) => `<li style="margin:2px 0;">${esc(w)}</li>`).join("")}</ul><p style="margin:8px 0 0;">`,
    groups.some((g) => g.entries.some((e) => !e.application)) && "Where requirements are missing, check the employer’s listing before you apply.",
    ...credits.map(esc),
    "Sources: The Trackr, firms’ own careers pages, Higherin, TargetJobs and eFinancialCareers.",
    "Questions? Reply to this email.",
    !personal && esc(whyNote ?? FRIEND_NOTE),
    stopUrl && link(stopUrl, stopText, { tone: "muted", underline: true }),
  ].filter(Boolean);

  // The first email: what the tracker is, with its button and a word on keeping the link private.
  const lede = welcome ? esc(welcome) : intro ? esc(intro) : null;
  return layout({
    now,
    title: headline,
    preheader,
    brandImage,
    date: formatDate(now.toISOString().slice(0, 10)),
    masthead: { label: edition, headline, lede, button: trackerUrl && words ? [trackerUrl, words.open] : null, note: welcome && trackerUrl ? esc(LINK_IS_PRIVATE) : null, figures: renderFigures(highlights) },
    body,
    footer,
  });
}

function renderGroup(group, now, trackerUrl) {
  const shown = group.entries.slice(0, group.limit ?? group.entries.length);
  const rows = shown.map((e, i) => renderEntry(e, i, now));
  const more = moreRow(group.entries.length - shown.length, trackerUrl);
  return sectionHead({ title: group.title, count: group.entries.length, note: group.note }) + card(more ? [...rows, more] : rows);
}

/** A closing date or event day: red and bold only when it's close, as everywhere on the site. */
function whenText(when) {
  if (!when) return "";
  if (when.urgent) return urgentText(when.label);
  const tone = when.soon ? "ink" : "muted";
  return `<span class="t-${tone}" style="font-size:14px;line-height:23px;font-weight:${when.soon ? 700 : 400};color:${C[tone]};">${esc(when.label)}</span>`;
}

function renderEntry(entry, index, now) {
  const when = describeWhen(entry, now);
  const meta = metaParts(entry).map(esc).join(" &middot; ");
  const left = `${firmName(entry.company)}
<div style="margin-top:2px;font-size:15px;line-height:22px;">${link(entry.url, entry.title)}</div>
<div class="t-muted" style="margin-top:6px;font-size:13px;line-height:19px;color:${C.muted};">${entry.kind ? `${label(entry.kind, "muted")}${meta ? "&nbsp;&nbsp;" : ""}` : ""}${meta}</div>`;
  return cardRow(rowHead(left, whenText(when)) + renderApplication(entry.application), { first: index === 0 });
}

/**
 * "Coming up": compact rows, since these were shown in full when new. A
 * firm's programmes closing on the same day share a row ("Lloyds Banking
 * Group · 7 programmes"), so one firm can't fill the section.
 */
export function groupByFirmAndDay(rows, now) {
  const out = [];
  const byKey = new Map();
  for (const e of rows) {
    if (e.places) {
      out.push(e);
      continue;
    }
    const key = `${e.company}|${describeWhen(e, now)?.label ?? ""}`;
    if (byKey.has(key)) byKey.get(key).items.push(e);
    else {
      const row = { ...e, items: [e] };
      byKey.set(key, row);
      out.push(row);
    }
  }
  return out.map((row) => (row.items && row.items.length === 1 ? row.items[0] : row));
}

// "Yours, closing soon": at the top, a row each, with what to apply with.
function renderYours(closing, note, trackerUrl, now) {
  if (closing.length === 0) return "";
  const rows = closing.slice(0, MAX_YOURS).map((e, i) => {
    const left = `${firmName(e.company)}
<div style="margin-top:2px;font-size:15px;line-height:22px;">${link(e.url, e.title)}</div>
<div class="t-muted" style="margin-top:2px;font-size:13px;line-height:19px;color:${C.muted};">${esc(yoursMeta(e).join(" · "))}</div>`;
    return cardRow(rowHead(left, whenText(describeWhen(e, now))), { first: i === 0 });
  });
  const more = moreRow(closing.length - MAX_YOURS, trackerUrl);
  return sectionHead({ title: "Yours, closing soon", count: closing.length, note }) + card(more ? [...rows, more] : rows);
}

function renderComingUp(entries, trackerUrl, words, now) {
  if (entries.length === 0) return "";
  const all = groupByFirmAndDay(collapseSeries(entries, now), now);
  const rows = all.slice(0, MAX_COMING_UP).map((e, i) => {
    const when = e.places ? null : describeWhen(e, now);
    let left;
    if (e.items) {
      const shown = e.items.slice(0, 3);
      const rest = e.items.length - shown.length;
      left = `<div style="font-size:15px;line-height:22px;"><span class="t-ink" style="font-weight:700;color:${C.ink};">${esc(e.company)}</span><span class="t-muted" style="color:${C.muted};"> &middot; ${e.items.length} programmes</span></div>
<div class="t-muted" style="margin-top:2px;font-size:13px;line-height:20px;color:${C.muted};">${shown.map((x) => link(x.url, x.title)).join(" &middot; ")}${rest > 0 ? ` &middot; and ${rest} more` : ""}</div>`;
    } else {
      const applyWith = describeApplication(e.application)?.applyWith;
      const meta = e.places ? `Event · ${seriesSummary(e)}` : [e.kind, applyWith && `Apply with ${applyWith}`].filter(Boolean).join(" · ");
      left = `<div style="font-size:15px;line-height:22px;"><span class="t-ink" style="font-weight:700;color:${C.ink};">${esc(e.company)}</span> <span class="t-muted" style="color:${C.muted};">&middot;</span> ${link(e.url, e.title)}</div>
${meta ? `<div class="t-muted" style="margin-top:2px;font-size:13px;line-height:19px;color:${C.muted};">${esc(meta)}</div>` : ""}`;
    }
    return cardRow(rowHead(left, whenText(when)), { first: i === 0, pad: "14px 20px" });
  });
  const week = thisWeekUrl(all, trackerUrl, now);
  const more = week ? cardRow(link(week, THIS_WEEK, { weight: 600 }), { pad: "12px 20px" }) : moreRow(all.length - MAX_COMING_UP, trackerUrl);
  return sectionHead({ title: "Coming up", count: entries.length, note: comingUpNote(words), link: trackerUrl && words && link(trackerUrl, words.update, { weight: 600 }) }) + card(more ? [...rows, more] : rows);
}

// "Everything else": counts by type in a small table, and a link, so the email stays short.
function renderLater(later, trackerUrl, words) {
  if (later.length === 0) return "";
  const rows = TYPE_GROUPS.map((type) => [type.title, later.filter((e) => typeGroupOf(e) === type).length])
    .filter(([, n]) => n > 0)
    .map(([title, n], i) =>
      cardRow(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="t-ink" style="font-family:${FONT};font-size:15px;line-height:22px;color:${C.ink};">${esc(title)}</td>
<td class="t-ink" align="right" style="font-family:${FONT};font-size:15px;line-height:22px;font-variant-numeric:tabular-nums;color:${C.ink};">${n.toLocaleString("en-GB")}</td>
</tr></table>`,
        { first: i === 0, pad: "11px 20px" },
      ),
    );
  const note = words ? `Still open and ${words.notDone}, with later or rolling deadlines. They’re all in ${words.place}, soonest first.` : "Also open, with later or rolling deadlines.";
  return sectionHead({ title: "Everything else", count: later.length.toLocaleString("en-GB"), note, link: trackerUrl && words && link(trackerUrl, words.open, { weight: 600 }) }) + card(rows);
}

// "Your next steps": tests and interviews due today or tomorrow, at the top.
function renderReminders(reminders, trackerUrl) {
  if (reminders.length === 0) return "";
  const rows = reminders.map((r, i) => {
    const practice = practiceLinks(r, trackerUrl);
    const links = practice.map((p) => (p.url ? link(p.url, p.label) : esc(p.label))).join(" &middot; ");
    const left = `${firmName(r.company)}
<div style="margin-top:2px;font-size:15px;line-height:22px;">${r.url ? link(r.url, r.title) : `<span class="t-ink" style="color:${C.ink};">${esc(r.title)}</span>`}</div>`;
    const right = urgentText(reminderLabel(r));
    // Practice goes under the whole row, not squeezed beside the date.
    const under = links ? `<div class="t-muted" style="margin-top:8px;font-size:13px;line-height:20px;color:${C.muted};font-family:${FONT};">Practice: ${links}</div>` : "";
    return cardRow(rowHead(left, right) + under, { first: i === 0 });
  });
  return sectionHead({ title: "Your next steps", count: reminders.length, note: "Due today or tomorrow, from the dates on your tracker.", link: trackerUrl && link(myApplicationsUrl(trackerUrl), "My applications", { weight: 600 }) }) + card(rows);
}

// One line: what you've got in progress.
function renderApplicationsSummary(applications, trackerUrl) {
  const summary = applicationsSummary(applications);
  if (!summary) return "";
  return sectionHead({ title: "Your applications", note: summary, link: trackerUrl && link(myApplicationsUrl(trackerUrl), "See them", { weight: 600 }) });
}

// A one-off note (NOTES): a quiet card under the masthead, with its link.
function renderNote(note) {
  return `<tr><td style="padding:32px 0 0;"></td></tr>${card([
    cardRow(
      `<div>${label(note.title)}</div>
<p class="t-ink" style="margin:8px 0 0;font-size:15px;line-height:23px;color:${C.ink};">${esc(note.text)}</p>
<p style="margin:12px 0 0;font-size:15px;line-height:22px;">${link(note.url, note.linkText, { weight: 700 })}</p>`,
      { first: true, pad: "20px 20px" },
    ),
  ])}`;
}

/** "and 14 more on your tracker", at the foot of a section cut short. */
function moreRow(hidden, trackerUrl) {
  if (hidden <= 0) return "";
  return cardRow(`<span class="t-muted" style="font-size:13px;line-height:19px;color:${C.muted};">and ${hidden} more${trackerUrl ? ` ${link(trackerUrl, "on your tracker", { weight: 600 })}` : ""}</span>`, { pad: "12px 20px" });
}

/** The email for someone who asked for a new link. */
export function renderLinkEmail({ link: url, name }) {
  return linkEmail(url, name, { replacement: true });
}

// The figures under the masthead, most telling first: what closes soon, what's due, what's new.
const FIGURE_ORDER = [/closing/, /next step/, /new opportunit/, /expected to open/, /coming up/, /smaller firms/];

/**
 * The masthead's highlights ("2 closing within 7 days") as a row of
 * figures in the river under the City, as on the site: two to four, two to a row on phones. One alone,
 * or without a number in front of each, they stay a line of words.
 */
function renderFigures(highlights) {
  if (highlights.length === 0) return "";
  const split = highlights.map((h) => /^(\d+) (.+)$/.exec(h));
  // One figure alone, or any without a number: a line of words reads better.
  if (split.length < 2 || split.some((m) => !m)) {
    return `<p style="margin:10px 0 8px;font-size:16px;line-height:23px;">${highlights
      .map((h) => (h.includes("closing") ? `<span style="color:${NIGHT.alert};font-weight:700;">${esc(h)}</span>` : `<span style="color:${NIGHT.ink};">${esc(h)}</span>`))
      .join(" &middot; ")}</p>`;
  }
  const rank = (m) => FIGURE_ORDER.findIndex((re) => re.test(m[2]));
  const shown = split.length > 4 ? split.filter((m) => [...split].sort((a, b) => rank(a) - rank(b)).slice(0, 4).includes(m)) : split;
  const cells = shown
    .map(([, n, text], i) => {
      return `<td class="t-figure${shown.length === 3 ? " t-third" : ""}" valign="top" width="${Math.floor(100 / shown.length)}%" style="padding:14px 12px 14px ${i ? "18px" : "0"};${i ? `border-left:1px solid ${NIGHT.line};` : ""}font-family:${FONT};">
<div class="t-figure-n" style="font-size:40px;line-height:40px;font-weight:700;letter-spacing:-0.04em;color:${text.startsWith("closing") ? NIGHT.alert : NIGHT.ink};">${esc(n)}</div>
<div style="margin-top:8px;font-size:14px;line-height:19px;color:${NIGHT.muted};">${esc(text).replace(/(\d) days/, "$1&nbsp;days")}</div></td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cells}</tr></table>`;
}

const FORTNIGHT = 14;
// The tallest tower in floors (7px each). When a day has more than this, every tower is drawn to scale with it.
const MAX_FLOORS = 14;

/**
 * The next 14 days as towers, a floor for each programme closing that day,
 * red within a week as everywhere on the site (on a very busy fortnight, the
 * same shape to scale). Only what's in this email or
 * coming up, and only when there are enough to make a shape.
 */
function renderFortnight(entries, now, { first = true } = {}) {
  const days = Array.from({ length: FORTNIGHT }, () => 0);
  // Each programme counts once, as in "closing within 7 days" above it, so the red towers add up to that figure.
  for (const { deadline } of entries) {
    const day = deadline ? daysUntil(deadline, now) : -1;
    if (day >= 0 && day < FORTNIGHT) days[day]++;
  }
  const total = days.reduce((a, b) => a + b, 0);
  if (total < 4 || days.filter(Boolean).length < 3) return "";
  const most = Math.max(...days);
  const dateOf = (day) => new Date(Date.parse(`${today(now)}T12:00:00Z`) + day * 86_400_000);
  const part = (day, options) => dateOf(day).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  const list = days.map((n, day) => {
    const height = n ? Math.max(1, most > MAX_FLOORS ? Math.round((n / most) * MAX_FLOORS) : n) * 7 : 2;
    return {
      height,
      lit: n ? height : 0,
      colour: day <= SOON_DAYS ? NIGHT.hot : NIGHT.lit,
      top: n ? `<div style="padding-bottom:5px;font-size:14px;line-height:18px;font-weight:700;color:${NIGHT.ink};">${n}</div>` : "",
      foot: `<div style="font-size:12px;line-height:16px;color:${NIGHT.muted};">${part(day, { weekday: "narrow" })}<br><span style="color:${NIGHT.ink};">${part(day, { day: "numeric" })}</span></div>`,
    };
  });
  const busiest = days.indexOf(most);
  return `<tr><td class="t-gut" style="padding:${first ? 20 : 48}px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${NIGHT.bg}" style="background:${NIGHT.bg};border-radius:12px;border-collapse:separate;"><tr><td class="t-pad" style="padding:22px 24px 20px;font-family:${FONT};">
<h2 class="t-h2" style="margin:0;font-family:${FONT};font-size:20px;line-height:26px;font-weight:700;letter-spacing:-0.02em;color:${NIGHT.ink};">${total} close in the next two weeks</h2>
<p style="margin:4px 0 20px;font-size:14px;line-height:21px;color:${NIGHT.muted};">The busiest day is ${busiest === 0 ? "today" : busiest === 1 ? "tomorrow" : `${part(busiest, { weekday: "long", day: "numeric", month: "long" })}`}, with ${most}.</p>
<div aria-hidden="true">${towers(list)}</div>
</td></tr></table>
</td></tr>
`;
}

// What to apply with and what comes after, in one quiet line or two; where
// the steps came from is said once, in the footer.
function renderApplication(application) {
  const app = describeApplication(application);
  if (!app) return "";
  const flagTone = { rolling: "alert", good: "ok", neutral: "ink" };
  const steps = [app.applyWith && `Apply with <span class="t-ink" style="color:${C.ink};">${esc(app.applyWith)}</span>`, app.then && `${app.applyWith ? "then" : "Then"} ${esc(app.then)}`].filter(Boolean).join(", ");
  const lines = [
    steps,
    app.assessment && `Assessments: ${esc(app.assessment)}`,
    app.flags.length > 0 && app.flags.map((f) => `<span class="t-${flagTone[f.tone]}" style="font-weight:600;color:${C[flagTone[f.tone]]};">${esc(f.text)}</span>`).join(" &middot; "),
    app.note && esc(app.note),
    app.practice.length > 0 && `${esc(practiceHeading(app.practice))}: ${app.practice.map((p) => (p.url ? link(p.url, p.label) : esc(p.label))).join(" &middot; ")}`,
    app.inferred && "From the listing text, so double-check",
  ].filter(Boolean);
  if (!lines.length) return "";
  return `<div class="t-muted t-hair" style="margin-top:12px;padding-left:12px;border-left:2px solid ${C.border};font-size:13px;line-height:20px;color:${C.muted};">${lines.map((l) => `<div>${l}</div>`).join("")}</div>`;
}
