import { typeGroupOf } from "./email.js";
import { daysUntil } from "./dates.js";
import { applicationsFor, doneKeys, toListing } from "./site.js";
import { found } from "../site/app/src/lib/saved.js";
import { nameOf } from "../site/app/src/lib/saved-query.js";
import { campusAllowed } from "../site/app/src/lib/universities.js";
import { expectedOpening } from "./links.js";
import { DEFAULT_SECTORS, inSectors } from "../site/app/src/lib/sectors.js";
import { WIDE_KINDS } from "../site/app/src/lib/tags.js";

// Programmes someone follows that close soon ("Yours, closing soon", at the
// top of their email): from this many days before, down to two. The day
// before belongs to the 6pm reminder (site/src/reminders.js), so nobody is
// told twice. A roundup looks further ahead, so that whichever day a
// programme closes, one Monday gives at least three days' notice.
const YOURS_DAYS = 7;
const YOURS_DAYS_WEEKLY = 9;
// The morning the subject leads with it, and "only what I follow" gets an email for it.
export const NUDGE_DAYS = 3;

// The weekly roundup's "Expected to open in the next 2 weeks".
const OPENING_SOON_DAYS = 14;

// What each person's email holds today, from their own settings: which
// types they want, daily or weekly (Mondays), and what they've already done.

const WEEK_MS = 7 * 86_400_000;
// Until someone says what they're applying for, they get the first-year
// types the site started with, not internships and placements as well.
const DEFAULT_TYPES = ["spring", "insight", "work", "events"];

/**
 * person: { types (ids, or null = not chosen yet: the first-year types), sectors (their lists, or null: UK Finance), frequency, progress, welcomedAt, university }.
 * Campus events only come at the person's own university, as on the site.
 * sections: today's new listings [{ name, sourceId, firstScan, entries }].
 * firstSeen: { firstUpload, firstSeen: { key: ISO } } for weekly roundups.
 * "Tell me when it opens": programmes the person follows that are in
 * today's "Just opened" come first, in their own section ("followed"),
 * whatever their types or university, since they asked. A weekly person
 * between Mondays, and someone on "follows" (only what they follow), gets
 * just those (and their own dates): alertsOnly.
 * What they follow that closes soon, and they haven't applied to, comes back
 * as `closing` and in no other section: every morning for daily people, in
 * the Monday roundup for weekly ones, and for "follows" in an email of its
 * own three days before. Whatever their types or university, as they asked.
 * First years (anyone who wants spring weeks, insight days, work experience
 * or events) also get the internships and placements that say first years
 * can apply, and, in a section of their own ("first-years"), the ones
 * already listed that were found to today (this week, weekly): from
 * `firstYearsOpen`, { key: the day it was found } (src/years.js).
 * Returns { send, weekly, alertsOnly, sections, outstanding, closing, applications }.
 */
