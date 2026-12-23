// v2.98 The outbox. Email that doesn't have to go this second (greetings, notices, alerts being retried) waits here and
// goes out steadily: never faster than the mail server allows, tried again when the server is busy, and dropped once it
// is too late to matter (a Friday greeting must not arrive on Saturday). Passwords and receipts still go at once.
//
// Every email the app sends, from here or directly, is noted in mail_log, so an administrator can see what went out.
import { randomUUID } from "node:crypto";
import { db, now } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { HttpError } from "../http.js";
import { ADDRESS, mailEnabled, onMail, sendMail } from "./mailer.js";

const HOUR = 3_600_000, MIN = 60_000;
const BACKOFF = [2 * MIN, 10 * MIN, 45 * MIN, 3 * HOUR, 8 * HOUR]; // five more tries, then it has failed
let made = false;
export function mailTables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS mail_outbox (id TEXT PRIMARY KEY, user_id TEXT, to_addr TEXT NOT NULL, category TEXT NOT NULL, subject TEXT NOT NULL, text TEXT, html TEXT, reply_to TEXT, unsubscribe TEXT, priority INTEGER NOT NULL DEFAULT 5, status TEXT NOT NULL DEFAULT 'queued', tries INTEGER NOT NULL DEFAULT 0, next_at TEXT NOT NULL, expires_at TEXT, dedupe TEXT, error TEXT, by_id TEXT, created_at TEXT NOT NULL, sent_at TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS mail_outbox_dedupe ON mail_outbox(dedupe) WHERE dedupe IS NOT NULL;
    CREATE INDEX IF NOT EXISTS mail_outbox_due ON mail_outbox(status, next_at);
    CREATE INDEX IF NOT EXISTS mail_outbox_user ON mail_outbox(user_id, category, created_at);
    CREATE TABLE IF NOT EXISTS mail_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, to_addr TEXT NOT NULL, subject TEXT NOT NULL, category TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT);
    CREATE INDEX IF NOT EXISTS mail_log_at ON mail_log(at);`);
  // Anything that was going out when the app stopped goes back in the queue (it may, rarely, arrive twice; never not at all).
  db.run("UPDATE mail_outbox SET status='queued' WHERE status='sending'");
}

/* ---------- settings ---------- */
export function mailSettings() {
  const s = getSetting("mailSettings", {}) || {};
  return { perHour: Number.isInteger(s.perHour) && s.perHour >= 10 && s.perHour <= 20_000 ? s.perHour : 200, replyTo: ADDRESS.test(s.replyTo || "") ? s.replyTo : "", alertsTo: (Array.isArray(s.alertsTo) ? s.alertsTo : []).filter((x) => ADDRESS.test(x)).slice(0, 5) };
}
export function saveMailSettings(b = {}) {
  const s = { ...(getSetting("mailSettings", {}) || {}) };
  if (b.perHour !== undefined) { const n = Number(String(b.perHour).replace(/[,\s]/g, "")); if (!Number.isInteger(n) || n < 10 || n > 20_000) throw new HttpError(400, "Emails an hour must be from 10 to 20,000."); s.perHour = n; }
  if (b.replyTo !== undefined) { const a = String(b.replyTo || "").trim().toLowerCase(); if (a && !ADDRESS.test(a)) throw new HttpError(400, "The reply address isn't a valid email address."); s.replyTo = a; }
  if (b.alertsTo !== undefined) {
    const list = [...new Set((Array.isArray(b.alertsTo) ? b.alertsTo : String(b.alertsTo || "").split(/[\s,;]+/)).map((x) => String(x).trim().toLowerCase()).filter(Boolean))];
    const bad = list.find((x) => !ADDRESS.test(x)); if (bad) throw new HttpError(400, `“${bad.slice(0, 60)}” isn't a valid email address.`);
    if (list.length > 5) throw new HttpError(400, "Up to five extra addresses."); s.alertsTo = list;
  }
  putSetting("mailSettings", s); return mailSettings();
}

/* ---------- the note of everything sent, and noticing when email stops working ---------- */
let failing = 0, told = false;
onMail((m, err) => {
  mailTables();
  db.run("INSERT INTO mail_log (at, to_addr, subject, category, ok, error) VALUES (?,?,?,?,?,?)", now(), String(m.to).slice(0, 254), String(m.subject).slice(0, 200), m.category || "direct", err ? 0 : 1, err ? String(err.message).slice(0, 300) : null);
  if (err && refused(err)) return; // the server works, it just doesn't know that address
  failing = err ? failing + 1 : 0;
  if (err && failing >= 3 && !told) { told = true; import("./incidents.js").then((i) => i.openIncident("mail", { kind: "attention", title: "Email isn't going out", detail: `The mail server's answer: ${String(err.message).slice(0, 220)}. Emails wait in the outbox and go when it works again.`, href: "/admin/emails?tab=sent" })).catch(() => {}); }
  if (!err && told) { told = false; import("./incidents.js").then((i) => i.closeIncident("mail")).catch(() => {}); }
});
/** The server answered and said this address can't get mail: trying again won't help. */
const refused = (e) => /^SMTP RCPT[^:]*: 5\d\d/i.test(String(e?.message));
export const sentLastHour = () => { mailTables(); return db.get("SELECT COUNT(*) n FROM mail_log WHERE ok=1 AND at>?", new Date(Date.now() - HOUR).toISOString()).n; };
export const roomNow = () => Math.max(0, mailSettings().perHour - sentLastHour());

