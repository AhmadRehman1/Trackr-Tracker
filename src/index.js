import trackr from "./sources/trackr.js";
import firmBoards, { KNOWN_BOARDS } from "./sources/firm-boards.js";
import { rememberBoards } from "./boards.js";
import higherin from "./sources/higherin.js";
import targetjobs from "./sources/targetjobs.js";
import efinancialcareers from "./sources/efinancialcareers.js";
import { checkByHand } from "./register-interest.js";
import { brevoMisses, describeBrevo, readBrevo } from "./brevo-report.js";
import { applyCorrections } from "./corrections.js";
import { checkLinks, cleanUrl, deadLinkWarnings, dropGonePostings, justOpened, recheckOverdue, settleLinks } from "./links.js";
import { companyKey, isKnownCompany } from "./filters.js";
import { checkListings, dropClosed, dropCrossSourceDuplicates, dropListings, dropPastRounds, dropRemovedOnRequest, fullyLoaded, noteOtherDates, partlyLoaded, quietTakeovers, runHealth, tidyEntry } from "./pipeline.js";
import { withFirmTests } from "./firm-tests.js";
import { tagsFor } from "./tags.js";
import { applyAudit, applyAuditedCopies, auditedClosed, auditedSectors } from "./audited.js";
import { sectorsFromFirms, sectorsFromTags, shareSectors } from "./sectors.js";
import { DEFAULT_SECTORS, inSectors } from "../site/app/src/lib/sectors.js";
import { firstYearsOf, firstYearsSince, isWide, readYearsFromPages, shareYears } from "./years.js";
import { writeFile } from "node:fs/promises";
import { loadState, saveState } from "./state.js";
import { daysUntil, isLateBackup, today } from "./dates.js";
import {
  closeTrackerIssue,
  findTrackerIssue,
  parseTicks,
  renderTrackerBody,
  trackerConfig,
  writeTrackerIssue,
} from "./tracker.js";
import { renderEmail, renderLinkEmail, sizeLine } from "./email.js";
import { closeSmtp, friendAddresses, maskAddress, parseRecipients, sendEmail, sendWithRetry, unsubscribeHeaders } from "./notify.js";
import { emailFor, whyNoEmail } from "./personal.js";
import {
  fetchFirstSeen,
  fetchPeople,
  importProgress,
  markWelcomed,
  personLink,
  rotateLink,
  siteConfig,
  siteConfigured,
  syncPeople,
  uploadListings,
  reportOpened,
  reportRunHealth,
  fetchTracked,
  claimMorningEmails,
  fetchCronRuns,
  releaseMorningEmails,
  fetchLinkRequests,
  describeSignIns,
} from "./site.js";
import { writeReport } from "./report.js";

// Priority order: when the same programme is listed on several sites, it's
// only reported under the first source that has it.
const SOURCES = [trackr, firmBoards, higherin, targetjobs, efinancialcareers];

// --dry-run: fetch and print what would be emailed, and write it to
// email-preview.html, without emailing or touching data/.
// --fresh (with --dry-run): ignore saved state, so everything currently
// listed counts as new - for previewing the full email.
// --test-email: send the email a run would send now (new listings plus
// everything still to do), even if it otherwise wouldn't, with "[Test]" in
// the subject, without touching data/.
// --refresh-listings: update the website's listings now (new ones in, closed
// ones out) without emailing anyone or touching data/, so the next daily
// run still emails what's new.
const DRY_RUN = process.argv.includes("--dry-run");
const TEST_EMAIL = process.argv.includes("--test-email");
const REFRESH_ONLY = process.argv.includes("--refresh-listings");
// Sending through one provider is for test emails only, never everyone's.
if (!TEST_EMAIL) delete process.env.MAIL_ONLY;
const FRESH = DRY_RUN && process.argv.includes("--fresh");
const PREVIEW_PATH = new URL("../email-preview.html", import.meta.url).pathname;

// A run emails when something is new, or when something not ticked off yet
// closes within this many days.
const REMIND_DAYS = 3;

// More new listings than this from one source in one run is treated as a
// mistake, not news (see main).
const FLOOD = 60;

