// The tracker website's API, running as a Cloudflare Worker with a D1
// database. The page itself (public/) is served as static assets; requests
// that don't match a file come here.
//
// Two kinds of caller:
// - people, with the token from their personal link (Authorization: Bearer);
// - the daily watcher run, with ADMIN_TOKEN, which uploads listings, keeps
//   the list of people in sync and reads everyone's progress for the emails.

export const STATUSES = ["not_started", "applied", "online_test", "interview", "offer", "rejected", "not_interested"];
const MAX_NOTE = 2000;
// Listing uploads come in chunks of 50 (src/site.js); anything far bigger is a bug.
const MAX_BODY = 1_000_000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    try {
      return await route(request, env, url);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Something went wrong" }, 500);
    }
  },
};

async function route(request, env, url) {
  const { method } = request;
  const path = url.pathname;
  const db = env.DB;

  if (path.startsWith("/api/admin/")) {
    requireAdmin(request, env);
    if (method === "POST" && path === "/api/admin/listings") return json(await upsertListings(db, await body(request)));
    if (method === "POST" && path === "/api/admin/listings/retire") return json(await retireListings(db, await body(request)));
    if (method === "POST" && path === "/api/admin/people") return json(await syncPeople(db, await body(request)));
    if (method === "GET" && path === "/api/admin/people") return json(await allPeople(db));
    const person = /^\/api\/admin\/people\/(\d+)\/(rotate|welcomed|import)$/.exec(path);
    if (method === "POST" && person) {
      const id = Number(person[1]);
      if (person[2] === "rotate") return json(await rotateToken(db, id));
      if (person[2] === "welcomed") return json(await markWelcomed(db, id));
      return json(await importProgress(db, id, await body(request)));
    }
    throw new HttpError(404, "Not found");
  }

  const me = await authenticate(request, db);
  if (method === "GET" && path === "/api/me") return json(await myTracker(db, me));
  const progress = /^\/api\/progress\/(.+)$/.exec(path);
  if (method === "PUT" && progress) {
    return json(await saveProgress(db, me, decodeURIComponent(progress[1]), await body(request)));
  }
  throw new HttpError(404, "Not found");
}

// ------------------------------------------------------------------ people

async function authenticate(request, db) {
  const token = bearer(request);
  if (!token) throw new HttpError(401, "Missing link token");
  const person = await db.prepare("SELECT id, name, email FROM people WHERE token = ?1 AND active = 1").bind(token).first();
  if (!person) throw new HttpError(401, "This link isn't valid any more");
  return person;
}

/** The page's data: who you are, open listings (plus closed ones you're tracking), and your progress. */
async function myTracker(db, me) {
  const [listings, progress, first] = await Promise.all([
    db
      .prepare(
        `SELECT key, data, first_seen, active FROM listings
         WHERE active = 1 OR key IN (SELECT key FROM progress WHERE person_id = ?1 AND (status != 'not_started' OR note != '' OR next_step IS NOT NULL))`,
      )
      .bind(me.id)
      .all(),
    db.prepare("SELECT key, status, note, next_step, updated_at FROM progress WHERE person_id = ?1").bind(me.id).all(),
    db.prepare("SELECT MIN(first_seen) AS at FROM listings").first(),
  ]);
  return {
    me: { name: me.name },
    // When listings were first uploaded: those are all "first seen" then, so not new.
    firstUpload: first?.at ?? null,
    statuses: STATUSES,
    listings: listings.results.map(listingRow),
    progress: Object.fromEntries(
      progress.results.map((p) => [p.key, { status: p.status, note: p.note, nextStep: p.next_step, updatedAt: p.updated_at }]),
    ),
  };
}

