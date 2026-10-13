import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  closeTrackerIssue,
  findTrackerIssue,
  parseTicks,
  renderTrackerBody,
  trackerConfig,
  writeTrackerIssue,
} from "../src/tracker.js";

const NOW = new Date("2026-10-12T08:00:00Z");

const ENTRIES = [
  { key: "trackr:b", company: "Dare", title: "Spring Insight Week 2027", url: "https://x.test/b", kind: "Spring week" },
  {
    key: "trackr:a",
    company: "Blackstone",
    title: "2027 Spring Insight Programme",
    url: "https://x.test/a",
    kind: "Spring week",
    deadline: "2026-10-16",
  },
  {
    key: "targetjobs:event-1",
    company: "Acme [UK]",
    title: "Insight *evening*",
    url: "https://x.test/c?a=1",
    kind: "Event",
    eventDate: "2026-11-06",
    notOnTrackr: true,
  },
];

test("renderTrackerBody puts what's coming up first, then the rest by type, then done", () => {
  const body = renderTrackerBody(ENTRIES, new Set(["trackr:b"]), NOW);
  assert.ok(body.startsWith("<!-- spring-week-watcher:tracker -->"));
  assert.ok(body.includes("**2 to do, 1 done.**"));
  const headings = body.split("\n").filter((l) => l.startsWith("### "));
  assert.deepEqual(headings, [
    "### Coming up: closing in the next 2 weeks, or this week's events (1)",
    "### Events (1)",
    "### Done (1)",
  ]);
  assert.ok(body.includes("- [ ] **Blackstone** — [2027 Spring Insight Programme](<https://x.test/a>) · Spring week · closes 16 Oct <!-- id:trackr:a -->\n"));
  assert.ok(body.includes("- [ ] ★ **Acme \\[UK\\]** — [Insight \\*evening\\*](<https://x.test/c?a=1>) · Event · on 6 Nov <!-- id:targetjobs:event-1 -->"));
  assert.ok(body.includes("- [x] **Dare** — [Spring Insight Week 2027](<https://x.test/b>) · Spring week <!-- id:trackr:b -->"));
});

test("renderTrackerBody drops links rather than exceed GitHub's size limit", () => {
  const many = Array.from({ length: 300 }, (_, i) => ({
    key: `trackr:${i}`,
    company: "Firm",
    title: `Programme ${i}`,
    url: `https://x.test/${"a".repeat(300)}/${i}`,
    kind: "Spring week",
  }));
  const body = renderTrackerBody(many, new Set(), NOW);
  assert.ok(body.length <= 65_000);
  assert.ok(!body.includes("https://"));
  assert.equal(parseTicks(body).size, 300);
});

test("parseTicks reads ticks back, including after GitHub converts line endings", () => {
  const body = renderTrackerBody(ENTRIES, new Set(), NOW)
    .replace("- [ ] **Blackstone**", "- [x] **Blackstone**")
    .replace(/\n/g, "\r\n");
  assert.deepEqual(
    parseTicks(body),
    new Map([
      ["trackr:a", true],
      ["targetjobs:event-1", false],
      ["trackr:b", false],
    ]),
  );
  assert.equal(parseTicks(null).size, 0);
});

test("trackerConfig needs a token and a repository", () => {
  assert.equal(trackerConfig({}), null);
  assert.equal(trackerConfig({ GITHUB_TOKEN: "t" }), null);
  assert.deepEqual(trackerConfig({ GITHUB_TOKEN: " t\n", GITHUB_REPOSITORY: "o/r" }), {
    token: "t",
    repo: "o/r",
    api: "https://api.github.com",
  });
});

// A tiny stand-in for the GitHub issues API.
async function fakeGitHub(issues) {
  const requests = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      requests.push({ method: req.method, url: req.url, auth: req.headers.authorization });
      const body = raw ? JSON.parse(raw) : null;
      const send = (status, data) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      const one = /^\/repos\/o\/r\/issues\/(\d+)$/.exec(req.url);
      if (req.method === "GET" && req.url.startsWith("/repos/o/r/issues?")) {
        return send(200, issues.filter((i) => i.state === "open"));
      }
      if (req.method === "GET" && one) {
        const issue = issues.find((i) => i.number === Number(one[1]));
        return issue ? send(200, issue) : send(404, { message: "Not Found" });
      }
      if (req.method === "POST" && req.url === "/repos/o/r/issues") {
        const issue = { number: issues.length + 1, state: "open", html_url: `https://github.test/${issues.length + 1}`, ...body };
        issues.push(issue);
        return send(201, issue);
      }
      const comments = /^\/repos\/o\/r\/issues\/(\d+)\/comments$/.exec(req.url);
      if (req.method === "POST" && comments) {
        const issue = issues.find((i) => i.number === Number(comments[1]));
        (issue.comments ??= []).push(body.body);
        return send(201, { body: body.body });
      }
      if (req.method === "PATCH" && one) {
        const issue = issues.find((i) => i.number === Number(one[1]));
        Object.assign(issue, body);
        return send(200, issue);
      }
      send(404, { message: "Not Found" });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const cfg = { token: "secret", repo: "o/r", api: `http://127.0.0.1:${server.address().port}` };
  return { cfg, requests, close: () => new Promise((resolve) => server.close(resolve)) };
}

test("the tracker issue is created, found again, and only updated when it changes", async () => {
  const issues = [
    { number: 1, state: "open", body: "unrelated issue" },
    { number: 2, state: "open", body: "a PR", pull_request: {} },
  ];
  const gh = await fakeGitHub(issues);
  try {
    assert.equal(await findTrackerIssue(gh.cfg, null), null);

    const body = renderTrackerBody(ENTRIES, new Set(), NOW);
    const created = await writeTrackerIssue(gh.cfg, null, body);
    assert.equal(created.number, 3);
    assert.match(created.title, /tick what you've done/);
    assert.equal(gh.requests.at(-1).auth, "Bearer secret");

    // Found by saved number, or by its marker when the number is stale.
    assert.equal((await findTrackerIssue(gh.cfg, 3)).number, 3);
    assert.equal((await findTrackerIssue(gh.cfg, 99)).number, 3);

    const before = gh.requests.length;
    await writeTrackerIssue(gh.cfg, created, body);
    assert.equal(gh.requests.length, before, "unchanged body: no request");

    const updated = await writeTrackerIssue(gh.cfg, created, renderTrackerBody(ENTRIES, new Set(["trackr:a"]), NOW));
    assert.equal(gh.requests.at(-1).method, "PATCH");
    assert.equal(parseTicks(updated.body).get("trackr:a"), true);

    // A closed tracker isn't reused.
    issues[2].state = "closed";
    assert.equal(await findTrackerIssue(gh.cfg, 3), null);
  } finally {
    await gh.close();
  }
});

test("the checklist is closed with a pointer to the website, without the link itself", async () => {
  const issues = [{ number: 1, state: "open", body: renderTrackerBody(ENTRIES, new Set(), NOW) }];
  const gh = await fakeGitHub(issues);
  try {
    const closed = await closeTrackerIssue(gh.cfg, issues[0]);
    assert.equal(closed.state, "closed");
    assert.match(issues[0].comments[0], /moved to your tracker website/);
    assert.doesNotMatch(issues[0].comments[0], /#t=|https?:/);
    assert.equal(await findTrackerIssue(gh.cfg, 1), null);
  } finally {
    await gh.close();
  }
});
