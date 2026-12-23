// v2.90.4 "We miss you" emails. A learner who hasn't opened Simrah for a week (the administrator sets how long) gets one
// warm email, built from their profile: what someone like them can do next (a school learner, a university student, a
// professional, a researcher or a trader each get their own lines), a short My Deen reminder for a Muslim, and a few
// interesting apps and features they may not have tried (Simchat games, Qur'an together, Pocket Simrah, Docs…).
// No AI is used. Every piece of wording can be edited in Administration → People → Come-back emails, with a live preview and
// a test send. Each email has an unsubscribe link; nobody gets more than `maxEmails`, or one within `repeatDays` of the last.
//
//   GET  /api/admin/winback            settings, defaults, counts of what was sent, who is due now
//   PUT  /api/admin/winback            settings (on/off, days, wording)
//   POST /api/admin/winback/preview    { userId? } the email as it would read for that person (or a sample)
//   POST /api/admin/winback/test       { to? } sends the preview to the administrator
//   POST /api/admin/winback/run        sends what is due now (the cron call does this too)
//   GET  /api/unsubscribe?u=&t=        one-tap opt-out from the link in the email
import { keepPreview } from "./notify/preview.js"; // v2.98
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { db, now, parse, json } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { letter, mailOrigin } from "./notify/letter.js";
import { winbackHtml } from "./winbackTemplate.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { learnerType } from "./engine/profile.js";
import { localParts, zoneOf } from "./timetable.js";

const clip = (s, n) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);
const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

