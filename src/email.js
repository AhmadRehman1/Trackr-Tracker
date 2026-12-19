import { linkEmail } from "./link-email.js";
import { daysUntil, formatDate, today } from "./dates.js";
import { describeApplication } from "./application.js";

// Renders the digest email. Layout is tables with inline styles, which is
// what iCloud Mail, Gmail and phone mail apps reliably render.

const SOON_DAYS = 7;

/**
 * One-off notes: each goes in the emails sent on its own day (London time)
 * and in no others. `path` is a page on the site, linked from the note.
 * `weekly: true` puts it in that day's weekly roundups only (for the readers
 * the daily emails' note didn't reach).
 */
export const NOTES = [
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

/** Today's one-off note, if there is one, with its full link. */
export function noteFor(now, trackerUrl, notes = NOTES, { weekly = false } = {}) {
  const note = notes.find((n) => n.on === today(now) && (!n.weekly || weekly));
  if (!note) return null;
  const site = /^https:\/\/(?!github\.com)/.test(trackerUrl ?? "") ? new URL(trackerUrl).origin : "https://ahmadstrackr.me";
  return { ...note, url: `${site}${note.path}` };
}
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// Type labels are small capitals in ink, not coloured pills. The serif is
// for the wordmark only.
const SERIF = "Georgia, 'Times New Roman', serif";

// Listing types, in the order they're shown, with the kinds each covers.
// The ids match the website's type filters and each person's email settings.
export const TYPE_GROUPS = [
  { id: "spring", title: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", title: "Insight days & programmes", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "work", title: "Work experience & internships", kinds: ["Work experience", "Internship"] },
  { id: "events", title: "Events", kinds: ["Event"] },
  // Mostly for penultimate-year students: each person chooses whether to hear about them.
  { id: "internships", title: "Summer & off-cycle internships", kinds: ["Summer internship", "Off-cycle internship"] },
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
const MAX_COMING_UP = 15;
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
 * intro for someone's first email.
 * Returns { subject, text, html }.
 */
export function renderEmail({
  sections,
  outstanding = [],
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
  whyNote = null,
  now = new Date(),
}) {
  const fresh = sections.flatMap((s) =>
    s.entries.map((e) => ({
      ...e,
      sourceName: ["trackr", "opened", "followed", "first-years", "opening-soon"].includes(s.sourceId) ? null : s.name,
      // "Tell me when it opens": the person asked about these.
      ...(s.sourceId === "followed" ? { followed: true } : {}),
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
  const flagged = fresh.filter((e) => e.notOnTrackr).length;
  const urgent = [...fresh, ...comingUp].filter((e) => isClosingSoon(e, now)).length;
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
        : fresh.length - openingSoon > 0
      ? `${plural(fresh.length - openingSoon, "new opportunity", "new opportunities")}`
        : openingSoon > 0
      ? `${plural(openingSoon, "programme", "programmes")} expected to open in the next 2 weeks`
      : reminders.length === 1
        ? `${reminderLabel(reminders[0])}: ${reminders[0].company}`
        : reminders.length > 1
          ? `${reminders.length} next steps due soon`
          : comingUp.length > 0
        ? `${comingUp.length} coming up in the next 2 weeks`
        : `${plural(later.length, "opportunity", "opportunities")} still to do`;
  const highlights = [
    followed.length > 0 && others > 0 && plural(others, "new opportunity", "new opportunities"),
    openingSoon > 0 && fresh.length > openingSoon && `${openingSoon} expected to open soon`,
    fresh.length > 0 && reminders.length > 0 && plural(reminders.length, "next step due", "next steps due"),
    fresh.length > 0 && comingUp.length > 0 && `${comingUp.length} coming up`,
    flagged > 0 && `${flagged} at smaller firms`,
    urgent > 0 && `${urgent} closing within ${SOON_DAYS} days`,
  ].filter(Boolean);
  const intro =
    alertsOnly && followed.length > 0
    ? `You asked us to tell you when ${followed.length === 1 ? "this" : "these"} opened.`
    : alertsOnly
    ? null
    : weekly
    ? "Your weekly roundup: everything new in the last 7 days, and what's coming up."
    : firstChecks.length > 0
      ? `First check of ${firstChecks.join(", ")}, so this includes everything currently listed there.`
      : null;

  const words = trackerWords(trackerKind, personal || !!trackerUrl);
  const view = {
    edition: alertsOnly ? (followed.length ? "Opening alert" : "Tracker reminder") : welcome ? "Your first update" : weekly ? "Weekly roundup" : "Morning update",
    groups,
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
    note: noteFor(now, trackerUrl, NOTES, { weekly }),
    now,
  };
  return {
    subject: [headline, ...highlights].join(" · "),
    text: renderText(view),
    html: renderHtml(view),
  };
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
  // Internships already listed that we've just found take first years: news to a first year.
  const firstYears = all.filter((e) => e.firstYearNews && !e.followed).sort(byDate);
  if (firstYears.length > 0) {
    groups.push({ title: "Internships that take first years", note: "Already listed; we’ve just found that first years can apply", highlight: true, entries: firstYears, limit: MAX_WIDE_GROUP });
  }
  // Weekly: not open yet, but last year's dates say within two weeks. Get ready, or follow it.
  const soon = all.filter((e) => e.openingSoon && !e.followed);
  const fresh = all.filter((e) => !e.followed && !e.firstYearNews && !e.openingSoon);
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
  // An internship or placement that first years can apply to says so (src/years.js).
  const firstYears = entry.firstYearsWhy && entry.firstYears === "yes" ? "Open to first years" : null;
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

function renderText({ groups, comingUp, later, trackerUrl, words, headline, highlights, intro, welcome, applications, warnings, reportUrl, personal, stopUrl, stopText, whyNote, note, now }) {
  const out = [headline];
  if (highlights.length > 0) out.push(highlights.join(" · "));
  if (welcome) out.push("", welcome, ...(trackerUrl ? [`Your tracker: ${trackerUrl}`, LINK_IS_PRIVATE] : []));
  if (intro) out.push("", intro);
  if (note) out.push("", "", note.title.toUpperCase(), note.text, `${note.linkText}: ${note.url}`);
  const reminders = applications?.reminders ?? [];
  if (reminders.length > 0) {
    out.push("", "", `YOUR NEXT STEPS (${reminders.length})`);
    for (const r of reminders) {
      out.push("", `${r.company}: ${r.title}`, `  ${reminderLabel(r)}`, ...practiceFor(r).map((line) => `  ${line}`), ...(r.url ? [`  ${r.url}`] : []));
    }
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
    const rows = collapseSeries(comingUp, now);
    for (const e of rows.slice(0, MAX_COMING_UP)) {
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
    const more = moreLine(rows.length - MAX_COMING_UP, trackerUrl);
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

/**
 * Wording for the tracker: the GitHub checklist ("ticked off") or the
 * website ("marked on your tracker"). Without one, nothing about ticking.
 */
/** "and 14 more on your tracker", when a section was cut short. */
function moreLine(hidden, trackerUrl) {
  if (hidden <= 0) return null;
  return trackerUrl ? `and ${hidden} more on your tracker: ${trackerUrl}` : `and ${hidden} more`;
}

function moreRow(hidden, trackerUrl) {
  if (hidden <= 0) return "";
  const text = `and ${hidden} more`;
  return `<tr><td style="padding:12px 16px;border-top:1px solid #e6e6e1;font-family:${FONT};font-size:13px;color:#5d616b;">${
    trackerUrl ? `${text} <a href="${esc(trackerUrl)}" style="color:#1e3a8a;font-weight:600;text-decoration:none;">on your tracker</a>` : text
  }</td></tr>`;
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
        update: "Tick off what you've done",
        open: "Open your checklist",
        footer: "Your checklist (tick off what you've done)",
      };
}

function comingUpNote(words) {
  return words
    ? `${capitalise(words.notDone)} yet, and closing in the next 2 weeks or happening this week.`
    : "Closing in the next 2 weeks or happening this week.";
}

function laterNote(later, words) {
  return words
    ? `Still open and ${words.notDone}, with later or rolling deadlines: ${countByType(later)}. They're all in ${words.place}, soonest first.`
    : `Also open, with later or rolling deadlines: ${countByType(later)}.`;
}

// "Online test due tomorrow", "Interview today", "Next step tomorrow".
const REMINDER_LABELS = { online_test: "Online test due", interview: "Interview", applied: "Next step" };

function reminderLabel(r) {
  return `${REMINDER_LABELS[r.status] ?? "Next step"} ${r.days === 0 ? "today" : "tomorrow"}`;
}

function practiceFor(r) {
  const practice = r.status === "online_test" || r.status === "interview" ? (describeApplication(r.application)?.practice ?? []) : [];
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
  "You're getting this because a friend added you to their opportunity tracker. Ask them if you'd rather not get it.";
const LINK_IS_PRIVATE = "This link is just for you: anyone with it can see and change your tracker, so don't share it.";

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
  return named === practice.length ? "Practice for the tests it uses" : named === 0 ? "General practice (the firm's test provider isn't confirmed)" : "Practice";
}

// ---------------------------------------------------------------- html

function renderHtml({ edition, groups, comingUp, later, trackerUrl, words, headline, highlights, intro, welcome, brandImage, applications, warnings, reportUrl, personal, stopUrl, stopText, whyNote, note, now }) {
  const firms = [...new Set([...groups.flatMap((g) => g.entries), ...comingUp].map((e) => e.company))];
  const preheader = [...highlights, firms.slice(0, 6).join(", ")].filter(Boolean).join(" · ");

  const summary = renderFigures(highlights);

  // Give imminent deadlines priority without duplicating any rows.
  const upcoming = renderComingUp(comingUp, trackerUrl, words, now);
  const urgent = comingUp.some((entry) => describeWhen(entry, now)?.urgent);
  const body =
    renderReminders(applications?.reminders ?? [], trackerUrl) +
    (urgent ? upcoming : "") +
    groups.map((g) => renderGroup(g, now, trackerUrl)).join("") +
    (urgent ? "" : upcoming) +
    renderLater(later, trackerUrl, words) +
    renderApplicationsSummary(applications, trackerUrl);

  const footer = [
    trackerUrl &&
      words &&
      `<p style="margin:0 0 8px;"><a href="${esc(trackerUrl)}" style="color:#1e3a8a;font-weight:600;text-decoration:none;">${esc(words.footer)}</a></p>`,
    reportUrl &&
      `<p style="margin:0 0 12px;"><a href="${esc(reportUrl)}" style="color:#1e3a8a;font-weight:600;text-decoration:none;">See every open opportunity</a></p>`,
    warnings.length > 0 &&
      `<p style="margin:0 0 4px;color:#a1262b;">To look at (only you see this):</p><ul style="margin:0 0 12px;padding-left:18px;color:#a1262b;">${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`,
    groups.some((g) => g.entries.some((e) => !e.application)) &&
      `<p style="margin:0 0 8px;">Where requirements are missing, check the employer’s listing before you apply.</p>`,
    `<p style="margin:0;">Sources: The Trackr, firms' own careers pages, Higherin, TargetJobs and eFinancialCareers.</p>`,
    `<p style="margin:8px 0 0;">Questions? Reply to this email.</p>`,
    !personal && `<p style="margin:12px 0 0;">${esc(whyNote ?? FRIEND_NOTE)}</p>`,
    stopUrl && `<p style="margin:8px 0 0;"><a href="${esc(stopUrl)}" style="color:#5d616b;">${esc(stopText)}</a></p>`,
  ]
    .filter(Boolean)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(headline)}</title>
<style>
@media only screen and (max-width:480px) {
  .deadline { display:block !important; text-align:left !important; padding:6px 0 0 !important; }
  .detail { display:block !important; }
  .masthead { padding:16px 0 !important; }
  .masthead h1 { font-size:28px !important; }
  .figure { padding:12px 8px 12px 0 !important; }
  .figure + .figure { padding-left:10px !important; }
  .figure strong { font-size:26px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#fafaf8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fafaf8;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;font-family:${FONT};">
<tr><td style="padding:0 2px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td>${wordmark(brandImage)}</td>
<td align="right" style="font:600 12px ${FONT};letter-spacing:0.07em;text-transform:uppercase;color:#5d616b;">${esc(formatDate(now.toISOString().slice(0, 10)))}</td>
</tr></table></td></tr>
<tr><td class="masthead" style="padding:22px 2px 8px;border-top:2px solid #14161a;color:#14161a;">
<div style="font-size:12px;letter-spacing:0.12em;font-weight:700;text-transform:uppercase;color:#1e3a8a;">${esc(edition)}</div>
<h1 style="margin:10px 0 0;font-family:${FONT};font-size:36px;line-height:1.1;font-weight:700;letter-spacing:-0.045em;color:#14161a;">${esc(headline)}</h1>
${intro ? `<div style="margin-top:12px;font-size:15px;line-height:1.5;color:#5d616b;">${esc(intro)}</div>` : ""}
${trackerUrl && words && !welcome ? `<div style="margin-top:18px;">${button(trackerUrl, words.open)}</div>` : ""}
${summary}
</td></tr>
${welcome ? renderWelcome(welcome, trackerUrl) : ""}
${note ? renderNote(note) : ""}
${body}
<tr><td style="padding:40px 2px 8px;"><div style="padding-top:16px;border-top:1px solid #e6e6e1;font-size:13px;line-height:1.6;color:#5d616b;">${footer}</div></td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

function renderGroup(group, now, trackerUrl) {
  const [bg, border] = ["#fffffe", "#e6e6e1"];
  const shown = group.entries.slice(0, group.limit ?? group.entries.length);
  const rows = shown.map((e, i) => renderEntry(e, i, now, group.highlight)).join("") + moreRow(group.entries.length - shown.length, trackerUrl);
  return `${sectionHeading(group.title, group.entries.length, group.note)}
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${bg};border:1px solid ${border};border-radius:10px;border-collapse:separate;">
${rows}
</table>
</td></tr>
`;
}

function renderEntry(entry, index, now, highlight) {
  const when = describeWhen(entry, now);
  const meta = metaParts(entry)
    .map((m) => `<span style="color:#5d616b;">${esc(m)}</span>`)
    .join(` <span style="color:#e6e6e1;">&middot;</span> `);

  return `<tr><td style="padding:18px 20px;${index > 0 ? "border-top:1px solid #e6e6e1;" : ""}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="detail" valign="top" style="font-family:${FONT};overflow-wrap:anywhere;">
<div style="font-family:${FONT};font-size:17px;line-height:1.35;font-weight:700;color:#14161a;">${esc(entry.company)}</div>
<div style="margin-top:3px;font-size:15px;line-height:1.45;font-weight:600;"><a href="${esc(entry.url)}" style="color:#1e3a8a;text-decoration:none;">${esc(entry.title)}</a></div>
<div style="margin-top:7px;font-size:13px;line-height:1.6;">${entry.kind ? `<span style="display:inline-block;margin-right:5px;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#5d616b;font-weight:700;">${esc(entry.kind)}</span>${meta ? " " : ""}` : ""}${meta}</div>
</td>
${when ? `<td class="deadline" valign="top" align="right" style="padding-left:12px;white-space:nowrap;font-family:${FONT};"><span style="font-size:13px;${whenStyle(when)}">${esc(when.label)}</span></td>` : ""}
</tr>
${renderApplication(entry.application, highlight, when ? 2 : 1)}
</table>
</td></tr>
`;
}

// "Coming up": compact rows, since these were shown in full when new.
function renderComingUp(entries, trackerUrl, words, now) {
  if (entries.length === 0) return "";
  const all = collapseSeries(entries, now);
  const rows = all
    .slice(0, MAX_COMING_UP)
    .map((e, i) => {
      const when = e.places ? null : describeWhen(e, now);
      const applyWith = describeApplication(e.application)?.applyWith;
      const meta = e.places
        ? `Event · ${seriesSummary(e)}`
        : [e.kind, applyWith && `Apply with ${applyWith}`].filter(Boolean).join(" · ");
      return `<tr><td style="padding:15px 20px;${i > 0 ? "border-top:1px solid #e6e6e1;" : ""}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="detail" valign="top" style="font-family:${FONT};overflow-wrap:anywhere;font-size:14px;line-height:1.4;">
<strong style="color:#14161a;">${esc(e.company)}</strong> <span style="color:#5d616b;">&middot;</span> <a href="${esc(e.url)}" style="color:#1e3a8a;text-decoration:none;">${esc(e.title)}</a>
${meta ? `<div style="margin-top:2px;font-size:12px;color:#5d616b;">${esc(meta)}</div>` : ""}
</td>
${when ? `<td class="deadline" valign="top" align="right" style="padding-left:12px;white-space:nowrap;font-family:${FONT};"><span style="font-size:13px;${whenStyle(when)}">${esc(when.label)}</span></td>` : ""}
</tr></table>
</td></tr>`;
    })
    .join("\n") + moreRow(all.length - MAX_COMING_UP, trackerUrl);
  return `${sectionHeading("Coming up", entries.length, comingUpNote(words), trackerUrl && words && checklistLink(trackerUrl, words.update))}
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fffffe;border:1px solid #e6e6e1;border-radius:10px;border-collapse:separate;">
${rows}
</table>
</td></tr>
`;
}

// "Everything else": just counts and a link, so the email stays short.
function renderLater(later, trackerUrl, words) {
  if (later.length === 0) return "";
  return sectionHeading(
    "Everything else",
    later.length,
    laterNote(later, words),
    trackerUrl && words && checklistLink(trackerUrl, words.open),
  );
}

// "Ahmad's Trackr" with Trackr crossed out diagonally. Email apps can't draw
// that with CSS, so it's an image (served by the tracker website) when there
// is one, with a plain strikethrough otherwise and as the alt text.
export const BRAND = "Ahmad's Trackr";

function wordmark(brandImage) {
  if (brandImage) {
    return `<img src="${esc(brandImage)}" width="173" height="34" alt="${esc(BRAND)}" style="display:block;border:0;width:173px;height:34px;">`;
  }
  return `<div style="font-family:${SERIF};font-size:23px;font-weight:bold;color:#14161a;">Ahmad's <s style="color:#1e3a8a;font-style:italic;text-decoration-color:#1e3a8a;text-decoration-thickness:2px;">Trackr</s></div>`;
}

// "Your next steps": tests and interviews due today or tomorrow, at the top.
function renderReminders(reminders, trackerUrl) {
  if (reminders.length === 0) return "";
  const rows = reminders
    .map((r, i) => {
      const practice = r.status === "online_test" || r.status === "interview" ? (describeApplication(r.application)?.practice ?? []) : [];
      const links = practice
        .map((p) => (p.url ? `<a href="${esc(p.url)}" style="color:#1e3a8a;text-decoration:none;font-weight:600;">${esc(p.label)}</a>` : esc(p.label)))
        .join(` <span style="color:#e6e6e1;">&middot;</span> `);
      const title = r.url ? `<a href="${esc(r.url)}" style="color:#1e3a8a;text-decoration:none;">${esc(r.title)}</a>` : esc(r.title);
      return `<tr><td style="padding:14px 20px;${i > 0 ? "border-top:1px solid #e6e6e1;" : ""}font-family:${FONT};font-size:14px;line-height:1.4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="detail" valign="top" style="overflow-wrap:anywhere;"><strong style="color:#14161a;">${esc(r.company)}</strong> <span style="color:#5d616b;">&middot;</span> ${title}
${links ? `<div style="margin-top:4px;font-size:12px;color:#5d616b;">Practice: ${links}</div>` : ""}</td>
<td class="deadline" valign="top" align="right" style="padding-left:12px;white-space:nowrap;"><span style="font-size:13px;color:#a1262b;font-weight:700;">${esc(reminderLabel(r))}</span></td>
</tr></table>
</td></tr>`;
    })
    .join("\n");
  return `${sectionHeading("Your next steps", reminders.length, "Due today or tomorrow, from the dates on your tracker.", trackerUrl && checklistLink(myApplicationsUrl(trackerUrl), "My applications"))}
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fffffe;border:1px solid #e6e6e1;border-radius:10px;border-collapse:separate;">
${rows}
</table>
</td></tr>
`;
}

// One line: what you've got in progress.
function renderApplicationsSummary(applications, trackerUrl) {
  const summary = applicationsSummary(applications);
  if (!summary) return "";
  return sectionHeading("Your applications", null, summary, trackerUrl && checklistLink(myApplicationsUrl(trackerUrl), "See them"));
}

// First email after joining: what the tracker is, and a big button.
function renderWelcome(welcome, trackerUrl) {
  return `<tr><td style="padding:12px 0 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fffffe;border:1px solid #e6e6e1;border-radius:10px;border-collapse:separate;">
<tr><td style="padding:20px;font-family:${FONT};font-size:15px;line-height:1.5;color:#14161a;">
<div>${esc(welcome)}</div>
${
  trackerUrl
    ? `<div style="margin-top:14px;">${button(trackerUrl, "Open your tracker")}</div>
<div style="margin-top:10px;font-size:12px;color:#5d616b;">${esc(LINK_IS_PRIVATE)}</div>`
    : ""
}
</td></tr>
</table>
</td></tr>
`;
}

// A one-off note (NOTES): a quiet panel under the masthead, with its link.
function renderNote(note) {
  return `<tr><td style="padding:28px 0 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fffffe;border:1px solid #e6e6e1;border-radius:10px;border-collapse:separate;">
<tr><td style="padding:20px;font-family:${FONT};color:#14161a;">
<div style="font-size:12px;letter-spacing:0.07em;font-weight:700;text-transform:uppercase;color:#1e3a8a;">${esc(note.title)}</div>
<div style="margin-top:8px;font-size:15px;line-height:1.55;color:#3a3d44;">${esc(note.text)}</div>
<div style="margin-top:12px;"><a href="${esc(note.url)}" style="color:#1e3a8a;font-size:15px;font-weight:700;text-decoration:none;">${esc(note.linkText)}</a></div>
</td></tr>
</table>
</td></tr>
`;
}

/** The email for someone who asked for a new link. */
export function renderLinkEmail({ link, name }) {
  return linkEmail(link, name, { replacement: true });
}

function sectionHeading(title, count, note, link) {
  return `<tr><td style="padding:36px 2px 12px;">
<h2 style="margin:0;padding-top:12px;border-top:2px solid #14161a;font-family:${FONT};font-size:21px;line-height:1.25;font-weight:700;letter-spacing:-0.03em;color:#14161a;">${esc(title)}${count === null ? "" : ` <span style="font-weight:600;color:#5d616b;">${count}</span>`}</h2>
${note || link ? `<div style="margin-top:4px;font-size:14px;line-height:1.5;color:#5d616b;">${esc(note ?? "")}${link ? ` ${link}` : ""}</div>` : ""}
</td></tr>
`;
}

/** The one filled button an email has: open the tracker. */
function button(url, text) {
  return `<a href="${esc(url)}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#1e3a8a;color:#fffffe;font-family:${FONT};font-size:15px;font-weight:700;text-decoration:none;">${esc(text)}</a>`;
}

/**
 * The masthead's highlights ("2 closing within 7 days") as a ruled row of
 * figures, as on the site. One without a number in front, or more than four,
 * and they stay a line of words.
 */
function renderFigures(highlights) {
  if (highlights.length === 0) return "";
  const split = highlights.map((h) => /^(\d+) (.+)$/.exec(h));
  if (highlights.length > 4 || split.some((m) => !m)) {
    return `<div style="margin-top:16px;font-size:14px;line-height:1.6;font-weight:600;color:#5d616b;">${highlights.map((h) => `<span style="${h.includes("closing") ? "color:#a1262b;" : ""}">${esc(h)}</span>`).join(" &middot; ")}</div>`;
  }
  const cells = split
    .map(([, n, label], i) => {
      const colour = label.startsWith("closing") ? "#a1262b" : "#14161a";
      return `<td class="figure" valign="top" width="${Math.floor(100 / split.length)}%" style="padding:14px 16px 14px ${i ? "16px" : "0"};${i ? "border-left:1px solid #e6e6e1;" : ""}font-family:${FONT};">
<strong style="display:block;font-size:34px;line-height:1;font-weight:700;letter-spacing:-0.04em;color:${colour};">${esc(n)}</strong>
<span style="display:block;margin-top:8px;font-size:13px;line-height:1.35;color:#5d616b;">${esc(label)}</span></td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;border-top:1px solid #e6e6e1;border-bottom:1px solid #e6e6e1;"><tr>${cells}</tr></table>`;
}

function checklistLink(url, text) {
  return `<a href="${esc(url)}" style="color:#1e3a8a;font-weight:600;text-decoration:none;">${esc(text)}</a>`;
}

function whenStyle(when) {
  if (when.urgent) return "color:#a1262b;font-weight:700;";
  if (when.soon) return "color:#14161a;font-weight:700;";
  return "color:#5d616b;";
}

// "How to apply" panel: what to submit, the stages after, and flags such as
// rolling deadlines and fast-track rates.
function renderApplication(application, highlight, colspan) {
  const app = describeApplication(application);
  // Mention missing requirements once in the footer instead of repeating it on every row.
  if (!app) return "";
  const label = (text) => `<span style="color:#5d616b;">${text}</span>`;
  const pill = ([bg, fg], text) =>
    `<span style="display:inline-block;margin:2px 10px 0 0;color:${fg};font-weight:600;">${esc(text)}</span>`;
  const FLAG_COLOURS = { rolling: ["transparent", "#a1262b"], good: ["transparent", "#246b45"], neutral: ["transparent", "#14161a"] };

  const lines = [
    app.applyWith && `<div>${label("Apply with")} <strong style="color:#14161a;">${esc(app.applyWith)}</strong></div>`,
    app.then && `<div>${label("Then")} ${esc(app.then)}</div>`,
    app.assessment && `<div>${label("Assessments")} ${esc(app.assessment)}</div>`,
    app.flags.length > 0 && `<div>${app.flags.map((f) => pill(FLAG_COLOURS[f.tone], f.text)).join("")}</div>`,
    app.note && `<div style="margin-top:2px;font-style:italic;color:#3a3d44;">${esc(app.note)}</div>`,
    app.practice.length > 0 &&
      `<div>${label(practiceHeading(app.practice))} ${app.practice
        .map((p) =>
          p.url
            ? `<a href="${esc(p.url)}" style="color:#1e3a8a;text-decoration:none;font-weight:600;">${esc(p.label)}</a>`
            : `<span style="color:#3a3d44;">${esc(p.label)}</span>`,
        )
        .join(` <span style="color:#e6e6e1;">&middot;</span> `)}</div>`,
    app.inferred && `<div style="margin-top:2px;color:#5d616b;">From the listing text, so double-check</div>`,
    app.credit && `<div style="margin-top:2px;color:#5d616b;">${esc(app.credit)}</div>`,
  ].filter(Boolean);

  return `<tr><td colspan="${colspan}" style="padding-top:10px;font-family:${FONT};">
<div style="padding:10px 12px;border-radius:6px;background:#f3f3ef;font-size:12px;line-height:1.7;color:#3a3d44;">${lines.join("")}</div>
</td></tr>`;
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
