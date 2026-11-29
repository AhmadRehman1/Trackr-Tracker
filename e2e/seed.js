// Adds sample listings and test people to the local site before the tests
// run. Their personal-link tokens are passed to the tests in E2E_TOKENS.
const port = Number(process.env.E2E_PORT ?? 8788);
const base = `http://127.0.0.1:${port}`;

/** YYYY-MM-DD, `days` from today. */
export const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export const LISTINGS = [
  { key: "trackr:1", company: "Goldman Sachs", title: "Spring Week 2027", url: "https://example.com/gs", kind: "Spring week", deadline: day(2), details: "London" },
  { key: "trackr:2", company: "J.P. Morgan", title: "Markets Spring Insight", url: "https://example.com/jpm", kind: "Spring week", deadline: day(25), details: "Women" },
  { key: "targetjobs:event-3", company: "KPMG", title: "Insight Evening", url: "https://example.com/kpmg", kind: "Event", eventDate: day(5), details: "Canada Square" },
  { key: "higherin:4", company: "Deloitte", title: "Audit Open Day", url: "https://example.com/deloitte", kind: "Insight programme", details: "Not open yet" },
];

// The browser projects in playwright.config.js.
export const PROJECTS = ["desktop", "android", "iphone"];

// One person per test that changes someone's tracker, and per browser
// project, so tests running in parallel don't see each other's changes. The
// first is the site's owner.
const ROLES = ["status", "note", "emails", "follow", "firm-follow"];
export const PEOPLE = [...ROLES.flatMap((role) => PROJECTS.map((p) => `${role}-${p}`)), "reader"];

export async function admin(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: "Bearer e2e-admin", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

export default async function seed() {
  await admin("POST", "/api/admin/listings", { listings: LISTINGS, seenAt: new Date().toISOString() });
  const { people } = await admin("POST", "/api/admin/people", {
    people: PEOPLE.map((name, i) => ({ email: `${name}@example.com`, name: `Tester ${name}`, owner: i === 0 })),
  });
  process.env.E2E_TOKENS = JSON.stringify(Object.fromEntries(people.map((p) => [p.email.split("@")[0], p.token])));
  // They've set up already (their year, what to email them about), so their
  // trackers open on the list; e2e/signup.spec.js sets up someone new.
  await Promise.all(
    people.map(async (p) => {
      const res = await fetch(`${base}/api/me/settings`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${p.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ year: "first", types: ["spring", "insight", "work", "events"] }),
      });
      if (!res.ok) throw new Error(`Setting up ${p.email}: ${res.status} ${await res.text()}`);
    }),
  );
}