/** The wording an administrator can change. {name}, {days}, {app} and {detail} are filled in for each person. */
export const DEFAULT_WINBACK = {
  on: false, afterDays: 7, repeatDays: 30, maxEmails: 3, perRun: 40,
  subject: "{name}, we miss you on {app}",
  headline: "We miss you, {name}",
  headlineMuslim: "Assalamu Alaikum, {name}",
  intro: "It has been {days} days since your last visit. Everything you did is saved exactly as you left it, and a short session today is enough to pick up the thread.",
  button: "Open {app}",
  note: "You are receiving this because you have an account on {app}. We write only when you have been away for a while.",
  deenHeading: "A reminder from My Deen",
  // v2.90.4 what Simrah is now: a chat like ChatGPT that does more, and an assistant that works offline
  chatHeading: "Talk to {app} the way you would to ChatGPT",
  featuresHeading: "The best of {app}",
  chatText: "You can now simply chat with {app}: ask anything in plain language, by typing or by voice. {app} goes further, because she knows your course, your exams, your work and your faith. She prepares study material from your notes, works through a problem from a photograph, drafts and corrects documents, builds presentations and spreadsheets, and answers in Nigerian languages.",
  offlineHeading: "And it keeps working with no data",
  // v2.90.4 promotional exams for professionals (shown to professionals; an exam with certs is for people preparing for those first)
  examsHeading: "Practice exams for professionals",
  exams: [
    { title: "ICAN, ACCA, CIMA and CFA mock exams", text: "Timed mock exams in the real format, marked at once, with a list of what to revise.", path: "/certs", certs: ["ICAN", "ACCA", "CIMA", "CFA"], offer: "", on: true },
    { title: "Promotion and interview exams", text: "Practise the aptitude and written tests used for promotion, with feedback on every answer.", path: "/promotion", certs: [], offer: "", on: true },
  ],
  offline: [
    { text: "Pocket Simrah: a compact assistant on your phone that answers questions with no connection. It downloads in the background, even if you close the app.", muslim: false },
    { text: "Simrah Docs: write documents, build presentations and spreadsheets, and scan pages to PDF, all on your phone.", muslim: false },
    { text: "Chat offline: calculations, dates, drafts, rewrites and saved answers are handled by the phone itself. Lessons and notes you have opened, and every board game and puzzle, work offline too.", muslim: false },
    { text: "Qur'an reading, azkar, prayer times and your saved Deen library work with no data.", muslim: true },
  ],
  // a segment's line follows the intro; {detail} is the person's course, exams, job or field when they gave one
  segments: {
    secondary: "Your subjects are waiting{detail}. Photograph a question you are stuck on, or work through past-paper style problems. Short, regular sessions serve you better than last-minute revision.",
    university: "Your courses are waiting{detail}. Upload this week's lecture notes and Simrah will turn them into structured lessons and practice questions.",
    tertiary: "Your courses are waiting{detail}. Upload your notes and Simrah will turn them into structured lessons and practice questions.",
    professional: "Your preparation is waiting{detail}. A short daily session compounds faster than weekend cramming, and Simrah keeps track of what to revise.",
    both: "Balancing work and study is demanding{detail}. One focused lesson today keeps you moving, and Simrah selects the right one for you.",
    "self-employed": "Your business tools are waiting{detail}: your daily records, pricing and customers, with help on messages and planning.",
    researcher: "Your research is where you left it{detail}: your project, sources and drafts are saved, and Simrah can take the next step with you.",
    default: "Your lessons, tools and chat are where you left them. A few minutes today is a good way back in.",
  },
  // short My Deen reminders for a Muslim (one is chosen by day, so people don't all get the same)
  deen: [
    "“Take advantage of five before five: your youth before old age, your health before sickness, your wealth before poverty, your free time before you are busy, and your life before death.” (al-Hakim). A few minutes of Qur'an today is a good place to begin.",
    "The Prophet ﷺ said: “The most beloved deeds to Allah are those done regularly, even if small.” (al-Bukhari, Muslim). One page of Qur'an and the morning azkar, every day, is enough.",
    "“So remember Me; I will remember you.” (al-Baqarah 2:152). Your azkar and your prayer times are one tap away in My Deen.",
    "“And whoever fears Allah, He will make for him a way out.” (at-Talaq 65:2). If life has been heavy lately, the Qur'an is a mercy and a calm place to return to.",
    "The Prophet ﷺ said: “Whoever treads a path in search of knowledge, Allah makes easy for him a path to Paradise.” (Muslim). Your Deen lessons are waiting for you.",
    "“Verily, in the remembrance of Allah do hearts find rest.” (ar-Ra'd 13:28). A short dhikr, a verse, a du'a: any of them counts.",
  ],
  // the interesting things to try; `for` is a list of profile types, or empty for everyone; `muslim` shows it to Muslims only
  features: [
    { title: "Chat that does the work", text: "Ask in plain language and Simrah answers, drafts, calculates, translates and opens the right tool for you. Much of it works even offline.", path: "/chat", on: true, for: [] },
    { title: "Turn your material into a course", text: "Upload notes, slides or a photograph and receive structured lessons, practice questions and a timed mock exam.", path: "/new", on: true, for: ["secondary", "university", "tertiary", "professional", "both"] },
    { title: "Simrah Docs", text: "Write documents, build presentations and spreadsheets, and scan pages to PDF, free and inside Simrah.", path: "/docs", on: true, for: [] },
    { title: "Your daily business records", text: "Record sales and expenses in seconds and see your weekly profit in Simrah Business.", path: "/business", on: true, for: ["self-employed", "professional", "both"] },
    { title: "Simrah Maps", text: "Accurate directions by car or on foot from your live position, and nearby pharmacies, hospitals, fuel stations and more, right inside chat.", path: "/maps", on: true, for: [] },
    { title: "Pocket Simrah: works without data", text: "A compact assistant that lives on your phone and answers questions with no connection. It downloads in the background.", path: "/chat", on: true, for: [] },
    { title: "Reminders that ring", text: "Tell Simrah what to remind you about and when. It arrives as an alarm on your phone, and can be added to your calendar.", path: "/chat", on: true, for: [] },
    { title: "Simchat", text: "Message people on Simrah, call them, study together with a shared timer, or play and challenge each other in live games.", path: "/messages", on: true, for: [] },
    { title: "Qur'an together", text: "Listen, read or recite ayah by ayah with family or friends, in sync, from any Simchat conversation.", path: "/messages", on: true, for: [], muslim: true },
    { title: "Your Deen library and academy", text: "Hadith, tafsir, a growing Islamic library and step-by-step lessons for every level.", path: "/deen", on: true, for: [], muslim: true },
  ],
};

