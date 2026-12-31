import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The daily run (src/index.js) end to end: run as `npm run check` would,
// from a copy of the project in a temporary folder (it saves state in
// data/), with every website faked (test/helpers/fake-web.js) and the
// email providers faked here, so what it emails and saves can be checked.

const { programmePages } = await import("../src/sources/firm-boards.js");
const { YEARS_RULES } = await import("../src/years.js");

const ROOT = new URL("..", import.meta.url).pathname;
const FAKE_WEB = new URL("./helpers/fake-web.js", import.meta.url).pathname;

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// Brevo and Resend on one fake server. `emails` are those accepted, in one
// shape whichever API took them; `paths` says which API was asked.
let mail;
before(async () => {
  const emails = [];
  const paths = [];
  let status = 200;
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      // What Brevo says became of earlier emails: nothing to report.
      if (req.method === "GET") return res.writeHead(200, { "Content-Type": "application/json" }).end('{"events":[],"contacts":[]}');
      paths.push(req.url);
      const b = JSON.parse(raw);
      const email = b.sender ? { to: b.to.map((t) => t.email), subject: b.subject, text: b.textContent, html: b.htmlContent, headers: b.headers } : b;
      if (status === 200) emails.push(email);
      res.writeHead(status, { "Content-Type": "application/json" }).end(status === 200 ? '{"id":"x","messageId":"x"}' : '{"message":"down"}');
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  mail = {
    url: `http://127.0.0.1:${server.address().port}`,
    emails,
    paths,
    failWith: (s) => (status = s),
    reset: () => ((emails.length = 0), (paths.length = 0), (status = 200)),
    close: () => new Promise((r) => server.close(r)),
  };
});
after(() => mail.close());

// The hand-checked programme pages are listed every run while in season;
// saved runs have already seen them.
const SEEN_PAGES = programmePages().map((p) => ({ id: `firm-boards:${p.id}`, label: `${p.company} — ${p.title}` }));
// Those a reminder is due for (closing within REMIND_DAYS in src/index.js) are already ticked off, and the internships among
// them that take first years were announced before, so the day the tests run on doesn't change what they see.
const TICKED_PAGES = programmePages().filter((p) => p.deadline && p.deadline <= day(3)).map((p) => `firm-boards:${p.id}`);
const ANNOUNCED_PAGES = Object.fromEntries(programmePages().filter((p) => p.wide && p.years?.first).map((p) => [`firm-boards:${p.id}`, day(-10)]));

/** A copy of the project with its own data/, optionally with saved state. */
async function project(state) {
  const dir = await mkdtemp(join(tmpdir(), "daily-run-"));
  await cp(join(ROOT, "src"), join(dir, "src"), { recursive: true });
  // src/personal.js shares the website's university list.
  await cp(join(ROOT, "site/app/src/lib"), join(dir, "site/app/src/lib"), { recursive: true });
  // src/notify.js sends through the website's site/src/mail.js (and its smtp.js).
  for (const f of ["mail.js", "smtp.js"]) await cp(join(ROOT, "site/src", f), join(dir, "site/src", f));
  await copyFile(join(ROOT, "package.json"), join(dir, "package.json"));
  await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"), "dir");
  await mkdir(join(dir, "data"));
  if (state) {
    const saved = {
      trackerIssue: null,
      ...state,
      done: [...TICKED_PAGES, ...(state.done ?? [])],
      firstYearsOpen: { ...ANNOUNCED_PAGES, ...state.firstYearsOpen },
      entries: [...SEEN_PAGES, ...(state.entries ?? [])],
    };
    await writeFile(join(dir, "data/state.json"), JSON.stringify(saved));
  }
  return dir;
}

