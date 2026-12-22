// The firms' job boards found from listings' links (src/boards.js).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boardId, boardOf, boardsToRead, readFoundBoards, rememberBoards, saveFoundBoards, updateFoundBoards } from "../src/boards.js";
import { KNOWN_BOARDS } from "../src/sources/firm-boards.js";

const day = "2026-12-22";
const idOf = (link) => {
  const b = boardOf(link);
  return b && boardId(b);
};

test("boardOf: the board behind a link to one job, on each kind of applicant system", () => {
  const cases = {
    "https://job-boards.greenhouse.io/mavensecuritiesholdingltd/jobs/4501?gh_src=x": "greenhouse/mavensecuritiesholdingltd",
    "https://job-boards.eu.greenhouse.io/glencoreuk/jobs/1": "greenhouse/glencoreuk",
    "https://boards.greenhouse.io/embed/job_app?for=Baringa&token=1": "greenhouse/baringa",
    "https://jobs.lever.co/palantir/abc-def": "lever/palantir",
    "https://jobs.eu.lever.co/cirrus/abc": "lever/cirrus",
    "https://jobs.ashbyhq.com/iwoca.co.uk/abc": "ashby/iwoca.co.uk",
    "https://jobs.smartrecruiters.com/PartnersGroupAG/744": "smartrecruiters/partnersgroupag",
    "https://apply.workable.com/control-risks-6/j/ABC/": "workable/control-risks-6",
    "https://cfc.pinpointhq.com/en/postings/1": "pinpoint/cfc",
    "https://codestone.teamtailor.com/jobs/1-x": "teamtailor/codestone",
    "https://ikpartners.recruitee.com/o/x": "recruitee/ikpartners",
    "https://mcfcorpfin.jobs.personio.com/job/1": "personio/mcfcorpfin",
    "https://pexip.bamboohr.com/careers/626": "bamboohr/pexip",
    "https://hdow.fa.us6.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1003/job/9": "oracle/hdow.fa.us6.oraclecloud.com",
    "https://tp.wd107.myworkdayjobs.com/en-US/TP-ICAP/job/London/x_R1": "workday/tp/tp-icap",
  };
  for (const [link, id] of Object.entries(cases)) assert.equal(idOf(link), id, link);
  assert.equal(boardOf("https://jobs.eu.lever.co/cirrus/abc").eu, true);
  assert.equal(boardOf("https://hdow.fa.us6.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1003/job/9").site, "CX_1003");
});

test("boardOf: nothing for a firm's own page, a job with no firm in its link, or a host that only looks like a job board", () => {
  for (const link of [
    "https://www.rothschildandco.com/careers",
    "https://apply.workable.com/j/ABC123",
    "https://job-boards.greenhouse.io/",
    "https://job-boards.greenhouse.io.evil.example/x/jobs/1",
    "https://evil.example/?u=https://jobs.lever.co/x",
    "https://jobs.lever.co/..%2f..%2fadmin/1",
    "https://www.teamtailor.com/jobs",
    "not a link",
    null,
  ]) assert.equal(boardOf(link), null, String(link));
});

test("a board a listing links to is remembered once, under the first firm's name; ones read already, recruiters' and nameless ones aren't", () => {
  const { boards, added } = updateFoundBoards({}, {
    day,
    known: new Set(["greenhouse/imc"]),
    listings: [
      { company: "Glencore", url: "https://job-boards.eu.greenhouse.io/glencoreuk/jobs/1" },
      { company: "Glencore UK", url: "https://boards.greenhouse.io/glencoreuk/jobs/2" },
      { company: "IMC", url: "https://job-boards.eu.greenhouse.io/imc/jobs/1" },
      { company: "Evercore", url: "https://jobs.smartrecruiters.com/Wiser/1" },
      { company: "Unknown company", url: "https://3173.pinpointhq.com/postings/1" },
      { company: "Hayfin", url: "https://www.hayfin.com/careers", fallbacks: ["https://apply.workable.com/hayfin-capital-management/j/1"] },
    ],
  });
  assert.deepEqual(boards, {
    "greenhouse/glencoreuk": { ats: "greenhouse", slug: "glencoreuk", company: "Glencore", found: day },
    "workable/hayfin-capital-management": { ats: "workable", slug: "hayfin-capital-management", company: "Hayfin", found: day },
  });
  assert.deepEqual(added, ["Glencore", "Hayfin"]);
});

