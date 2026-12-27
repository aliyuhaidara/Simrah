import { randomUUID } from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import { config } from "../config.js";
import { letter } from "./letter.js";

/*
 * A small SMTP client (no dependencies) for study reminders. Works with a cPanel mailbox:
 *   SMTP_HOST=mail.haidar.com.ng  SMTP_PORT=465  SMTP_USER=simrah@haidar.com.ng  SMTP_PASS=…  MAIL_FROM="Simrah <simrah@haidar.com.ng>"
 * Port 465 = TLS from the start; 587 = STARTTLS. SMTP_SECURE=none is only for local tests.
 */

export const mailEnabled = () => !!(config.mail.host && config.mail.from);

function connect() {
  const { host, port, secure } = config.mail;
  return new Promise((ok, fail) => {
    const opts = { host, port, servername: host, timeout: 20000 };
    const sock = secure === "tls" ? tls.connect(opts, () => ok(sock)) : net.connect(opts, () => ok(sock));
    sock.once("error", fail);
    sock.setTimeout(20000, () => sock.destroy(new Error("SMTP timed out")));
  });
}

/** Reads one SMTP reply (handles multi-line "250-" replies). */
function reader(sock) {
  let buf = "";
  const waiting = [];
  const lines = [];
  const flush = () => {
    for (;;) {
      const i = buf.indexOf("\r\n");
      if (i < 0) break;
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      lines.push(line);
      if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) {
        const reply = { code: Number(line.slice(0, 3)), text: lines.splice(0).join("\n") };
        waiting.shift()?.(reply);
      }
    }
  };
  const onData = (d) => { buf += d.toString("utf8"); flush(); };
  sock.on("data", onData);
  // v2.90.14: a dropped or silent connection used to leave the send waiting forever; now it fails with a clear reason.
  let closed = false;
  const onEnd = () => { closed = true; while (waiting.length) waiting.shift()({ code: 0, text: "the mail server closed the connection or stopped answering" }); };
  sock.on("close", onEnd); sock.on("error", onEnd);
  return {
    next: () => new Promise((ok) => (closed ? ok({ code: 0, text: "the mail server closed the connection" }) : waiting.push(ok))),
    detach: () => sock.off("data", onData),
  };
}

