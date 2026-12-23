// v2.98 The morning summary for administrators: what happened yesterday, and what is waiting. Once a day at 7 in the app's time zone.
import { config } from "../config.js";
import { db } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { localParts } from "../timetable.js";
import { alertAdmins } from "./alerts.js";
import { openIncidents } from "./incidents.js";
import { outboxView } from "./outbox.js";

const one = (q, ...a) => { try { return db.get(q, ...a)?.n || 0; } catch { return 0; } };
const naira = (n) => `₦${Math.round(n).toLocaleString("en-NG")}`, num = (n) => Number(n).toLocaleString("en-NG");
/** The figures for the 24 hours up to `to`. */
export function dayFigures(to = Date.now()) {
  const a = new Date(to - 86_400_000).toISOString(), b = new Date(to).toISOString(), mail = outboxView(), open = openIncidents();
  const income = one("SELECT COALESCE(SUM(amount),0) n FROM payments WHERE status='success' AND paid_at>? AND paid_at<=?", a, b), sales = one("SELECT COUNT(*) n FROM payments WHERE status='success' AND paid_at>? AND paid_at<=?", a, b);
  const calls = one("SELECT COUNT(*) n FROM ai_usage WHERE created_at>? AND created_at<=?", a, b), bad = one("SELECT COUNT(*) n FROM ai_usage WHERE ok=0 AND created_at>? AND created_at<=?", a, b);
  return {
    facts: [
      ["New people", num(one("SELECT COUNT(*) n FROM users WHERE role<>'admin' AND created_at>? AND created_at<=?", a, b))],
      ["People who used Simrah", num(one("SELECT COUNT(*) n FROM users WHERE role<>'admin' AND last_seen>?", a))],
      ["Income", sales ? `${naira(income)} from ${num(sales)} payment${sales === 1 ? "" : "s"}` : "None"],
      ["AI requests", `${num(calls)}${bad ? `, ${num(bad)} failed` : ""}`],
      ["Course builds that failed", num(one("SELECT COUNT(*) n FROM jobs WHERE status='failed' AND updated_at>?", a))],
      ["Support messages waiting", num(one("SELECT COUNT(*) n FROM support_tickets WHERE status='open'"))],
      ["Requests for more allowance", num(one("SELECT COUNT(*) n FROM quota_requests WHERE status='pending'"))],
      ["Emails", `${num(mail.sent24)} sent${mail.failed24 ? `, ${num(mail.failed24)} failed` : ""}${mail.waiting ? `, ${num(mail.waiting)} waiting` : ""}`],
    ], open,
  };
}
export async function runDaily(at = new Date()) {
  const p = localParts(at, config.timezone);
  if (p.minutes < 7 * 60 || p.minutes >= 12 * 60 || getSetting("dailySummary", "") === p.date) return false;
  putSetting("dailySummary", p.date); // first, so a restart never sends two
  const { facts, open } = dayFigures(at.getTime());
  return alertAdmins("daily", { title: "Your Simrah summary", lines: [`Good morning. Here is the last day on ${config.appName}.`, ...(open.length ? [{ heading: "Still needs you" }, { list: open.map((i) => i.title) }] : ["Nothing is flagged as wrong right now."])], facts, href: "/admin/live" });
}
