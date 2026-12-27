import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { config } from "./config.js";
import { db, now } from "./db.js";
import { notifyUser } from "./inbox.js";
import { letter } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { readNotify } from "./reminders.js";
import { prefsLink } from "./notify/notices.js";
import { mailSettings, queueMail, roomNow } from "./notify/outbox.js";
import { saveAnnouncement } from "./control.js";

/*
 * Messages to everyone for special occasions and announcements: sent now or scheduled for a date and time. Each goes
 * to the learner's inbox (and their phone, if they turned phone notifications on), and optionally by email and as a
 * banner on Today. Emails respect a learner's choice to opt out of occasion emails. "{name}" becomes their first name.
 */

const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const first = (u) => String(u.name || "").trim().split(/\s+/)[0] || "there";
const generic = (text) => String(text || "").replace(/,?\s*\{name\}/g, "").replace(/\s+([!.?])/g, "$1").trim();
export const personalise = (text, user) => String(text || "").replaceAll("{name}", first(user));
const TONES = ["info", "celebrate", "warning"];

/*
 * v1.16: a PDF (usually a Simrah flyer) can go with a message. v1.21: pictures too (JPG, PNG, WebP or GIF), and up to
 * four files per message. Each is attached to the emails (pictures are also shown in the email and in the inbox) and
 * kept for anyone to open from the link, under an id nobody can guess.
 */
