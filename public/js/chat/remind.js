// v2.81 Reminders that really arrive. "Simrah, please remind me tomorrow morning at 8:00 a.m. to call my wife" is kept
// on the server and sent as a notification (push to each phone, the bell in the app, WhatsApp if connected) at the
// person's local time. "Adjust the time to 7:30" moves the last one. Offline, the phone's calendar file is the fallback.
// Pure helpers first (tested), then the one that talks to the server.

import { parseRoutine, timeOf } from "../next/parse.js";

/** Drops "Simrah," / "hey Simba" at the start and reads "a.m." / "p.m." as am / pm. */
export function tidyAsk(text) {
  return String(text || "").trim().replace(/\s+/g, " ")
    .replace(/^(?:(?:hey|hi|hello|ok|okay|dear)\s+)?(?:simrah|simra|simba|sim)\b[\s,!:.-]*/i, "")
    .replace(/\b([ap])\.\s?m\.?(?=\s|$|[,!?])/gi, "$1m")
    .replace(/\b(\d{1,2})\s*o'?clock\b/gi, "$1:00");
}

const REMIND = /^(?:please\s+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?|pls\s+|kindly\s+)?(?:remind me|wake me|alert me|notify me|nudge me|set (?:a |an |me a )?(?:reminder|alarm)|add (?:a )?reminder)\b/i;

/** Does this ask for a reminder? */
export const isReminder = (text) => { const t = tidyAsk(text); return t.length < 300 && REMIND.test(t); };

/**
 * "adjust the time to 7:30 a.m.", "change it to 6pm", "make it 7:30 instead", "move the reminder to 9" →
 * { time: "HH:MM" }, or null when it isn't a change of time.
 */
export function adjustAsk(text) {
  const t = tidyAsk(text).toLowerCase();
  if (t.length > 120) return null;
  const m = /^(?:please\s+)?(?:(?:can|could) you\s+)?(?:adjust|change|move|shift|set|make|update|push|reschedule)\s+(?:it|that|the time|the reminder|my reminder|the alarm|it'?s time|the reminder time)?\s*(?:time\s+)?(?:to|for|at)?\s*(.+?)\s*(?:instead)?[.!]?$/.exec(t)
    || /^(?:no,?\s*|actually,?\s*|sorry,?\s*)?(?:make it|at|for)\s+(.+?)\s*(?:instead)?[.!]?$/.exec(t);
  if (!m || !/\d|noon|midnight/.test(m[1])) return null;
  const v = m[1].replace(/^(?:at|to|for)\s+/, ""), time = timeOf(/^\d{1,2}$/.test(v) ? `at ${v}` : v);
  return time ? { time } : null;
}

/**
 * What to send the server, worked out on the phone: { text, time, days } (repeats) or { text, at } (once).
 * chrono (chat/when.js) reads dates the routine parser doesn't ("next Friday at 4pm"). null when no time is clear.
 */
export async function reminderPlan(text, now = new Date()) {
  const t = tidyAsk(text);
  const r = parseRoutine(t, now);
  if (r) return r.days ? { text: r.text, time: r.time, days: r.days } : { text: r.text, at: new Date(r.at).toISOString() };
  try {
    const W = await import("./when.js");
    const w = await W.whenAnswer(t, now);
    if (w?.kind === "remind" && w.start) {
      const at = new Date(w.start);
      if (w.allDay) at.setHours(9, 0, 0, 0);
      if (at > now) return { text: w.title, at: at.toISOString() };
    }
  } catch { /* chrono didn't load: the parser's answer stands */ }
  return null;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const describe = ({ days, time }) => {
  const d = [...new Set(days)].sort().join();
  const on = d === "0,1,2,3,4,5,6" ? "Every day" : d === "1,2,3,4,5" ? "Weekdays" : d === "0,6" ? "Weekends" : `Every ${days.map((i) => DAYS[i]).join(", ")}`;
  const [H, M] = time.split(":").map(Number);
  return `${on} at ${new Date(2000, 0, 1, H, M).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
};
const gcal = (plan, r) => { const f = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), st = new Date(r.next_at || plan.at); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent("⏰ " + plan.text)}&dates=${f(st)}/${f(new Date(st.getTime() + 900000))}${plan.days?.length ? `&recur=RRULE:FREQ%3DWEEKLY%3BBYDAY%3D${plan.days.map((d) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][d % 7]).join(",")}` : ""}`; };
const LAST = "simrah.lastReminder";
export const lastReminder = () => { try { const v = JSON.parse(localStorage.getItem(LAST) || "null"); return v && Date.now() - v.ts < 36 * 3600_000 ? v : null; } catch { return null; } };
const keep = (r) => { try { localStorage.setItem(LAST, JSON.stringify({ id: r.id, text: r.text, ts: Date.now() })); } catch { /* private mode */ } };

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos"; } catch { return "Africa/Lagos"; } };
const whenText = (iso) => new Date(iso).toLocaleString([], { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * Sets the reminder on the server. Returns { md, actions, pushKey? } for the chat, or null to let the AI answer.
 * api is the app's api client (passed in so this file stays testable).
 */
export async function setReminder(api, text) {
  const plan = await reminderPlan(text);
  if (!plan) return null;
  const r = await api.post("/api/chat/reminders", { ...plan, tz: tz() }); window.dispatchEvent(new Event("simrah:reminders"));
  keep({ id: r.id, text: plan.text });
  const when = plan.days ? describe(plan) : whenText(r.next_at || plan.at);
  const next = plan.days && r.next_at ? ` First one: **${whenText(r.next_at)}**.` : "";
  const how = r.push ? "I'll send it to your phone as a notification, and it shows under the bell in the app."
    : "It will show under the bell in the app. Turn on notifications below so it also pops up on your phone.";
  const md = `⏰ **Reminder set:** ${plan.text}\n\n**${when}**.${next}\n\n${how} \n\n[📅 Add to my phone calendar as an alarm](/api/chat/reminders/${r.id}/ics) · [Google Calendar](${gcal(plan, r)})\n\nSay "adjust the time to 7:30" to move it, or "my reminders" to see them all.`;
  return { md, id: r.id, push: r.push, pushKey: r.pushKey || "" };
}

/** Moves the last reminder. Returns { md } or null when there's no recent reminder to move. */
export async function moveReminder(api, text) {
  const a = adjustAsk(text), last = lastReminder();
  if (!a || !last) return null;
  const r = await api.put(`/api/chat/reminders/${encodeURIComponent(last.id)}`, a); window.dispatchEvent(new Event("simrah:reminders"));
  keep({ id: r.id, text: r.text });
  return { md: `⏰ **Moved:** ${r.text}\n\nNow **${r.days ? `${a.time} on its days` : whenText(r.next_at)}**. I'll notify you then.` };
}

/** "my reminders", "show my reminders", "list reminders" */
export const listAsk = (text) => /^(?:show |list |see |what are )?(?:all )?(?:my |the )?(?:reminders|alarms)\??$/i.test(tidyAsk(text));
export async function listReminders(api) {
  const { list = [] } = await api.get("/api/chat/reminders");
  if (!list.length) return { md: "You have no reminders set. Say something like \"remind me tomorrow at 7am to pray\"." };
  return { md: `**Your reminders**\n\n${list.map((r) => `- **${r.text}**: ${r.days ? r.when : whenText(r.next_at)}`).join("\n")}` };
}
