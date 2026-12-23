// v2.98 What reaches people by email, and their say in it.
//   account   money, support replies, account changes: sent at once, always (they are receipts and answers)
//   messages  someone wrote to you and you haven't seen it for a while: one email, at most every four hours
//   activity  study circles, Usrah, agreements, ajo, challenges: one short round-up a day, only what is still unread
//   news      announcements and updates from the administrator      (notify.news, since v1.12)
//   greetings the Friday and Sunday messages                        (greetings.js)
//   winback   "we miss you", after a week away                      (winback.js)
// Each email carries a signed link that opens a small page (no sign-in) to choose, and the mail app's own Unsubscribe.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { db, json, now, parse } from "../db.js";
import { HttpError } from "../http.js";
import { getSetting, putSetting } from "../settings.js";
import { letter, mailOrigin, plain } from "./letter.js";
import { mailEnabled } from "./mailer.js";
import { mailSettings, mailTables, queueMail, sendOrQueue } from "./outbox.js";

const MIN = 60_000, HOUR = 60 * MIN;
export const CATS = {
  messages: ["Messages I haven't seen", "When someone writes to you in Simchat and you haven't opened it. At most one email every four hours."],
  activity: ["Activity round-up", "Study circles, Usrah, agreements, ajo turns and challenges you haven't seen. At most one a day."],
  news: ["News and updates", "Announcements, new features and special days, from the Simrah team."],
  greetings: ["Friday and Sunday greetings", "A verse and a hadith on Fridays for Muslims; a message and a Bible reading on Sundays for Christians. In the app too."],
  winback: ["Come-back emails", "A friendly note when you've been away for a week."],
};
const KINDS = {
  billing: "account", wallet: "account", support: "account", account: "account", quota: "account",
  message: "messages",
  circle: "activity", usrah: "activity", games: "activity", challenge: "activity", deal: "activity", ajo: "activity", pro: "activity", referral: "activity",
}; // Reset & Rise ("recovery") is private, so it is never put in an email.

const prefsOf = (u) => parse(u?.notify, {}) || {};
export const wants = (u, cat) => { const n = prefsOf(u); return cat === "news" ? n.news !== false : cat === "winback" ? n.winback !== false : n.mail?.[cat] !== false; };
export const addressOf = (u) => prefsOf(u).emailTo || u.email;
export const mailPrefs = (u) => Object.fromEntries(Object.keys(CATS).map((c) => [c, wants(u, c)]));
export function setMailPrefs(userId, change = {}) {
  const u = db.get("SELECT notify FROM users WHERE id=?", userId); if (!u) throw new HttpError(404, "Account not found.");
  const n = prefsOf(u); n.mail = { ...(n.mail || {}) };
  for (const c of Object.keys(CATS)) if (typeof change[c] === "boolean") { if (c === "news" || c === "winback") n[c] = change[c]; else n.mail[c] = change[c]; }
  db.run("UPDATE users SET notify=? WHERE id=?", json(n), userId);
  return mailPrefs({ notify: n });
}