export function winbackSettings() {
  const s = getSetting("winback", {}) || {};
  const D = DEFAULT_WINBACK;
  const num = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || d)));
  const features = Array.isArray(s.features) ? s.features.map(cleanFeature).filter(Boolean).slice(0, 20) : D.features;
  return {
    on: typeof s.on === "boolean" ? s.on : D.on, afterDays: num(s.afterDays, D.afterDays, 3, 90), repeatDays: num(s.repeatDays, D.repeatDays, 7, 365), maxEmails: num(s.maxEmails, D.maxEmails, 1, 12), perRun: num(s.perRun, D.perRun, 1, 300),
    subject: clip(s.subject, 140) || D.subject, headline: clip(s.headline, 140) || D.headline, headlineMuslim: clip(s.headlineMuslim, 140) || D.headlineMuslim, intro: clip(s.intro, 700) || D.intro, button: clip(s.button, 40) || D.button, note: clip(s.note, 300) || D.note, deenHeading: clip(s.deenHeading, 80) || D.deenHeading,
    segments: Object.fromEntries(Object.keys(D.segments).map((k) => [k, clip(s.segments?.[k], 600) || D.segments[k]])),
    chatHeading: clip(s.chatHeading, 80) || D.chatHeading, chatText: clip(s.chatText, 900) || D.chatText, offlineHeading: clip(s.offlineHeading, 80) || D.offlineHeading,
    offline: Array.isArray(s.offline) && s.offline.length ? s.offline.map((x) => ({ text: clip(x?.text ?? x, 300), muslim: !!x?.muslim })).filter((x) => x.text).slice(0, 14) : D.offline,
    examsHeading: clip(s.examsHeading, 80) || D.examsHeading, featuresHeading: clip(s.featuresHeading, 80) || D.featuresHeading,
    exams: Array.isArray(s.exams) ? s.exams.map(cleanExam).filter(Boolean).slice(0, 12) : D.exams,
    deen: Array.isArray(s.deen) && s.deen.some((x) => clip(x, 1)) ? s.deen.map((x) => clip(x, 600)).filter(Boolean).slice(0, 40) : D.deen,
    features,
  };
}
function cleanExam(e) {
  if (!e || typeof e !== "object") return null;
  const path = String(e.path || "");
  if (!clip(e.title, 1) || !/^\/[A-Za-z0-9/_\-.?=&%]{0,120}$/.test(path) || path.startsWith("//") || /^\/(admin|api)(\/|$)/.test(path)) return null;
  return { title: clip(e.title, 80), text: clip(e.text, 260), path, offer: clip(e.offer, 120), certs: (Array.isArray(e.certs) ? e.certs : []).map((x) => clip(x, 40)).filter(Boolean).slice(0, 10), on: e.on !== false };
}
function cleanFeature(f) {
  if (!f || typeof f !== "object") return null;
  const path = String(f.path || "");
  if (!clip(f.title, 1) || !/^\/[A-Za-z0-9/_\-.?=&%]{0,120}$/.test(path) || path.startsWith("//")) return null;
  const types = ["secondary", "university", "tertiary", "professional", "both", "self-employed", "researcher"];
  return { title: clip(f.title, 80), text: clip(f.text, 260), path, on: f.on !== false, for: (Array.isArray(f.for) ? f.for : []).filter((x) => types.includes(x)), muslim: !!f.muslim };
}
export function saveWinback(b = {}) {
  const cur = winbackSettings(), next = { ...cur };
  for (const k of ["on"]) if (typeof b[k] === "boolean") next[k] = b[k];
  for (const k of ["afterDays", "repeatDays", "maxEmails", "perRun"]) if (b[k] !== undefined) next[k] = Number(b[k]);
  for (const k of ["subject", "headline", "headlineMuslim", "intro", "button", "note", "deenHeading", "chatHeading", "chatText", "offlineHeading", "examsHeading", "featuresHeading"]) if (typeof b[k] === "string") next[k] = b[k];
  if (b.segments && typeof b.segments === "object") next.segments = { ...cur.segments, ...b.segments };
  if (Array.isArray(b.deen)) next.deen = b.deen;
  if (Array.isArray(b.offline)) next.offline = b.offline;
  if (Array.isArray(b.features)) next.features = b.features;
  if (Array.isArray(b.exams)) next.exams = b.exams;
  putSetting("winback", next);
  return winbackSettings();
}
export const resetWinback = () => { putSetting("winback", {}); return winbackSettings(); };

let made = false;
function tables() {
  if (made) return; made = true;
  db.exec("CREATE TABLE IF NOT EXISTS winback_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, sent_at TEXT NOT NULL, days INTEGER, ok INTEGER NOT NULL DEFAULT 1, note TEXT)");
  db.exec("CREATE INDEX IF NOT EXISTS winback_log_user ON winback_log(user_id, sent_at)");
}

