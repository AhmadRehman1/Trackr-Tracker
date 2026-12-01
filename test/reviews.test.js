import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../site/src/worker.js";
import { initials, messageHtml, reviewInput } from "../site/src/reviews.js";
import { fakeD1 } from "./helpers/fake-d1.js";

const FAQ = readFileSync(new URL("../site/public/faq.html", import.meta.url), "utf8");

function reviewSite() {
  const ASSETS = { fetch: async () => new Response(FAQ, { headers: { "Content-Type": "text/html; charset=utf-8" } }) };
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", ASSETS };
  const call = async (method, path, { token, body, ip = "1.2.3.4" } = {}) => {
    const res = await worker.fetch(
      new Request(`https://ahmadstrackr.me${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    return { status: res.status, data: await res.json() };
  };
  const page = async () => (await worker.fetch(new Request("https://ahmadstrackr.me/reviews"), env)).text();
  const people = async () => {
    await call("POST", "/api/admin/people", { token: "admin-secret", body: { people: [{ email: "owner@x.com", owner: true }, { email: "sam@x.com", name: "Sam" }] } });
    const list = (await call("GET", "/api/admin/people", { token: "admin-secret" })).data.people;
    return { owner: list.find((p) => p.owner), sam: list.find((p) => !p.owner) };
  };
  return { call, page, people };
}

const REVIEW = { name: "Tomlin", context: "University of Bristol", message: "Loving the tracker, it clears the rest.", consent: true };

test("a review waits until the owner shows it, then appears on /reviews with its phrase underlined", async () => {
  const s = reviewSite();
  const { owner, sam } = await s.people();
  assert.match(await s.page(), /No reviews yet/, "an empty page says so and offers the form");

  assert.equal((await s.call("POST", "/api/reviews", { body: { ...REVIEW, consent: false } })).status, 400, "needs permission to show it");
  assert.equal((await s.call("POST", "/api/reviews", { body: { ...REVIEW, message: "ok" } })).status, 400, "needs a sentence");
  const sent = await s.call("POST", "/api/reviews", { body: { ...REVIEW, email: "tom@uni.ac.uk" } });
  assert.equal(sent.status, 200);
  assert.doesNotMatch(await s.page(), /Loving the tracker/, "not shown before the owner reads it");

  assert.equal((await s.call("GET", "/api/reviews/all", { token: sam.token })).status, 403, "only the owner");
  const [waiting] = (await s.call("GET", "/api/reviews/all", { token: owner.token })).data.reviews;
  assert.equal(waiting.status, "waiting");
  assert.equal(waiting.email, "tom@uni.ac.uk");

  await s.call("PUT", `/api/reviews/${waiting.id}`, { token: owner.token, body: { status: "shown", highlight: "clears the rest" } });
  const html = await s.page();
  assert.match(html, /<strong>Tomlin<\/strong><span>University of Bristol<\/span>/);
  assert.match(html, /Loving the tracker, it <mark class="review-mark">clears the rest<\/mark>\./);
  assert.doesNotMatch(html, /tom@uni/, "the email is never shown");
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/reviews">/);
  assert.match(html, /<script src="\/reviews.js" defer><\/script>/);

  await s.call("PUT", `/api/reviews/${waiting.id}`, { token: owner.token, body: { status: "hidden" } });
  assert.doesNotMatch(await s.page(), /Loving the tracker/, "hidden again");
  assert.equal((await s.call("DELETE", `/api/reviews/${waiting.id}`, { token: owner.token })).status, 200);
  assert.equal((await s.call("GET", "/api/reviews/all", { token: owner.token })).data.reviews.length, 0);
});

test("the owner can add a review someone sent them, shown straight away; text is escaped", async () => {
  const s = reviewSite();
  const { owner } = await s.people();
  const added = await s.call("POST", "/api/reviews/add", { token: owner.token, body: { name: "Yusuf", context: "Via Instagram DM", message: "Yo your site is <b>sick</b>, the tracker is top.", highlight: "the tracker is top" } });
  assert.equal(added.data.status, "shown");
  const html = await s.page();
  assert.match(html, /&lt;b&gt;sick&lt;\/b&gt;/);
  assert.match(html, /<mark class="review-mark">the tracker is top<\/mark>/);
  assert.match(html, /<span class="review-initials" aria-hidden="true">Y<\/span>/);
});

test("reviews from one network are limited, and the hidden trap field saves nothing", async () => {
  const s = reviewSite();
  const { owner } = await s.people();
  assert.equal((await s.call("POST", "/api/reviews", { body: { ...REVIEW, website: "spam.example" } })).status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await s.call("POST", "/api/reviews", { body: REVIEW, ip: "9.9.9.9" })).status, 200);
  assert.equal((await s.call("POST", "/api/reviews", { body: REVIEW, ip: "9.9.9.9" })).status, 429);
  assert.equal((await s.call("GET", "/api/reviews/all", { token: owner.token })).data.reviews.length, 3, "the trap and the one over the limit aren't kept");
});

test("review helpers: initials, only real phrases underlined, lengths", () => {
  assert.equal(initials("Sam Lee"), "SL");
  assert.equal(initials("Tomlin"), "T");
  assert.equal(reviewInput({ name: "A", message: "A good long message", highlight: "not in it" }).review.highlight, "");
  assert.ok(reviewInput({ name: "A", message: "x".repeat(601) }).error);
  assert.equal(messageHtml("It CLEARS the rest", "clears"), 'It <mark class="review-mark">CLEARS</mark> the rest');
});
