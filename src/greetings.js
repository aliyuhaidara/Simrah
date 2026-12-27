// v2.98 The weekly greetings. Fridays, to Muslims: a verse and a hadith in the morning, and Jumu'at Mubarak around the prayer.
// Sundays, to Christians: a message from the heart and a Bible reading. In the app (and on the phone, for those who switched
// that on) and by email, in each person's own time zone. The words change every week and come round again after about a year.
// Someone who hasn't said what their faith is gets nothing, and anyone can switch the greetings off.
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { notifyUser } from "./inbox.js";
import { passage } from "./bible.js";
import { SURAHS } from "../public/js/deen/quran.js";
import { HADITH } from "../public/js/deen/hadith.js";
import { FRIDAY_MORNING, JUMUAH, SUNDAY } from "./data/greetings.js";
import { QURAN } from "./data/greetingVerses.js";
import { letter, mailOrigin, plain } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { addressOf, prefsLink, wants } from "./notify/notices.js";
import { mailSettings, queueMail } from "./notify/outbox.js";
import { keepPreview } from "./notify/preview.js";
import { getSetting, putSetting } from "./settings.js";
import { localParts, zoneOf } from "./timetable.js";

const HOUR = 3_600_000;
export const SLOTS = {
  friday: { name: "Friday morning", about: "A verse and a hadith, before the prayer", day: 5, time: "09:00", faith: "islam", hours: 3 },
  jumuah: { name: "Jumu'at Mubarak", about: "The Friday greeting and a prayer for them", day: 5, time: "12:00", faith: "islam", hours: 6 },
  sunday: { name: "Sunday", about: "A message from the heart and a Bible reading", day: 0, time: "07:00", faith: "christianity", hours: 5 },
};
// Good in the Forty, but not for a short Friday email without its explanation.
const HADITHS = HADITH.filter((h) => !["suhoor", "endings", "shame", "change-evil", "innovation"].includes(h.id));
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export function greetingSettings() {
  const s = getSetting("greetings", {}) || {};
  const out = { bible: s.bible === "web" ? "web" : "kjv" };
  for (const [k, d] of Object.entries(SLOTS)) { const v = s[k] || {}; out[k] = { on: v.on !== false, app: v.app !== false, email: v.email !== false, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time || "") ? v.time : d.time, own: v.own && v.own.date ? { date: v.own.date, title: clip(v.own.title, 100), text: clip(v.own.text, 1200) } : null }; }
  return out;
}
/** The next date (YYYY-MM-DD) this slot falls on, today included, in Nigeria. */
export function nextDate(slot, at = new Date()) { const p = localParts(at, "Africa/Lagos"), d = new Date(`${p.date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + ((SLOTS[slot].day - d.getUTCDay() + 7) % 7)); return d.toISOString().slice(0, 10); }
export function saveGreetings(b = {}) {
  const s = { ...(getSetting("greetings", {}) || {}) };
  if (b.bible !== undefined) s.bible = b.bible === "web" ? "web" : "kjv";
  for (const k of Object.keys(SLOTS)) {
    const v = b[k]; if (!v || typeof v !== "object") continue; const cur = { ...(s[k] || {}) };
    for (const f of ["on", "app", "email"]) if (typeof v[f] === "boolean") cur[f] = v[f];
    if (v.time !== undefined) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) throw new HttpError(400, "Choose a time."); if (v.time > "20:00") throw new HttpError(400, "Choose a time before 8 in the evening."); cur.time = v.time; }
    if (v.own !== undefined) cur.own = v.own && clip(v.own.text, 1200) ? { date: nextDate(k), title: clip(v.own.title, 100), text: clip(v.own.text, 1200) } : null;
    s[k] = cur;
  }
  putSetting("greetings", s); return greetingSettings();
}

/* ---------- the words for a date ---------- */
const weekOf = (date) => Math.floor(Date.parse(`${date}T12:00:00Z`) / (7 * 24 * HOUR));
const at = (list, w, step = 1) => list[(((w * step) % list.length) + list.length) % list.length];
const first = (u) => String(u?.name || "").trim().split(/\s+/)[0] || "friend";
const surahRef = (ref) => { const [s, v] = ref.split(":"); return `Surah ${SURAHS[s - 1].name} ${s}:${v}`; };

/** { title, lines, app, link, label, tone, subject } for one person. */
export function greeting(slot, date, user, set = greetingSettings()) {
  const w = weekOf(date), name = first(user), fill = (t) => String(t).replaceAll("{name}", name), own = set[slot].own?.date === date ? set[slot].own : null;
  if (slot === "friday") {
    const [ref, ar, en] = at(QURAN, w), hd = at(HADITHS, w, 5);
    const lead = fill(own?.text || at(FRIDAY_MORNING, w));
    return { tone: "fajr", title: fill(own?.title || "A verse and a hadith for your Friday"), subject: fill(own?.title || `${name}, a verse and a hadith for your Friday`), lines: [lead, { label: "From the Qur'an", ar, scripture: en, ref: `${surahRef(ref)}, Saheeh International` }, { label: "From the Prophet ﷺ", ar: hd.ar || "", scripture: hd.en, ref: hd.ref }, ...(hd.meaning ? [{ heading: "Take it with you" }, hd.meaning] : [])],
      app: `${en.length > 230 ? en.slice(0, 227).replace(/\s+\S*$/, "") + "…" : en} (${surahRef(ref)})`, link: `/deen/quran/${ref.split(":")[0]}`, label: "Read it in the Qur'an" };
  }
  if (slot === "jumuah") {
    const wish = fill(own?.text || at(JUMUAH, w));
    return { tone: "jumuah", title: fill(own?.title || `Jumu'at Mubarak, ${name}`), subject: fill(own?.title || `Jumu'at Mubarak, ${name}`), lines: ["Assalamu alaikum wa rahmatullahi wa barakatuh.", wish, { heading: "Before the sun sets today" }, { list: ["Send salawat on the Prophet ﷺ", "Read Surah al-Kahf, or some of it", "Make du'a in the last hour before Maghrib", "Call someone you haven't spoken to this week"] }, `With love and du'a, ${config.assistantName}`],
      app: wish, link: "/deen/quran/18", label: "Read Surah al-Kahf" };
  }
  const [ref, title, text] = at(SUNDAY, w), v = passage(ref, set.bible), msg = fill(own?.text || text);
  return { tone: "sunday", title: fill(own?.title || title), subject: fill(own?.title || `${title}, ${name}`), lines: [`Good morning, ${name}. Happy Sunday.`, msg, { label: "Today's reading", scripture: v.text.replace(/\s+/g, " ").trim(), ref: `${ref}, ${set.bible === "web" ? "World English Bible" : "King James Version"}` }, "Whether you're heading to church, resting at home or on duty today, may the Lord bless you and those you love.", `With love, ${config.assistantName}`],
    app: `${msg} (${ref})`, link: "/faith", label: "Open My Faith" };
}
export function greetingMail(slot, date, user, set) {
  const g = greeting(slot, date, user, set), link = mailOrigin() + g.link, prefs = user.id ? prefsLink(user.id, "greetings") : "";
  return { subject: g.subject, text: `${g.title}\n\n${plain(g.lines)}\n\n${link}${prefs ? `\n\nTo stop these: ${prefs}` : ""}`, html: letter({ title: g.title, lines: g.lines, link, label: g.label, tone: g.tone, prefs, preheader: g.app }) };
}

