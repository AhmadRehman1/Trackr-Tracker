import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";

// Saved searches on the server: kept tidy, a few each, only ever your own, and gone with your tracker.

const site = async (emails) => {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const call = async (method, path, { token = "admin", body } = {}) => {
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
    return { status: res.status, body: await res.json() };
  };
  const { body } = await call("POST", "/api/admin/people", { body: { people: emails.map((email, i) => ({ email, name: "T", owner: i === 0 })) } });
  return { env, call, tokens: body.people.map((p) => p.token) };
};

test("a search is saved once, tidied, listed with the tracker, and sent to the morning run", async () => {
  const { call, tokens: [, sam, kim] } = await site(["o@x.test", "sam@x.test", "kim@x.test"]);
  const save = (query, token = sam) => call("POST", "/api/me/searches", { token, body: { query } });
  assert.deepEqual((await save("?q=quant&sort=new&junk=1&type=all")).body.searches.map((s) => s.query), ["?q=quant&type=all"]);
  assert.equal((await save("?q=quant&type=all")).body.searches.length, 1);
  for (const bad of ["", "?type=all", 5, undefined, "?junk=1"]) assert.equal((await save(bad)).status, 400, String(bad));
  assert.equal((await call("GET", "/api/me", { token: sam })).body.searches.length, 1);
  assert.deepEqual((await call("GET", "/api/me", { token: kim })).body.searches, []);
  const { people } = (await call("GET", "/api/admin/people")).body;
  assert.deepEqual(people.map((p) => p.searches), [[], ["?q=quant&type=all"], []]);
  // Five is the most.
  for (const q of ["a1", "b2", "c3", "d4"]) assert.equal((await save(`?q=${q}&type=all`)).status, 200);
  assert.equal((await save("?q=e5&type=all")).status, 409);
});

test("nobody can save, see or remove someone else's", async () => {
  const { call, tokens: [, sam, kim] } = await site(["o@x.test", "sam@x.test", "kim@x.test"]);
  assert.equal((await call("POST", "/api/me/searches", { token: "nope", body: { query: "?q=a&type=all" } })).status, 401);
  const { id } = (await call("POST", "/api/me/searches", { token: sam, body: { query: "?q=quant&type=all" } })).body.searches[0];
  await call("DELETE", `/api/me/searches/${id}`, { token: kim });
  assert.equal((await call("GET", "/api/me", { token: sam })).body.searches.length, 1);
  assert.deepEqual((await call("DELETE", `/api/me/searches/${id}`, { token: sam })).body.searches, []);
});

test("deleting your tracker deletes your searches", async () => {
  const { env, call, tokens: [, sam] } = await site(["o@x.test", "sam@x.test"]);
  await call("POST", "/api/me/searches", { token: sam, body: { query: "?q=quant&type=all" } });
  await env.DB.prepare("UPDATE people SET source = 'signup' WHERE email = 'sam@x.test'").run();
  assert.equal((await call("DELETE", "/api/me", { token: sam })).status, 200);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM saved_searches").first()).n, 0);
});
