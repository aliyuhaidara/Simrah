// v2.65 Administration → Reports: what every person did with the AI and what it cost, for any date range.
// Built only from records the app already keeps: every AI call (ai_usage, with its task, model and tokens) and the
// separate Business AI provider's calls (v2/v2.sqlite → v2_business_ai_calls, which carry their own cost).
// Costs are estimates made the same way as AI spending (src/cost.js): the provider's billing page is the bill.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";
import { db } from "./db.js";
import { callCost, FROZEN_GROUP, FROZEN_ROW, FROZEN_SELECT } from "./cost.js";

const DAY = 86_400_000;
const isoDay = (d) => d.toISOString().slice(0, 10);

/** A clean date range: `from` and `to` are YYYY-MM-DD (inclusive); the default is the last 30 days. */
export function reportRange({ from, to } = {}) {
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s));
  const end = ok(to) ? new Date(`${to}T00:00:00Z`) : new Date(`${isoDay(new Date())}T00:00:00Z`);
  let start = ok(from) ? new Date(`${from}T00:00:00Z`) : new Date(end.getTime() - 29 * DAY);
  if (start > end) start = end;
  if (end - start > 366 * DAY) start = new Date(end.getTime() - 366 * DAY);
  const endExclusive = new Date(end.getTime() + DAY);
  return { from: isoDay(start), to: isoDay(end), sinceIso: start.toISOString(), untilIso: endExclusive.toISOString(), sinceMs: start.getTime(), untilMs: endExclusive.getTime() };
}

/** Business AI calls from the separate business database, if it exists. Grouped by user and task. */
function businessCalls(range, userId = null) {
  const path = resolve(config.dataDir, "v2", "v2.sqlite");
  if (!existsSync(path)) return [];
  let store;
  try {
    store = new DatabaseSync(path, { readOnly: true });
    const sql = `SELECT user_id, purpose, model, COUNT(*) AS calls, SUM(CASE WHEN status='ok' THEN 0 ELSE 1 END) AS failed,
      COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(cost_usd),0) AS usd, COALESCE(SUM(cost_ngn),0) AS ngn
      FROM v2_business_ai_calls WHERE created_at>=? AND created_at<? ${userId ? "AND user_id=?" : ""} GROUP BY user_id, purpose, model`;
    return store.prepare(sql).all(...[range.sinceMs, range.untilMs, ...(userId ? [userId] : [])]);
  } catch { return []; } finally { try { store?.close(); } catch { /* closed */ } }
}

/** The app's own AI calls, grouped by user, task and model, each group priced. */
function appCalls(range, userId = null) {
  const rows = db.all(`SELECT user_id, purpose, model, COUNT(*) AS calls, SUM(CASE WHEN ok=1 THEN 0 ELSE 1 END) AS failed,
    COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output,
    COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT}
    FROM ai_usage WHERE created_at>=? AND created_at<? ${userId ? "AND user_id=?" : ""} GROUP BY user_id, purpose, model, ${FROZEN_GROUP}`,
  ...[range.sinceIso, range.untilIso, ...(userId ? [userId] : [])]);
  return rows.map((r) => { const c = callCost(r); return { ...r, usd: c.usd, ngn: c.ngn, priced: c.priced }; });
}

const blank = () => ({ calls: 0, failed: 0, input: 0, output: 0, usd: 0, ngn: 0, unpriced: 0, tasks: new Map(), models: new Set(), businessCalls: 0 });
function addTo(u, r, business = false) {
  u.calls += r.calls; u.failed += r.failed || 0; u.input += r.input; u.output += r.output; u.usd += r.usd; u.ngn += r.ngn;
  if (r.priced === false && r.input + r.output > 0) u.unpriced += r.calls;
  if (business) u.businessCalls += r.calls;
  u.models.add(r.model);
  const key = business ? `business-${r.purpose}` : r.purpose;
  const t = u.tasks.get(key) || { task: key, calls: 0, failed: 0, ngn: 0, usd: 0, input: 0, output: 0 };
  t.calls += r.calls; t.failed += r.failed || 0; t.ngn += r.ngn; t.usd += r.usd; t.input += r.input; t.output += r.output;
  u.tasks.set(key, t);
}
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const profileOf = (row) => { try { return JSON.parse(row.profile || "{}") || {}; } catch { return {}; } };