/** Runs the daily check in `dir`; resolves with its exit code, output, emails and saved files. */
async function run(dir, { args = [], web = {}, env: extra = {} } = {}) {
  mail.emails.length = 0;
  mail.paths.length = 0;
  // Only what the run needs: none of this machine's secrets or proxy.
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TZ: "UTC",
    FAKE_WEB: JSON.stringify(web),
    TRACKR_SEASON: "2027",
    RESEND_API_KEY: "re_test",
    RESEND_API_URL: mail.url,
    BREVO_API_KEY: "br_test",
    BREVO_API_URL: mail.url,
    TRACKER_DOMAIN: "ahmadstrackr.me",
    NOTIFY_EMAIL_TO: "me@example.com",
    ...extra,
  };
  const child = spawn(process.execPath, ["--import", FAKE_WEB, join(dir, "src/index.js"), ...args], { cwd: dir, env });
  let out = "";
  child.stdout.on("data", (c) => (out += c));
  child.stderr.on("data", (c) => (out += c));
  const code = await new Promise((r) => child.on("close", r));
  const read = async (path) => (existsSync(join(dir, path)) ? readFile(join(dir, path), "utf8") : null);
  const stateText = await read("data/state.json");
  return { code, out, emails: [...mail.emails], paths: [...mail.paths], state: stateText && JSON.parse(stateText), stateText, report: await read("data/opportunities.md"), preview: await read("email-preview.html") };
}

const programme = (id, company, name, deadlineDays) => ({
  id,
  name,
  company: { name: company },
  url: `https://example.com/${id}`,
  closingDate: `${day(deadlineDays)}T00:00:00Z`,
});
const GS = programme("gs", "Goldman Sachs", "Spring Week", 30);
const JPM = programme("jpm", "J.P. Morgan", "Markets Spring Insight", 40);
const withTrackr = (...programmes) => ({ trackr: { "spring-weeks": programmes } });
/** The saved listings, apart from the hand-checked pages. */
const ids = (state) => state.entries.map((e) => e.id).filter((id) => !SEEN_PAGES.some((p) => p.id === id)).sort();

test("the first run emails everything listed, then saves what it saw and the report", async (t) => {
  const dir = await project();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state, report } = await run(dir, { web: withTrackr(GS, JPM) });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 1);
  assert.deepEqual(emails[0].to, ["me@example.com"]);
  // Without the website everyone gets UK Finance, so not the science schemes (src/science-schemes.js).
  const count = 2 + programmePages().filter((p) => !p.sectors || p.sectors.includes("finance")).length;
  assert.match(emails[0].subject, new RegExp(`^${count} new opportunities`));
  assert.match(emails[0].text, /Goldman Sachs/);
  assert.match(emails[0].text, /J\.P\. Morgan/);
  assert.deepEqual(ids(state), ["trackr:gs", "trackr:jpm"]);
  assert.equal(state.lastDailyRun, day(0));
  assert.match(report, /Goldman Sachs/);
});

test("a second run the same day emails nobody", async (t) => {
  const dir = await project({ lastDailyRun: day(0), entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(join(dir, "data/state.json"), "utf8");
  const { code, out, emails, stateText } = await run(dir, { web: withTrackr(GS, JPM) });

  assert.equal(code, 0, out);
  assert.match(out, /already happened/);
  assert.equal(emails.length, 0);
  assert.equal(stateText, before);
});

test("the next day, only what's new is emailed as new", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS, JPM) });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 1);
  assert.match(emails[0].subject, /^1 new opportunity\b/);
  assert.deepEqual(ids(state), ["trackr:gs", "trackr:jpm"]);
});

test("a programme already listed through another site isn't announced again when a new listing takes its place", async (t) => {
  // One of the hand-checked pages, seen before; now The Trackr, which comes first, lists it too.
  const page = programmePages().find((p) => !p.wide && !p.opening && (!p.deadline || p.deadline > day(20)));
  const dir = await project({ lastDailyRun: day(-1), widened: ["trackr", "firm-boards"], entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS, programme("same", page.company, page.title, 40)) });

  assert.equal(code, 0, out);
  assert.match(out, /Already listed through another site, so not announced again: 1\./);
  assert.equal(emails.length, 0, "nothing new");
  assert.deepEqual(ids(state), ["trackr:gs", "trackr:same"], "and it's remembered");
});

