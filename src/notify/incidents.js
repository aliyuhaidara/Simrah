// v2.98 Incidents: something is wrong until it isn't. An administrator hears when it starts, a reminder every 12 hours while
// it goes on, and that it has ended and how long it lasted. Also the note the app leaves when it stops by accident, so the next start can
// say so, and "a new version is running".
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { db, now } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { alertAdmins } from "./alerts.js";

const HOUR = 3_600_000;
const VERSION = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version;
let made = false;
function table() { if (made) return; made = true; db.exec("CREATE TABLE IF NOT EXISTS incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, href TEXT, opened_at TEXT NOT NULL, told_at TEXT, seen_at TEXT NOT NULL, closed_at TEXT); CREATE INDEX IF NOT EXISTS incidents_open ON incidents(closed_at, key);"); }
export const lasted = (from, to = now()) => { const m = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60_000)); return m < 60 ? `${m} minute${m === 1 ? "" : "s"}` : m < 2880 ? `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? "" : "s"}` : `${Math.round(m / 1440)} days`; };

export async function openIncident(key, { kind = "attention", title, detail = "", href = "/admin/control" }) {
  table();
  const cur = db.get("SELECT * FROM incidents WHERE key=? AND closed_at IS NULL", key), t = now();
  if (cur) {
    db.run("UPDATE incidents SET seen_at=?, title=?, detail=? WHERE id=?", t, title, detail, cur.id);
    if (cur.told_at && Date.now() - Date.parse(cur.told_at) < 12 * HOUR) return false;
  } else db.run("INSERT INTO incidents (key,title,detail,href,opened_at,seen_at) VALUES (?,?,?,?,?,?)", key, title, detail, href, t, t);
  db.run("UPDATE incidents SET told_at=? WHERE key=? AND closed_at IS NULL", t, key);
  const { id: incident } = db.get("SELECT id FROM incidents WHERE key=? AND closed_at IS NULL", key);
  return alertAdmins(kind, { incident, title: cur ? `Still going on: ${title}` : title, lines: [detail].filter(Boolean), facts: cur ? [["Started", `${lasted(cur.opened_at)} ago`]] : null, href, tone: "alert" });
}
export async function closeIncident(key) {
  table();
  const cur = db.get("SELECT * FROM incidents WHERE key=? AND closed_at IS NULL", key); if (!cur) return false;
  db.run("UPDATE incidents SET closed_at=? WHERE id=?", now(), cur.id);
  return alertAdmins("resolved", { incident: cur.id, title: `Over: ${cur.title}`, lines: ["This is no longer happening. You don't need to do anything."], facts: [["Lasted", lasted(cur.opened_at)]], href: cur.href || "/admin/control", tone: "success" });
}
export const openIncidents = () => { table(); return db.all("SELECT * FROM incidents WHERE closed_at IS NULL ORDER BY opened_at").map((r) => ({ key: r.key, title: r.title, detail: r.detail || "", href: r.href, since: r.opened_at })); };
export const recentIncidents = () => { table(); return db.all("SELECT * FROM incidents WHERE closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT 20").map((r) => ({ title: r.title, at: r.closed_at, lasted: lasted(r.opened_at, r.closed_at) })); };

const keyOf = (title) => "att:" + title.replace(/[\d,.₦]+/g, "#").replace(/s\b/g, "");
/** The command centre's serious items, each opened, repeated and closed as an incident. One quiet check isn't enough to close it. */
const quiet = new Map();
export async function watch(items) {
  const live = new Set();
  for (const item of items) {
    if (item.level === "info" || /^(Maintenance mode is on|AI is paused)$/.test(item.title)) continue;
    const key = keyOf(item.title); live.add(key); quiet.delete(key);
    await openIncident(key, { title: item.title, detail: item.detail || "", href: item.href || "/admin/control" });
  }
  for (const i of openIncidents()) if (i.key.startsWith("att:") && !live.has(i.key)) { const n = (quiet.get(i.key) || 0) + 1; quiet.set(i.key, n); if (n >= 2) { quiet.delete(i.key); await closeIncident(i.key); } }
}

/* ---------- the app stopping by accident ---------- */
const note = () => resolve(config.dataDir, "last-crash.json");
let watching = false;
/** Leaves a note when an error is about to stop the app. It only looks: the app still stops and is started again as before. */
export function watchCrashes() {
  if (watching) return; watching = true;
  process.on("uncaughtExceptionMonitor", (e, origin) => { try { writeFileSync(note(), JSON.stringify({ at: now(), origin, message: String(e?.message || e).slice(0, 300), where: String(e?.stack || "").split("\n").slice(1, 4).map((l) => l.trim().slice(0, 200)).join("\n") })); } catch { /* the disk may be why */ } });
}
/** Once, at every start: says if the last run ended by accident, and if this is a new version. */
export async function announceStart() {
  try {
    if (existsSync(note())) {
      const c = JSON.parse(readFileSync(note(), "utf8")); rmSync(note(), { force: true });
      await alertAdmins("error", { title: "The app stopped by accident and has started again", lines: ["People may have seen it unavailable for a moment. If this keeps happening, forward this email to whoever looks after the app."], facts: [["When", String(c.at).replace("T", " ").slice(0, 16) + " UTC"], ["Error", c.message], ["Where", c.where]], href: "/admin/dev", key: "crash", every: HOUR });
    }
  } catch (e) { console.warn("[incident] crash note", e.message); }
  const last = getSetting("alertVersion", "");
  if (last === VERSION) return;
  putSetting("alertVersion", VERSION);
  if (last) await alertAdmins("update", { title: `Version ${VERSION} is running`, lines: ["The update is installed and the app has started. What's new is in Administration, under Developer."], facts: [["Before", last], ["Now", VERSION]], href: "/admin/dev", tone: "success" });
}