/** Everyone who used the AI in the range (and, with `everyone`, every account), sorted by cost. */
export function usageReport(query = {}) {
  const range = reportRange(query);
  const per = new Map();
  for (const r of appCalls(range)) addTo(per.get(r.user_id ?? "") || per.set(r.user_id ?? "", blank()).get(r.user_id ?? ""), r);
  for (const r of businessCalls(range)) addTo(per.get(r.user_id) || per.set(r.user_id, blank()).get(r.user_id), r, true);
  const users = new Map(db.all("SELECT id, name, email, role, plan, profile, created_at, last_seen, suspended, avatar_at FROM users").map((u) => [u.id, u]));
  const q = String(query.q || "").trim().toLowerCase();
  const kind = String(query.kind || "");
  const rows = [];
  const ids = query.everyone ? new Set([...per.keys(), ...users.keys()]) : new Set(per.keys());
  for (const id of ids) {
    const u = users.get(id);
    const p = u ? profileOf(u) : {};
    const s = per.get(id) || blank();
    const row = {
      id: id || null, name: u?.name || (id ? "Deleted account" : "No account (system work)"), email: u?.email || "",
      role: u?.role || "", kind: p.role || "", plan: u?.plan || "", joined: u?.created_at || null, lastSeen: u?.last_seen || null, suspended: !!u?.suspended, avatar: !!u?.avatar_at,
      calls: s.calls, failed: s.failed, input: s.input, output: s.output, usd: round(s.usd, 4), ngn: round(s.ngn), unpriced: s.unpriced, businessCalls: s.businessCalls,
      models: [...s.models], tasks: [...s.tasks.values()].map((t) => ({ ...t, usd: round(t.usd, 4), ngn: round(t.ngn) })).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls),
    };
    if (q && !`${row.name} ${row.email}`.toLowerCase().includes(q)) continue;
    if (kind && row.kind !== kind && !(kind === "admin" && row.role === "admin")) continue;
    rows.push(row);
  }
  rows.sort((a, b) => b.ngn - a.ngn || b.calls - a.calls || a.name.localeCompare(b.name));
  const totals = rows.reduce((t, r) => ({ people: t.people + (r.calls ? 1 : 0), calls: t.calls + r.calls, failed: t.failed + r.failed, ngn: t.ngn + r.ngn, usd: t.usd + r.usd, unpriced: t.unpriced + r.unpriced }), { people: 0, calls: 0, failed: 0, ngn: 0, usd: 0, unpriced: 0 });
  const byTask = new Map();
  for (const r of rows) for (const t of r.tasks) { const b = byTask.get(t.task) || { task: t.task, calls: 0, ngn: 0, people: 0 }; b.calls += t.calls; b.ngn += t.ngn; b.people++; byTask.set(t.task, b); }
  return {
    range: { from: range.from, to: range.to },
    totals: { ...totals, ngn: round(totals.ngn), usd: round(totals.usd, 4), avgNgn: totals.people ? round(totals.ngn / totals.people) : 0 },
    byTask: [...byTask.values()].map((b) => ({ ...b, ngn: round(b.ngn) })).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls),
    users: rows,
  };
}

/** v2.73 What a person did besides AI calls, for the report: active days, chat questions, practice, reviews, XP, hours. */
function activityOf(userId, range) {
  const day0 = range.from, day1 = range.to, safe = (f, d = 0) => { try { return f() ?? d; } catch { return d; } };
  const aiDays = safe(() => db.all("SELECT DISTINCT substr(created_at,1,10) AS d FROM ai_usage WHERE user_id=? AND created_at>=? AND created_at<?", userId, range.sinceIso, range.untilIso).map((r) => r.d), []);
  const chat = safe(() => db.get("SELECT COALESCE(SUM(asks),0) AS asks, COALESCE(SUM(tools),0) AS tools, COALESCE(SUM(web),0) AS web, COUNT(*) AS days FROM chat_daily WHERE user_id=? AND day>=? AND day<=?", userId, day0, day1), {});
  const chatDays = safe(() => db.all("SELECT day FROM chat_daily WHERE user_id=? AND day>=? AND day<=?", userId, day0, day1).map((r) => r.day), []);
  const practice = safe(() => db.get("SELECT COUNT(*) AS answered, COALESCE(SUM(correct),0) AS correct FROM attempts WHERE user_id=? AND created_at>=? AND created_at<?", userId, range.sinceIso, range.untilIso), {});
  const reviews = safe(() => db.get("SELECT COUNT(*) AS n FROM recall_reviews WHERE user_id=? AND last>=? AND last<?", userId, range.sinceIso, range.untilIso)?.n, 0);
  const xp = safe(() => db.get("SELECT COALESCE(SUM(amount),0) AS n FROM xp_events WHERE user_id=? AND day>=? AND day<=?", userId, day0, day1)?.n, 0);
  const signIns = safe(() => Math.max(...["sessions WHERE user_id=? AND created_at>=? AND created_at<?", "signin_log WHERE user_id=? AND at>=? AND at<?"].map((q) => db.get(`SELECT COUNT(*) AS n FROM ${q}`, userId, range.sinceIso, range.untilIso)?.n || 0)), 0);
  const hours = Array(24).fill(0);
  for (const r of safe(() => db.all("SELECT CAST(substr(created_at,12,2) AS INTEGER) AS h, COUNT(*) AS n FROM ai_usage WHERE user_id=? AND created_at>=? AND created_at<? GROUP BY h", userId, range.sinceIso, range.untilIso), [])) if (r.h >= 0 && r.h < 24) hours[r.h] = r.n;
  const activeDays = new Set([...aiDays, ...chatDays]).size;
  return { activeDays, chatQuestions: chat.asks || 0, toolsUsed: chat.tools || 0, webLookups: chat.web || 0, practiceAnswered: practice.answered || 0, practiceCorrect: practice.correct || 0, reviews, xp, signIns, hours };
}