test("internships and placements are added quietly the first time, and announced after that", async (t) => {
  const seen = [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }];
  const SUMMER = programme("si", "Morgan Stanley", "2027 Summer Analyst Internship", 40);
  const PLACEMENT = programme("pl", "Barclays", "Industrial Placement 2027/28", 50);
  const web = (...internships) => ({ trackr: { "spring-weeks": [GS], "summer-internships": internships, "industrial-placements": [PLACEMENT] } });

  // Saved before internships were listed: they appear without an email.
  const dir = await project({ lastDailyRun: day(-1), entries: seen });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const first = await run(dir, { web: web(SUMMER) });
  assert.equal(first.code, 0, first.out);
  assert.equal(first.emails.length, 0);
  assert.deepEqual(ids(first.state), ["trackr:gs", "trackr:pl", "trackr:si"]);
  assert.ok(first.state.widened.includes("trackr"));
  assert.match(first.report, /Morgan Stanley/);

  // From then on a new internship is news like anything else.
  const later = await project({ lastDailyRun: day(-1), widened: ["trackr"], entries: [...seen, { id: "trackr:si", label: "x" }, { id: "trackr:pl", label: "x" }] });
  t.after(() => rm(later, { recursive: true, force: true }));
  const next = await run(later, { web: web(SUMMER, programme("si2", "Lazard", "2027 Summer Internship", 45)) });
  assert.equal(next.code, 0, next.out);
  assert.equal(next.emails.length, 1);
  assert.match(next.emails[0].subject, /^1 new opportunity\b/);
  assert.match(next.emails[0].text, /Lazard/);
  assert.match(next.emails[0].text, /Summer & off-cycle internships/i);
});