async function main() {
  const state = await loadState();
  // The daily run is started at 6am by the website's scheduler; GitHub's own
  // schedule is a later backup. Any further run that day (the backup, a
  // repeated dispatch, a manual run) doesn't email everyone again; a manual
  // "send a new link" run then only sends that link.
  if (!DRY_RUN && !TEST_EMAIL && !REFRESH_ONLY && isLateBackup(process.env.RUN_REASON)) {
    console.log("GitHub's backup schedule ran late (it's before 6am in London), so this run does nothing: today's run starts at 6am.");
    return;
  }
  if (!DRY_RUN && !TEST_EMAIL && !REFRESH_ONLY && state.lastDailyRun === today()) {
    if (process.env.SEND_LINK_TO?.trim() && siteConfigured()) {
      const site = await siteConfig();
      const warnings = [];
      await sendNewLink(site, await fetchPeople(site), warnings);
      for (const w of warnings) console.warn(`Warning: ${w}`);
      return;
    }
    console.log(`Today's run already happened (${state.lastDailyRun}), so this run has nothing to do.`);
    return;
  }
  const previous = FRESH ? null : state.entries;
  const results = await Promise.all(SOURCES.map(runSource));

  const failed = results.filter((r) => r.error);
  for (const r of failed) console.error(`${r.source.name}: check failed - ${r.error.message}`);
  // Surface a broken source as a failed run; the working ones still get saved.
  if (failed.length > 0) process.exitCode = 1;
  if (failed.length === results.length) {
    console.error("Every source failed. Aborting without touching state.");
    process.exitCode = 1;
    return;
  }

  // A source that answers but lists nothing has most likely changed how it
  // lists them (a new address or format), as each lists dozens on a normal
  // day: the run carries on with the others, and the owner is told which.
  // The firms' pages always include the hand-checked programme pages, which
  // aren't from the web, so they don't count. A source only partly checked
  // (some careers pages turned us away) already says so in its own warning.
  const empty = results.filter((r) => !r.error && !r.partial?.length && !r.entries.some((e) => !e.handKept));
  // Nothing at all is far more likely a broken read than every listing
  // closing at once, so its listings are kept as they were (not retired on
  // the website, nor announced again tomorrow).
  for (const r of empty) r.partial = [`${r.source.id}:`];

  // Where every listing links, before any are dropped: a closed programme's
  // firm still has a board to watch (src/boards.js).
  const linksOf = () => results.flatMap((r) => r.entries ?? []).map(({ company, url, fallbacks }) => ({ company, url, fallbacks }));
  const linked = linksOf();

  dropRemovedOnRequest(results);
  // Checked by hand in a browser (src/hand-checked.js): again after the links are tidied below.
  const handClosed = checkByHand(results);
  // Dates checked on the firm's own page, where a site had them wrong (src/corrections.js).
  const corrected = applyCorrections(results);
  if (corrected.dropped.length || corrected.redated.length) {
    console.log(`Corrections (src/corrections.js): ${corrected.dropped.length} dropped as closed, ${corrected.redated.length} given the firm's own closing date.`);
  }
  // What the audit of every listing found (src/audited.js): newer than the corrections, so after them, and again below.
  applyAudit(results);
  dropClosed(results);
  // Named for a recruiting round that's over ("London Open House 2026" in December 2026).
  const pastRound = dropPastRounds(results);
  if (pastRound.length) console.log(`Dropped ${pastRound.length} listing${pastRound.length === 1 ? "" : "s"} named for a past round: ${pastRound.map((e) => `${e.company} (${e.title})`).join(", ")}.`);
  flagFirmsNotOnTrackr(results);
  dropCrossSourceDuplicates(results);
  applyAuditedCopies(results);
  // What each firm usually asks you to sit, with its own preparation pages.
  for (const r of results) for (const e of r.error ? [] : r.entries) e.application = withFirmTests(e.application, e.company);
  // Past last year's opening date but still "not open": looked for on the firm's page every run.
  const reopened = await recheckOverdue(results.flatMap((r) => r.entries ?? []));
  if (reopened > 0) console.log(`Found ${reopened} not-open listing${reopened === 1 ? "" : "s"} open on the firm's own page.`);
  const notOpen = settleLinks(results.flatMap((r) => r.entries ?? []));
  for (const e of results.flatMap((r) => r.entries ?? [])) e.url = cleanUrl(e.url) ?? e.url;
  // Every link checked where it finally lands, now that it won't change
  // again: a dead one (gone, sent to the home or sign-in page, or a page
  // saying applications have closed) means the listing is left out, and the
  // website retires it. Then the job boards are asked about what's left.
  const links = await checkLinks(results.flatMap((r) => r.entries ?? []));
  const deadLinks = links.dead.map((d) => d.entry);
  linked.push(...linksOf()); // now past any ad trackers
  dropListings(results, deadLinks);
  if (links.swapped > 0) console.log(`Swapped ${links.swapped} dead link${links.swapped === 1 ? "" : "s"} for the listing's own backup page.`);
  if (links.untracked > 0) console.log(`Linked ${links.untracked} listing${links.untracked === 1 ? "" : "s"} straight to the firm's page, not through an ad tracker.`);
  if (links.dead.length > 0) {
    console.log(`Dropped ${links.dead.length} listing${links.dead.length === 1 ? "" : "s"} with a dead link:`);
    for (const { entry: e, reason } of links.dead) console.log(`  ${e.company} (${e.title}) ${e.url}: ${reason}`);
  }
  if (links.moved.length > 0) {
    console.log("Careers pages that moved (kept, linked to the nearest page still up):");
    for (const { entry: e, from, reason } of links.moved) console.log(`  ${e.company} (${e.title}) ${from}: ${reason}; now ${e.url}`);
  }
  if (links.unsure.length > 0) {
    console.log("Pages that say both closed and open (kept):");
    for (const { entry: e, reason } of links.unsure) console.log(`  ${e.company} (${e.title}) ${e.url}: "${reason}"`);
  }
  // Taken down before their closing date (or with none): the job board says so.
  const checkWarnings = [];
  const gone = await dropGonePostings(results, { onWarning: (w) => checkWarnings.push(w) });
  dropListings(results, gone);
  if (gone.length > 0) console.log(`Dropped ${gone.length} listing${gone.length === 1 ? "" : "s"} taken down by the firm: ${gone.map((e) => `${e.company} (${e.title})`).join(", ")}.`);
  // Retired on the website even when their source was only read in part (which keeps its other listings).
  const retireKeys = [...deadLinks, ...gone].map((e) => e.key);
  for (const key of retireKeys) notOpen.delete(key);
  handClosed.push(...checkByHand(results), ...applyAudit(results, { last: true }));
  retireKeys.push(...auditedClosed(results));
  if (handClosed.length > 0) console.log(`Dropped ${handClosed.length} listing${handClosed.length === 1 ? "" : "s"} found closed by hand (src/hand-checked.js).`);
  // Whether first years can apply to each internship and placement: from
  // what the sites said, another site's copy, or the listing's own page
  // (read once and remembered). Then each listing's tags, for the search.
  const everything = results.flatMap((r) => r.entries ?? []);
  shareYears(everything);
  const yearsRead = await readYearsFromPages(everything, state.years);
  // Which of the site's lists each is in: what its source said, the firm's other listings, then its tags.
  shareSectors(everything);
  sectorsFromFirms(everything);
  for (const e of everything) {
    Object.assign(e, firstYearsOf(e));
    e.tags = tagsFor(e);
    sectorsFromTags(e);
    auditedSectors(e);
  }
  logFirstYears(everything, yearsRead);
  // Before anything goes live: past dates, HTML codes, one firm under several names, duplicates.
  const checks = checkListings(results);
  // Every one, with its link and date, so the owner's check can see if a firm extended it.
  if (checks.fixed.past.length) {
    console.log("Past their date but still listed (left out):");
    for (const e of checks.fixed.past) console.log(`  ${e.company} (${e.title}) ${e.url}: ${e.deadline ? `closed ${e.deadline}` : `event ${e.eventDate}`}`);
  }
  // Another site gives an earlier closing date, or the only one: the listing says so.
  const twoDates = noteOtherDates(results);
  if (twoDates.length) {
    console.log("Sites that disagree on a closing date (the listing says so; the firm's own page settles it, in src/checked-dates.js):");
    for (const { entry: e, date } of twoDates) console.log(`  ${e.company} (${e.title}) ${e.url}: ${e.deadline ?? "no date"} here, ${date} elsewhere`);
  }

  const takenOver = quietTakeovers(results, { previous, wasNotOpen: state.notOpen });
  if (takenOver > 0) console.log(`Already listed through another site, so not announced again: ${takenOver}.`);
  const sections = [];
  const floods = [];
  for (const r of results) {
    if (r.error) continue;
    const firstScan = previous === null || ![...previous.keys()].some((k) => k.startsWith(`${r.source.id}:`));
    // The first run that lists internships and placements adds them without
    // announcing them: hundreds at once isn't news, and nobody asked for it.
    // Per source, since each one starts listing them on a different day.
    // The same for a careers board read for the first time.
    // And the first run that lists UK Law and UK Engineering: `quietly` also
    // keeps them out of "New this week" on the site (src/site.js).
    for (const e of r.entries) if (state.widened !== null && !state.widened.has(sectorsMark(r)) && !inSectors(e, DEFAULT_SECTORS) && !previous?.has(e.key)) e.quietly = true;
    const quiet = (e) => e.quietly || (e.wide && ((state.widened !== null && !state.widened.has(r.source.id)) || e.firstRead));
    let fresh = r.entries.filter((e) => !e.duplicate && !previous?.has(e.key) && !quiet(e));
    // A source that suddenly has a flood of new listings has almost certainly
    // changed (or been read wrongly), not had a busy day: they're added to the
    // site, but nobody is emailed about them, and the owner is told.
    if (!firstScan && fresh.length > FLOOD) {
      floods.push(`${r.source.name}: ${fresh.length} new listings at once, so they were added without emailing anyone. Check they look right.`);
      fresh = [];
    }
    const duplicates = r.entries.filter((e) => e.duplicate).length;
    console.log(
      `${r.source.name}: ${r.entries.length - duplicates} listed, ${fresh.length} new` +
        (duplicates > 0 ? ` (+${duplicates} already listed by a source above)` : "") +
        (firstScan ? " [first check]" : ""),
    );
    if (fresh.length > 0) sections.push({ name: r.source.name, sourceId: r.source.id, firstScan, entries: fresh });
  }
  // Listings that weren't open last run and now have an application link (not ones a hand check found open).
  const opened = justOpened(
    results.flatMap((r) => (r.error ? [] : r.entries)),
    { wasNotOpen: state.notOpen, notOpen, previous },
  );
  for (const e of opened) e.details = ["Applications just opened", e.details].filter(Boolean).join(" · ");
  if (opened.length > 0) {
    console.log(`Just opened: ${opened.length} (${opened.map((e) => e.company).join(", ")})`);
    sections.unshift({ name: "Just opened", sourceId: "opened", firstScan: false, entries: opened });
  }

  // `warnings` go in the owner's email as well as the log, so they're only what
  // needs them: a whole source down, or something wrong with the emails. What
  // the run dealt with by itself, or that will sort itself out (a page that's
  // gone, one firm's site having a bad morning), stays in the log.
  const warnings = [
    ...floods,
    ...failed.map((r) => `${r.source.name}: ${r.error.message}`),
    ...empty.map((r) => `${r.source.name}: found no listings today, so yesterday's were kept. Its site may have changed (or it's out of season): check it still lists programmes.`),
  ];
  const toCheck = [
    ...results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.source.name}: ${w}`)),
    ...checks.warnings,
    ...deadLinkWarnings(links.dead, links.unsure, links.moved),
    ...checkWarnings,
  ];
  // GitHub's schedule is only the backup: if it's the run that sends today's
  // emails, the 6am start from the website didn't happen.
  if (process.env.RUN_REASON === "schedule" && !DRY_RUN && !TEST_EMAIL) {
    warnings.push("The 6am start didn't happen today, so GitHub's backup schedule sent these. Check /api/admin/cron-runs on the website.");
  }
  for (const w of warnings) console.warn(`Warning: ${w}`);
  if (toCheck.length) console.log(`To check when there's time (not in anyone's email):\n${toCheck.map((w) => `  ${w}`).join("\n")}`);

  // Everything currently listed (once each), and what's still to do: open,
  // not new this run, and not ticked off in the tracker issue.
  const current = results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => !e.duplicate)));
  // The internships first years can apply to, and the day each was found to: first years' emails announce the new finds.
  const firstYearsOpen = firstYearsSince(current, state.firstYearsOpen, today());
  const freshKeys = new Set(sections.flatMap((s) => s.entries.map((e) => e.key)));
  // Without the website everyone gets the same email, from a first year's
  // point of view: it also has the internships already listed that were
  // found today to take first years (on the website, src/personal.js does
  // this for each first year).
  const firstYearNews = current.filter((e) => firstYearsOpen[e.key] === today() && !freshKeys.has(e.key));
  const plain = firstYearNews.length
    ? { sections: [...sections, { name: "Now open to first years", sourceId: "first-years", firstScan: false, entries: firstYearNews }], freshKeys: new Set([...freshKeys, ...firstYearNews.map((e) => e.key)]) }
    : { sections, freshKeys };
  // The GitHub checklist is only read until its ticks have moved to the site.
  const tracker = state.siteImported ? { cfg: null, issue: null } : await readTracker(state, warnings);
  const done = new Set(state.done);
  for (const [key, ticked] of parseTicks(tracker.issue?.body)) {
    if (ticked) done.add(key);
    else done.delete(key);
  }

  if (DRY_RUN) {
    const outstanding = current.filter((e) => !plain.freshKeys.has(e.key) && !done.has(e.key));
    const closingSoon = outstanding.filter((e) => e.deadline && daysUntil(e.deadline) <= REMIND_DAYS);
    if ((plain.sections.length === 0 && closingSoon.length === 0) || current.length === 0) {
      console.log("\n[dry run] Nothing new.");
      return;
    }
    const email = renderEmail({ sections: plain.sections, outstanding, trackerUrl: tracker.issue?.html_url, warnings, reportUrl: reportUrl() });
    await writeFile(PREVIEW_PATH, email.html, "utf8");
    console.log(`\n[dry run] Would email "${email.subject}" (HTML version written to email-preview.html):\n`);
    console.log(email.text);
    const friends = friendAddresses().length;
    if (siteConfigured()) console.log("[dry run] The tracker website is set up: a real run uploads the listings and emails each person from their own progress.");
    else if (friends > 0) console.log(`[dry run] Would also email ${friends} friend${friends === 1 ? "" : "s"} their version.`);
    return;
  }

  let siteImported = state.siteImported;
  let trackerIssue = tracker.issue?.number ?? state.trackerIssue;
  let sentViaSite = false;
  let delivery = { due: 0, sent: 0 };
  if (siteConfigured()) {
    try {
      delivery = await emailFromSite({
        current,
        sections,
        freshKeys,
        warnings,
        done,
        state,
        sourceNames: sourceNamesOf(results),
        health: runHealth(results, empty),
        // Sources checked in full today: only their missing listings count as closed.
        loaded: fullyLoaded(results),
        partly: partlyLoaded(results),
        retireKeys,
        // Without The Trackr, other sites' copies of its programmes look new, so
        // only listings the site already has are uploaded until it's back.
        uploadOnlyKnown: results.some((r) => r.source === trackr && r.error),
        // A listing now shown under another site's copy: its progress moves there.
        merges: results.flatMap((r) => (r.error ? [] : r.entries.filter((e) => e.duplicateOf).map((e) => [e.key, e.duplicateOf.key]))),
        previous,
        firstYearsOpen,
      });
      sentViaSite = true;
      siteImported = true;
    } catch (err) {
      // Fall back to the old emails, so nobody misses new listings.
      warnings.push(`Tracker website: ${err.message}`);
      console.error(`Tracker website failed, sending the usual emails instead: ${err.message}`);
      process.exitCode = 1;
    }
  }
  if (sentViaSite && tracker.cfg && tracker.issue && !TEST_EMAIL) {
    try {
      await closeTrackerIssue(tracker.cfg, tracker.issue);
      trackerIssue = null;
      console.log(`Closed the GitHub checklist (#${tracker.issue.number}): it's been replaced by the tracker website.`);
    } catch (err) {
      console.warn(`Warning: couldn't close the old checklist issue: ${err.message}`);
    }
  }
  // Without the website nobody's lists are known, so it's UK Finance, as everyone's was to begin with.
  const forEveryone = (entries) => entries.filter((e) => inSectors(e, DEFAULT_SECTORS));
  const plainSections = plain.sections.map((s) => ({ ...s, entries: forEveryone(s.entries) })).filter((s) => s.entries.length > 0);
  if (!sentViaSite && !REFRESH_ONLY) await emailWithoutSite({ current: forEveryone(current), sections: plainSections, freshKeys: plain.freshKeys, warnings, done, tracker });
  if (!siteConfigured() && process.env.SEND_LINK_TO?.trim()) {
    console.warn("Warning: new tracker links need the website set up first (see the README's Morning setup).");
  }
  if (TEST_EMAIL || REFRESH_ONLY) return; // leave saved state alone, so real runs are unaffected
  // Only the owner has been emailed: everyone else's comes from the website, which couldn't be reached. So
  // today isn't done and nothing counts as seen, and the retry at 06:15 does the whole of it. (On 29 Dec 2026
  // the day was marked as done here, and the retry found nothing to do.)
  if (siteConfigured() && !sentViaSite) {
    console.error("People haven't had today's emails, as the website couldn't be reached, so today is left for the next run.");
    return;
  }
  // Everyone due an email and not one went out (every provider down or full):
  // don't mark today's listings as seen, so the next run emails them.
  if (delivery.due > 0 && delivery.sent === 0) {
    console.error(`None of the ${delivery.due} emails could be sent, so today's listings stay unseen for the next run.`);
    process.exitCode = 1;
    return;
  }

  const entries = nextState(results, previous);
  const failedIds = new Set(failed.map((r) => r.source.id));
  const partial = results.flatMap((r) => r.partial ?? []);
  const listed = new Set(entries.map((e) => e.id));
  await saveState({
    entries,
    // Ticks for listings that have closed no longer matter.
    done: [...done].filter((key) => listed.has(key)),
    trackerIssue: siteImported ? null : trackerIssue,
    siteImported,
    lastDailyRun: today(),
    // Every source checked today has now been through a run that lists internships and placements.
    // (and, as "trackr/sectors", one that lists UK Law and UK Engineering).
    widened: [...new Set([...(state.widened ?? []), ...results.filter((r) => !r.error).flatMap((r) => (r.partial?.includes(`${r.source.id}:`) ? [r.source.id] : [r.source.id, sectorsMark(r)]))])],
    // Not open yet, kept for a source that failed this run.
    notOpen: [...notOpen, ...[...state.notOpen].filter((key) => failedIds.has(key.split(":")[0]) || partial.some((p) => key.startsWith(p)))],
    // What listings' pages said about first years, kept the same way.
    years: {
      ...Object.fromEntries(Object.entries(state.years).filter(([key]) => failedIds.has(key.split(":")[0]) || partial.some((p) => key.startsWith(p)))),
      ...yearsRead,
    },
    firstYearsOpen: {
      ...Object.fromEntries(Object.entries(state.firstYearsOpen).filter(([key]) => failedIds.has(key.split(":")[0]) || partial.some((p) => key.startsWith(p)))),
      ...firstYearsOpen,
    },
  });
  await rememberBoards(linked, results.flatMap((r) => r.outcomes ?? []), { known: KNOWN_BOARDS, day: today() });
  await writeReport(
    results.map((r) => ({ ...r, entries: (r.entries ?? []).filter((e) => !e.duplicate) })),
  );
}

