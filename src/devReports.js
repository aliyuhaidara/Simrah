import { randomBytes } from "node:crypto";
import { config } from "./config.js";
import { now } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { letter } from "./notify/letter.js";
import { runSql } from "./routes/dev.js";
import { toCsv } from "./modules.js";
import { retryDue } from "./webhooks.js";

/*
 * v1.34 Saved queries and reports (Administration → Developer → SQL console): a read-only query kept with a name, to
 * run again with one tap, and, if wanted, emailed as a spreadsheet (CSV) every day or every week at a chosen hour
 * (Nigeria time, WAT) to one or more addresses.
 */
const MAX = 40;
const EVERY = { off: 0, daily: 1, weekly: 7 };
const ID = /^q_[a-f0-9]{8}$/;
const watHour = (d = new Date()) => (d.getUTCHours() + 1) % 24;

export const getQueries = () => (getSetting("savedQueries", []) || []).filter((x) => x && ID.test(x.id));
export function saveQuery(input = {}, id = null) {
  const list = getQueries();
  const i = id ? list.findIndex((x) => x.id === id) : -1;
  if (id && i < 0) throw Object.assign(new Error("That query isn't saved any more."), { status: 404 });
  if (!id && list.length >= MAX) throw new Error(`${MAX} saved queries at most.`);
  const before = i >= 0 ? list[i] : {};
  const sql = String(input.sql ?? before.sql ?? "").trim().slice(0, 4000);
  runSql(sql); // checks it reads only, and that it runs
  const to = String(input.to ?? before.to ?? "").split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (to.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) throw new Error("Check the email addresses.");
  const every = Object.hasOwn(EVERY, input.every ?? before.every) ? input.every ?? before.every : "off";
  if (every !== "off" && !to.length) throw new Error("Add an email address to send the report to.");
  const q = {
    id: before.id || "q_" + randomBytes(4).toString("hex"), name: String(input.name ?? before.name ?? "").trim().slice(0, 80) || "Saved query", sql,
    every, hour: Math.max(0, Math.min(23, Math.round(Number(input.hour ?? before.hour ?? 7)))), day: Math.max(0, Math.min(6, Math.round(Number(input.day ?? before.day ?? 1)))),
    to: to.slice(0, 10).join(", "), lastRun: before.lastRun || null, lastRows: before.lastRows ?? null, lastError: before.lastError || null,
  };
  if (i >= 0) list[i] = q; else list.push(q);
  putSetting("savedQueries", list);
  return q;
}
export function removeQuery(id) {
  const list = getQueries();
  const next = list.filter((x) => x.id !== id);
  if (next.length === list.length) return false;
  putSetting("savedQueries", next);
  return true;
}
const mark = (id, patch) => putSetting("savedQueries", getQueries().map((x) => (x.id === id ? { ...x, ...patch } : x)));

/** Runs one saved query and emails it as a CSV. */
export async function sendReport(id) {
  const q = getQueries().find((x) => x.id === id);
  if (!q) throw Object.assign(new Error("That query isn't saved any more."), { status: 404 });
  if (!q.to) throw new Error("Add an email address first.");
  if (!mailEnabled()) throw new Error("Email isn't set up on the server, so reports can't be sent.");
  let r;
  try { r = runSql(q.sql); } catch (e) { mark(id, { lastRun: now(), lastError: e.message }); throw e; }
  const csv = toCsv(r.columns, r.rows.map((row) => r.columns.map((c) => row[c])));
  const day = new Date().toISOString().slice(0, 10);
  const subject = `${config.appName} report: ${q.name} (${day})`;
  const lines = [`${r.rows.length}${r.more ? "+" : ""} row${r.rows.length === 1 ? "" : "s"}. The spreadsheet (CSV) is attached: open it in Excel or Google Sheets.`, `Change or stop this report in Administration → Developer → Saved queries.`];
  for (const to of q.to.split(/,\s*/)) await sendMail({ to, subject, text: lines.join("\n"), html: letter({ title: q.name, lines, link: config.origin ? `${config.origin}/admin/dev` : "", label: "Open Developer" }), attachments: [{ filename: `${q.name.replace(/[^\w -]+/g, "").trim() || "report"}-${day}.csv`, contentType: "text/csv", content: "﻿" + csv }] });
  mark(id, { lastRun: now(), lastRows: r.rows.length, lastError: null });
  return { sent: true, rows: r.rows.length, to: q.to };
}

/** Which scheduled reports are due now (once in their hour, once per day or week). */
export function dueReports(at = new Date()) {
  const hour = watHour(at);
  const wat = new Date(at.getTime() + 3_600_000);
  return getQueries().filter((q) => {
    if (!EVERY[q.every] || !q.to || hour !== q.hour) return false;
    if (q.every === "weekly" && wat.getUTCDay() !== q.day) return false;
    return !q.lastRun || at.getTime() - Date.parse(q.lastRun) > 20 * 3_600_000;
  });
}
export async function runDueReports() {
  if (!mailEnabled()) return { sent: 0 };
  let sent = 0;
  for (const q of dueReports()) { try { await sendReport(q.id); sent++; } catch (e) { console.error("[report]", q.name, e.message); } }
  return { sent };
}

let timer;
/** Every five minutes: scheduled reports and webhook retries. */
export function startDevTimer() {
  if (timer || process.env.NODE_TEST_CONTEXT) return;
  timer = setInterval(() => { runDueReports().catch(() => {}); retryDue().catch(() => {}); }, 5 * 60_000);
  timer.unref?.();
}
