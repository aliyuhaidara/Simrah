// v2.42.6 Dates people type, understood on the phone: chrono-node (MIT, github.com/wanasit/chrono), served from this
// site so it works offline with no AI. "Remind me to submit the assignment next Friday at 4pm" becomes a calendar
// event (an .ics file the phone's calendar opens, with its own alarm); "how many days until end of March", "what date is
// it in 3 weeks" are answered straight away.

let libP = null;
/** chrono's English parser (casual: "tomorrow", "next Friday", "in 3 weeks", "end of March"). Tests may pass their own. */
export const loadChrono = () => (libP ||= import("/vendor/chrono/chrono.min.mjs").catch((e) => { libP = null; throw e; }));

const REMIND = /^(?:please\s+)?(?:(?:can you|could you|pls)\s+)?(?:remind me|set (?:a |an )?(?:reminder|alarm)|add (?:a |an )?(?:reminder|event)|put (?:it |this )?in my calendar|add (?:it |this )?to my calendar|schedule)\b/i;
const ASK = /^(?:how many (?:days|weeks|hours)|days|weeks)\s+(?:until|till|to|before|left (?:until|till|to|before))\s+|^(?:what(?:'s| is| will be)?\s+(?:the\s+)?date\s+(?:is\s+|will it be\s+)?|when is\s+|what day (?:is|will be|was)\s+)/i;

/** Is this a reminder or a date question? Pure and cheap: used before loading chrono. */
export const mayBeWhen = (text) => { const t = String(text || "").trim(); return t.length < 300 && (REMIND.test(t) || ASK.test(t)); };

const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const day = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const esc = (s) => String(s).replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
const longDate = (d) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeOf = (d) => d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).replace(" ", " ");

/** A calendar file (iCalendar) for one event, with an alarm. Pure. */
export function icsFor({ title, start, allDay = false, minutes = 30, alarm = 10, uid = `${Date.now()}@simrah` }) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Simrah//Reminders//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${stamp(new Date())}`];
  if (allDay) { const next = new Date(start); next.setDate(next.getDate() + 1); lines.push(`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(next)}`); }
  else lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + minutes * 60000))}`);
  lines.push(`SUMMARY:${esc(title)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, `TRIGGER:${allDay ? "PT9H" : `-PT${alarm}M`}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/**
 * Understands the message. Returns null (not a date thing chrono could read), or
 * { kind: "remind", title, start, allDay, md, ics, file } or { kind: "answer", md }.
 */
export async function whenAnswer(text, now = new Date(), chrono = null) {
  const t = String(text || "").trim();
  if (!mayBeWhen(t)) return null;
  let C = chrono; if (!C) { try { C = await loadChrono(); } catch { return null; } }
  const found = C.casual.parse(t, now, { forwardDate: true })[0];
  if (!found) return null;
  const start = found.start.date(), timed = found.start.isCertain("hour");
  if (REMIND.test(t)) {
    let title = (t.slice(0, found.index) + " " + t.slice(found.index + found.text.length))
      .replace(REMIND, "").replace(/^\s*(?:me\s+)?(?:to|that|about|for)\s+/i, "").replace(/\s+(?:on|at|by|for|in)\s*$/i, "").replace(/[.?!\s]+$/, "").replace(/\s{2,}/g, " ").trim();
    if (!title) title = "Reminder";
    title = title[0].toUpperCase() + title.slice(1);
    if (start < now && !timed) start.setFullYear(start.getFullYear() + 1);
    const when = timed ? `${longDate(start)}, ${timeOf(start)}` : longDate(start);
    const ics = icsFor({ title, start, allDay: !timed });
    const safe = title.replace(/[^\w -]+/g, "").trim().slice(0, 40).replace(/\s+/g, "-").toLowerCase() || "reminder";
    return { kind: "remind", title, start, allDay: !timed, ics, file: `${safe}.ics`,
      md: `**${title}**\n\n${when}\n\nOpen the calendar file below and your phone's calendar adds it, with a reminder ${timed ? "10 minutes before" : "at 9am that day"}. It works with no connection.` };
  }
  const days = Math.ceil((new Date(start.getFullYear(), start.getMonth(), start.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (/^(?:how many|days|weeks)/i.test(t)) {
    if (/hours/i.test(t)) { const hrs = Math.max(0, Math.round((start - now) / 3600000)); return { kind: "answer", md: `**${hrs.toLocaleString()} hour${hrs === 1 ? "" : "s"}** until ${longDate(start)}${timed ? `, ${timeOf(start)}` : ""}.` }; }
    if (/weeks/i.test(t)) return { kind: "answer", md: `**${(Math.round((days / 7) * 10) / 10).toLocaleString()} weeks** (${days} days) until ${longDate(start)}.` };
    return { kind: "answer", md: `**${days.toLocaleString()} day${days === 1 ? "" : "s"}** until ${longDate(start)}${days >= 14 ? ` (about ${Math.round(days / 7)} weeks)` : ""}.` };
  }
  return { kind: "answer", md: `**${longDate(start)}${timed ? `, ${timeOf(start)}` : ""}**${days ? ` (${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ${days > 0 ? "from now" : "ago"})` : " (today)"}` };
}