export const FILE_MAX_MB = 7;
export const MAX_FILES = 4;
const filesDir = () => resolve(config.dataDir, "broadcast-files");
const FILE_ID = /^bf_[0-9a-f-]{36}$/;
export const FILE_TYPES = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
/** Where a file lives. Files from before v1.21 are PDFs without a type in their record. */
export function filePath(id, ext = null) {
  if (!FILE_ID.test(String(id))) return null;
  if (ext) return Object.hasOwn(FILE_TYPES, ext) ? resolve(filesDir(), `${id}.${ext}`) : null;
  for (const e of Object.keys(FILE_TYPES)) { const p = resolve(filesDir(), `${id}.${e}`); if (existsSync(p)) return p; }
  return resolve(filesDir(), `${id}.pdf`);
}
export const fileType = (path) => FILE_TYPES[String(path || "").split(".").pop()] || "application/pdf";
export function newFilePath() {
  mkdirSync(filesDir(), { recursive: true, mode: 0o700 });
  const id = "bf_" + randomUUID();
  return { id, path: resolve(filesDir(), `${id}.upload`) };
}
/** What a saved upload really is, from its first bytes: pdf, jpg, png, webp or gif (null for anything else). */
export function sniff(path) {
  const b = readFileSync(path).subarray(0, 12);
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (/^GIF8[79]a/.test(b.subarray(0, 6).toString("latin1"))) return "gif";
  return null;
}
/** Checks a saved upload is a PDF or a picture and gives it its proper name; removes it if not. Returns its type. */
export async function checkFile(path) {
  const ext = sniff(path);
  if (!ext) { await rm(path, { force: true }); throw new Error("Attach a PDF or a picture (JPG, PNG, WebP or GIF)."); }
  renameSync(path, path.replace(/\.upload$/, `.${ext}`));
  return ext;
}
/** Kept for v1.16 callers: a PDF only. */
export async function checkPdf(path) {
  if (sniff(path) !== "pdf") { await rm(path, { force: true }); throw new Error("That file isn't a PDF. Choose the flyer's PDF file."); }
}
const EXT_OF = (ext) => (ext === "jpg" ? ".jpg" : `.${ext}`);
export const cleanFileName = (name, ext = "pdf") => {
  const base = String(name || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim().slice(0, 120).replace(/\.(pdf|jpe?g|png|webp|gif)$/i, "") || (ext === "pdf" ? "flyer" : "picture");
  return base + EXT_OF(ext);
};
const isImage = (a) => /^image\//.test(a?.type || "");
/** A message's files: a list (v1.21) or the single PDF of v1.16. */
const attachmentsOf = (b) => {
  let v = null;
  try { v = JSON.parse(b.attachment || "null"); } catch { /* none */ }
  const list = Array.isArray(v) ? v : v ? [v] : [];
  return list.filter((a) => a && FILE_ID.test(a.id)).map((a) => ({ ...a, type: a.type || "application/pdf" }));
};
export const fileLink = (a) => (a && config.origin ? `${config.origin}/api/files/${a.id}/${encodeURIComponent(a.name)}` : "");
function filesFor(input) {
  const wanted = [...(Array.isArray(input.files) ? input.files : []), ...(input.file ? [input.file] : [])].filter((f) => f && f.id);
  if (wanted.length > MAX_FILES) throw new Error(`Attach up to ${MAX_FILES} files.`);
  const seen = new Set();
  return wanted.filter((f) => !seen.has(f.id) && seen.add(f.id)).map((f) => {
    const path = FILE_ID.test(String(f.id)) ? filePath(f.id) : null;
    if (!path || !existsSync(path)) throw new Error("An attached file wasn't found. Attach it again.");
    const type = fileType(path);
    return { id: f.id, name: cleanFileName(f.name, Object.keys(FILE_TYPES).find((k) => FILE_TYPES[k] === type)), size: statSync(path).size, type };
  });
}
const attachments = (list) => list.map((a) => ({ filename: a.name, contentType: a.type, content: readFileSync(filePath(a.id)) }));
const fileWords = (list) => {
  const pics = list.filter(isImage).length, pdfs = list.length - pics;
  return [pdfs && (pdfs === 1 ? "the PDF" : `${pdfs} PDFs`), pics && (pics === 1 ? "the picture" : `${pics} pictures`)].filter(Boolean).join(" and ");
};

const recipients = (includeAdmins) => db.all(`SELECT id, name, email, notify FROM users WHERE COALESCE(suspended,0)=0 ${includeAdmins ? "" : "AND role<>'admin'"}`);
/** v1.12: a message to chosen learners goes to exactly those people. */
const targetOf = (b) => { try { const t = JSON.parse(b.target || "null"); return Array.isArray(t?.userIds) && t.userIds.length ? t.userIds : null; } catch { return null; } };
const chosen = (ids) => (ids.length ? db.all(`SELECT id, name, email, notify FROM users WHERE COALESCE(suspended,0)=0 AND id IN (${ids.map(() => "?").join(",")})`, ...ids) : []);
const recipientsOf = (b) => { const ids = targetOf(b); return ids ? chosen(ids) : recipients(!!b.include_admins); };
const wantsEmail = (u) => readNotify(u).news !== false;
const addressOf = (u) => readNotify(u).emailTo || u.email;

/** How many people a message would reach. */
export function audience(includeAdmins = false) {
  const all = recipients(includeAdmins);
  return { app: all.length, email: mailEnabled() ? all.filter(wantsEmail).length : 0, optedOut: all.length - all.filter(wantsEmail).length };
}

const pub = (r) => ({ failures: (() => { try { return JSON.parse(r.failures || "[]") || []; } catch { return []; } })(), files: attachmentsOf(r), file: attachmentsOf(r)[0] || null, to: targetOf(r)?.length || 0, id: r.id, title: r.title, body: r.body, url: r.url, occasion: r.occasion, email: !!r.email, banner: !!r.banner, tone: r.tone, includeAdmins: !!r.include_admins, sendAt: r.send_at, status: r.status, sentAt: r.sent_at, appCount: r.app_count, emailCount: r.email_count, emailFailed: r.email_failed, note: r.note });
export const listBroadcasts = () => ({
  scheduled: db.all("SELECT * FROM broadcasts WHERE status IN ('scheduled','sending') ORDER BY send_at").map(pub),
  history: db.all("SELECT * FROM broadcasts WHERE status IN ('sent','failed','cancelled') ORDER BY COALESCE(sent_at, send_at) DESC LIMIT 30").map(pub),
});

export function createBroadcast(input, admin) {
  const title = clip(input.title, 120);
  if (!title) throw new Error("Write a title for the message.");
  const body = clip(input.body, 2000);
  const url = /^\/[^/]/.test(input.url || "") ? input.url : "/";
  let sendAt = now();
  let status = "scheduled";
  if (input.sendAt) {
    const t = Date.parse(input.sendAt);
    if (!Number.isFinite(t)) throw new Error("That date and time isn't valid.");
    if (t > Date.now() + 366 * 86_400_000) throw new Error("Choose a date within the next year.");
    if (t > Date.now() + 30_000) sendAt = new Date(t).toISOString();
  }
  if (input.email && !mailEnabled()) throw new Error("Email isn't set up yet, so this can't be sent by email. Set it up from the command centre, or untick Email.");
  const files = filesFor(input);
  let target = null;
  if (input.to !== undefined) {
    const ids = [...new Set((Array.isArray(input.to) ? input.to : []).map(String))].slice(0, 5000);
    const found = chosen(ids).map((u) => u.id);
    if (!found.length) throw new Error("Choose at least one learner to send it to.");
    target = JSON.stringify({ userIds: found });
  }
  const id = "b_" + randomUUID();
  db.run("INSERT INTO broadcasts (id, title, body, url, occasion, email, banner, tone, include_admins, send_at, status, created_by, created_at, target, attachment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, title, body, url, clip(input.occasion, 40) || null, input.email ? 1 : 0, !target && input.banner ? 1 : 0, TONES.includes(input.tone) ? input.tone : "info", input.includeAdmins ? 1 : 0, sendAt, status, admin?.id || null, now(), target, files.length ? JSON.stringify(files) : null);
  return db.get("SELECT * FROM broadcasts WHERE id=?", id);
}

export function cancelBroadcast(id) {
  const r = db.run("UPDATE broadcasts SET status='cancelled' WHERE id=? AND status='scheduled'", id);
  if (!r.changes) throw new Error("That message has already gone out or was cancelled.");
}

const SPACING_MS = Number(process.env.BROADCAST_EMAIL_GAP_MS ?? 250);
const sleep = (ms) => (ms ? new Promise((r) => setTimeout(r, ms)) : null);

function mailFor(b, u) {
  const title = personalise(b.title, u);
  const files = attachmentsOf(b);
  const links = files.map(fileLink).filter(Boolean);
  const lines = [personalise(b.body, u), files.length ? `${fileWords(files).replace(/^./, (c) => c.toUpperCase())} ${files.length === 1 ? "is" : "are"} attached${links.length ? `, and you can also open ${files.length === 1 ? "it" : "them"} here: ${links.join("  ")}` : ""}.` : ""].filter(Boolean);
  const link = config.origin ? config.origin + (b.url || "/") : "";
  const mail = mailBody(b, u, title, lines, link);
  // Pictures are shown in the email itself as well as attached (by their public link, which every mail app can load).
  const pics = files.filter(isImage).map(fileLink).filter(Boolean);
  if (pics.length) mail.html = mail.html.replace(/<\/body>/i, `${pics.map((src) => `<div style="text-align:center;margin:12px auto;max-width:600px"><img src="${src}" alt="" style="max-width:100%;height:auto;border-radius:12px"></div>`).join("")}</body>`);
  return { ...mail, category: targetOf(b) ? "direct" : "news", replyTo: mailSettings().replyTo, ...(targetOf(b) || !u.id ? {} : { unsubscribe: prefsLink(u.id, "news") }), attachments: attachments(files) };
}
function mailBody(b, u, title, lines, link) {
  // A message written to chosen learners is personal, so it isn't sent as an announcement they can opt out of.
  if (targetOf(b)) return {
    to: addressOf(u), subject: title.replace(/\s+/g, " "),
    text: `${title}\n\n${lines.join("\n\n")}\n\n${link ? link + "\n\n" : ""}From ${config.assistantName} and the ${config.appName} team.`,
    html: letter({ title, lines, link, label: `Open ${config.appName}`, tone: "message", note: `A message to you from ${config.assistantName} and the ${config.appName} team. Reply to this email if you'd like to talk to us.` }),
  };
  return {
    to: addressOf(u),
    subject: `${title.replace(/\s+/g, " ")}`,
    text: `${title}\n\n${lines.join("\n\n")}\n\n${link ? link + "\n\n" : ""}You get occasional greetings and announcements from ${config.appName}. To stop them, choose here: ${prefsLink(u.id, "news")}`,
    html: letter({ title, lines, link, label: `Open ${config.appName}`, prefs: prefsLink(u.id, "news") }),
  };
}

/** In the app, a file is a link at the end of the message; the first picture is shown in the inbox. */
const filePathUrl = (a) => `/api/files/${a.id}/${encodeURIComponent(a.name)}`;
function inApp(b, u) {
  const files = attachmentsOf(b), body = personalise(b.body, u), url = b.url || "/";
  if (!files.length) return { body, url };
  const image = files.find(isImage) ? filePathUrl(files.find(isImage)) : null;
  // With no page of its own and one file, tapping the message opens it; otherwise the links go at the end.
  if (url === "/" && files.length === 1) return { body: `${body}${body ? " " : ""}Tap to open ${fileWords(files)}.`, url: filePathUrl(files[0]), image };
  const links = files.map((a) => (fileLink(a) ? `${isImage(a) ? "Picture" : "PDF"}: ${fileLink(a)}` : "")).filter(Boolean);
  return { body: links.length ? `${body}${body ? "\n\n" : ""}${links.join("\n")}` : body, url, image };
}

/** Delivers one message. Safe to call once per message: it is claimed first. */
export async function deliver(id) {
  const claimed = db.run("UPDATE broadcasts SET status='sending' WHERE id=? AND status='scheduled'", id).changes;
  if (!claimed) return null;
  const b = db.get("SELECT * FROM broadcasts WHERE id=?", id);
  let appCount = 0, emailCount = 0, emailFailed = 0, streak = 0, note = null;
  const failures = []; // v1.21.1: who the email failed for, and the server's reason
  try {
    const direct = !!targetOf(b);
    for (const u of recipientsOf(b)) {
      try {
        await notifyUser(u.id, { kind: direct ? "message" : "broadcast", title: personalise(b.title, u), ...inApp(b, u) }, { email: false });
        appCount++;
      } catch { /* one learner's inbox failing must not stop the rest */ }
      if (b.email && mailEnabled() && (direct || wantsEmail(u)) && streak < 5) {
        // v2.98 past the mail server's hourly limit the rest wait in the outbox (files are linked in the text) instead of being refused.
        if (roomNow() <= 0) { const { attachments: _files, ...m } = mailFor(b, u); if (queueMail({ ...m, userId: u.id, category: direct ? "direct" : "news", priority: 6, expiresIn: 3 * 86_400_000, dedupe: `bc:${b.id}:${u.id}` })) emailCount++; continue; }
        try { await sendMail(mailFor(b, u)); emailCount++; streak = 0; } catch (e) { emailFailed++; streak++; note = String(e.message).slice(0, 160); if (failures.length < 100) failures.push({ name: u.name || "", email: addressOf(u), error: String(e.message).slice(0, 300) }); }
        await sleep(SPACING_MS);
      }
    }
    if (streak >= 5) note = `Email stopped after repeated failures (${note}). The in-app notifications were sent.`;
    if (b.banner) saveAnnouncement({ on: true, text: `${generic(b.title)} ${generic(b.body)}`.trim().slice(0, 280), link: b.url && b.url !== "/" ? b.url : "", tone: b.tone });
    db.run("UPDATE broadcasts SET status='sent', sent_at=?, app_count=?, email_count=?, email_failed=?, note=?, failures=? WHERE id=?", now(), appCount, emailCount, emailFailed, note, failures.length ? JSON.stringify(failures) : null, id);
  } catch (e) {
    db.run("UPDATE broadcasts SET status='failed', sent_at=?, app_count=?, email_count=?, email_failed=?, note=?, failures=? WHERE id=?", now(), appCount, emailCount, emailFailed, String(e.message).slice(0, 200), failures.length ? JSON.stringify(failures) : null, id);
  }
  return db.get("SELECT * FROM broadcasts WHERE id=?", id);
}

/** Sends whatever is due. Called every minute. */
export async function runBroadcasts() {
  for (const b of db.all("SELECT id FROM broadcasts WHERE status='scheduled' AND send_at<=? ORDER BY send_at LIMIT 5", now())) await deliver(b.id);
  // A message left half-sent by a restart is not sent again (people may already have it); it is marked so it is visible.
  db.run("UPDATE broadcasts SET status='failed', note='Interrupted by a restart. Some people may already have it.' WHERE status='sending' AND send_at<?", new Date(Date.now() - 30 * 60_000).toISOString());
}

/** A preview goes to the administrator only: the notification and, if asked, the email. */
export async function preview(b, admin) {
  const u = db.get("SELECT id, name, email, notify FROM users WHERE id=?", admin.id);
  if (b.file || b.files?.length) b = { ...b, attachment: JSON.stringify(filesFor(b)) };
  await notifyUser(u.id, { kind: "broadcast", title: personalise(b.title, u), ...inApp(b, u) }, { email: false });
  let emailed = false;
  if (b.email && mailEnabled()) { await sendMail(mailFor(b, u)); emailed = true; }
  return { emailed, to: u.email };
}
