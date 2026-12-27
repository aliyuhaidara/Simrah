import { letter, productBadge } from "./notify/letter.js";
import { createHash } from "node:crypto";
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { sendPush } from "./notify/webpush.js";
import { dueCount } from "./study.js";
import { DAY_NAMES, activityLink, activityOf, dueReminders, slotLabel, zoneOf } from "./timetable.js";
import { runNudges } from "./nudges.js";
import { runBroadcasts } from "./broadcasts.js";

/*
 * Study reminders. Entirely opt-in: a learner gets nothing unless they turn on phone notifications and/or email.
 * runReminders() is safe to call as often as you like (every minute in-process, and/or from a cron job):
 * each session is claimed in reminder_log before sending, so nobody is reminded twice.
 */

export const DEFAULT_NOTIFY = { push: false, email: false, lead: 10, news: true, dailyBriefs: true };
export const readNotify = (user) => ({ ...DEFAULT_NOTIFY, ...(parse(user?.notify, {}) || {}) });

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmtTime = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};

/** The words of a reminder, built from the learner's actual work for today. */
export function reminderContent(user, slot) {
  const first = String(user.name).split(" ")[0];
  const pack = slot.pack_id ? db.get("SELECT id, title FROM packs WHERE id=? AND user_id=?", slot.pack_id, user.id) : null;
  const due = dueCount(user.id);
  const next = db.get(
    `SELECT t.id, t.title FROM topics t JOIN packs p ON p.id=t.pack_id LEFT JOIN topic_progress tp ON tp.topic_id=t.id AND tp.user_id=?
     WHERE p.user_id=? AND t.skipped=0 AND tp.learned_at IS NULL ${pack ? "AND p.id=?" : ""} ORDER BY p.updated_at DESC, t.ord LIMIT 1`,
    ...(pack ? [user.id, user.id, pack.id] : [user.id, user.id]),
  );
  const origin = config.origin || "";
  const when = `${fmtTime(slot.start)} · ${slot.minutes} min`;
  // v1.24.1: a session for another learning tool (Deen Academy, a mock exam, flashcards…) opens that tool.
  const tool = activityOf(slot);
  const other = tool.id !== "course";
  const TOOL_TODO = { review: "go over your key points", mistakes: "go back over your mistakes", mock: "sit a timed mock exam, then revise what you missed",
    viva: "practise answering out loud", solve: "solve a few practice questions", deen: "today's Deen Academy lesson", quran: "this week's Qur'an lesson", islamic: "a chapter of your Islamic book" };
  const url = other ? activityLink({ ...slot, packId: pack?.id || null }) : next ? `/topic/${next.id}/learn` : pack ? `/pack/${pack.id}` : "/";
  const title = other ? `Time for ${slotLabel(slot, pack?.title || null)} ${tool.deen ? "🌙" : "📚"}` : `Time to study${pack ? `: ${pack.title}` : ""} 📚`;
  const todo = other ? [TOOL_TODO[tool.id]].filter(Boolean) : [next ? `learn “${next.title}”` : null].filter(Boolean);
  const body = `${first}, your ${when} session ${slot.lead ? `starts in ${slot.lead} minutes` : "starts now"}. ${todo.length ? "Today: " + todo.join(", then ") + "." : slot.focus || "A few focused minutes go a long way."}`;
  // v2.22 the same redesigned template as every other email.
  void productBadge; void escape;
  const html = letter({ title, tag: "Study reminder", lines: [body, ...(slot.focus ? [{ heading: "Focus" }, slot.focus] : [])], facts: [["When", when], ["Course", pack?.title || ""]], link: `${origin}${url}`, label: "Start studying", note: `You get this because you turned on study reminders. To stop them, open ${config.appName} → Timetable and switch email reminders off.` });
  return { title, body, url, html, text: `${title}\n\n${body}\n${slot.focus ? `Focus: ${slot.focus}\n` : ""}\nStart: ${origin}${url}\n\nTo stop these emails, turn off email reminders in ${config.appName} → Timetable.` };
}