async function saveProgress(db, me, key, input) {
  const status = input.status;
  const note = input.note;
  if (status !== undefined && !STATUSES.includes(status)) throw new HttpError(400, "Unknown status");
  if (note !== undefined && (typeof note !== "string" || note.length > MAX_NOTE)) {
    throw new HttpError(400, `Notes can be up to ${MAX_NOTE} characters`);
  }
  // nextStep: "YYYY-MM-DD" to set, "" or null to clear, absent to leave as is.
  const nextStep = input.nextStep;
  if (nextStep !== undefined && nextStep !== null && nextStep !== "" && !isIsoDate(nextStep)) {
    throw new HttpError(400, "Next step must be a date (YYYY-MM-DD)");
  }
  if (status === undefined && note === undefined && nextStep === undefined) throw new HttpError(400, "Nothing to save");
  const listing = await db.prepare("SELECT key FROM listings WHERE key = ?1").bind(key).first();
  if (!listing) throw new HttpError(404, "No such listing");

  const now = new Date().toISOString();
  const saved = await db
    .prepare(
      `INSERT INTO progress (person_id, key, status, note, next_step, updated_at)
       VALUES (?1, ?2, COALESCE(?3, 'not_started'), COALESCE(?4, ''), ?7, ?5)
       ON CONFLICT (person_id, key) DO UPDATE SET
         status = COALESCE(?3, status), note = COALESCE(?4, note),
         next_step = CASE WHEN ?6 = 1 THEN ?7 ELSE next_step END, updated_at = ?5
       RETURNING status, note, next_step, updated_at`,
    )
    .bind(me.id, key, status ?? null, note ?? null, now, nextStep === undefined ? 0 : 1, nextStep || null)
    .first();
  return { key, status: saved.status, note: saved.note, nextStep: saved.next_step, updatedAt: saved.updated_at };
}

// ------------------------------------------------------------------- admin

function requireAdmin(request, env) {
  const token = bearer(request);
  if (!env.ADMIN_TOKEN || !token || !timingSafeEqual(token, env.ADMIN_TOKEN)) throw new HttpError(401, "Not allowed");
}

/** { listings: [{ key, ... }], seenAt } - adds or refreshes listings, in one statement. */
async function upsertListings(db, { listings, seenAt }) {
  if (!Array.isArray(listings) || typeof seenAt !== "string") throw new HttpError(400, "Expected { listings, seenAt }");
  for (const l of listings) {
    if (typeof l?.key !== "string" || !l.key) throw new HttpError(400, "Every listing needs a key");
  }
  if (listings.length === 0) return { upserted: 0 };
  await db
    .prepare(
      `INSERT INTO listings (key, data, first_seen, last_seen, active)
       SELECT json_extract(value, '$.key'), json(value), ?1, ?1, 1 FROM json_each(?2) WHERE true
       ON CONFLICT (key) DO UPDATE SET data = excluded.data, last_seen = excluded.last_seen, active = 1`,
    )
    .bind(seenAt, JSON.stringify(listings))
    .run();
  return { upserted: listings.length };
}

/**
 * { seenAt, sources? } - listings not uploaded in this run have closed.
 * They're kept, but hidden unless tracked. With `sources` (the websites that
 * loaded this run, e.g. ["trackr", "higherin"]), only their listings are
 * retired, so a site that's down for a day doesn't make its listings vanish.
 */
async function retireListings(db, { seenAt, sources }) {
  if (typeof seenAt !== "string") throw new HttpError(400, "Expected { seenAt }");
  if (sources !== undefined && (!Array.isArray(sources) || !sources.every((s) => typeof s === "string"))) {
    throw new HttpError(400, "Expected sources to be a list of names");
  }
  const result = await db
    .prepare(
      `UPDATE listings SET active = 0 WHERE active = 1 AND last_seen < ?1
       AND (?2 IS NULL OR substr(key, 1, instr(key, ':') - 1) IN (SELECT value FROM json_each(?2)))`,
    )
    .bind(seenAt, sources === undefined ? null : JSON.stringify(sources))
    .run();
  return { retired: result.meta?.changes ?? 0 };
}

/**
 * { people: [{ email, name?, owner? }] } - adds anyone new (with a fresh
 * link), updates names, and deactivates anyone no longer listed (their
 * progress is kept, in case they're added back). Returns everyone.
 */
