import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";

// Fake email services for the sending tests (test/notify-*.test.js).

/** Resend answering each request with the next of `answers` ({ status, body }), then 200. */
export async function fakeResend(answers = []) {
  const requests = [];
  const server = createHttpServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      requests.push(JSON.parse(raw));
      const { status = 200, body = '{"id":"x"}' } = answers.shift() ?? {};
      res.writeHead(status, { "Content-Type": "application/json" }).end(body);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((r) => server.close(r)) };
}

/**
 * Just enough of an SMTP server to take messages: records who each was for
 * (`delivered`) and how many connections were opened (`connections`).
 */
export async function fakeSmtp() {
  const delivered = [];
  const sockets = new Set();
  let connections = 0;
  const server = createTcpServer((socket) => {
    connections++;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    let data = false;
    let to = [];
    let buffer = "";
    const say = (line) => socket.write(`${line}\r\n`);
    say("220 fake ESMTP");
    socket.on("data", (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === ".") {
            data = false;
            delivered.push(to);
            to = [];
            say("250 queued");
          }
          continue;
        }
        const verb = line.slice(0, 4).toUpperCase();
        if (verb === "EHLO") say("250-fake\r\n250 AUTH PLAIN LOGIN");
        else if (verb === "AUTH") say("235 ok");
        else if (verb === "MAIL") say("250 ok");
        else if (verb === "RCPT") (to.push(/<(.+)>/.exec(line)[1]), say("250 ok"));
        else if (verb === "DATA") ((data = true), say("354 go ahead"));
        else if (verb === "QUIT") (say("221 bye"), socket.end());
        else say("250 ok");
      }
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    port: server.address().port,
    delivered,
    get connections() {
      return connections;
    },
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise((r) => server.close(r));
    },
  };
}

const KEYS = ["RESEND_API_KEY", "RESEND_API_URL", "TRACKER_DOMAIN", "NOTIFY_EMAIL_TO", "FORCE_SMTP", "MORNING_EMAIL_VIA", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL_FROM"];

/** Sets the email settings to exactly `vars`. */
export function setMailEnv(vars) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
}