/** Sends one reminder to a learner on every channel they chose. Returns what happened, per channel. */
export async function deliver(user, slot, { push = true, email = true } = {}) {
  const prefs = readNotify(user);
  const msg = reminderContent(user, { ...slot, lead: slot.lead ?? prefs.lead });
  const result = {};
  if (push && prefs.push) {
    const subs = db.all("SELECT * FROM push_subs WHERE user_id=?", user.id);
    let sent = 0;
    for (const s of subs) {
      try {
        const r = await sendPush(s, { title: msg.title, body: msg.body, url: msg.url, tag: `slot-${slot.id}` });
        if (r === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
        else sent++;
      } catch (e) {
        result.pushError = e.message;
      }
    }
    result.push = sent;
  }
  if (email && prefs.email && mailEnabled()) {
    try {
      await sendMail({ to: prefs.emailTo || user.email, subject: msg.title, text: msg.text, html: msg.html });
      result.email = 1;
    } catch (e) {
      result.emailError = e.message;
    }
  }
  return result;
}

let running = false;
/** Checks every opted-in learner's timetable and sends what's due. */
export async function runReminders(at = new Date()) {
  if (running) return { skipped: true };
  running = true;
  let sent = 0;
  try {
    const users = db.all("SELECT * FROM users WHERE COALESCE(suspended,0)=0 AND notify IS NOT NULL AND (notify LIKE '%\"push\":true%' OR notify LIKE '%\"email\":true%')");
    for (const user of users) {
      const prefs = readNotify(user);
      if (!prefs.push && !prefs.email) continue;
      const slots = db.all("SELECT * FROM study_slots WHERE user_id=?", user.id);
      for (const slot of dueReminders(slots, zoneOf(user), prefs.lead, at)) {
        // Claim first, so a second runner (cron + in-process) can't send the same reminder.
        const claim = db.run("INSERT OR IGNORE INTO reminder_log (user_id, slot_id, day, sent_at) VALUES (?,?,?,?)", user.id, slot.id, slot.date, now());
        if (!claim.changes) continue;
        const result = await deliver(user, { ...slot, lead: prefs.lead });
        db.run("UPDATE reminder_log SET result=? WHERE user_id=? AND slot_id=? AND day=?", JSON.stringify(result), user.id, slot.id, slot.date);
        sent++;
      }
    }
    // Keep the log small.
    db.run("DELETE FROM reminder_log WHERE sent_at < ?", new Date(Date.now() - 30 * 86400000).toISOString());
  } finally {
    running = false;
  }
  return { sent };
}

/** In-process timer (works while the app is awake; add the cron job so reminders also go out when it sleeps). */
export function startReminderTimer() {
  let n = 0;
  const tick = () => {
    runReminders().catch((e) => console.error("[reminders]", e));
    runBroadcasts().catch((e) => console.error("[broadcasts]", e));
    // v2.98 the Friday and Sunday greetings, then whatever waits in the outbox. Messages still unread are gathered every five minutes.
    import("./greetings.js").then((m) => m.runGreetings()).catch((e) => console.error("[greetings]", e)).then(() => import("./notify/outbox.js")).then((m) => m.runOutbox()).catch((e) => console.error("[outbox]", e));
    // v3.4 Office Desk: meetings about to start, unread messages and the morning list.
    import("./office.js").then((m) => m.officeTick()).catch((e) => console.error("[office]", e));
    // v2.64 Simrah Next routines, on this same tick (one indexed query when nothing is due; no timer of their own).
    import("./simrahNext.js").then((m) => m.runRoutines()).catch((e) => console.error("[routines]", e));
    // v1.24.1: the gold and silver prices for Zakat, refreshed every six hours (and at most every half hour after a failure).
    import("./deenPrices.js").then((m) => m.refreshPrices()).catch((e) => console.error("[prices]", e));
    // v1.30: the dollar rate for AI spending, every six hours.
    import("./fxRate.js").then((m) => m.refreshFx()).catch((e) => console.error("[fx]", e));
    // v1.23: azkar and prayer-time notifications from My Deen, at each learner's own prayer times.
    import("./deen.js").then((m) => m.runDeenReminders()).catch((e) => console.error("[deen]", e));
    // v2.92 My Faith: the verse of the morning, a midday pause and night prayer, for those who switched them on.
    import("./faith.js").then((m) => m.runFaithReminders()).catch((e) => console.error("[faith]", e));
    // v2.96 Simrah Safe looks every minute: a journey that is overdue must not wait.
    import("./life/safe.js").then((m) => m.runSafe()).catch((e) => console.error("[safe]", e));
    // Study nudges every five minutes (each learner gets at most one a day).
    if (n % 1440 === 30) import("./notify/outbox.js").then((m) => m.tidyOutbox()).catch(() => {}); // v2.98 once a day
    if (n++ % 5 === 0) {
      import("./notify/notices.js").then((m) => m.runNotices()).catch((e) => console.error("[notices]", e));
      import("./notify/daily.js").then((m) => m.runDaily()).catch((e) => console.error("[daily summary]", e));
      runNudges().catch((e) => console.error("[nudges]", e));
      // v2.93 Professional Center: licences about to run out and exams coming up. In the daytime only (Nigeria is UTC+1).
      if (new Date().getUTCHours() >= 6 && new Date().getUTCHours() < 19) import("./pro/learn.js").then((m) => m.runProReminders()).catch((e) => console.error("[pro]", e));
      if (new Date().getUTCHours() >= 6 && new Date().getUTCHours() < 19) { import("./life/deals.js").then((m) => m.runDeals()).catch((e) => console.error("[deals]", e)); import("./life/ajo.js").then((m) => m.runAjo()).catch((e) => console.error("[ajo]", e)); } // v2.96
      import("./future.js").then((m) => m.runDailyBriefNotifications()).catch((e) => console.error("[daily briefs]", e));
      // v1.9: Sunday-evening parent reports and the WhatsApp morning quiz.
      import("./parents.js").then((m) => m.runParentReports()).catch((e) => console.error("[parents]", e));
      import("./whatsapp.js").then((m) => m.runMorningQuiz()).catch((e) => console.error("[whatsapp]", e));
    }
  };
  const t = setInterval(tick, 60_000);
  t.unref?.();
  setTimeout(tick, 5000).unref?.();
}

export const describeSlot = (s) => `${DAY_NAMES[s.day]} ${fmtTime(s.start)}`;

/** Confirms a reminder address from the emailed link. Returns true when it matched. */
export function confirmReminderEmail(token) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ""))) return false;
  const hash = createHash("sha256").update(token).digest("hex");
  const user = db.get("SELECT id, notify FROM users WHERE notify LIKE ?", `%"emailToken":"${hash}"%`);
  if (!user) return false;
  const n = readNotify(user);
  if (!n.emailPending || Date.now() - Date.parse(n.emailTokenAt) > 48 * 3600_000) return false;
  const { emailPending, emailToken, emailTokenAt, ...rest } = n;
  db.run("UPDATE users SET notify=? WHERE id=?", JSON.stringify({ ...rest, emailTo: emailPending }), user.id);
  return true;
}