export function emailFor(person, { sections, current, freshKeys, listings, firstSeen, sourceNames, remindDays, firstYearsOpen = {}, now = new Date(), test = false }) {
  const types = person.types ?? DEFAULT_TYPES;
  const firstYear = types.some((t) => DEFAULT_TYPES.includes(t));
  const forFirstYears = (e) => firstYear && e.firstYears === "yes" && !!e.firstYearsWhy;
  // A spring week or insight day that says it isn't for first years: not sent to
  // someone who's told us they're one. Anyone else gets it, marked (src/email.js).
  const inFirstYear = ["first", "school"].includes(person.year);
  const notForThem = (e) => inFirstYear && e.firstYears === "no" && !WIDE_KINDS.includes(e.kind);
  const ofType = (e) => (types.includes(typeGroupOf(e).id) && !notForThem(e)) || forFirstYears(e);
  // Only the lists they're on (UK Finance, UK Law...): UK Finance until they say.
  const sectors = person.sectors ?? DEFAULT_SECTORS;
  const wanted = (e) => ofType(e) && inSectors(e, sectors) && campusAllowed(e, person.university);
  const done = doneKeys(person);
  const keep = (e) => wanted(e) && !done.has(e.key);
  const weekly = person.frequency === "weekly";
  const followsOnly = person.frequency === "follows";

  // Followed programmes that opened since the last run, unless they've since said no, or yesterday's 6pm email told them (`told`).
  const opened = sections.find((s) => s.sourceId === "opened")?.entries ?? [];
  const alerts = opened.filter((e) => person.progress?.[e.key]?.follow && !person.progress[e.key].told && !["not_interested", "rejected"].includes(person.progress[e.key].status));
  const alertKeys = new Set(alerts.map((e) => e.key));
  const alertSection = alerts.length > 0 ? [{ name: "Opened, as you asked", sourceId: "followed", firstScan: false, entries: alerts }] : [];

  const monday = now.getUTCDay() === 1;
  const daysLeft = (e) => (e.deadline ? daysUntil(e.deadline, now) : -1);
  const yours = (e) => {
    const p = person.progress?.[e.key];
    return !!p?.follow && p.status === "not_started" && !alertKeys.has(e.key) && daysLeft(e) >= 2 && daysLeft(e) <= (weekly ? YOURS_DAYS_WEEKLY : YOURS_DAYS);
  };
  // Not in a weekly person's alert between Mondays: Monday's roundup had it.
  const closing = weekly && !monday ? [] : current.filter(yours).sort((a, b) => a.deadline.localeCompare(b.deadline) || a.company.localeCompare(b.company));
  // In a section of its own already, so in none of the others.
  const shown = new Set([...alertKeys, ...closing.map((e) => e.key)]);
  const notAlert = (e) => !shown.has(e.key);

  // New in the last 7 days (not counting the very first upload, when everything was "first seen").
  const since = now.getTime() - WEEK_MS;
  const isNew = (e) => {
    const seen = firstSeen?.firstSeen?.[e.key];
    return !!seen && seen !== firstSeen.firstUpload && Date.parse(seen) > since;
  };

  // Searches they saved on the list, against what's new (this week's, for a
  // weekly roundup): these come even outside the types they picked, as they
  // asked for them, but only what's new, never what's been there all along.
  const pool = weekly ? current.filter(isNew) : [...new Map(sections.filter((s) => !s.firstScan).flatMap((s) => s.entries).map((e) => [e.key, e])).values()];
  const matched = new Map();
  for (const query of person.searches ?? []) {
    const listings = pool.filter((e) => !done.has(e.key) && notAlert(e)).map((e) => ({ ...toListing(e), active: true }));
    for (const l of found(query, { listings, me: { university: person.university, sectors } })) if (!matched.has(l.key)) matched.set(l.key, nameOf(query));
  }
  const saved = pool.filter((e) => matched.has(e.key)).map((e) => ({ ...e, savedSearch: matched.get(e.key) }));
  const savedSection = saved.length > 0 ? [{ name: "New for your saved searches", sourceId: "saved", firstScan: false, entries: saved }] : [];
  const notSaved = (e) => !matched.has(e.key);

  let mySections;
  let newKeys;
  if (weekly) {
    // Grouped by site like the daily email.
    const fresh = current.filter((e) => isNew(e) && keep(e));
    newKeys = new Set(fresh.map((e) => e.key));
    const bySource = new Map();
    for (const e of fresh) {
      const sourceId = e.key.split(":")[0];
      if (!bySource.has(sourceId)) bySource.set(sourceId, { name: sourceNames[sourceId] ?? sourceId, sourceId, firstScan: false, entries: [] });
      bySource.get(sourceId).entries.push(e);
    }
    mySections = [...bySource.values()];
  } else {
    mySections = sections
      .map((s) => ({ ...s, entries: s.entries.filter((e) => keep(e) && notAlert(e) && notSaved(e)) }))
      .filter((s) => s.entries.length > 0);
    newKeys = freshKeys;
  }
  if (weekly) mySections = mySections.map((s) => ({ ...s, entries: s.entries.filter((e) => notAlert(e) && notSaved(e)) })).filter((s) => s.entries.length > 0);

  if (saved.length > 0) newKeys = new Set([...newKeys, ...matched.keys()]);

  // Already listed, and found today (this week) to take first years.
  const foundLately = (e) => {
    const since = firstYearsOpen[e.key];
    if (!since) return false;
    const days = daysUntil(since, now);
    return weekly ? days > -7 && days <= 0 : days === 0;
  };
  const firstYearNews = firstYear ? current.filter((e) => forFirstYears(e) && foundLately(e) && !newKeys.has(e.key) && keep(e) && notAlert(e)) : [];
  if (firstYearNews.length > 0) {
    mySections = [...mySections, { name: "Now open to first years", sourceId: "first-years", firstScan: false, entries: firstYearNews }];
    newKeys = new Set([...newKeys, ...firstYearNews.map((e) => e.key)]);
  }

  // Weekly: what last year's dates say opens in the next two weeks, so it's
  // ready before it opens (and "Tell me when it opens" is one tap away).
  if (weekly) {
    const due = (e) => {
      const at = expectedOpening(e.opening, now);
      const days = at === null ? -1 : daysUntil(at, now);
      return days >= 0 && days <= OPENING_SOON_DAYS;
    };
    const openingSoon = current
      .filter((e) => due(e) && !newKeys.has(e.key) && keep(e) && notAlert(e))
      .sort((a, b) => expectedOpening(a.opening, now).localeCompare(expectedOpening(b.opening, now)) || a.company.localeCompare(b.company));
    if (openingSoon.length > 0) {
      mySections = [...mySections, { name: "Expected to open in the next 2 weeks", sourceId: "opening-soon", firstScan: false, entries: openingSoon }];
      newKeys = new Set([...newKeys, ...openingSoon.map((e) => e.key)]);
    }
  }

  const outstanding = current.filter((e) => !newKeys.has(e.key) && keep(e) && notAlert(e));
  // Weekly roundups look a week ahead, so a deadline before next Monday counts.
  const closingSoon = outstanding.filter((e) => e.deadline && daysUntil(e.deadline, now) <= (weekly ? Math.max(remindDays, 7) : remindDays));
  const applications = applicationsFor(person, listings, now);
  const welcome = !person.welcomedAt;
  const reminders = applications.reminders.length > 0;

  // Only the alerts (and their own dates): someone on "follows", or a weekly person between Mondays.
  // A saved search counts as following it, for someone who only wants what they follow.
  const alertsOnly = followsOnly || (weekly && !monday && alerts.length > 0);
  if (alertsOnly) {
    const mine = followsOnly ? savedSection : [];
    const send = current.length > 0 && (test || alerts.length > 0 || mine.length > 0 || reminders || closing.some((e) => daysLeft(e) === NUDGE_DAYS));
    return { send, weekly: false, alertsOnly: true, sections: [...alertSection, ...mine], outstanding: [], closing, applications };
  }

  let send;
  if (current.length === 0) send = false;
  else if (test || welcome || reminders || alerts.length > 0) send = true;
  else if (weekly) send = monday && (mySections.length > 0 || saved.length > 0 || closingSoon.length > 0 || closing.length > 0);
  else send = mySections.length > 0 || saved.length > 0 || closingSoon.length > 0 || closing.length > 0;

  return { send, weekly, alertsOnly: false, sections: [...alertSection, ...savedSection, ...mySections], outstanding, closing, applications };
}

/** Why someone the run could email got nothing today (emailFor said no), for the run's log. */
export function whyNoEmail(person) {
  if (person.frequency === "follows") return "only what they follow, and none of it opened or closes in 3 days";
  if (person.frequency === "weekly") return "weekly (Mondays)";
  return "nothing new or closing soon in what they chose";
}
