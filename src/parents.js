import { randomBytes } from "node:crypto";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { featureOn } from "./control.js";
import { productBadge } from "./notify/letter.js";
import { getContact, getSetting, putSetting } from "./settings.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { localParts, zoneOf } from "./timetable.js";

/*
 * The weekly report for a parent or guardian (v1.9). A learner adds their parent's email and/or WhatsApp number;
 * every Sunday evening the parent gets a short report: days studied, lessons finished, practice accuracy, mock exam
 * scores, the topics that need work, and Simrah's suggestion for the week ahead. Built from the learner's own
 * study records, so it uses no AI. Every email has a link that stops the reports.
 */
const SEND_DAY = 0; // Sunday
const SEND_FROM = 18 * 60; // from 6 pm, learner's time

/** Secondary school learners must give a parent's or guardian's contact (while parent reports are switched on). */
export const parentRequired = (user) => user?.role !== "admin" && (parse(user?.profile, {}) || {}).role === "secondary" && featureOn("parentReports");

export const readParent = (user) => parse(user?.parent, null) || null;
export const parentPublic = (user) => {
  const p = readParent(user);
  return p ? { name: p.name || "", email: p.email || "", phone: p.phone || "", on: p.on !== false, lastSent: p.lastSent || null } : null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Nigerian numbers written any usual way (0803…, +234 803…, 234803…) become 2348031234567. */
export function phoneDigits(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0") && d.length === 11) d = "234" + d.slice(1);
  return d.length >= 10 && d.length <= 15 ? d : null;
}

export function saveParent(user, input) {
  const prev = readParent(user) || {};
  const email = String(input.email || "").trim().toLowerCase().slice(0, 160);
  const phone = phoneDigits(input.phone);
  if (email && !EMAIL.test(email)) throw new Error("That email address doesn't look right.");
  if (phone === null) throw new Error("That phone number doesn't look right. Write it like 0803 123 4567.");
  if (!email && !phone) {
    if (parentRequired(user)) throw new Error("Secondary school learners need a parent's or guardian's email or WhatsApp number.");
    db.run("UPDATE users SET parent=NULL WHERE id=?", user.id);
    return null;
  }
  if (email && email === String(user.email).toLowerCase()) throw new Error("Use your parent's or guardian's email, not your own.");
  const next = { name: String(input.name || "").trim().slice(0, 80), email, phone, on: input.on !== false, token: prev.token || randomBytes(16).toString("hex"), lastSent: prev.lastSent || null };
  db.run("UPDATE users SET parent=? WHERE id=?", json(next), user.id);
  return next;
}

/** The parent's "stop these emails" link. Returns the learner's first name when it matched. */
export function stopParentReports(token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ""))) return null;
  const u = db.get("SELECT id, name, parent FROM users WHERE parent LIKE ?", `%"token":"${token}"%`);
  const p = u && readParent(u);
  if (!p || p.token !== token) return null;
  db.run("UPDATE users SET parent=? WHERE id=?", json({ ...p, on: false }), u.id);
  return String(u.name || "").split(" ")[0] || "your child";
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** What the learner did in the 7 days to `at`. */
export function weekSummary(user, at = new Date()) {
  const since = new Date(at.getTime() - 7 * 86400000).toISOString();
  const month = new Date(at.getTime() - 30 * 86400000).toISOString();
  const tz = zoneOf(user);
  const days = new Set([
    ...db.all("SELECT created_at AS t FROM attempts WHERE user_id=? AND created_at>=?", user.id, since),
    ...db.all("SELECT last_seen_at AS t FROM topic_progress WHERE user_id=? AND last_seen_at>=?", user.id, since),
    ...db.all("SELECT created_at AS t FROM solves WHERE user_id=? AND created_at>=?", user.id, since),
  ].map((r) => localParts(new Date(r.t), tz).date));
  const lessons = db.all("SELECT t.title, p.title AS course FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id JOIN packs p ON p.id=tp.pack_id WHERE tp.user_id=? AND tp.learned_at>=? ORDER BY tp.learned_at DESC", user.id, since);
  const practice = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS right FROM attempts WHERE user_id=? AND created_at>=?", user.id, since);
  const exams = [
    ...db.all("SELECT p.title, s.score, s.total FROM quiz_sessions s JOIN packs p ON p.id=s.pack_id WHERE s.user_id=? AND s.mode='exam' AND s.finished_at>=? AND s.total>0 ORDER BY s.finished_at", user.id, since)
      .map((r) => ({ title: `Mock exam: ${r.title}`, score: r.score || 0, total: r.total })),
    ...db.all("SELECT p.title, c.score, c.total, c.passed FROM cert_attempts c JOIN packs p ON p.id=c.pack_id WHERE c.user_id=? AND c.finished_at>=? AND c.total>0 ORDER BY c.finished_at", user.id, since)
      .map((r) => ({ title: `${r.title}${r.passed ? " (passed)" : ""}`, score: r.score || 0, total: r.total })),
  ];
  const weak = db.all(`SELECT t.title, COUNT(*) AS n, SUM(a.correct) AS right FROM attempts a JOIN topics t ON t.id=a.topic_id
    WHERE a.user_id=? AND a.created_at>=? GROUP BY a.topic_id HAVING n>=3 AND (right*1.0/n) < 0.6 ORDER BY (right*1.0/n), n DESC LIMIT 3`, user.id, month)
    .map((r) => ({ title: r.title, accuracy: pct(r.right, r.n) }));
  const marked = db.all("SELECT subject, score, total FROM markings WHERE user_id=? AND created_at>=?", user.id, since);
  const solves = db.get("SELECT COUNT(*) AS n FROM solves WHERE user_id=? AND created_at>=?", user.id, since).n;
  return { days: days.size, lessons, practice: { answered: practice.n, accuracy: pct(practice.right, practice.n) }, exams, weak, marked, solves };
}

