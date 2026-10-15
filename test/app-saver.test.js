import { test } from "node:test";
import assert from "node:assert/strict";
import { createSaver } from "../site/app/src/lib/saver.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("a save answered while a new link is being made is sent again with the new link", async () => {
  let token = "old";
  let changing = true;
  const sent = [];
  globalThis.fetch = async (path, { headers }) => {
    const auth = headers.Authorization.slice(7);
    sent.push(auth);
    const ok = auth === "new";
    return { ok, status: ok ? 200 : 401, json: async () => ({}) };
  };
  let unauthorized = false;
  const statuses = [];
  const saver = createSaver({
    getToken: () => token,
    linkChanging: () => changing,
    onStatus: (text) => statuses.push(text),
    onUnauthorized: () => (unauthorized = true),
  });
  saver.queue("trackr:1", { status: "applied" });
  await wait(50);
  // The new link arrives after the old one has already been refused.
  token = "new";
  changing = false;
  await wait(700);
  assert.equal(unauthorized, false);
  assert.equal(sent.at(-1), "new");
  assert.equal(statuses.at(-1), "Saved");
});

test("a refused link with no new one coming says the link has stopped working", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
  let unauthorized = false;
  const saver = createSaver({ getToken: () => "old", onStatus: () => {}, onUnauthorized: () => (unauthorized = true) });
  saver.queue("trackr:1", { status: "applied" });
  await wait(50);
  assert.equal(unauthorized, true);
});