/* ---------- sending ---------- */
let made = false;
function table() { if (made) return; made = true; db.exec("CREATE TABLE IF NOT EXISTS greeting_log (user_id TEXT NOT NULL, slot TEXT NOT NULL, date TEXT NOT NULL, mail TEXT, at TEXT NOT NULL, PRIMARY KEY (user_id, slot, date)); CREATE INDEX IF NOT EXISTS greeting_log_date ON greeting_log(date, slot);"); }
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const people = (faith) => db.all("SELECT id, name, email, notify, timezone, profile, role, last_seen FROM users WHERE COALESCE(suspended,0)=0 AND profile LIKE ? ORDER BY last_seen DESC", `%"religion":"${faith}"%`).filter((u) => parse(u.profile, {})?.religion === faith);

/** Every minute. Cheap unless a greeting is due somewhere: it looks at the clock in each time zone people live in first. */
export async function runGreetings(when = new Date()) {
  table(); const set = greetingSettings(), zones = db.all("SELECT DISTINCT timezone FROM users"), due = new Map(); let sent = 0, mailed = 0;
  for (const z of zones) {
    const tz = zoneOf(z), p = localParts(when, tz), dow = p.day, m = p.minutes;
    for (const [k, s] of Object.entries(SLOTS)) if (set[k].on && s.day === dow && m >= mins(set[k].time) && m < mins(set[k].time) + s.hours * 60) due.set(`${k}|${tz}`, { k, tz, date: p.date, left: (mins(set[k].time) + s.hours * 60 - m) * 60_000 });
  }
  if (!due.size) return { sent, mailed };
  for (const k of new Set([...due.values()].map((d) => d.k))) {
    const done = new Set(); for (const d of due.values()) if (d.k === k) for (const r of db.all("SELECT user_id, date FROM greeting_log WHERE slot=? AND date=?", k, d.date)) done.add(r.user_id + r.date);
    for (const u of people(SLOTS[k].faith)) {
      const d = due.get(`${k}|${zoneOf(u)}`); if (!d || done.has(u.id + d.date)) continue;
      // Claimed first, so nobody is greeted twice, even by a second copy of the app.
      if (!db.run("INSERT OR IGNORE INTO greeting_log (user_id, slot, date, at) VALUES (?,?,?,?)", u.id, k, d.date, now()).changes) continue;
      if (!wants(u, "greetings")) continue;
      try {
        const g = greeting(k, d.date, u, set);
        if (set[k].app) { await notifyUser(u.id, { kind: "greeting", title: g.title, body: g.app, url: g.link, day: d.date }, { email: false }); sent++; }
        if (set[k].email && mailEnabled() && u.email) { const id = queueMail({ to: addressOf(u), userId: u.id, category: "greetings", ...greetingMail(k, d.date, u, set), unsubscribe: prefsLink(u.id, "greetings"), priority: 7, expiresIn: d.left, dedupe: `greet:${u.id}:${k}:${d.date}` }); if (id) { mailed++; db.run("UPDATE greeting_log SET mail=? WHERE user_id=? AND slot=? AND date=?", id, u.id, k, d.date); } }
      } catch (e) { console.warn("[greetings]", k, e.message); }
    }
  }
  return { sent, mailed };
}