/** One person in detail: day by day, each task, each model and their most recent calls. */
export function userUsage(userId, query = {}) {
  const range = reportRange(query);
  const u = db.get("SELECT id, name, email, role, plan, profile, created_at, last_seen, avatar_at FROM users WHERE id=?", userId);
  const s = blank();
  for (const r of appCalls(range, userId)) addTo(s, r);
  for (const r of businessCalls(range, userId)) addTo(s, r, true);
  const daily = new Map();
  for (const r of db.all(`SELECT substr(created_at,1,10) AS day, model, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput,
      COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT}
      FROM ai_usage WHERE user_id=? AND created_at>=? AND created_at<? GROUP BY day, model, ${FROZEN_GROUP}`, userId, range.sinceIso, range.untilIso)) {
    const d = daily.get(r.day) || { day: r.day, calls: 0, ngn: 0 };
    d.calls += r.calls; d.ngn += callCost(r).ngn; daily.set(r.day, d);
  }
  const recent = db.all(`SELECT purpose, model, ok, input_tokens AS input, cached_input_tokens AS cachedInput, output_tokens AS output, search_requests AS searchRequests, image_count AS imageCount, error, created_at, ${FROZEN_ROW} FROM ai_usage WHERE user_id=? AND created_at>=? AND created_at<? ORDER BY id DESC LIMIT 50`, userId, range.sinceIso, range.untilIso)
    .map((r) => ({ task: r.purpose, model: r.model, ok: !!r.ok, input: r.input, output: r.output, ngn: round(callCost(r).ngn, 4), error: r.ok ? null : String(r.error || "").slice(0, 160), at: r.created_at }));
  return {
    range: { from: range.from, to: range.to },
    user: u ? { id: u.id, name: u.name, email: u.email, role: u.role, kind: profileOf(u).role || "", plan: u.plan || "", joined: u.created_at, lastSeen: u.last_seen, avatar: !!u.avatar_at } : { id: userId, name: "Deleted account" },
    activity: activityOf(userId, range),
    totals: { calls: s.calls, failed: s.failed, input: s.input, output: s.output, ngn: round(s.ngn), usd: round(s.usd, 4), unpriced: s.unpriced, businessCalls: s.businessCalls },
    tasks: [...s.tasks.values()].map((t) => ({ ...t, ngn: round(t.ngn), usd: round(t.usd, 4) })).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls),
    models: [...s.models],
    daily: [...daily.values()].map((d) => ({ ...d, ngn: round(d.ngn) })).sort((a, b) => a.day.localeCompare(b.day)),
    recent,
  };
}

/** The report as a spreadsheet (CSV): one row per person and task, so it can be filtered and summed in Excel. */
export function usageCsv(report, taskName = (k) => k) {
  const cell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
  const head = ["From", "To", "Name", "Email", "Account", "Plan", "Last seen", "Task", "Task key", "Calls", "Failed", "Input tokens", "Output tokens", "Cost (NGN)", "Cost (USD)"];
  const lines = [head.join(",")];
  for (const u of report.users) {
    const tasks = u.tasks.length ? u.tasks : [{ task: "", calls: 0, failed: 0, input: 0, output: 0, ngn: 0, usd: 0 }];
    for (const t of tasks) lines.push([report.range.from, report.range.to, u.name, u.email, u.kind || u.role, u.plan, (u.lastSeen || "").slice(0, 10), t.task ? taskName(t.task) : "", t.task, t.calls, t.failed, t.input, t.output, t.ngn, t.usd].map(cell).join(","));
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
