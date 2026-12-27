// v2.98 An administrator writes to one person about anything, from Administration → People → Emails or the person's account.
// It goes by email in the designed letter, and into the app. What was sent is kept, with whether it arrived at the mail server.
import { config } from "../config.js";
import { db, memberNoOf, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { notifyUser } from "../inbox.js";
import { ALERT_KINDS, alertSettings, saveAlertSettings } from "./alerts.js";
import { registerAlertLog } from "./alertLog.js";
import { openIncidents, recentIncidents } from "./incidents.js";
import { letter, mailOrigin, plain } from "./letter.js";
import { ADDRESS, mailEnabled } from "./mailer.js";
import { addressOf, prefsLink } from "./notices.js";
import { keepPreview, registerPreview } from "./preview.js";
import { mailSettings, mailTables, outboxView, queueMail, retryAll, runOutbox, saveMailSettings, sendOrQueue } from "./outbox.js";

const clip = (v, n) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, n) : "");
const first = (n) => String(n || "").trim().split(/\s+/)[0] || "there";
/** Ready starts. {name} is the person's first name. The administrator edits them before sending. */
export const STARTS = [
  { id: "blank", name: "Start from nothing", subject: "", body: "Hello {name},\n\n" },
  { id: "issue", name: "We're looking into it", subject: "We're looking into the problem you had", body: "Hello {name},\n\nThank you for telling us about this. We're sorry it got in your way.\n\nWe're looking into it now and will write to you as soon as it's sorted. You don't need to do anything." },
  { id: "fixed", name: "It's fixed", subject: "The problem you had is fixed", body: "Hello {name},\n\nGood news: the problem you told us about is fixed.\n\nPlease open the app and try again. If anything still isn't right, reply to this email and we'll look at it straight away." },
  { id: "payment", name: "About a payment", subject: "About your payment", body: "Hello {name},\n\nWe checked your payment.\n\n[Say what you found, the amount and the date.]\n\nIf this doesn't match what you see at your bank, reply with a picture of the receipt and we'll sort it out." },
  { id: "details", name: "Ask for details", subject: "We need a little more from you", body: "Hello {name},\n\nWe want to help with this, and we need to know a bit more:\n\n- What were you trying to do?\n- What did you see instead?\n- Which phone or computer were you using?\n\nA screenshot helps. Please don't send your password or PIN; we never ask for them." },
  { id: "account", name: "About their account", subject: "About your account", body: "Hello {name},\n\nWe're writing about your account.\n\n[Say what changed or what you need them to do.]" },
  { id: "warning", name: "A rule was broken", subject: "Something in your account needs your attention", body: "Hello {name},\n\nSomething posted from your account breaks our community rules:\n\n[Say what, and when.]\n\nPlease take it down or change it. If you think this is a mistake, reply and tell us your side." },
  { id: "thanks", name: "Say thank you", subject: "Thank you", body: "Hello {name},\n\nWe noticed, and we wanted to say thank you.\n\n[Say what for.]" },
];
/** Paragraphs and "- " lists from what was typed. */
function blocks(text) {
  return text.split(/\n{2,}/).flatMap((p) => { const rows = p.split("\n"), out = []; let list = [], para = []; const end = () => { if (para.length) out.push(para.join("\n")); para = []; if (list.length) out.push({ list }); list = []; }; for (const r of rows) { const m = /^\s*[-•]\s+(.*)$/.exec(r); if (m) { if (para.length) end(); list.push(m[1]); } else { if (list.length) end(); if (r.trim()) para.push(r.trim()); } } end(); return out; });
}
function compose(b, to) {
  const fill = (t) => t.replaceAll("{name}", first(to.name)), subject = fill(clip(b.subject, 140)).replace(/\s+/g, " "), body = fill(clip(b.body, 6000));
  if (subject.length < 2) throw new HttpError(400, "Write a subject."); if (body.length < 5) throw new HttpError(400, "Write the message.");
  const left = /\[[^\]\n]{6,}\]/.exec(body); if (left && !b.preview) throw new HttpError(400, `Fill in this part first: ${left[0].slice(0, 80)}`);
  const link = /^\/(?!\/)[^\s]*$/.test(b.link || "") ? mailOrigin() + b.link : "", lines = blocks(body), replyTo = mailSettings().replyTo;
  return { subject, body, replyTo, text: `${plain(lines)}\n${link ? `\n${link}\n` : ""}\n${config.assistantName} and the ${config.appName} team`, html: letter({ title: subject, lines, link, label: clip(b.label, 40) || `Open ${config.appName}`, tone: "message", preheader: body.slice(0, 140), note: replyTo ? `Written to you by the ${config.appName} team. You can reply to this email.` : `Written to you by the ${config.appName} team. To answer, open Support in the app.`, prefs: to.id ? prefsLink(to.id) : "" }) };
}
const person = (id) => db.get("SELECT id, name, email, notify, role, last_seen, profile, COALESCE(suspended,0) suspended FROM users WHERE id=?", String(id || ""));
const pubPerson = (u) => ({ id: u.id, name: u.name, email: addressOf(u), type: parse(u.profile, {})?.role || u.role, seen: u.last_seen, paused: !!u.suspended });
const history = (id) => db.all("SELECT o.subject, o.text, o.status, o.error, o.created_at, a.name FROM mail_outbox o LEFT JOIN users a ON a.id=o.by_id WHERE o.user_id=? AND o.category='direct' ORDER BY o.created_at DESC LIMIT 30", id).map((r) => ({ subject: r.subject, text: r.text || "", status: r.status, error: r.error || "", at: r.created_at, by: r.name || "" }));