/** How data/state.json says a source has been through a run that lists UK Law and UK Engineering. */
const sectorsMark = (r) => `${r.source.id}/sectors`;

/**
 * With the tracker website: uploads the listings, syncs the people
 * (NOTIFY_EMAIL_TO plus FRIENDS_EMAILS), and emails each person from their
 * own progress, with their own link. Throws (before emailing anyone) if the
 * site can't be reached; a failed email to one person only warns.
 */
async function emailFromSite({ current, sections, freshKeys, warnings, done, state, sourceNames, health = [], loaded, partly, retireKeys = [], previous, uploadOnlyKnown, merges, firstYearsOpen }) {
  const site = await siteConfig();
  const owner = parseRecipients(process.env.NOTIFY_EMAIL_TO)[0];
  if (!owner) throw new Error("NOTIFY_EMAIL_TO isn't set");
  const friends = parseRecipients(process.env.FRIENDS_EMAILS).filter((f) => f.email !== owner.email);

  // A test email only reads from the site: no uploads, closings or merges.
  let people;
  if (TEST_EMAIL) {
    people = await fetchPeople(site);
  } else {
    const toUpload = uploadOnlyKnown ? current.filter((e) => previous?.has(e.key)) : current;
    const { uploaded, retired, problems = [] } = await uploadListings(site, toUpload, sourceNames, loaded, merges, retireKeys, partly);
    for (const p of problems) console.warn(`Warning: Tracker website: ${p}`);
    console.log(`Tracker website (${site.url}): ${uploaded} listings uploaded, ${retired} closed since last run.`);
    // How each source fared, for the owner's Stats tab. Never worth failing the run over.
    await reportRunHealth(site, health).catch((err) => console.error(`Couldn't send the sources' health to the website: ${err.message}`));
    if (REFRESH_ONLY) {
      // Since this morning's emails (a refresh leaves the saved state alone). The next morning's still announce them all.
      const opened = sections.find((s) => s.sourceId === "opened")?.entries ?? [];
      if (opened.length > 0) {
        await reportOpened(site, opened.map((e) => e.key), today()).then(
          ({ marked }) => console.log(`Opened since this morning: ${marked}. The 6pm email tells whoever follows one.`),
          (err) => console.warn(`Warning: couldn't tell the website what opened today, so tomorrow morning's emails will: ${err.message}`),
        );
      }
      return { due: 0, sent: 0 };
    }
    people = await syncPeople(site, [{ ...owner, owner: true }, ...friends]);
  }

  // One-off: the GitHub checklist's ticks become "Applied" on the site.
  let imported = 0;
  if (!TEST_EMAIL && !state.siteImported && done.size > 0) {
    imported = await importProgress(site, people.find((p) => p.owner), Object.fromEntries([...done].map((key) => [key, "applied"])));
    console.log(`Copied ${imported} checklist tick${imported === 1 ? "" : "s"} to the tracker website.`);
    people = await fetchPeople(site);
  }

  await sendNewLink(site, people, warnings);

  // In the log, so a late or missing 6am start can be traced from GitHub.
  await fetchCronRuns(site).then(
    (runs) => console.log(`6am scheduler, last firings: ${runs.slice(0, 4).map((r) => `${r.at} ${r.started === null ? "(not the run time)" : r.started ? "started" : `didn't start: ${r.reason}`}`).join("; ") || "none yet"}`),
    (err) => console.log(`6am scheduler: couldn't read its firings (${err.message})`),
  );
  // How the website's sign-in emails went, so one that "sent" but never
  // arrived can be traced: in the log, and in the owner's email if any failed.
  await fetchLinkRequests(site).then(
    (requests) => {
      const { lines, warning } = describeSignIns(requests, maskAddress);
      for (const line of lines) console.log(line);
      if (warning) warnings.push(warning);
    },
    (err) => console.log(`Sign-in emails: couldn't read them (${err.message})`),
  );
  // And what became of the last day's emails Brevo accepted (bounced, blocked,
  // marked as spam...): a run's "Emailed" only means Brevo took them.
  // Who Brevo has stopped reaching: their emails go another way today.
  let notReached = new Set();
  // Who marked an email as spam, or stopped them in Brevo: not emailed again.
  let saidStop = new Set();
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const domainName = process.env.TRACKER_DOMAIN?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || undefined;
    const base = `${process.env.BREVO_API_URL?.trim().replace(/\/+$/, "") || "https://api.brevo.com"}/v3`;
    await readBrevo({ apiKey: brevoKey, base, domain: domainName }).then(
      (seen) => {
        const { lines, warning } = describeBrevo(seen, maskAddress, { domainName });
        for (const line of lines) console.log(line);
        if (warning) warnings.push(warning);
        ({ missed: notReached, optedOut: saidStop } = brevoMisses(seen));
      },
      (err) => console.log(`Brevo: couldn't read what became of the emails (${err.message})`),
    );
  }

  // Every listing a reminder could be about: open ones, plus closed ones
  // that someone is still tracking (from the site, else by their saved
  // "Company — Title" label).
  const listings = new Map();
  const tracked = await fetchTracked(site).catch((err) => {
    warnings.push(`Tracked listings: ${err.message}`);
    return {};
  });
  for (const [key, l] of Object.entries(tracked)) {
    listings.set(key, { company: l.company, title: l.title, url: l.url ?? null, application: withFirmTests(null, l.company) });
  }
  for (const [key, label] of previous ?? []) {
    if (listings.has(key)) continue;
    const [company, ...title] = label.split(" — ");
    listings.set(key, { company, title: title.join(" — ") || company, url: null, application: null });
  }
  for (const e of current) listings.set(e.key, { company: e.company, title: e.title, url: e.url, application: e.application });

  // For weekly roundups: when each open listing was first seen.
  const weeklyPeople = people.some((p) => p.active && p.frequency === "weekly");
  const firstSeen = weeklyPeople
    ? await fetchFirstSeen(site).catch((err) => {
        warnings.push(`Weekly roundups skipped (couldn't read when listings were first seen): ${err.message}`);
        return null;
      })
    : null;
  const delivery = { due: 0, sent: 0 };
  // Who wasn't emailed today, and why, so "my emails stopped" can be answered from the run's log.
  const skipped = new Map();
  // How big each email's HTML is, as Gmail hides the end of one past its limit.
  const sizes = [];
  const skip = (person, why) => {
    if (!skipped.has(why)) skipped.set(why, []);
    skipped.get(why).push(maskAddress(person.email));
  };
  const goingAround = people.filter((p) => p.active && p.emailsOn !== false && notReached.has(p.email.toLowerCase()));
  if (!TEST_EMAIL && goingAround.length) {
    const who = goingAround.map((p) => maskAddress(p.email));
    console.log(`Brevo hasn't been reaching ${who.length} (their last email bounced, was blocked or deferred), so their emails go another way: ${who.join(", ")}`);
  }

  // One morning's emails a day, whatever happens to the saved state: a
  // second run that day (the backup schedule, or a re-run after one that
  // died before saving) finds the day taken and sends nothing. If the
  // website can't say, the emails go anyway: better twice than not at all.
  let claimed = false;
  if (!TEST_EMAIL) {
    try {
      claimed = await claimMorningEmails(site, today());
      if (!claimed) {
        console.log(`Today's morning emails (${today()}) have already gone out, so this run sends none.`);
        return { ...delivery, alreadySent: true };
      }
    } catch (err) {
      console.warn(`Warning: couldn't record today's morning emails on the website, so they're sent without that check: ${err.message}`);
    }
  }

  for (const person of people) {
    try {
      await emailPerson(person);
    } catch (err) {
      // Something about this one person's email; everyone else still gets theirs.
      console.warn(`Warning: couldn't prepare the email for ${maskAddress(person.email)}: ${err.message}`);
      process.exitCode = 1;
    }
  }
  // Not one email went out: the day goes back, so the next run tries again.
  if (claimed && delivery.due > 0 && delivery.sent === 0) {
    await releaseMorningEmails(site, today()).catch((err) => console.warn(`Warning: couldn't give today back for the next run to retry: ${err.message}`));
  }
  if (sizes.length) console.log(sizeLine(sizes));
  if (!TEST_EMAIL && skipped.size) {
    console.log(`Not emailed today: ${[...skipped.values()].reduce((n, list) => n + list.length, 0)}.`);
    for (const [why, list] of skipped) console.log(`  ${why} (${list.length}): ${list.join(", ")}`);
  }
  return delivery;

  async function emailPerson(person) {
    // Switched off, or turned off daily emails (the test email always reaches you).
    if (!person.active || (TEST_EMAIL && !person.owner)) return;
    if (person.emailsOn === false && !TEST_EMAIL) return skip(person, "turned emails off");
    if (saidStop.has(person.email.toLowerCase()) && !person.owner) return skip(person, "marked an email as spam, or stopped them in Brevo");
    // Signed up on the website but hasn't opened their link yet: it may not be their address.
    if (person.source === "signup" && person.confirmed === false) return skip(person, "haven't opened the link we emailed them");
    // No first-seen dates today: a weekly roundup would be wrong, so it waits.
    if (person.frequency === "weekly" && weeklyPeople && !firstSeen) return skip(person, "weekly, waiting for first-seen dates");
    const plan = emailFor(person, {
      sections,
      current,
      freshKeys,
      listings,
      firstSeen,
      sourceNames,
      remindDays: REMIND_DAYS,
      firstYearsOpen,
      test: TEST_EMAIL,
    });
    if (!plan.send) return skip(person, whyNoEmail(person));
    const { applications } = plan;
    const welcome = !person.welcomedAt;

    const email = renderEmail({
      sections: plan.sections,
      outstanding: plan.outstanding,
      closing: plan.closing,
      weekly: plan.weekly,
      alertsOnly: plan.alertsOnly,
      trackerUrl: personLink(site, person),
      stopUrl: `${personLink(site, person)}&stop=1`,
      sectors: person.sectors ?? DEFAULT_SECTORS,
      whyNote: person.source === "signup" ? `You're getting this because you signed up at ${new URL(site.url).host}.` : null,
      trackerKind: "site",
      warnings: person.owner ? warnings : [],
      reportUrl: person.owner ? reportUrl() : null,
      personal: person.owner,
      welcome: welcome ? welcomeText(person, owner, imported) : null,
      brandImage: `${site.url}/brand.png`,
      applications,
    });
    if (TEST_EMAIL) email.subject = `[Test] ${email.subject}`;
    if (person.unsubscribeKey) email.headers = unsubscribeHeaders(`${site.url}/api/unsubscribe/${person.unsubscribeKey}`);
    delivery.due++;
    const around = notReached.has(person.email.toLowerCase());
    try {
      const sent = await sendWithRetry(email, person.email, around ? ["brevo"] : []);
      delivery.sent++;
      sizes.push(Buffer.byteLength(email.html));
      console.log(`Emailed ${maskAddress(person.email)}: ${email.subject}${around ? ` (via ${sent?.via ?? "another provider"}: Brevo hasn't been reaching them)` : ""}`);
    } catch (err) {
      console.warn(`Warning: couldn't email ${maskAddress(person.email)}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    if (welcome) {
      await markWelcomed(site, person).catch((err) => {
        console.warn(`Warning: emailed ${maskAddress(person.email)}, but couldn't record their welcome: ${err.message}`);
      });
    }
  }
}