/* ---- unsubscribe links (signed, so nobody can switch off someone else's) ---- */
const secret = () => { let s = getSetting("winbackSecret", ""); if (!s) { s = randomBytes(24).toString("hex"); putSetting("winbackSecret", s); } return s; };
const sign = (uid) => createHmac("sha256", secret()).update(`winback:${uid}`).digest("base64url").slice(0, 24);
export const unsubscribeLink = (uid) => `${mailOrigin()}/api/unsubscribe?u=${encodeURIComponent(uid)}&t=${sign(uid)}`;
export function unsubscribe(uid, token) {
  const a = Buffer.from(String(token || "")), b = Buffer.from(sign(String(uid || "")));
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(400, "That link isn't valid any more.");
  const u = db.get("SELECT notify FROM users WHERE id=?", uid); if (!u) throw new HttpError(404, "Account not found.");
  const n = parse(u.notify, {}) || {}; n.winback = false;
  db.run("UPDATE users SET notify=? WHERE id=?", json(n), uid);
  return true;
}

const fill = (t, vars) => String(t || "").replace(/\{(name|days|app|detail)\}/g, (_, k) => vars[k] ?? "");
const pick = (list, seed) => list[Math.abs([...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % list.length];

/** What someone's course, exams, job or field is, as a short phrase for the segment line. */
function detailOf(p, type) {
  const bits = {
    secondary: [p.exams?.length ? `for ${[].concat(p.exams).slice(0, 2).join(" and ")}` : "", p.schoolClass ? `in ${p.schoolClass}` : ""],
    university: [p.programme ? `for ${p.programme}` : ""], tertiary: [p.programme ? `for ${p.programme}` : ""],
    professional: [p.certification ? `for ${p.certification}` : p.jobTitle ? `as ${p.jobTitle}` : ""], both: [p.programme ? `for ${p.programme}` : p.jobTitle ? `as ${p.jobTitle}` : ""],
    "self-employed": [p.industry ? `in ${p.industry}` : ""], researcher: [p.programme ? `in ${p.programme}` : ""],
  }[type] || [];
  const d = bits.filter(Boolean).join(" ");
  return d ? ` ${d}` : "";
}

/** The email for one person: { subject, html, text, sections }. `user` needs { id, name, profile }; `days` is how long they've been away. */
export function composeWinback(user, days, s = winbackSettings()) {
  const p = parse(user.profile, {}) || {}, type = learnerType(p) || "default", muslim = p.religion === "islam";
  const app = config.appName || "Simrah";
  const vars = { name: first(user.name), days: String(Math.max(1, days)), app, detail: detailOf(p, type) };
  const intro = fill(s.intro, vars), seg = fill(s.segments[type] || s.segments.default, vars).replace(/\s+([.,])/g, "$1");
  const feats = s.features.filter((f) => f.on && (!f.for.length || f.for.includes(type)) && (!f.muslim || muslim));
  // a stable but varied choice: three features, the person's own kind of feature first
  const own = feats.filter((f) => f.for.includes(type)), rest = feats.filter((f) => !f.for.includes(type));
  const chosen = [...own.slice(0, 1), ...rest].filter((f, i, a) => a.indexOf(f) === i).slice(0, 4);
  const deenText = muslim && s.deen.length ? fill(pick(s.deen, `${user.id}:${new Date().toISOString().slice(0, 10)}`), vars) : "";
  const lines = [intro, seg];
  if (deenText) lines.push({ heading: fill(s.deenHeading, vars) }, deenText);
  lines.push({ heading: fill(s.chatHeading, vars) }, fill(s.chatText, vars));
  const off = s.offline.filter((x) => !x.muslim || muslim);
  if (off.length) { lines.push({ heading: fill(s.offlineHeading, vars) }); for (const x of off) lines.push(`• ${fill(x.text, vars)}`); }
  // promotional exams, for professionals: those for the person's own certification first
  const cert = String(p.certification || "").toLowerCase(), pro = type === "professional" || type === "both" || !!cert;
  const exams = pro ? s.exams.filter((e) => e.on).map((e) => ({ e, mine: !!cert && e.certs.some((c) => cert.includes(c.toLowerCase())) })).filter((x) => x.mine || !x.e.certs.length || !cert).sort((a, b) => b.mine - a.mine).slice(0, 3).map((x) => x.e) : [];
  if (exams.length) { lines.push({ heading: fill(s.examsHeading, vars) }); for (const e of exams) lines.push(`${e.title}. ${e.text}${e.offer ? ` ${e.offer}.` : ""} ${mailOrigin()}${e.path}`.replace(/\.\./g, ".")); }
  if (chosen.length) { lines.push({ heading: fill(s.featuresHeading, vars) }); for (const f of chosen) lines.push(`${f.title}. ${f.text}`); }
  const origin = mailOrigin(), unsub = unsubscribeLink(user.id);
  const subject = fill(s.subject, vars), title = fill(muslim ? s.headlineMuslim : s.headline, vars);
  const href = `${origin}/`, abs = (path) => `${origin}${path}`;
  const html = winbackHtml({
    title, sub: "We miss you, and your work is saved", intro, segment: seg, preheader: seg.slice(0, 120), href, button: fill(s.button, vars), note: fill(s.note, vars), unsub,
    deen: deenText ? { heading: fill(s.deenHeading, vars), text: deenText } : null,
    chat: { heading: fill(s.chatHeading, vars), text: fill(s.chatText, vars) },
    offline: off.length ? { heading: fill(s.offlineHeading, vars), items: off.map((x) => fill(x.text, vars)) } : null,
    exams: exams.length ? { heading: fill(s.examsHeading, vars), items: exams.map((e) => ({ title: e.title, text: e.text, offer: e.offer, href: abs(e.path) })) } : null,
    features: chosen.length ? { heading: fill(s.featuresHeading, vars), items: chosen.map((f) => ({ title: f.title, text: f.text, href: abs(f.path) })) } : null,
  });
  const text = [title, "", ...lines.map((l) => (l.heading ? `\n${String(l.heading).toUpperCase()}` : l)), "", `${fill(s.button, vars)}: ${origin}/`, "", fill(s.note, vars), `Unsubscribe: ${unsub}`].join("\n");
  return { subject, html, text, sections: { intro, segment: seg, deen: deenText, chat: true, offline: off.length, exams: exams.map((e) => e.title), features: chosen.map((f) => f.title), type, muslim } };
}

const daysAgo = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);

/** Who is due an email now: away for `afterDays`, has an email, not opted out, under the cap, not emailed within `repeatDays`. */
export function dueUsers(s = winbackSettings(), limit = 500) {
  tables();
  const cutoff = new Date(Date.now() - s.afterDays * 86_400_000).toISOString(), again = new Date(Date.now() - s.repeatDays * 86_400_000).toISOString();
  const rows = db.all(`SELECT id, name, email, profile, notify, created_at, last_seen FROM users WHERE role<>'admin' AND COALESCE(suspended,0)=0 AND email LIKE '%@%' AND COALESCE(last_seen, created_at) < ? AND created_at < ? ORDER BY COALESCE(last_seen, created_at) DESC LIMIT ?`, cutoff, cutoff, limit);
  const out = [];
  for (const u of rows) {
    if ((parse(u.notify, {}) || {}).winback === false) continue;
    const sent = db.get("SELECT COUNT(*) n, MAX(sent_at) last FROM winback_log WHERE user_id=? AND ok=1", u.id);
    if (sent.n >= s.maxEmails || (sent.last && sent.last > again)) continue;
    // a person who came back since the last email starts the count again from their new absence
    const seen = u.last_seen || u.created_at;
    if (sent.last && seen > sent.last) { /* came back after the last email: eligible once away again (the cutoff above already says so) */ }
    out.push({ ...u, days: daysAgo(seen) });
  }
  return out;
}

let running = 0; // when the run started (0 = idle); a run that hangs can never block the next one for more than 5 minutes
/** Sends what is due (a few per run, only in the person's daytime). Safe to call as often as you like. */
export async function runWinback({ force = false, at = new Date(), limit = 0 } = {}) {
  tables();
  const s = winbackSettings();
  if (!mailEnabled()) return { sent: 0, skipped: "Email isn't set up." };
  if (!s.on && !force) return { sent: 0, skipped: "" };
  if (running && Date.now() - running < 300_000) return { sent: 0, skipped: "A send is already running; wait a minute and reload." };
  running = Date.now(); let sent = 0, failed = 0;
  try {
    for (const u of dueUsers(s, 400)) {
      if (sent >= (limit ? Math.min(limit, s.perRun) : s.perRun)) break;
      if (!force) { const { minutes } = localParts(at, zoneOf(u)); if (minutes < 8 * 60 || minutes > 19 * 60) continue; } // mornings and afternoons, never at night
      try {
        const m = composeWinback(u, u.days, s);
        await sendMail({ to: u.email, subject: m.subject, text: m.text, html: m.html });
        db.run("INSERT INTO winback_log (user_id, sent_at, days, ok) VALUES (?,?,?,1)", u.id, now(), u.days); sent++;
      } catch (e) { db.run("INSERT INTO winback_log (user_id, sent_at, days, ok, note) VALUES (?,?,?,0,?)", u.id, now(), u.days, clip(e.message, 200)); failed++; if (failed >= 3) break; }
      await new Promise((r) => setTimeout(r, 400)); // gentle on the mail server (shared hosts limit how fast mail may go out)
    }
  } finally { running = 0; }
  return { sent, failed };
}

export function winbackAdmin() {
  tables();
  const s = winbackSettings(), due = dueUsers(s, 500);
  return {
    settings: s, defaults: DEFAULT_WINBACK, mail: mailEnabled(),
    stats: { sent: db.get("SELECT COUNT(*) n FROM winback_log WHERE ok=1").n, last30: db.get("SELECT COUNT(*) n FROM winback_log WHERE ok=1 AND sent_at>?", new Date(Date.now() - 30 * 86_400_000).toISOString()).n, failed: db.get("SELECT COUNT(*) n FROM winback_log WHERE ok=0 AND sent_at>?", new Date(Date.now() - 30 * 86_400_000).toISOString()).n, due: due.length, optedOut: db.all("SELECT notify FROM users WHERE notify LIKE '%\"winback\":false%'").length },
    recent: db.all("SELECT l.sent_at, l.ok, l.note, l.days, u.name, u.email FROM winback_log l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 25").map((r) => ({ at: r.sent_at, ok: !!r.ok, note: r.note || "", days: r.days, name: r.name || "", email: r.email || "" })),
    dueSample: due.slice(0, 8).map((u) => ({ id: u.id, name: u.name, days: u.days })),
  };
}

export function registerWinback(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/winback", (ctx) => { requireAdmin(ctx); return winbackAdmin(); });
  router.put("/api/admin/winback", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req, 100_000); adminLog?.(admin, "winback-settings", "", b.reset ? "reset" : "saved"); if (b.reset) resetWinback(); else saveWinback(b); return winbackAdmin(); });
  router.post("/api/admin/winback/preview", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 100_000);
    // preview with the edits in the editor (not yet saved): build the settings the same way saving would, without storing them
    const merged = b.settings ? previewSettings(b.settings) : winbackSettings();
    const u = b.userId ? db.get("SELECT id, name, email, profile FROM users WHERE id=?", String(b.userId)) : null;
    const sample = u || { id: admin.id, name: b.name || admin.name || "Aisha", profile: json({ role: b.type || "university", religion: b.muslim === false ? "" : "islam", programme: "Biochemistry" }) };
    const m = composeWinback(sample, Number(b.days) || 9, merged);
    return { subject: m.subject, html: m.html, view: keepPreview(m.html, admin), text: m.text, sections: m.sections, for: u ? { name: u.name, email: u.email } : null };
  });
  router.post("/api/admin/winback/test", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 100_000);
    if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this server yet (SMTP settings).");
    const merged = b.settings ? previewSettings(b.settings) : winbackSettings();
    const u = b.userId ? db.get("SELECT id, name, email, profile FROM users WHERE id=?", String(b.userId)) : null;
    const sample = u ? { ...u } : { id: admin.id, name: admin.name || "Aisha", profile: json({ role: b.type || "university", religion: b.muslim === false ? "" : "islam", programme: "Biochemistry" }) };
    const m = composeWinback(sample, Number(b.days) || 9, merged);
    try { await sendMail({ to: admin.email, subject: `[Test] ${m.subject}`, text: m.text, html: m.html }); } catch (e) { throw new HttpError(502, `The test email couldn't be sent: ${e.message}`); }
    return { ok: true, to: admin.email };
  });
  router.post("/api/admin/winback/run", async (ctx) => { const admin = requireAdmin(ctx); adminLog?.(admin, "winback-run", "", "sent now"); return { ...(await runWinback({ force: true, limit: 12 })), ...winbackAdmin() }; });
  router.get("/api/unsubscribe", (ctx) => {
    unsubscribe(ctx.url.searchParams.get("u"), ctx.url.searchParams.get("t"));
    ctx.res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribed</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:30rem;margin:12vh auto;padding:0 1.2rem;text-align:center"><h1 style="font-size:1.4rem">You're unsubscribed</h1><p>You won't get “we miss you” emails from ${config.appName} any more. You can still use the app any time.</p><p><a href="/">Open ${config.appName}</a></p></body>`);
    return undefined;
  });
}

// settings as the editor holds them, validated the same way saving does, without storing them
function previewSettings(b) {
  const keep = getSetting("winback", {});
  try { putSetting("winback", { ...(keep || {}), ...b }); return winbackSettings(); } finally { putSetting("winback", keep); }
}
