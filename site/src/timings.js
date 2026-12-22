import { TAGS } from "../app/src/lib/tags.js";

// How long firms take to reply, from people who chose to share when their own
// applications moved on (Settings, off by default). A firm's figure is a
// median, one voice each, and only once at least MIN_PEOPLE different people
// have one for it, so nobody can be picked out of it.

export const MIN_PEOPLE = 5;
const DAY_MS = 86_400_000;
/** Moved on this soon after "Applied": filling in what happened a while ago, not a reply. */
const CATCHING_UP_MS = 3_600_000;
/** How long a stage's date is kept: this year's applications and last year's. */
export const KEEP_DAYS = 400;

const RANK = { applied: 1, online_test: 2, interview: 3, offer: 4, rejected: 5 };
const FOR_WHOM = new Set(TAGS.filter((t) => t.group === "group").map((t) => t.tag));

/**
 * Notes that `me`'s application reached `status` just now: the statements to
 * run, [] if there's nothing to note. Going back a stage (a slip, or Undo)
 * takes out what came after it. Programmes for particular groups are never
 * noted: that could say something about the person (privacy policy, 5.2).
 */
export function noteStage(db, me, key, { before, status, tags = [], now = new Date().toISOString() }) {
  if (me.share_timings !== 1 || status === undefined || status === before || tags.some((t) => FOR_WHOM.has(t))) return [];
  const rank = RANK[status] ?? 0;
  const undone = Object.keys(RANK).filter((s) => RANK[s] > rank);
  return [
    db.prepare(`DELETE FROM stage_dates WHERE person_id = ?1 AND key = ?2 AND status IN (${undone.map((s) => `'${s}'`).join(", ") || "''"})`).bind(me.id, key),
    // Only from "Applied" on: an application first marked at a later stage has no start to count from.
    ...(rank === 0 ? [] : [db.prepare("INSERT INTO stage_dates (person_id, key, status, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING").bind(me.id, key, status, now)]),
  ];
}

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** { firm: days } from rows of { person, key, company, status, at }: the days from applying to the first reply. */
export function replyTimes(rows) {
  const applications = new Map();
  for (const r of rows) {
    const id = `${r.person} ${r.key}`;
    if (!applications.has(id)) applications.set(id, { person: r.person, company: r.company, first: Infinity });
    const a = applications.get(id);
    if (r.status === "applied") a.applied = Date.parse(r.at);
    else a.first = Math.min(a.first, Date.parse(r.at));
  }
  const firms = new Map();
  for (const { person, company, applied, first } of applications.values()) {
    if (!company || applied === undefined || !Number.isFinite(first) || first - applied < CATCHING_UP_MS) continue;
    if (!firms.has(company)) firms.set(company, new Map());
    const people = firms.get(company);
    people.set(person, [...(people.get(person) ?? []), (first - applied) / DAY_MS]);
  }
  return Object.fromEntries([...firms].filter(([, people]) => people.size >= MIN_PEOPLE).map(([company, people]) => [company, Math.max(1, Math.round(median([...people.values()].map(median))))]));
}

/** The same from the database, for every firm with enough. */
export async function timingsFrom(db) {
  const { results } = await db
    .prepare(
      `SELECT s.person_id AS person, s.key, s.status, s.at, json_extract(l.data, '$.company') AS company
       FROM stage_dates s JOIN listings l ON l.key = s.key AND json_valid(l.data)
       JOIN people p ON p.id = s.person_id AND p.share_timings = 1`,
    )
    .all();
  return replyTimes(results);
}