test("each internship's own page is read for whether first years can apply, once, and the report says", async (t) => {
  const page = "https://example.com/jobs/12345-summer-internship";
  const OPEN = { ...programme("open", "Houlihan Lokey", "2027 Summer Analyst Programme", 40), url: page };
  const QUIET = { ...programme("quiet", "Lazard", "2027 Summer Internship", 45), url: "https://example.com/jobs/23456-summer-internship" };
  const PLACEMENT = programme("pl", "Barclays", "Industrial Placement 2027/28", 50);
  const web = { trackr: { "spring-weeks": [GS], "summer-internships": [OPEN, QUIET], "industrial-placements": [PLACEMENT] }, pages: { [page]: "<p>We welcome applications from first and second year students.</p>" } };
  const dir = await project({ lastDailyRun: day(-1), widened: ["trackr"], entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state, report } = await run(dir, { web });

  assert.equal(code, 0, out);
  // The hand-kept programme pages (src/sources/firm-boards.js PROGRAMMES) that are internships (not spring weeks, like CD&R's) say they're not for first years.
  // A placement is taken after second year, whatever its page says (firstYearsOf in src/years.js).
  const forFirst = (p) => (p.kind === "Placement" ? false : p.years?.first);
  const handNo = programmePages().filter((p) => p.wide && forFirst(p) === false).length;
  const handYes = programmePages().filter((p) => p.wide && forFirst(p) === true).length;
  // The science schemes that don't say have their pages read too (nothing there, here).
  const handQuiet = programmePages().filter((p) => p.wide && typeof forFirst(p) !== "boolean");
  assert.match(out, new RegExp(`First years: ${1 + handYes} internships and placements say first years can apply, ${1 + handNo} say or imply they can't, ${1 + handQuiet.length} don't say \\(\\d+ listing pages read today\\)`));
  assert.deepEqual(Object.fromEntries(Object.entries(state.years).filter(([key]) => key.startsWith("trackr:"))), {
    "trackr:open": { at: day(0), first: true, quote: "We welcome applications from first and second year students.", v: YEARS_RULES },
    "trackr:quiet": { at: day(0), first: null, v: YEARS_RULES },
  });
  const row = (name) => report.split("\n").find((line) => line.includes(name));
  assert.match(row("Houlihan Lokey"), /\| Summer internship \| Yes \|.*\| Investment banking, Boutique bank \|$/);
  assert.match(row("Lazard"), /\| Summer internship \| Not stated \|/);
  assert.match(row("Barclays"), /\| Placement \| No \|.*\| Bank \|$/);
  assert.match(row("Goldman Sachs"), /\| Spring week \|  \|.*\| Bank \|$/);
  // The email says so too.
  assert.match(emails[0].text, /Houlihan Lokey[\s\S]*Open to first years/);
});

test("an internship already listed that's found to take first years is news to first years, once", async (t) => {
  const page = "https://example.com/jobs/34567-summer-internship";
  const FOUND = { ...programme("found", "Evercore", "2027 Summer Analyst Programme", 40), url: page };
  const web = { trackr: { "spring-weeks": [GS], "summer-internships": [FOUND] }, pages: { [page]: "<p>Open to students in any year of study.</p>" } };
  const seen = [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }, { id: "trackr:found", label: "Evercore — 2027 Summer Analyst Programme" }];
  const dir = await project({ lastDailyRun: day(-1), widened: ["trackr"], entries: seen });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web });

  assert.equal(code, 0, out);
  assert.deepEqual(state.firstYearsOpen, { ...ANNOUNCED_PAGES, "trackr:found": day(0) });
  // Nothing else is new, but the owner (who hasn't said what they're applying for: a first year) hears about it.
  assert.equal(emails.length, 1);
  assert.match(emails[0].subject, /^1 new opportunity\b/);
  assert.match(emails[0].text, /INTERNSHIPS THAT TAKE FIRST YEARS \(1\)[\s\S]*Evercore/);

  // Found yesterday: no email about it again, and the day it was found is kept.
  const next = await project({ ...state, lastDailyRun: day(-1), entries: seen, firstYearsOpen: { "trackr:found": day(-1) } });
  t.after(() => rm(next, { recursive: true, force: true }));
  const again = await run(next, { web });
  assert.equal(again.code, 0, again.out);
  assert.equal(again.emails.length, 0);
  assert.deepEqual(again.state.firstYearsOpen, { ...ANNOUNCED_PAGES, "trackr:found": day(-1) });
});

test("a flood of new listings from one source is added without emailing anyone, and the owner is told", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), widened: ["trackr"], entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const flood = Array.from({ length: 61 }, (_, i) => programme(`f${i}`, `Firm ${i}`, "Spring Week", 30 + i));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS, ...flood) });

  assert.equal(code, 0, out);
  assert.match(out, /The Trackr: 61 new listings at once, so they were added without emailing anyone/);
  // Nothing new is announced; anything closing soon would still be.
  for (const e of emails) assert.doesNotMatch(e.subject, /new opportunit/);
  assert.equal(ids(state).length, 62);
});

test("a source that answers but lists nothing is named in a warning, and the run carries on", async (t) => {
  // The fake web answers every source but The Trackr with an empty list.
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS, JPM) });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 1, "the day's email still goes");
  // The firms' own pages count as empty too: the hand-checked programme pages they always include aren't from the web.
  for (const name of ["Higherin (RateMyPlacement)", "TargetJobs", "eFinancialCareers", "Firms' own careers pages"]) {
    const warning = `${name}: found no listings today`;
    assert.ok(out.includes(`Warning: ${warning}`), `${name} in the run's log:\n${out}`);
    assert.ok(emails[0].text.includes(`- ${warning}`), `${name} in the email:\n${emails[0].text}`);
  }
  assert.doesNotMatch(emails[0].text, /The Trackr: found no listings/, "The Trackr listed two");
  // What did load is saved as usual.
  assert.deepEqual(ids(state), ["trackr:gs", "trackr:jpm"]);
  assert.equal(state.lastDailyRun, day(0));
});