/**
 * SEND_LINK_TO: gives that person a new link and emails it. A failure here
 * only warns, so it never stops everyone else's emails.
 */
async function sendNewLink(site, people, warnings) {
  const resend = process.env.SEND_LINK_TO?.trim().toLowerCase();
  if (!resend) return;
  const person = people.find((p) => p.active && p.email === resend);
  if (!person) {
    warnings.push(`New link: ${maskAddress(resend)} isn't signed up`);
    return;
  }
  try {
    person.token = await rotateLink(site, person);
    await sendEmail(renderLinkEmail({ link: personLink(site, person), name: person.name }), { to: person.email, type: "auth" });
    console.log(`Sent a new link to ${maskAddress(person.email)}.`);
  } catch (err) {
    warnings.push(`New link for ${maskAddress(resend)}: ${err.message}`);
    process.exitCode = 1;
  }
}

function welcomeText(person, owner, imported) {
  if (person.owner) {
    return (
      "Your tracker website, Ahmad's Trackr, is ready. Set each listing's stage (applied, online test, interview, offer), keep notes, and filter by type or deadline. Anything you mark drops out of these emails." +
      (imported > 0 ? ` Your ${imported} checklist tick${imported === 1 ? " was" : "s were"} copied across as "Applied".` : "")
    );
  }
  return `${owner.name ?? "A friend"} added you to Ahmad's Trackr, their opportunity tracker, and you've got your own: mark what you've applied to, track each stage and keep notes. These emails then only remind you about what you haven't done.`;
}