/*
 * v1.11: the report's branding, which administrators edit in Administration → App settings → Parent report.
 * Text can use {child}, {parent}, {app}, {assistant} and {week}.
 */
export const REPORT_DEFAULTS = {
  title: "Weekly Progress Report",
  subject: "{child}'s weekly progress report | {app}",
  greeting: "Dear {parent},",
  intro: "Here is how {child} did on {app} this week. Thank you for supporting {child}'s learning at home.",
  message: "",
  messageTitle: "A note from {app}",
  signoff: "Warm regards,\n{assistant}\n{child}'s study companion at {app}",
  button: "Visit {app}",
  link: "",
  colour: "#062a4a",
  accent: "#f59e0b",
  showCompanion: true,
  showContact: true,
  footer: "",
};
const HEX = /^#[0-9a-f]{6}$/i;
const LIMITS = { title: 60, subject: 120, greeting: 80, intro: 400, message: 800, messageTitle: 80, signoff: 240, button: 40, link: 200, footer: 300 };
export function getReportBrand() {
  const saved = getSetting("parentReport", {}) || {};
  const b = { ...REPORT_DEFAULTS };
  for (const k of Object.keys(LIMITS)) if (typeof saved[k] === "string") b[k] = saved[k];
  for (const k of ["colour", "accent"]) if (HEX.test(saved[k] || "")) b[k] = saved[k];
  for (const k of ["showCompanion", "showContact"]) if (typeof saved[k] === "boolean") b[k] = saved[k];
  return b;
}
/** Checks an administrator's edits. An empty required line falls back to the default. */
export function cleanReportBrand(input = {}, base = REPORT_DEFAULTS) {
  const b = { ...base };
  for (const [k, max] of Object.entries(LIMITS)) {
    if (input[k] === undefined) continue;
    const v = String(input[k] ?? "").replace(/\r/g, "").trim().slice(0, max);
    b[k] = v || (["message", "link", "footer"].includes(k) ? "" : REPORT_DEFAULTS[k]);
  }
  if (b.link && !/^https?:\/\/[^\s<>"]+$/.test(b.link)) throw new Error("The button link must start with https://");
  for (const k of ["colour", "accent"]) {
    if (input[k] === undefined) continue;
    if (!HEX.test(String(input[k]))) throw new Error("Choose the colours with the colour picker (like #062a4a).");
    b[k] = String(input[k]).toLowerCase();
  }
  for (const k of ["showCompanion", "showContact"]) if (typeof input[k] === "boolean") b[k] = input[k];
  return b;
}
export function saveReportBrand(input) {
  const b = input?.reset ? { ...REPORT_DEFAULTS } : cleanReportBrand(input, getReportBrand());
  putSetting("parentReport", b);
  return b;
}

const fill = (t, v) => String(t || "").replace(/\{(child|parent|app|assistant|week)\}/g, (_, k) => v[k] ?? "");
const DAY = { day: "numeric", month: "short" };
/** "13 – 19 Oct 2026": the seven days to `at`. */
export function weekLabel(at = new Date()) {
  const from = new Date(at.getTime() - 6 * 86400000);
  return `${from.toLocaleDateString("en-GB", DAY)} – ${at.toLocaleDateString("en-GB", { ...DAY, year: "numeric" })}`;
}

/** The facts and the suggestion, shared by the email, the WhatsApp message and the preview. */
function reportParts(user, s) {
  const first = String(user.name || "").split(" ")[0] || "Your child";
  const facts = [];
  if (s.days) {
    facts.push(`Studied on ${plural(s.days, "day")} out of 7.`);
    if (s.lessons.length) facts.push(`Finished ${plural(s.lessons.length, "lesson")}: ${s.lessons.slice(0, 5).map((l) => l.title).join(", ")}${s.lessons.length > 5 ? ` and ${s.lessons.length - 5} more` : ""}.`);
    if (s.practice.answered) facts.push(`Answered ${plural(s.practice.answered, "practice question")} and got ${s.practice.accuracy}% right.`);
    for (const e of s.exams.slice(-3)) facts.push(`${e.title}: ${e.score} out of ${e.total} (${pct(e.score, e.total)}%).`);
    if (s.marked.length) facts.push(`Had ${plural(s.marked.length, "written answer")} marked by ${config.assistantName}, averaging ${markedAvg(s)}%.`);
    if (s.solves) facts.push(`Asked ${config.assistantName} for help with ${plural(s.solves, "question")}.`);
    if (s.weak.length) facts.push(`Needs more work on: ${s.weak.map((w) => `${w.title} (${w.accuracy}%)`).join(", ")}.`);
  }
  const suggestion = !s.days ? `${first} didn't study on ${config.appName} this week. A short session each day makes a big difference before exams. You could ask ${first} to open the app tonight and do one lesson.`
    : s.weak.length ? `This week, ${config.assistantName} will help ${first} go over ${s.weak[0].title} again. A word of encouragement from you helps a lot.`
    : s.days >= 4 ? `${first} is keeping a great routine. Please tell ${first} well done!` : `Aim for at least 4 study days next week. A gentle reminder from you helps.`;
  return { first, facts, suggestion };
}
const markedAvg = (s) => Math.round(s.marked.reduce((n, m) => n + pct(m.score, m.total), 0) / s.marked.length);
const vars = (user, parentName, at) => ({ child: String(user.name || "").split(" ")[0] || "your child", parent: parentName || "Parent or Guardian", app: config.appName, assistant: config.assistantName, week: weekLabel(at) });

export const reportSubject = (user, parentName = "", brand = getReportBrand(), at = new Date()) => fill(brand.subject, vars(user, parentName, at));

/** The report as lines of plain text (email text part, the preview, and one WhatsApp message). */
export function reportLines(user, s, parentName = "", brand = getReportBrand(), at = new Date()) {
  const v = vars(user, parentName, at);
  const { facts, suggestion } = reportParts(user, s);
  return [fill(brand.greeting, v), fill(brand.intro, v), ...facts, suggestion, ...(brand.message ? [fill(brand.message, v)] : []), fill(brand.signoff, v)].filter(Boolean);
}

const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const br = (x) => esc(x).replace(/\n/g, "<br>");

/** The branded report email (tables and inline styles, so it looks right in Gmail, Outlook and phone mail apps). */
export function reportHtml(user, s, { parentName = "", brand = getReportBrand(), stop = "", at = new Date() } = {}) {
  const v = vars(user, parentName, at);
  const { first, suggestion } = reportParts(user, s);
  const origin = config.origin || "";
  const c = brand.colour, acc = brand.accent;
  const link = brand.link || origin;
  const contact = getContact();
  const tile = (value, label) => `<td width="50%" style="padding:5px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fa;border-radius:14px"><tr><td align="center" style="padding:14px 6px"><div style="font-size:26px;font-weight:800;color:${c};line-height:1.1">${esc(value)}</div><div style="font-size:12.5px;color:#5b6875;margin-top:4px;line-height:1.3">${esc(label)}</div></td></tr></table></td>`;
  const heading = (t) => `<h3 style="margin:22px 0 10px;font-size:15px;color:${c};text-transform:uppercase;letter-spacing:.06em">${esc(t)}</h3>`;
  const bar = (n, colour = n >= 50 ? "#16a34a" : "#dc2626") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e7edf2;border-radius:6px"><tr><td width="${Math.max(2, Math.min(100, n))}%" style="background:${colour};height:8px;border-radius:6px;font-size:0;line-height:0">&nbsp;</td><td style="font-size:0;line-height:0">&nbsp;</td></tr></table>`;
  const sections = [];
  if (s.lessons.length) sections.push(heading("Lessons finished") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.lessons.slice(0, 6).map((l) => `<tr><td style="padding:7px 0;border-bottom:1px solid #edf1f4;font-size:14.5px"><span style="color:${acc};font-weight:800">&#10003;</span>&nbsp; ${esc(l.title)}${l.course ? `<div style="font-size:12px;color:#7a8794;padding-left:20px">${esc(l.course)}</div>` : ""}</td></tr>`).join("")}${s.lessons.length > 6 ? `<tr><td style="padding:7px 0;font-size:13px;color:#5b6875">and ${s.lessons.length - 6} more</td></tr>` : ""}</table>`);
  if (s.exams.length) sections.push(heading("Tests and mock exams") + s.exams.slice(-4).map((e) => { const n = pct(e.score, e.total); return `<div style="margin:0 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:14px">${esc(e.title)}</td><td align="right" style="font-size:14px;font-weight:800;white-space:nowrap">${e.score}/${e.total} · ${n}%</td></tr></table><div style="margin-top:6px">${bar(n)}</div></div>`; }).join(""));
  if (s.marked.length) sections.push(heading("Written answers marked") + `<p style="margin:0;font-size:14.5px;line-height:1.55">${esc(`${plural(s.marked.length, "answer")} marked by ${config.assistantName}, averaging ${markedAvg(s)}%.`)}</p>`);
  if (s.weak.length) sections.push(heading("Needs more work") + s.weak.map((w) => `<div style="margin:0 0 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:14px">${esc(w.title)}</td><td align="right" style="font-size:13px;color:#b91c1c;font-weight:700">${w.accuracy}% right</td></tr></table><div style="margin-top:6px">${bar(w.accuracy, w.accuracy >= 50 ? "#f59e0b" : "#dc2626")}</div></div>`).join(""));
  const avatar = brand.showCompanion && origin ? `<td width="56" valign="top" style="padding-right:12px"><img src="${esc(origin)}/brand/companion-128.jpg?v=6" width="48" height="48" alt="" style="border-radius:50%;display:block;border:2px solid #fff"></td>` : "";
  const logo = origin ? `<img src="${esc(origin)}/icons/icon-192.png" width="40" height="40" alt="" style="border-radius:10px;vertical-align:middle;display:inline-block">` : "";
  const contactLine = brand.showContact ? [contact.whatsapp && `WhatsApp ${contact.whatsapp}`, contact.email, contact.website].filter(Boolean).map(esc).join(" &nbsp;·&nbsp; ") : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(fill(brand.title, v))}</title></head>
<body style="margin:0;background:#eef2f6;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18242e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:14px 6px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:22px;overflow:hidden;border:1px solid #dbe3ea">
<tr><td style="background:${c};padding:20px 20px 24px;color:#ffffff">
  <div style="font-size:16px;font-weight:800;color:#ffffff;white-space:nowrap">${logo}<span style="vertical-align:middle;${logo ? "margin-left:10px;" : ""}">${esc(config.appName)}</span></div>
  <div style="margin-top:14px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${acc};font-weight:800">${esc(v.week)}</div>
  <div style="margin-top:6px;font-size:25px;font-weight:800;line-height:1.15;color:#ffffff">${esc(fill(brand.title, v))}</div>
  <div style="margin-top:6px;font-size:15px;color:#d6e2ee">for <b style="color:#ffffff">${esc(user.name || first)}</b></div>
  <div style="margin-top:14px;width:56px;height:4px;background:${acc};border-radius:4px;font-size:0;line-height:0">&nbsp;</div>
</td></tr>
<tr><td style="padding:22px 20px 6px">
  <p style="margin:0 0 10px;font-size:16px;font-weight:700">${esc(fill(brand.greeting, v))}</p>
  <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#33414d">${br(fill(brand.intro, v))}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${tile(`${s.days}/7`, "days studied")}${tile(s.lessons.length, s.lessons.length === 1 ? "lesson finished" : "lessons finished")}
  </tr><tr>
    ${tile(s.practice.answered ? `${s.practice.accuracy}%` : "–", "practice score")}${tile(s.practice.answered, "questions answered")}
  </tr></table>
  ${sections.join("")}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;background:#fff8eb;border-left:4px solid ${acc};border-radius:12px"><tr><td style="padding:16px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${avatar}<td valign="top"><div style="font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#92600a">${esc(config.assistantName)}'s suggestion</div><div style="margin-top:6px;font-size:15px;line-height:1.55">${esc(suggestion)}</div></td></tr></table></td></tr></table>
  ${brand.message ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;background:#f2f6fb;border-radius:12px"><tr><td style="padding:16px 18px"><div style="font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${c}">${esc(fill(brand.messageTitle, v))}</div><div style="margin-top:6px;font-size:14.5px;line-height:1.6">${br(fill(brand.message, v))}</div></td></tr></table>` : ""}
  <p style="margin:22px 0 0;font-size:15px;line-height:1.6">${br(fill(brand.signoff, v))}</p>
  ${link ? `<p style="margin:22px 0 4px"><a href="${esc(link)}" style="display:inline-block;background:${c};color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 24px;border-radius:12px">${esc(fill(brand.button, v))}</a></p>` : ""}
</td></tr>
<tr><td style="padding:20px 20px 22px">
  <div style="border-top:1px solid #e3eaf0;padding-top:16px;font-size:12px;line-height:1.6;color:#6b7884;text-align:center">
    ${brand.footer ? `<div style="margin-bottom:8px">${br(fill(brand.footer, v))}</div>` : ""}
    ${contactLine ? `<div style="margin-bottom:8px">${contactLine}</div>` : ""}
    <div>${esc(first)} added your address in ${esc(config.appName)}, so you get this report every Sunday.${stop ? ` <a href="${esc(stop)}" style="color:#6b7884">Stop these reports</a>.` : ""}</div>
    <div style="margin-top:12px;letter-spacing:.08em">${productBadge(c)}</div>
  </div>
</td></tr></table></td></tr></table></body></html>`;
}

/** Made-up week for the administrators' preview and test email. */
export function sampleReport() {
  const user = { name: "Aisha Bello" };
  const s = {
    days: 5, solves: 4,
    lessons: [{ title: "Cell structure and function", course: "Biology" }, { title: "Quadratic equations", course: "Mathematics" }, { title: "Parts of speech", course: "English Language" }, { title: "Demand and supply", course: "Economics" }],
    practice: { answered: 46, accuracy: 74 },
    exams: [{ title: "Mock exam: Biology (WAEC)", score: 38, total: 50 }, { title: "Mock exam: Mathematics (WAEC)", score: 22, total: 50 }],
    weak: [{ title: "Simultaneous equations", accuracy: 42 }, { title: "Genetics", accuracy: 55 }],
    marked: [{ subject: "English", score: 14, total: 20 }],
  };
  return { user, s, parentName: "Mrs Bello" };
}

/** Sends this week's report now. Returns what was sent where. */
export async function sendParentReport(user, { test = false } = {}) {
  const p = readParent(user);
  if (!p || (!test && p.on === false)) return { skipped: "no parent" };
  const s = weekSummary(user);
  const brand = getReportBrand();
  const lines = reportLines(user, s, p.name, brand);
  const v = vars(user, p.name, new Date());
  const result = {};
  if (p.email && mailEnabled()) {
    const stop = config.origin ? `${config.origin}/parent/stop?t=${p.token}` : "";
    await sendMail({
      to: p.email,
      subject: reportSubject(user, p.name, brand),
      text: `${fill(brand.title, v)} · ${v.week}\n\n${lines.join("\n\n")}\n\n${stop ? `To stop these weekly reports: ${stop}\n\n` : ""}${v.child} added your address in ${config.appName}.`,
      html: reportHtml(user, s, { parentName: p.name, brand, stop }),
    }).then(() => (result.email = "sent"), (e) => (result.email = e.message));
  }
  if (p.phone) {
    const { waEnabled, sendTemplate } = await import("./whatsapp.js");
    if (waEnabled() && config.whatsapp.reportTemplate)
      await sendTemplate(p.phone, config.whatsapp.reportTemplate, [[`${fill(brand.title, v)} (${v.week})`, ...lines].join(" • ").replace(/\s*\n\s*/g, " ")]).then(() => (result.whatsapp = "sent"), (e) => (result.whatsapp = e.message));
  }
  if (!test && (result.email === "sent" || result.whatsapp === "sent")) db.run("UPDATE users SET parent=? WHERE id=?", json({ ...p, lastSent: now() }), user.id);
  return result;
}

/** v1.12.3: the weekly parent report is for secondary school students only (administrators can still see it). */
export const parentReportsFor = (user) => user?.role === "admin" || parse(user?.profile, {})?.role === "secondary";

export const parentChannels = () => ({ email: mailEnabled(), whatsapp: !!(config.whatsapp.token && config.whatsapp.phoneId && config.whatsapp.reportTemplate) });

/** Every few minutes: sends Sunday-evening reports that haven't gone out yet this week. */
let running = false;
export async function runParentReports(at = new Date()) {
  if (running || !featureOn("parentReports")) return { sent: 0 };
  running = true;
  let sent = 0;
  try {
    for (const user of db.all("SELECT * FROM users WHERE parent IS NOT NULL AND COALESCE(suspended,0)=0")) {
      if (parse(user.profile, {})?.role !== "secondary") continue;
      const lp = localParts(at, zoneOf(user));
      if (lp.day !== SEND_DAY || lp.minutes < SEND_FROM) continue;
      const claim = db.run("INSERT OR IGNORE INTO parent_reports (user_id, week, sent_at) VALUES (?,?,?)", user.id, lp.date, now());
      if (!claim.changes) continue;
      const result = await sendParentReport(user).catch((e) => ({ error: e.message }));
      db.run("UPDATE parent_reports SET result=? WHERE user_id=? AND week=?", json(result), user.id, lp.date);
      sent++;
    }
    db.run("DELETE FROM parent_reports WHERE sent_at < ?", new Date(at.getTime() - 120 * 86400000).toISOString());
  } finally {
    running = false;
  }
  return { sent };
}