test("nothing new and nothing closing soon: no email, but the day is still recorded", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS) });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 0);
  assert.match(out, /Nothing new/);
  assert.equal(state.lastDailyRun, day(0));
});

test("something closing within 3 days is a reminder, even with nothing new", async (t) => {
  const soon = programme("soon", "Barclays", "Spring Insight", 2);
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "trackr:soon", label: "Barclays — Spring Insight" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails } = await run(dir, { web: withTrackr(soon) });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 1);
  assert.doesNotMatch(emails[0].subject, /^\d+ new opportunit/);
  assert.match(emails[0].text, /Barclays/);
});

test("a source that fails: the run fails and says so, the rest are emailed, and its listings aren't forgotten", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "higherin:7", label: "Deloitte — Audit Open Day" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: { ...withTrackr(GS), failing: ["higherin"] } });

  assert.equal(code, 1, out);
  assert.match(out, /Higherin.*check failed - GET \S+ failed: 404/);
  assert.equal(emails.length, 1);
  assert.match(emails[0].text, /Higherin/, "the email warns about it");
  // Kept, so it isn't emailed as new when Higherin is back.
  assert.deepEqual(ids(state), ["higherin:7", "trackr:gs"]);
});

test("every source failing changes nothing and emails nobody", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(join(dir, "data/state.json"), "utf8");
  const { code, out, emails, stateText } = await run(dir, {
    web: { failing: ["trackr", "higherin", "targetjobs", "efinancialcareers", "firm-boards"] },
  });

  assert.equal(code, 1, out);
  assert.match(out, /Every source failed/);
  assert.equal(emails.length, 0);
  assert.equal(stateText, before);
});

test("if the email can't be sent, nothing is marked as seen, so tomorrow sends it", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(join(dir, "data/state.json"), "utf8");
  mail.failWith(500);
  t.after(() => mail.reset());
  const { code, out, emails, stateText } = await run(dir, { web: withTrackr(GS) });

  assert.equal(code, 1, out);
  assert.match(out, /Brevo 500/);
  assert.equal(emails.length, 0);
  assert.equal(stateText, before);
});

test("a dry run emails nobody and leaves data/ alone, but writes the preview", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(join(dir, "data/state.json"), "utf8");
  const { code, out, emails, stateText, report, preview } = await run(dir, { args: ["--dry-run"], web: withTrackr(GS) });

  assert.equal(code, 0, out);
  assert.match(out, /\[dry run\] Would email "1 new opportunity/);
  assert.equal(emails.length, 0);
  assert.equal(stateText, before);
  assert.equal(report, null);
  assert.match(preview, /Goldman Sachs/);
});

test("the morning email goes through Brevo, never Resend", async (t) => {
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  // MAIL_ONLY is for test emails: a real run ignores it.
  const { code, out, emails, paths } = await run(dir, { web: withTrackr(GS), env: { MAIL_ONLY: "resend" } });

  assert.equal(code, 0, out);
  assert.deepEqual(emails.map((e) => e.to), [["me@example.com"]]);
  assert.deepEqual(paths, ["/v3/smtp/email"]);
  assert.match(out, /mail type=digest to=m\*\*\*@example\.com via=brevo/);
});