/** The emails without the website: yours (with the GitHub checklist), then the friends' version. */
async function emailWithoutSite({ current, sections, freshKeys, warnings, done, tracker }) {
  const outstanding = current.filter((e) => !freshKeys.has(e.key) && !done.has(e.key));
  console.log(`Still to do: ${outstanding.length} (${done.size} ticked off)`);

  // Rebuild the checklist before emailing, so the email can link to it.
  if (tracker.cfg) {
    try {
      tracker.issue = await writeTrackerIssue(tracker.cfg, tracker.issue, renderTrackerBody(current, done));
    } catch (err) {
      warnings.push(`Tracker issue: ${err.message}`);
      console.warn(`Warning: couldn't update the tracker issue: ${err.message}`);
    }
  }

  const closingSoon = outstanding.filter((e) => e.deadline && daysUntil(e.deadline) <= REMIND_DAYS);
  if ((sections.length > 0 || closingSoon.length > 0 || TEST_EMAIL) && current.length > 0) {
    const email = renderEmail({ sections, outstanding, trackerUrl: tracker.issue?.html_url, warnings, reportUrl: reportUrl() });
    if (TEST_EMAIL) email.subject = `[Test] ${email.subject}`;
    await sendEmail(email);
    console.log(`Notification email sent: ${email.subject}`);
  } else {
    console.log("Nothing new.");
  }
  await emailFriends({ sections, current, freshKeys });
}

