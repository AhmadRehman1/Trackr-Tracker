// A pretend mail server for the Worker's SMTP sender (site/src/smtp.js):
// `connect` stands in for cloudflare:sockets' connect, and `log` records
// what the client said (and "<tls>" where it switched to TLS).
export function fakeSmtp({ reject = {}, greeting = "220 smtp.test ready", silent = false } = {}) {
  const log = [];
  const messages = [];
  const socket = (greet) => {
    let push;
    const readable = new ReadableStream({
      start(c) {
        push = (t) => c.enqueue(new TextEncoder().encode(t));
        if (greet && !silent) push(`${greeting}\r\n`);
      },
    });
    let data = null;
    const reply = (cmd, ok) => push(`${reject[cmd] ?? ok}\r\n`);
    const writable = new WritableStream({
      write(chunk) {
        const text = new TextDecoder().decode(chunk);
        if (data !== null) {
          data += text;
          if (data.endsWith("\r\n.\r\n")) {
            messages.push(data.slice(0, -5));
            data = null;
            reply("DATA_END", "250 2.0.0 queued");
          }
          return;
        }
        const line = text.replace(/\r\n$/, "");
        log.push(line.startsWith("AUTH PLAIN ") ? `AUTH PLAIN ${Buffer.from(line.slice(11), "base64").toString().split("\0").join("|")}` : line);
        if (line.startsWith("EHLO")) push("250-smtp.test\r\n250-STARTTLS\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (line === "STARTTLS") reply("STARTTLS", "220 2.0.0 ready for TLS");
        else if (line.startsWith("AUTH PLAIN")) reply("AUTH", "235 2.7.0 accepted");
        else if (line.startsWith("MAIL FROM")) reply("MAIL", "250 2.1.0 ok");
        else if (line.startsWith("RCPT TO")) reply("RCPT", "250 2.1.5 ok");
        else if (line === "DATA") {
          data = "";
          push("354 go ahead\r\n");
        } else if (line === "QUIT") push("221 bye\r\n");
      },
    });
    return {
      readable,
      writable,
      close: async () => {},
      startTls() {
        log.push("<tls>");
        return socket(false);
      },
    };
  };
  const connect = (addr, opts) => {
    log.push(`connect ${addr.hostname}:${addr.port} ${opts.secureTransport}`);
    return socket(true);
  };
  return { connect, log, messages };
}