async function syncPeople(db, { people }) {
  if (!Array.isArray(people)) throw new HttpError(400, "Expected { people }");
  const rows = people.map((p) => {
    const email = String(p?.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Invalid email");
    return { email, name: p.name ? String(p.name).slice(0, 100) : null, owner: p.owner ? 1 : 0, token: newToken() };
  });
  const now = new Date().toISOString();
  const list = JSON.stringify(rows);
  await db.batch([
    db
      .prepare(
        `INSERT INTO people (email, name, token, is_owner, active, created_at)
         SELECT json_extract(value, '$.email'), json_extract(value, '$.name'), json_extract(value, '$.token'),
                json_extract(value, '$.owner'), 1, ?2
         FROM json_each(?1) WHERE true
         ON CONFLICT (email) DO UPDATE SET
           name = COALESCE(excluded.name, name), is_owner = excluded.is_owner, active = 1`,
      )
      .bind(list, now),
    db
      .prepare("UPDATE people SET active = 0 WHERE email NOT IN (SELECT json_extract(value, '$.email') FROM json_each(?1))")
      .bind(list),
  ]);
  return allPeople(db);
}

/** Everyone, with their link token and progress, for the watcher's emails. */
async function allPeople(db) {
  const [people, progress] = await Promise.all([
    db.prepare("SELECT id, email, name, token, is_owner, active, welcomed_at FROM people ORDER BY id").all(),
    db.prepare("SELECT person_id, key, status, note, next_step FROM progress").all(),
  ]);
  return {
    people: people.results.map((p) => ({
      id: p.id,
      email: p.email,
      name: p.name,
      token: p.token,
      owner: p.is_owner === 1,
      active: p.active === 1,
      welcomedAt: p.welcomed_at,
      progress: Object.fromEntries(
        progress.results.filter((r) => r.person_id === p.id).map((r) => [r.key, { status: r.status, note: r.note, nextStep: r.next_step }]),
      ),
    })),
  };
}

async function rotateToken(db, id) {
  const token = newToken();
  const result = await db.prepare("UPDATE people SET token = ?1 WHERE id = ?2").bind(token, id).run();
  if (!result.meta?.changes) throw new HttpError(404, "No such person");
  return { id, token };
}

async function markWelcomed(db, id) {
  await db.prepare("UPDATE people SET welcomed_at = ?1 WHERE id = ?2").bind(new Date().toISOString(), id).run();
  return { id };
}

/**
 * { statuses: { key: status } } - sets statuses for listings this person
 * hasn't touched yet (existing progress always wins). Used once, to move
 * the GitHub checklist's ticks across.
 */
async function importProgress(db, id, { statuses }) {
  if (!statuses || typeof statuses !== "object") throw new HttpError(400, "Expected { statuses }");
  const rows = Object.entries(statuses)
    .filter(([, status]) => STATUSES.includes(status))
    .map(([key, status]) => ({ key, status }));
  if (rows.length === 0) return { imported: 0 };
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO progress (person_id, key, status, note, updated_at)
       SELECT ?1, json_extract(value, '$.key'), json_extract(value, '$.status'), '', ?2 FROM json_each(?3)
       WHERE json_extract(value, '$.key') IN (SELECT key FROM listings)`,
    )
    .bind(id, new Date().toISOString(), JSON.stringify(rows))
    .run();
  return { imported: result.meta?.changes ?? 0 };
}

// ----------------------------------------------------------------- helpers

function listingRow(row) {
  return { ...JSON.parse(row.data), key: row.key, firstSeen: row.first_seen, active: row.active === 1 };
}

function bearer(request) {
  return /^Bearer\s+(\S+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? null;
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

async function body(request) {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) throw new HttpError(413, "Too big");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "Too big");
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object") return value;
  } catch {
    // fall through
  }
  throw new HttpError(400, "Expected a JSON object");
}

/** 32 random bytes, base64url: the secret part of a personal link. */
function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