function sourceNamesOf(results) {
  return Object.fromEntries(results.map((r) => [r.source.id, r.source.name]));
}

/**
 * Friends listed in FRIENDS_EMAILS get their own version: the same new
 * listings, but "coming up" isn't filtered by your ticks (they haven't
 * applied to what you have), and there are no links to your private
 * checklist. Each friend gets a separate email, so addresses stay private,
 * and one failing doesn't stop the others. A test run sends that version to
 * you instead of them.
 */
async function emailFriends({ sections, current, freshKeys }) {
  const friends = friendAddresses();
  if (friends.length === 0) return;
  const open = current.filter((e) => !freshKeys.has(e.key));
  const closingSoon = open.filter((e) => e.deadline && daysUntil(e.deadline) <= REMIND_DAYS);
  if (!TEST_EMAIL && sections.length === 0 && closingSoon.length === 0) return;

  const email = renderEmail({ sections, outstanding: open, personal: false });
  if (TEST_EMAIL) {
    await sendEmail({ ...email, subject: `[Test: friends' version] ${email.subject}` });
    console.log(`Friends' version sent to you instead of ${friends.length} friend${friends.length === 1 ? "" : "s"}.`);
    return;
  }
  for (const address of friends) {
    try {
      await sendEmail(email, { to: address });
      console.log(`Friends' version sent to ${maskAddress(address)}`);
    } catch (err) {
      console.warn(`Warning: couldn't email ${maskAddress(address)}: ${err.message}`);
      process.exitCode = 1;
    }
  }
}

