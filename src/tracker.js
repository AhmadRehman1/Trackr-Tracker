import { fetchJson } from "./http.js";
import { byDate, isComingUp, TYPE_GROUPS, typeGroupOf } from "./email.js";
import { formatDate } from "./dates.js";

// A GitHub issue the watcher keeps up to date as a checklist of every open
// listing. Ticking one (in the GitHub app or website - issue checklists are
// clickable, unlike checkboxes in a file) marks it done, and the email's
// "Still to do" list leaves it out. Each line carries a hidden
// <!-- id:<key> --> so ticks survive the list being rebuilt.

const MARKER = "<!-- spring-week-watcher:tracker -->";
const TITLE = "First-year opportunities: tick what you've done";
// GitHub's limit for an issue body is 65,536 characters.
const MAX_BODY = 65_000;

/** { token, repo, api } from the GitHub Actions environment, or null when not available. */
export function trackerConfig(env = process.env) {
  const token = env.GITHUB_TOKEN?.trim();
  if (!token || !env.GITHUB_REPOSITORY) return null;
  return { token, repo: env.GITHUB_REPOSITORY, api: env.GITHUB_API_URL || "https://api.github.com" };
}

/** Map<key, ticked> for every checklist line in the issue body. */
export function parseTicks(body) {
  const ticks = new Map();
  for (const m of (body ?? "").matchAll(/^\s*[-*+] \[([ xX])\][^\n]*?<!-- id:([^\s>]+) -->/gm)) {
    ticks.set(m[2], m[1] !== " ");
  }
  return ticks;
}

/**
 * The issue body: what's coming up (closing within two weeks, or events this
 * week), then the rest of the to-do list by type, then what's done. Each
 * section is sorted soonest first.
 */
export function renderTrackerBody(entries, done, now = new Date()) {
  const todo = entries.filter((e) => !done.has(e.key));
  const ticked = entries.filter((e) => done.has(e.key)).sort(byDate);
  const comingUp = todo.filter((e) => isComingUp(e, now)).sort(byDate);
  const later = todo.filter((e) => !isComingUp(e, now));
  const sections = [
    { title: "Coming up: closing in the next 2 weeks, or this week's events", entries: comingUp },
    ...TYPE_GROUPS.map((type) => ({
      title: type.title,
      entries: later.filter((e) => typeGroupOf(e) === type).sort(byDate),
    })),
  ].filter((section) => section.entries.length > 0);

  const build = (withLinks) =>
    [
      MARKER,
      "Tick anything you've applied to, or aren't interested in. Ticked listings drop out of the email.",
      "",
      `**${todo.length} to do, ${ticked.length} done.** This list is rebuilt every morning: new listings are added, closed ones are removed, and your ticks are kept. ★ = firm not on The Trackr.`,
      "",
      ...(todo.length === 0 ? ["_Nothing left to do. Nice work._", ""] : []),
      ...sections.flatMap((section) => [
        `### ${section.title} (${section.entries.length})`,
        "",
        ...section.entries.map((e) => line(e, false, withLinks, now)),
        "",
      ]),
      `### Done (${ticked.length})`,
      "",
      ...(ticked.length > 0 ? ticked.map((e) => line(e, true, withLinks, now)) : ["_Nothing ticked yet._"]),
      "",
    ].join("\n");

  // Links make lines long (some application URLs are 300+ characters); drop
  // them if the list would otherwise be too big for an issue.
  const body = build(true);
  return body.length <= MAX_BODY ? body : build(false);
}

function line(entry, isDone, withLinks, now) {
  const title = md(entry.title);
  const date = entry.deadline
    ? `closes ${formatDate(entry.deadline, now)}`
    : entry.eventDate
      ? `on ${formatDate(entry.eventDate, now)}`
      : null;
  return [
    `- [${isDone ? "x" : " "}] ${entry.notOnTrackr ? "★ " : ""}**${md(entry.company)}** — ${withLinks ? `[${title}](<${entry.url.replace(/[<>\s]/g, encodeURIComponent)}>)` : title}`,
    entry.kind,
    date,
  ]
    .filter(Boolean)
    .join(" · ") + ` <!-- id:${entry.key} -->`;
}

function md(text) {
  return String(text ?? "").replace(/[\\[\]*_`<>]/g, "\\$&").replace(/\s+/g, " ").trim();
}

// ------------------------------------------------------------- GitHub API

function github(cfg, path, { method = "GET", body } = {}) {
  return fetchJson(`${cfg.api}/repos/${cfg.repo}${path}`, {
    method,
    body,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
}

/** The open tracker issue: by the number saved last run, else by its marker. Null if none. */
export async function findTrackerIssue(cfg, savedNumber) {
  if (savedNumber) {
    try {
      const issue = await github(cfg, `/issues/${savedNumber}`);
      if (issue.state === "open" && issue.body?.includes(MARKER)) return issue;
    } catch {
      // deleted or inaccessible: fall back to searching
    }
  }
  for (let page = 1; page <= 10; page++) {
    const issues = await github(cfg, `/issues?state=open&per_page=100&page=${page}`);
    const found = issues.find((i) => !i.pull_request && i.body?.includes(MARKER));
    if (found) return found;
    if (issues.length < 100) break;
  }
  return null;
}

/** Creates the issue, or updates its body if it changed. Returns the issue. */
export async function writeTrackerIssue(cfg, issue, body) {
  if (!issue) return github(cfg, "/issues", { method: "POST", body: { title: TITLE, body } });
  if (issue.body === body) return issue;
  return github(cfg, `/issues/${issue.number}`, { method: "PATCH", body: { body } });
}

/**
 * Closes the checklist once the tracker website has taken over (its ticks
 * have been copied there), with a comment saying where to go instead.
 */
export async function closeTrackerIssue(cfg, issue) {
  await github(cfg, `/issues/${issue.number}/comments`, {
    method: "POST",
    body: {
      body:
        "This checklist has moved to your tracker website, where you can set each listing's stage (applied, online test, interview, offer...) and keep notes. Your ticks were copied across as \"Applied\".\n\n" +
        "Your personal link is in your next watcher email. It isn't posted here because anyone with it can change your tracker.",
    },
  });
  return github(cfg, `/issues/${issue.number}`, { method: "PATCH", body: { state: "closed", state_reason: "completed" } });
}