test("two names on a board are one group's; three unlike firms make it a recruiter's, which isn't read", () => {
  const on = (company) => ({ company, url: "https://jobs.lever.co/somewhere/1" });
  const two = updateFoundBoards({}, { day, listings: [on("Financial Technology Partners"), on("FT Partners"), on("FT Partners")] }).boards;
  assert.equal(two["lever/somewhere"].shared, undefined);
  const three = updateFoundBoards(two, { day, listings: [on("Evercore")] }).boards;
  assert.equal(three["lever/somewhere"].shared, true);
  assert.equal(two["lever/somewhere"].shared, undefined, "what it was given is left alone");
  assert.deepEqual(boardsToRead(three, { day }), []);
  // A bank's Workday site carries its subsidiaries' names, however many.
  const wd = (company) => ({ company, url: "https://tp.wd107.myworkdayjobs.com/TP-ICAP/job/x_1" });
  assert.equal(updateFoundBoards({}, { day, listings: ["TP ICAP", "Liquidnet", "Parameta", "Tullett"].map(wd) }).boards["workday/tp/tp-icap"].shared, undefined);
});

test("a board that's gone is left alone after a week of 404s and tried again monthly; one that's only down isn't given up on", () => {
  const id = "ashby/lendable";
  let boards = { [id]: { ats: "ashby", slug: "lendable", company: "Lendable", found: "2026-12-01", read: "2026-12-02" } };
  const fail = (status, on) => (boards = updateFoundBoards(boards, { day: on, outcomes: [{ id, ok: false, status }] }).boards);
  for (let i = 10; i < 30; i++) fail(i % 2 ? 503 : 429, `2026-12-${i}`);
  assert.equal(boards[id].gone, undefined);
  for (let i = 1; i <= 7; i++) fail(404, `2027-01-0${i}`);
  assert.equal(boards[id].gone, "2027-01-07");
  assert.equal(boardsToRead(boards, { day: "2027-01-20" }).length, 0);
  assert.equal(boardsToRead(boards, { day: "2027-02-06" }).length, 1);
  fail(404, "2027-02-06");
  assert.equal(boardsToRead(boards, { day: "2027-02-07" }).length, 0, "still gone: another month");
  boards = updateFoundBoards(boards, { day: "2027-03-08", outcomes: [{ id, ok: true }] }).boards;
  assert.deepEqual(boards[id], { ats: "ashby", slug: "lendable", company: "Lendable", found: "2026-12-01", read: "2026-12-02" });
});

test("a board's first read is marked, and it's a found one", () => {
  const boards = { a: { ats: "lever", slug: "a", company: "A", found: day }, b: { ats: "lever", slug: "b", company: "B", found: day, read: day } };
  assert.deepEqual(boardsToRead(boards, { day, known: new Set() }).map((b) => [b.id, b.found, b.firstRead]), [["a", true, true], ["b", true, false]]);
  assert.deepEqual(boardsToRead(boards, { day, known: new Set(["a", "b"]) }), []);
});

test("data/boards.json is saved sorted, a board to a line, and read back; a missing file is no boards", async () => {
  const path = join(await mkdtemp(join(tmpdir(), "boards-")), "boards.json");
  assert.deepEqual(readFoundBoards({ path }), {});
  const boards = { "lever/b": { ats: "lever", slug: "b", company: "B", found: day }, "ashby/a": { ats: "ashby", slug: "a", company: "A", found: day } };
  await saveFoundBoards(boards, { path });
  assert.deepEqual(readFoundBoards({ path }), boards);
  assert.deepEqual(readFileSync(path, "utf8").split("\n").map((l) => l.slice(0, 11)), ["{", ' "ashby/a": ', ' "lever/b": ', "}", ""].map((l) => l.slice(0, 11)));
});

test("after a run its boards are saved, and nothing that goes wrong there can fail it", async (t) => {
  const said = [];
  t.mock.method(console, "log", (line) => said.push(line));
  t.mock.method(console, "warn", (line) => said.push(line));
  const dir = await mkdtemp(join(tmpdir(), "boards-"));
  const path = join(dir, "boards.json");
  await rememberBoards([{ company: "Runna", url: "https://jobs.ashbyhq.com/runna/1", fallbacks: null }], [], { known: new Set(), day, path });
  await rememberBoards([], [{ id: "ashby/runna", ok: true }, { id: "ashby/other", ok: true }], { known: new Set(), day: "2026-12-23", path });
  assert.deepEqual(readFoundBoards({ path }), { "ashby/runna": { ats: "ashby", slug: "runna", company: "Runna", found: day, read: "2026-12-23" } });
  await rememberBoards([{ company: "Runna", url: "https://jobs.ashbyhq.com/runna/1" }], [], { known: new Set(), day, path: join(dir, "no", "such", "dir.json") });
  assert.match(said[0], /Found 1 more careers board to read directly from the next run: Runna/);
  assert.match(said[1], /couldn't save the careers boards/);
  assert.equal(said.length, 2);
});

test("the real data/boards.json: every board is named as its details say, has a firm, and isn't one that's read already", () => {
  const boards = readFoundBoards();
  assert.ok(Object.keys(boards).length > 150);
  for (const [id, b] of Object.entries(boards)) {
    assert.equal(boardId(b), id);
    assert.ok(b.company && b.found, id);
    assert.ok(!KNOWN_BOARDS.has(id), `${id} is in BOARDS too`);
  }
});