/** A stand-in for the website's admin API, with these people signed up. `calls` is given what it's sent ({ path, body }); `failing`: the paths it answers with a 503. */
async function fakeSite(t, people, { calls = [], failing = [] } = {}) {
  const answers = {
    "/api/admin/listings": { ok: true },
    "/api/admin/listings/retire": { retired: 0 },
    "/api/admin/people": { people },
    "/api/admin/cron-runs": { runs: [] },
    "/api/admin/link-requests": { requests: [] },
    "/api/admin/morning-emails": { claimed: true },
  };
  const server = createServer((req, res) => {
    let sent = "";
    req.on("data", (part) => (sent += part)).on("end", () => {
      calls.push({ path: req.url, body: sent ? JSON.parse(sent) : null });
      res.writeHead(failing.includes(req.url) ? 503 : 200, { "Content-Type": "application/json" }).end(JSON.stringify(answers[req.url] ?? {}));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  return { TRACKER_URL: `http://127.0.0.1:${server.address().port}`, TRACKER_ADMIN_TOKEN: "test", RETRY_DELAY_MS: "1" };
}

const subscriber = (id, extra) => ({ id, email: `p${id}@example.com`, token: `t${id}`, active: true, confirmed: true, frequency: "daily", welcomedAt: day(-9), progress: {}, ...extra });

test("a website that can't tidy up its list doesn't stop anyone's email", async (t) => {
  const env = await fakeSite(t, [subscriber(1, { owner: true }), subscriber(2)], { failing: ["/api/admin/listings/retire"] });
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails, state } = await run(dir, { web: withTrackr(GS), env });

  assert.equal(code, 0, out);
  assert.deepEqual(emails.map((e) => e.to).flat().sort(), ["p1@example.com", "p2@example.com"]);
  assert.match(out, /Warning: Tracker website: Couldn't take closed listings off/);
  assert.equal(state.lastDailyRun, day(0));
});

test("a website that's down: only the owner is emailed, the day isn't done, and the next run emails everyone what's new", async (t) => {
  // 29 Dec 2026: the day was marked as done, so the 06:15 retry had nothing to do and nobody got their email.
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(join(dir, "data/state.json"), "utf8");
  const people = [subscriber(1, { owner: true }), subscriber(2)];
  const down = await run(dir, { web: withTrackr(GS), env: await fakeSite(t, people, { failing: ["/api/admin/listings"] }) });
  assert.equal(down.code, 1, down.out);
  assert.deepEqual(down.emails.map((e) => e.to), [["me@example.com"]]);
  assert.match(down.out, /People haven't had today's emails/);
  assert.equal(down.stateText, before);

  const retry = await run(dir, { web: withTrackr(GS), env: await fakeSite(t, people) });
  assert.equal(retry.code, 0, retry.out);
  assert.deepEqual(retry.emails.map((e) => e.to).flat().sort(), ["p1@example.com", "p2@example.com"]);
  assert.ok(retry.emails.every((e) => /Goldman Sachs/.test(e.text) && /1 new opportunity/.test(e.subject)), "still new to them");
  assert.equal(retry.state.lastDailyRun, day(0));
});

test("a refresh emails nobody, but tells the website what has opened since that morning", async (t) => {
  // Goldman wasn't open this morning, and J.P. Morgan was.
  const saved = { lastDailyRun: day(0), notOpen: ["trackr:gs"], entries: [{ id: "trackr:gs", label: "Goldman Sachs — Spring Week" }, { id: "trackr:jpm", label: "J.P. Morgan — Markets Spring Insight" }] };
  const refresh = async (options) => {
    const calls = [];
    const env = await fakeSite(t, [subscriber(1, { owner: true, progress: { "trackr:gs": { status: "not_started", follow: true } } })], { calls, ...options });
    const dir = await project(saved);
    t.after(() => rm(dir, { recursive: true, force: true }));
    const before = await readFile(join(dir, "data/state.json"), "utf8");
    const ran = await run(dir, { args: ["--refresh-listings"], web: withTrackr(GS, JPM), env });
    assert.equal(ran.code, 0, ran.out);
    assert.deepEqual(ran.emails, []);
    assert.equal(ran.stateText, before, "the next morning's emails still announce it");
    return { ...ran, told: calls.filter((c) => c.path === "/api/admin/listings/opened").map((c) => c.body) };
  };
  assert.deepEqual((await refresh()).told, [{ keys: ["trackr:gs"], day: day(0) }]);
  // It's only for the 6pm email: a website that can't take it doesn't fail the refresh.
  assert.match((await refresh({ failing: ["/api/admin/listings/opened"] })).out, /couldn't tell the website what opened today, so tomorrow morning's emails will/);
});

test("what the audit found closed is taken off the site by name, though nothing read today has it", async (t) => {
  const calls = [];
  const env = await fakeSite(t, [subscriber(1, { owner: true })], { calls });
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out } = await run(dir, { web: withTrackr(GS), env });

  assert.equal(code, 0, out);
  const { keys } = calls.find((c) => c.path === "/api/admin/listings/retire").body;
  const { AUDITED_UNTIL } = await import("../src/audited.js");
  // Bosch's: its adverts are never read, so no run has them.
  assert.equal(keys.includes("firm-boards:smartrecruiters-BoschGroup-744000165047429"), day(0) <= AUDITED_UNTIL);
  assert.ok(!keys.includes("firm-boards:smartrecruiters-BoschGroup-744000166426639"), "that one's still open");
});

test("the run's log says how big the day's biggest email was", async (t) => {
  const person = (id, extra) => ({ id, email: `p${id}@example.com`, token: `t${id}`, active: true, confirmed: true, frequency: "daily", welcomedAt: day(-9), progress: {}, ...extra });
  // The third has turned emails off, so there's none of theirs to measure.
  const env = await fakeSite(t, [person(1, { owner: true }), person(2, { types: ["spring", "summer"] }), person(3, { emailsOn: false })]);
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out, emails } = await run(dir, { web: withTrackr(GS, JPM), env });

  assert.equal(code, 0, out);
  assert.equal(emails.length, 2, out);
  const biggest = Math.max(...emails.map((e) => Buffer.byteLength(e.html)));
  assert.ok(out.includes(`Biggest email: ${(biggest / 1000).toFixed(1)} KB of the 95.0 KB we allow.`), out);
  assert.equal(out.match(/Biggest email/g).length, 1);
});

test("the owner's email isn't a list of chores, and whoever marked an email as spam isn't emailed again", async (t) => {
  const person = (id, extra) => ({ id, email: `p${id}@example.com`, token: `t${id}`, active: true, confirmed: true, frequency: "daily", welcomedAt: day(-9), progress: {}, ...extra });
  const env = await fakeSite(t, [person(1, { owner: true }), person(2), person(3)]);
  // Brevo, which says the second marked one as spam, and takes the emails it's given.
  const sent = [];
  const brevo = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.method === "POST") sent.push(JSON.parse(raw));
      const answer = req.method === "POST" ? { messageId: "x" } : /blockedContacts/.test(req.url) ? { contacts: [{ email: "P2@example.com", reason: { code: "contactFlaggedAsSpam" }, blockedAt: `${day(-3)}T10:00:00Z` }] } : /domains/.test(req.url) ? { domains: [{ domain_name: "ahmadstrackr.me", authenticated: true, verified: true }] } : { events: [] };
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(answer));
    });
  });
  await new Promise((r) => brevo.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => brevo.close(r)));
  // A page that says closed and open at once, as EY's did: kept, and something to check when there's time.
  const web = { ...withTrackr(GS, JPM), pages: { [GS.url]: "<p>Applications for this role are closed.</p><p>Apply now</p>" } };
  const dir = await project({ lastDailyRun: day(-1), entries: [] });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out } = await run(dir, { web, env: { ...env, BREVO_API_URL: `http://127.0.0.1:${brevo.address().port}`, MORNING_EMAIL_VIA: "brevo" } });

  assert.equal(code, 0, out);
  assert.deepEqual(sent.map((e) => e.to[0].email), ["p1@example.com", "p3@example.com"], out);
  assert.match(out, /marked an email as spam, or stopped them in Brevo \(1\): p\*\*\*@example\.com/);
  assert.match(out, /To check when there's time \(not in anyone's email\):\n(?: {2}.*\n)*? {2}Check: 1 listing's page says applications have closed/);
  const owner = JSON.stringify(sent[0]);
  assert.doesNotMatch(owner, /Check: |have closed but|Brevo|blocked/, "not in the owner's email");
});
