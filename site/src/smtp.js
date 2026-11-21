// Sends one email over SMTP from the Worker (Cloudflare's TCP sockets), the
// same way the daily job sends its emails (iCloud+ on port 587 with
// STARTTLS, or implicit TLS on 465). It's the backup route for sign-in
// emails, after Resend (or the first, with SIGN_IN_EMAIL_VIA=smtp), and the
// first for the feedback emails to the owner (see sendMail in worker.js).
//
// `connect` is cloudflare:sockets' connect, passed in so the tests can give
// it a pretend mail server.

const TIMEOUT_MS = 12_000;

/**
 * message: { to, subject, text, html (optional), reply_to (optional) }. smtp: { host, port, user, pass,
 * from, replyTo, domain }. Resolves, with the server's reply (e.g. "250 2.0.0
 * OK: queued as ..."), once the server has accepted it; throws (with the
 * server's reply) otherwise.
 */
export async function sendSmtp(message, smtp, connect, timeoutMs = TIMEOUT_MS) {
  const port = Number(smtp.port) || 587;
  const implicitTls = port === 465;
  let socket = connect({ hostname: smtp.host, port }, { secureTransport: implicitTls ? "on" : "starttls", allowHalfOpen: false });
  let io = streams(socket);
  let accepted = null;
  const talk = async () => {
    await io.expect(220);
    const hello = `EHLO ${smtp.domain || "localhost"}`;
    await io.send(hello, 250);
    if (!implicitTls) {
      await io.send("STARTTLS", 220);
      io.release();
      socket = socket.startTls();
      io = streams(socket);
      await io.send(hello, 250);
    }
    await io.send(`AUTH PLAIN ${base64(`\0${smtp.user}\0${smtp.pass}`)}`, 235, "AUTH PLAIN (credentials hidden)");
    await io.send(`MAIL FROM:<${address(smtp.from)}>`, 250);
    await io.send(`RCPT TO:<${address(message.to)}>`, [250, 251]);
    await io.send("DATA", 354);
    accepted = (await io.send(`${mime(message, smtp)}\r\n.`, 250, "the message")).text;
    await io.send("QUIT", 221).catch(() => {});
  };
  // The whole conversation has a time limit (a server can stall anywhere,
  // even half way through the TLS handshake), so a stuck server means
  // falling back to Resend rather than a sign-up that never finishes.
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`SMTP: no answer from ${smtp.host} within ${timeoutMs / 1000}s`)), timeoutMs);
  });
  const done = talk();
  done.catch(() => {});
  try {
    await Promise.race([done, late]);
  } finally {
    clearTimeout(timer);
    try {
      io.release();
    } catch {
      // already released
    }
    socket.close().catch(() => {});
  }
  return accepted;
}

/** Reading replies and writing commands on one socket. */
function streams(socket) {
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  // A reply is one or more lines; the last has a space after the code ("250 OK").
  const reply = async () => {
    for (;;) {
      const lines = buffer.split("\r\n");
      const done = lines.findIndex((l, i) => i < lines.length - 1 && /^\d{3}(?: |$)/.test(l));
      if (done >= 0) {
        const text = lines.slice(0, done + 1).join("\n");
        buffer = lines.slice(done + 1).join("\r\n");
        return { code: Number(lines[done].slice(0, 3)), text };
      }
      const { value, done: closed } = await reader.read();
      if (closed) throw new Error(`SMTP: the server closed the connection${buffer ? ` (${buffer.trim()})` : ""}`);
      buffer += decoder.decode(value, { stream: true });
    }
  };
  const expect = async (codes, what) => {
    const r = await reply();
    if (![].concat(codes).includes(r.code)) throw new Error(`SMTP: ${what ?? "the server"} got ${r.text}`);
    return r;
  };
  return {
    expect,
    async send(line, codes, what = line) {
      await writer.write(encoder.encode(`${line}\r\n`));
      return expect(codes, what);
    },
    release() {
      reader.releaseLock();
      writer.releaseLock();
    },
  };
}

/** The bare address from "Name <a@b>" or "a@b". */
function address(text) {
  const m = /<([^>]+)>/.exec(text);
  return (m ? m[1] : text).trim();
}

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Base64 in lines of 76, as MIME wants. */
const wrapped = (text) => base64(text).replace(/.{1,76}/g, "$&\r\n").trimEnd();

/** A header value, encoded if it isn't plain ASCII. */
const header = (text) => (/^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${base64(text)}?=`);

/** The whole email: headers, then the text and HTML versions. */
export function mime(message, smtp, now = new Date()) {
  const boundary = `b${crypto.randomUUID().replace(/-/g, "")}`;
  const from = address(smtp.from);
  const domain = from.split("@")[1] || smtp.domain || "localhost";
  const lines = [
    // As the daily emails: the From address as given, if it has a name; else named.
    `From: ${/<.+>/.test(smtp.from) ? smtp.from.trim() : `${header("Ahmad's Trackr")} <${from}>`}`,
    `To: <${address(message.to)}>`,
    ...(message.reply_to || smtp.replyTo ? [`Reply-To: <${address(message.reply_to || smtp.replyTo)}>`] : []),
    `Subject: ${header(message.subject)}`,
    `Date: ${now.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
  ];
  if (!message.html) {
    // Plain text only (the feedback emails).
    lines.push("Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", wrapped(message.text));
    return lines.join("\r\n");
  }
  lines.push(
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapped(message.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapped(message.html),
    `--${boundary}--`,
  );
  return lines.join("\r\n");
}