const encodeHeader = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`);
const wrap76 = (b64) => b64.match(/.{1,76}/g).join("\r\n");

export const ADDRESS = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]{2,}$/;
export function buildMessage({ from, to, subject, text, html, attachments = [], replyTo = "", unsubscribe = "" }) {
  const boundary = "b_" + randomUUID();
  const mixed = attachments.length ? "m_" + randomUUID() : null;
  const domain = (from.match(/@([^>\s]+)/) || [])[1] || "localhost";
  const headers = [
    `From: ${from.replace(/^([^<]+)</, (_, n) => encodeHeader(n.trim()) + " <")}`,
    `To: ${String(to).replace(/[\r\n]+/g, " ")}`,
    `Subject: ${encodeHeader(String(subject).replace(/[\r\n]+/g, " "))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
    "Auto-Submitted: auto-generated",
    // v2.98 where replies go, and the mail app's own "Unsubscribe" button (one tap, no page to open).
    ...(ADDRESS.test(replyTo) ? [`Reply-To: ${replyTo}`] : []),
    ...(/^https:\/\/[^\s<>]+$/.test(unsubscribe) ? [`List-Unsubscribe: <${unsubscribe}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : []),
    mixed ? `Content-Type: multipart/mixed; boundary="${mixed}"` : `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const part = (type, body) => [`--${boundary}`, `Content-Type: ${type}; charset=utf-8`, "Content-Transfer-Encoding: base64", "", wrap76(Buffer.from(body).toString("base64"))].join("\r\n");
  const alt = [part("text/plain", text), part("text/html", html || text), `--${boundary}--`];
  if (!mixed) return [...headers, "", ...alt, ""].join("\r\n");
  // v1.16: files (a flyer PDF) go alongside the message.
  const file = (a) => {
    const name = encodeHeader(String(a.filename).replace(/["\\\r\n]/g, "_"));
    return [`--${mixed}`, `Content-Type: ${a.contentType || "application/octet-stream"}; name="${name}"`, "Content-Transfer-Encoding: base64", `Content-Disposition: attachment; filename="${name}"`, "", wrap76(Buffer.from(a.content).toString("base64"))].join("\r\n");
  };
  return [...headers, "", `--${mixed}`, `Content-Type: multipart/alternative; boundary="${boundary}"`, "", ...alt, ...attachments.map(file), `--${mixed}--`, ""].join("\r\n");
}

/**
 * Sends one email now. Throws with the server's reply if something is refused. v2.98: every attempt is noted (who, what,
 * whether it went), so the administrator can see it and is told when email stops working. See outbox.js.
 */
let noted = null;
export const onMail = (fn) => { noted = fn; };
export async function sendMail(mail) {
  try { await sendNow(mail); } catch (e) { try { if (mailEnabled()) noted?.(mail, e); } catch { /* the note is a courtesy */ } throw e; }
  try { noted?.(mail, null); } catch { /* the note is a courtesy */ }
}
async function sendNow({ to, subject, text, html, attachments, replyTo, unsubscribe }) {
  if (!mailEnabled()) throw new Error("Email is not set up (SMTP_HOST / MAIL_FROM).");
  // v1.12.2: plain-text emails get the same look as the rest (Simrah at the top, the sticker at the foot).
  html ||= letter({ title: subject, lines: String(text || "").split(/\n{2,}/).filter(Boolean), label: "" });
  const { host, user, pass, from, secure } = config.mail;
  let sock = await connect();
  const hardStop = setTimeout(() => sock.destroy(new Error("SMTP took too long")), 60000); hardStop.unref?.();
  let rd = reader(sock);
  const expect = async (codes, step) => {
    const r = await rd.next();
    if (!codes.includes(r.code)) throw new Error(`SMTP ${step}: ${r.text.slice(0, 200)}`);
    return r;
  };
  const cmd = (line, codes, step) => { sock.write(line + "\r\n"); return expect(codes, step || line.split(" ")[0]); };
  try {
    await expect([220], "greeting");
    const me = (config.origin || "http://localhost").replace(/^https?:\/\//, "");
    let ehlo = await cmd(`EHLO ${me}`, [250]);
    if (secure === "starttls") {
      await cmd("STARTTLS", [220]);
      rd.detach();
      sock = await new Promise((ok, fail) => { const t = tls.connect({ socket: sock, servername: host }, () => ok(t)); t.once("error", fail); });
      rd = reader(sock);
      ehlo = await cmd(`EHLO ${me}`, [250]);
    }
    if (user) {
      if (/AUTH[^\n]*PLAIN/i.test(ehlo.text)) await cmd(`AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`).toString("base64")}`, [235], "AUTH");
      else {
        await cmd("AUTH LOGIN", [334]);
        await cmd(Buffer.from(user).toString("base64"), [334], "AUTH user");
        await cmd(Buffer.from(pass).toString("base64"), [235], "AUTH password");
      }
    }
    const fromAddr = (from.match(/<([^>]+)>/) || [, from])[1].trim();
    await cmd(`MAIL FROM:<${fromAddr}>`, [250]);
    await cmd(`RCPT TO:<${to}>`, [250, 251]);
    await cmd("DATA", [354]);
    const body = buildMessage({ from, to, subject, text, html, attachments, replyTo, unsubscribe }).replace(/\r\n\./g, "\r\n..");
    sock.write(body + "\r\n.\r\n");
    await expect([250], "message");
    sock.write("QUIT\r\n");
  } finally {
    clearTimeout(hardStop);
    setTimeout(() => sock.destroy(), 500).unref?.();
  }
}