/* ---------- the signed link ---------- */
const secret = () => { let s = getSetting("mailPrefsSecret", ""); if (!s) { s = randomBytes(24).toString("hex"); putSetting("mailPrefsSecret", s); } return s; };
const sign = (uid) => createHmac("sha256", secret()).update(`mail:${uid}`).digest("base64url").slice(0, 27);
export const prefsLink = (uid, cat = "") => `${mailOrigin()}/api/email-prefs?u=${encodeURIComponent(uid)}&t=${sign(uid)}${cat ? `&c=${cat}` : ""}`;
function whoFrom(url) {
  const uid = String(url.searchParams.get("u") || ""), a = Buffer.from(String(url.searchParams.get("t") || "")), b = Buffer.from(sign(uid));
  const u = a.length === b.length && timingSafeEqual(a, b) ? db.get("SELECT id, name, notify FROM users WHERE id=?", uid) : null;
  if (!u) throw new HttpError(400, "That link isn't valid any more.");
  return u;
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function page(url, u, { saved = false } = {}) {
  const p = mailPrefs(u), c = CATS[url.searchParams.get("c")] ? url.searchParams.get("c") : "";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Your emails from ${esc(config.appName)}</title>
<style>:root{color-scheme:light dark;--bg:#eef3f7;--card:#fff;--ink:#14212b;--mute:#5b6a76;--line:#dfe7ed;--go:#0a6aa8;--ok:#e9f7f0;--okt:#0c5a40}@media(prefers-color-scheme:dark){:root{--bg:#0a131b;--card:#13202b;--ink:#eaf1f6;--mute:#a9bac7;--line:#2a3d4c;--go:#2b8cc9;--ok:#12382b;--okt:#a9e6cb}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,sans-serif}main{max-width:34rem;margin:0 auto;padding:28px 16px 48px}h1{font-size:1.5rem;line-height:1.25;margin:0 0 6px}p{margin:0 0 16px;color:var(--mute)}form{background:var(--card);border:1px solid var(--line);border-radius:18px;overflow:hidden}label{display:flex;gap:14px;padding:16px 18px;border-bottom:1px solid var(--line);cursor:pointer}label.this{box-shadow:inset 4px 0 0 var(--go)}input{width:24px;height:24px;margin:0;flex:none;accent-color:var(--go)}b{display:block}small{color:var(--mute);font-size:.88rem}.go{padding:16px 18px;display:grid;gap:10px}button{font:inherit;font-weight:700;line-height:1.2;padding:15px;border-radius:12px;border:0;background:var(--go);color:#fff;cursor:pointer}button.all{background:none;color:var(--ink);border:1px solid var(--line)}.ok{background:var(--ok);color:var(--okt);padding:12px 16px;border-radius:12px}</style>
<main>${saved ? `<p class="ok" role="status">Saved. That's what we'll send from now on.</p>` : ""}<h1>Your emails from ${esc(config.assistantName)}</h1><p>${esc(String(u.name || "").split(" ")[0] || "Hello")}, untick what you don't want, then save. Receipts, support replies and password emails always come.</p>
<form method="post" action="${esc(url.pathname + url.search)}"><input type="hidden" name="save" value="1">${Object.entries(CATS).map(([k, [name, about]]) => `<label${k === c && !saved ? ` class="this"` : ""}><input type="checkbox" name="${k}" value="1"${p[k] && !(k === c && !saved) ? " checked" : ""}><span><b>${esc(name)}</b><small>${esc(about)}</small></span></label>`).join("")}<div class="go"><button>Save</button><button class="all" name="none" value="1">Stop all of these</button></div></form></main></html>`;
}
const html = (ctx, body) => { ctx.res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" }); ctx.res.end(body); return undefined; };
async function formOf(req) { const chunks = []; let n = 0; for await (const c of req) { n += c.length; if (n > 8192) throw new HttpError(413, "Too large."); chunks.push(c); } return Buffer.concat(chunks).toString("utf8"); }

/* ---------- immediate emails and round-ups ---------- */
let made = false;
export function noticeTables() {
  if (made) return; made = true; mailTables();
  if (!db.all("PRAGMA table_info(notifications)").some((c) => c.name === "emailed_at")) {
    db.exec("ALTER TABLE notifications ADD COLUMN emailed_at TEXT");
    db.run("UPDATE notifications SET emailed_at=created_at"); // nothing from before this version is emailed
  }
  db.exec("CREATE INDEX IF NOT EXISTS notifications_mail ON notifications(created_at) WHERE read_at IS NULL AND emailed_at IS NULL");
}
const clean = (s) => String(s || "").replace(/^[^\p{L}\p{N}“"‘'(₦]+/u, "").trim();
const first = (u) => String(u.name || "").trim().split(/\s+/)[0] || "there";
const abs = (url) => (/^\/(?!\/)/.test(url || "") ? mailOrigin() + url : mailOrigin());

/** Every in-app notification passes here (inbox.js). */
export function onNotice(userId, n, email) {
  noticeTables();
  const cat = KINDS[n.kind];
  const done = () => db.run("UPDATE notifications SET emailed_at=? WHERE id=?", now(), n.id);
  if (email === false || !cat && email !== true || !mailEnabled()) return void done();
  if (email !== true && cat !== "account") return; // a round-up picks it up later, if it is still unread
  const u = db.get("SELECT id, name, email, notify, role, COALESCE(suspended,0) s FROM users WHERE id=?", userId);
  done();
  if (!u || u.s || u.role === "admin" && n.kind === "support") return; // administrators get the full alert instead
  const title = clean(n.title) || n.title;
  sendOrQueue({
    to: addressOf(u), subject: title, replyTo: mailSettings().replyTo, text: `${title}\n\n${n.body}\n\n${abs(n.url)}`,
    html: letter({ title, lines: [`Hello ${first(u)},`, n.body].filter(Boolean), link: abs(n.url), label: n.kind === "wallet" ? "Open my wallet" : n.kind === "billing" ? "See my plan" : n.kind === "support" ? "See the conversation" : `Open ${config.appName}`, tone: /renew|couldn't|declin|return/i.test(title) ? "message" : ["billing", "wallet"].includes(n.kind) ? "success" : "message", prefs: prefsLink(u.id), note: ["billing", "wallet"].includes(n.kind) ? "You get this because money or a plan on your account changed. If it wasn't you, reply to this email or write to support in the app." : "" }),
  }, { userId: u.id, category: "account", priority: 2, expiresIn: 48 * HOUR }).catch(() => {});
}

const ROUND = [
  { cat: "messages", wait: 15 * MIN, gap: 4 * HOUR },
  { cat: "activity", wait: 6 * HOUR, gap: 24 * HOUR },
];
export function roundUp(u, cat, list) {
  const one = list.length === 1, t0 = clean(list[0].title), chat = cat === "messages";
  const title = chat ? (one ? (/replied$/.test(t0) ? t0 : `${t0} sent you a message`) : `You have ${list.length} unread conversations`) : one ? t0 : `${list.length} things you haven't seen yet`;
  const lines = [`Hello ${first(u)},`, chat ? "This is waiting for you in Simchat." : "This happened while you were away.", ...list.slice(0, 6).map((n) => ({ from: one && !chat ? "" : clean(n.title), quote: n.body || clean(n.title) })), list.length > 6 ? `And ${list.length - 6} more.` : ""].filter(Boolean);
  const link = abs(one ? list[0].url : chat ? "/messages" : "/inbox");
  return { subject: title.slice(0, 120), text: `${title}\n\n${plain(lines)}\n\n${link}\n\nChoose which emails you get: ${prefsLink(u.id, cat)}`, html: letter({ title, lines, link, label: chat ? (one ? "Reply" : "Open Simchat") : "Take a look", tone: "message", prefs: prefsLink(u.id, cat) }) };
}
/** Every five minutes: unread messages and activity, gathered per person. People using the app right now are left alone. */
export function runNotices(at = Date.now()) {
  noticeTables(); if (!mailEnabled()) return { queued: 0 };
  const iso = (ms) => new Date(at - ms).toISOString(); let queued = 0;
  for (const r of ROUND) {
    const kinds = Object.keys(KINDS).filter((k) => KINDS[k] === r.cat), marks = kinds.map(() => "?").join(",");
    const rows = db.all(`SELECT n.id, n.user_id, n.title, n.body, n.url FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.read_at IS NULL AND n.emailed_at IS NULL AND n.kind IN (${marks}) AND n.created_at<=? AND n.created_at>? AND COALESCE(u.suspended,0)=0 AND (u.last_seen IS NULL OR u.last_seen<?) ORDER BY n.created_at DESC LIMIT 2000`, ...kinds, iso(r.wait), iso(3 * 24 * HOUR), iso(10 * MIN));
    const by = new Map(); for (const n of rows) by.set(n.user_id, [...(by.get(n.user_id) || []), n]);
    for (const [uid, list] of by) {
      if (db.get("SELECT 1 FROM mail_outbox WHERE user_id=? AND category=? AND created_at>?", uid, r.cat, iso(r.gap))) continue;
      const u = db.get("SELECT id, name, email, notify FROM users WHERE id=?", uid);
      for (const n of list) db.run("UPDATE notifications SET emailed_at=? WHERE id=?", now(), n.id);
      if (wants(u, r.cat) && queueMail({ to: addressOf(u), userId: uid, category: r.cat, ...roundUp(u, r.cat, list), unsubscribe: prefsLink(uid, r.cat), priority: 4, expiresIn: 12 * HOUR })) queued++;
    }
  }
  return { queued };
}

export function registerNotices(router, { requireUser, readJson }) {
  router.get("/api/email-prefs", (ctx) => html(ctx, page(ctx.url, whoFrom(ctx.url))));
  // The mail app's Unsubscribe button posts "List-Unsubscribe=One-Click"; the page above posts its ticks. Opening the
  // link changes nothing by itself, because mail scanners open every link.
  router.post("/api/email-prefs", async (ctx) => {
    const u = whoFrom(ctx.url), f = new URLSearchParams(await formOf(ctx.req)), c = ctx.url.searchParams.get("c");
    if (f.get("save")) { const off = !!f.get("none"); setMailPrefs(u.id, Object.fromEntries(Object.keys(CATS).map((k) => [k, !off && f.get(k) === "1"]))); }
    else if (CATS[c]) setMailPrefs(u.id, { [c]: false });
    return html(ctx, page(ctx.url, db.get("SELECT id, name, notify FROM users WHERE id=?", u.id), { saved: true }));
  });
  const view = (id) => { const u = db.get("SELECT id, email, notify, profile FROM users WHERE id=?", id), n = prefsOf(u); return { email: mailEnabled(), to: addressOf(u), push: !!n.push, religion: parse(u.profile, {})?.religion || "", cats: Object.entries(CATS).map(([key, [name, about]]) => ({ key, name, about, on: wants(u, key) })) }; };
  router.get("/api/me/emails", (ctx) => view(requireUser(ctx).id));
  router.put("/api/me/emails", async (ctx) => { const u = requireUser(ctx); setMailPrefs(u.id, await readJson(ctx.req)); return view(u.id); });
}