/** The tracker issue, when running with a GitHub token; failures only warn. */
async function readTracker(state, warnings) {
  const cfg = trackerConfig();
  if (!cfg) return { cfg: null, issue: null };
  try {
    return { cfg, issue: await findTrackerIssue(cfg, state.trackerIssue) };
  } catch (err) {
    warnings.push(`Tracker issue: ${err.message}`);
    console.warn(`Warning: couldn't read the tracker issue: ${err.message}`);
    // Without the issue's current ticks, don't overwrite it.
    return { cfg: null, issue: null };
  }
}

async function runSource(source) {
  try {
    const { entries, companies, warnings, partial = [], outcomes = [], note } = await source.fetch();
    return {
      source,
      companies,
      warnings,
      outcomes,
      note,
      // Id prefixes this source couldn't check today (one firm's board down).
      // `partial: true`: part of the source (a feed, or pages past a limit) couldn't be read, so all of it is kept as it was.
      partial: (partial === true ? [""] : partial || []).map((p) => `${source.id}:${p}`),
      entries: entries.map((e) => tidyEntry({ ...e, key: `${source.id}:${e.id}`, notOnTrackr: !!e.notOnTrackr })),
    };
  } catch (err) {
    return { source, error: err };
  }
}

/** One line in the log: how many internships and placements first years can apply to, and how many pages were read for it. */
function logFirstYears(entries, memory) {
  const wide = entries.filter((e) => !e.duplicate && isWide(e));
  const count = (v) => wide.filter((e) => e.firstYears === v).length;
  const read = Object.values(memory).filter((m) => m.at === today()).length;
  console.log(
    `First years: ${count("yes")} internships and placements say first years can apply, ${count("no")} say or imply they can't, ${count("unclear")} don't say` +
      (read > 0 ? ` (${read} listing page${read === 1 ? "" : "s"} read today).` : "."),
  );
  const early = entries.filter((e) => !e.duplicate && !isWide(e) && e.firstYears === "no");
  if (early.length > 0) console.log(`Spring weeks, insight days and the like that aren't for first years: ${early.length} (${early.map((e) => `${e.company}: ${e.title}`).join("; ")}).`);
}

