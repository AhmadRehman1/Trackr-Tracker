// A stand-in for OpenAI's Chat Completions for the browser tests: the local
// site (e2e/server.sh) asks it for "Find programmes for you" picks. It
// reads the numbered list the Worker sends (site/src/suggest.js) and picks
// the rows that share a word with what was asked, so tests know what comes
// back. Asking for "nothing" gets no picks; asking for "fail" gets an error.
import { createServer } from "node:http";

const port = Number(process.env.E2E_OPENAI_PORT ?? 8791);

/** The answer for one request: rows whose text shares a word (4+ letters) with the question. */
export function answer(body) {
  const list = body.messages.find((m) => m.role === "system" && /^Today's list/.test(m.content))?.content ?? "";
  const question = body.messages.at(-1).content;
  const want = /What they want: """([\s\S]*)"""/.exec(question)?.[1] ?? "";
  const leaveOut = new Set((/leave out: ([\d, ]+)\./.exec(question)?.[1] ?? "").split(", ").map(Number));
  const words = want.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  if (words.includes("nothing")) return { picks: [], note: "Nothing on the list is close to that." };
  const picks = list
    .split("\n")
    .slice(1)
    .map((line) => ({ n: Number(line.split(" | ")[0]), line: line.toLowerCase() }))
    .filter((r) => !leaveOut.has(r.n) && words.some((w) => r.line.includes(w)))
    .slice(0, 8)
    .map((r) => ({ n: r.n, why: `You asked about ${words.find((w) => r.line.includes(w))}, and this is one.` }));
  return { picks, note: picks.length ? "Open ones first." : "Nothing on the list matches those words." };
}

createServer((req, res) => {
  const reply = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "GET" && req.url === "/") return reply(200, { ok: true });
  if (req.method !== "POST" || req.url !== "/v1/chat/completions") return reply(404, { error: { message: "not found" } });
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw);
    if (/fail/i.test(body.messages.at(-1).content)) return reply(500, { error: { message: "pretend failure, for the test" } });
    reply(200, { choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer(body)) } }] });
  });
}).listen(port, "127.0.0.1");
