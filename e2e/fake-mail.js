// A stand-in for Resend's API for the browser tests: the local site
// (e2e/server.sh) sends its sign-in emails here instead, and tests read
// them back with GET /sent?to=<address> (the latest one to that address),
// so a sign-up can be followed from the form to the tracker.
import { createServer } from "node:http";

const port = Number(process.env.E2E_MAIL_PORT ?? 8790);
const sent = [];

createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const reply = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "POST" && url.pathname === "/emails") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      sent.push(JSON.parse(raw));
      reply(200, { id: `e2e_${sent.length}` });
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/sent") {
    const to = url.searchParams.get("to");
    const email = sent.filter((e) => [].concat(e.to).includes(to)).at(-1);
    return email ? reply(200, email) : reply(404, { error: `nothing sent to ${to}` });
  }
  // What became of an email (the site's admin list asks).
  if (req.method === "GET" && url.pathname.startsWith("/emails/")) return reply(200, { last_event: "delivered" });
  if (req.method === "GET" && url.pathname === "/") return reply(200, { ok: true });
  reply(404, { error: "not found" });
}).listen(port, "127.0.0.1");