/* ---------- the queue ---------- */
/** Puts one email in the queue. Returns its id, or null when the same `dedupe` is already there or email is off. */
export function queueMail({ to, userId = null, category = "notice", subject, text = "", html = "", replyTo = "", unsubscribe = "", priority = 5, expiresIn = 0, delay = 0, dedupe = null, by = null }) {
  mailTables();
  if (!ADDRESS.test(String(to || "").trim())) return null;
  const id = "mq_" + randomUUID(), t = Date.now();
  const r = db.run("INSERT OR IGNORE INTO mail_outbox (id,user_id,to_addr,category,subject,text,html,reply_to,unsubscribe,priority,next_at,expires_at,dedupe,by_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, userId, String(to).trim(), category, String(subject).replace(/\s+/g, " ").slice(0, 200), text, html, replyTo || null, unsubscribe || null, priority, new Date(t + delay).toISOString(), expiresIn ? new Date(t + delay + expiresIn).toISOString() : null, dedupe, by, now());
  return r.changes ? id : null;
}
/** Sends now; if the mail server is having trouble, keeps it and tries again. Never throws. Returns "sent", "queued" or "failed". */
export async function sendOrQueue(mail, opts = {}) {
  if (!mailEnabled()) return "failed";
  try { await sendMail({ ...mail, category: opts.category || mail.category }); return "sent"; } catch (e) { if (refused(e)) return "failed"; return queueMail({ ...mail, ...opts, delay: BACKOFF[0] }) ? "queued" : "failed"; }
}

let running = false;
/** Sends what is due, most important first, a few at a time. Called every minute. */
export async function runOutbox({ limit = 40, budgetMs = 50_000 } = {}) {
  mailTables();
  if (running || !mailEnabled()) return { sent: 0 };
  running = true; const start = Date.now(); let sent = 0, failed = 0, room = roomNow(), streak = 0;
  try {
    db.run("UPDATE mail_outbox SET status='expired', html=NULL WHERE status='queued' AND expires_at IS NOT NULL AND expires_at<=?", now());
    const one = async () => {
      while (room > 0 && limit > 0 && streak < 3 && Date.now() - start < budgetMs) {
        const m = db.get("SELECT * FROM mail_outbox WHERE status='queued' AND next_at<=? ORDER BY priority, next_at LIMIT 1", now());
        if (!m) return;
        room--; limit--;
        db.run("UPDATE mail_outbox SET status='sending', tries=tries+1 WHERE id=?", m.id);
        try {
          await sendMail({ to: m.to_addr, subject: m.subject, text: m.text || "", html: m.html || "", replyTo: m.reply_to || "", unsubscribe: m.unsubscribe || "", category: m.category });
          db.run("UPDATE mail_outbox SET status='sent', sent_at=?, html=NULL, error=NULL WHERE id=?", now(), m.id); sent++; streak = 0;
        } catch (e) {
          const wait = refused(e) ? 0 : BACKOFF[m.tries], next = wait ? new Date(Date.now() + wait).toISOString() : null;
          const late = !next || (m.expires_at && next >= m.expires_at);
          db.run("UPDATE mail_outbox SET status=?, next_at=COALESCE(?,next_at), error=? WHERE id=?", late ? "failed" : "queued", next, String(e.message).slice(0, 300), m.id); failed++;
          if (!refused(e)) streak++; // three in a row: the server is down, so leave the rest for the next minute
        }
      }
    };
    await Promise.all([one(), one(), one()]);
  } finally { running = false; }
  return { sent, failed };
}
/** Once a day: the log is kept for 60 days, what was in the emails for 14 (messages an administrator wrote are kept). */
export function tidyOutbox() {
  mailTables(); const ago = (d) => new Date(Date.now() - d * 24 * HOUR).toISOString();
  db.run("DELETE FROM mail_log WHERE at<?", ago(60));
  db.run("UPDATE mail_outbox SET text=NULL, html=NULL WHERE status<>'queued' AND category<>'direct' AND created_at<? AND (text IS NOT NULL OR html IS NOT NULL)", ago(14));
  db.run("DELETE FROM mail_outbox WHERE status<>'queued' AND category<>'direct' AND created_at<?", ago(60));
}
export function outboxView() {
  mailTables(); const day = new Date(Date.now() - 24 * HOUR).toISOString(), n = (q, ...a) => db.get(q, ...a).n;
  return {
    waiting: n("SELECT COUNT(*) n FROM mail_outbox WHERE status='queued'"), lastHour: sentLastHour(), perHour: mailSettings().perHour,
    sent24: n("SELECT COUNT(*) n FROM mail_log WHERE ok=1 AND at>?", day), failed24: n("SELECT COUNT(*) n FROM mail_log WHERE ok=0 AND at>?", day),
    recent: db.all("SELECT at, to_addr, subject, category, ok, error FROM mail_log ORDER BY id DESC LIMIT 60").map((r) => ({ at: r.at, to: r.to_addr, subject: r.subject, category: r.category, ok: !!r.ok, error: r.error || "" })),
    stuck: db.all("SELECT id, to_addr, subject, category, status, tries, next_at, error FROM mail_outbox WHERE (status='queued' AND tries>0) OR (status='failed' AND created_at>?) ORDER BY created_at DESC LIMIT 30", new Date(Date.now() - 7 * 24 * HOUR).toISOString()).map((r) => ({ id: r.id, to: r.to_addr, subject: r.subject, category: r.category, status: r.status, tries: r.tries, next: r.next_at, error: r.error || "" })),
  };
}
/** Tries everything that failed or is waiting, now. */
export function retryAll() {
  mailTables(); const t = now();
  return db.run("UPDATE mail_outbox SET status='queued', next_at=?, tries=0 WHERE (status='queued' OR (status='failed' AND html IS NOT NULL)) AND (expires_at IS NULL OR expires_at>?)", t, t).changes;
}