/* ---------- the administrator's side ---------- */
export function greetingsView() {
  table(); const set = greetingSettings();
  const muslims = people("islam"), christians = people("christianity"), who = (k) => (SLOTS[k].faith === "islam" ? muslims : christians), perHour = mailSettings().perHour;
  return {
    mail: mailEnabled(), bible: set.bible, perHour, unknown: db.get("SELECT COUNT(*) n FROM users WHERE COALESCE(suspended,0)=0 AND role<>'admin'").n - [...muslims, ...christians].filter((u) => u.role !== "admin").length,
    slots: Object.entries(SLOTS).map(([k, s]) => { const list = who(k), get = list.filter((u) => wants(u, "greetings")).length, date = nextDate(k); return { key: k, name: s.name, about: s.about, day: s.day === 5 ? "Fridays" : "Sundays", ...set[k], own: set[k].own?.date >= date ? set[k].own : null, next: date, people: get, off: list.length - get, hours: s.hours, late: get > perHour * s.hours,
      last: (() => { const r = db.get("SELECT date, COUNT(*) n, COUNT(mail) m FROM greeting_log WHERE slot=? GROUP BY date ORDER BY date DESC LIMIT 1", k); if (!r) return null; const st = db.get("SELECT COALESCE(SUM(o.status='sent'),0) sent, COALESCE(SUM(o.status IN ('failed','expired')),0) missed, COALESCE(SUM(o.status IN ('queued','sending')),0) waiting FROM greeting_log g JOIN mail_outbox o ON o.id=g.mail WHERE g.slot=? AND g.date=?", k, r.date); return { date: r.date, people: r.n, ...st }; })() }; }),
  };
}
export function registerGreetings(router, { requireAdmin, adminLog }) {
  const draft = (b) => { const s = greetingSettings(), k = SLOTS[b.slot] ? b.slot : "friday"; if (b.bible) s.bible = b.bible === "web" ? "web" : "kjv"; const date = nextDate(k), week = Math.max(0, Math.min(60, Math.round(Number(b.week) || 0))), d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + week * 7); const day = d.toISOString().slice(0, 10); if (b.own !== undefined) s[k].own = b.own && clip(b.own.text, 1200) && !week ? { date: day, title: clip(b.own.title, 100), text: clip(b.own.text, 1200) } : null; return { k, s, date: day }; };
  router.get("/api/admin/greetings", (ctx) => { requireAdmin(ctx); return greetingsView(); });
  router.put("/api/admin/greetings", async (ctx) => { const a = requireAdmin(ctx), b = await readJson(ctx.req); saveGreetings(b); adminLog?.(a, "greetings", null, Object.keys(b).join(" ")); return greetingsView(); });
  router.post("/api/admin/greetings/preview", async (ctx) => { const a = requireAdmin(ctx), { k, s, date } = draft(await readJson(ctx.req)), u = { name: a.name }, m = greetingMail(k, date, u, s); return { subject: m.subject, view: keepPreview(m.html, a), date, app: greeting(k, date, u, s).app }; });
  router.post("/api/admin/greetings/test", async (ctx) => {
    const a = requireAdmin(ctx), { k, s, date } = draft(await readJson(ctx.req)); if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this server yet.");
    try { await sendMail({ to: a.email, category: "test", ...greetingMail(k, date, db.get("SELECT id, name FROM users WHERE id=?", a.id), s) }); } catch (e) { throw new HttpError(502, `The mail server said: ${String(e.message).slice(0, 200)}`); }
    return { to: a.email };
  });
}