function flagFirmsNotOnTrackr(results) {
  const trackrResult = results.find((r) => r.source === trackr && !r.error);
  if (!trackrResult) return; // can't tell without Trackr's company list
  const known = new Set([...trackrResult.companies].map(companyKey));
  for (const r of results) {
    if (r.error || r.source === trackr) continue;
    // A firm The Trackr doesn't cover, or a programme a source marks as not on it.
    for (const e of r.entries) e.notOnTrackr = e.notOnTrackr || !isKnownCompany(e.company, known);
  }
}

/**
 * Everything currently listed (duplicates included, so they aren't reported
 * later if the other listing disappears first), plus the previous entries of
 * any source that failed this run, so they don't resurface as "new".
 */
function nextState(results, previous) {
  const state = new Map();
  for (const r of results) {
    if (r.error) {
      for (const [key, label] of previous ?? []) {
        if (key.startsWith(`${r.source.id}:`)) state.set(key, label);
      }
    } else {
      // Listings from the parts of a source that couldn't be checked today stay as they were.
      for (const [key, label] of previous ?? []) {
        if (r.partial?.some((p) => key.startsWith(p))) state.set(key, label);
      }
      for (const e of r.entries) state.set(e.key, `${e.company} — ${e.title}`);
    }
  }
  return [...state].map(([id, label]) => ({ id, label }));
}

/** Link to data/opportunities.md on GitHub, when running in GitHub Actions. */
function reportUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_REF_NAME } = process.env;
  if (!GITHUB_SERVER_URL || !GITHUB_REPOSITORY) return null;
  return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/blob/${GITHUB_REF_NAME || "main"}/data/opportunities.md`;
}

main()
  .catch((err) => {
    console.error("Opportunity check failed:", err);
    process.exitCode = 1;
  })
  .finally(closeSmtp);