/** The answer to a support message, with what they wrote below it. */
export async function supportReply(t, reply, admin) {
  const lines = [`Hello ${first(t.name)},`, ...blocks(reply), { heading: "What you wrote to us" }, { quote: String(t.message).slice(0, 1500) }], link = t.user_id ? `${mailOrigin()}/support` : "";
  return sendOrQueue({ to: t.email, subject: `Re: ${t.topic}`, replyTo: mailSettings().replyTo, text: `${plain(lines)}${link ? `\n\n${link}` : ""}`, html: letter({ title: "We've replied to your message", tag: t.topic, lines, link, label: "Open Support", tone: "message", preheader: reply.slice(0, 140) }) }, { userId: t.user_id, category: "account", priority: 2, by: admin?.id || null, expiresIn: 7 * 86_400_000 });
}

export function registerAdminMail(router, { requireAdmin, adminLog }) {
  mailTables(); registerPreview(router, { requireAdmin }); registerAlertLog(router, { requireAdmin, adminLog });
  const view = () => ({ on: mailEnabled(), from: config.mail.from || "", settings: mailSettings(), ...outboxView() });
  router.get("/api/admin/emails", (ctx) => { requireAdmin(ctx); return view(); });
  router.put("/api/admin/emails", async (ctx) => { const a = requireAdmin(ctx); saveMailSettings(await readJson(ctx.req)); adminLog?.(a, "email-settings", null, "saved"); return view(); });
  router.post("/api/admin/emails/retry", async (ctx) => { const a = requireAdmin(ctx); if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this server yet."); const n = retryAll(); adminLog?.(a, "email-retry", null, String(n)); const r = await runOutbox({ limit: 12, budgetMs: 15_000 }); return { tried: n, ...r, ...view() }; });
  router.get("/api/admin/emails/alerts", (ctx) => { requireAdmin(ctx); return { kinds: ALERT_KINDS, on: alertSettings(), email: mailEnabled(), to: mailSettings().alertsTo, admins: db.all("SELECT name, email FROM users WHERE role='admin' AND COALESCE(suspended,0)=0"), open: openIncidents(), recent: recentIncidents() }; });
  router.put("/api/admin/emails/alerts", async (ctx) => { const a = requireAdmin(ctx), b = await readJson(ctx.req); if (b.on) saveAlertSettings(b.on); if (b.to !== undefined) saveMailSettings({ alertsTo: b.to }); adminLog?.(a, "alerts", null, "saved"); return { on: alertSettings(), to: mailSettings().alertsTo }; });
  router.get("/api/admin/emails/people", (ctx) => { requireAdmin(ctx); const q = clip(ctx.url.searchParams.get("q"), 80).replace(/[%_]/g, ""); if (q.length < 2) return { people: [] }; return { people: db.all("SELECT id, name, email, notify, role, last_seen, profile, COALESCE(suspended,0) suspended FROM users WHERE name LIKE ? OR email LIKE ? OR member_no=? ORDER BY last_seen DESC LIMIT 12", `%${q}%`, `%${q}%`, memberNoOf(q)).map(pubPerson) }; });
  router.get("/api/admin/emails/to/:id", (ctx) => { requireAdmin(ctx); const u = person(ctx.params.id); if (!u) throw new HttpError(404, "That account isn't there any more."); return { person: pubPerson(u), starts: STARTS, history: history(u.id), on: mailEnabled(), replyTo: mailSettings().replyTo }; });
  router.post("/api/admin/emails/preview", async (ctx) => { const a = requireAdmin(ctx); const b = await readJson(ctx.req), u = person(b.to); if (!u) throw new HttpError(404, "Choose who it's for."); const m = compose({ ...b, preview: true, subject: b.subject || "Subject", body: clip(b.body, 6000).length < 5 ? "Your message appears here." : b.body }, u); return { subject: m.subject, view: keepPreview(m.html, a) }; });
  router.post("/api/admin/emails/send", async (ctx) => {
    const a = requireAdmin(ctx), b = await readJson(ctx.req), u = person(b.to); if (!u) throw new HttpError(404, "That account isn't there any more.");
    if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this server yet."); const to = addressOf(u); if (!ADDRESS.test(to)) throw new HttpError(400, "This account has no working email address.");
    const m = compose(b, u), id = queueMail({ to, userId: u.id, category: "direct", subject: m.subject, text: m.text, html: m.html, replyTo: m.replyTo, priority: 0, by: a.id });
    if (b.app !== false) notifyUser(u.id, { kind: "message", title: m.subject, body: m.body.slice(0, 600), url: /^\/(?!\/)/.test(b.link || "") ? b.link : "/inbox" }, { email: false }).catch(() => {});
    adminLog?.(a, "email-user", u.id, m.subject);
    await runOutbox({ limit: 3, budgetMs: 15_000 });
    const r = db.get("SELECT status, error FROM mail_outbox WHERE id=?", id);
    return { status: r.status, error: r.error || "", to, history: history(u.id) };
  });
}
