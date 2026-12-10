// v2.49 What has gone wrong on the server lately, for Administration → Live (no need to read the server's log file).
import { db } from "./db.js";
let ready = false;
const table = () => { if (ready) return; db.exec(`CREATE TABLE IF NOT EXISTS server_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, method TEXT, path TEXT, message TEXT, stack TEXT)`); ready = true; };

export function noteServerError(method, path, error) {
  try {
    table();
    db.run("INSERT INTO server_errors (at, method, path, message, stack) VALUES (?,?,?,?,?)", Date.now(), String(method || "").slice(0, 8), String(path || "").slice(0, 200), String(error?.message || error).slice(0, 500), String(error?.stack || "").split("\n").slice(0, 6).join("\n").slice(0, 1500));
    db.run("DELETE FROM server_errors WHERE id <= (SELECT MAX(id) - 500 FROM server_errors)");
  } catch { /* the log must never break a request */ }
}
export function recentServerErrors(limit = 50) {
  try { table(); return db.all("SELECT * FROM server_errors ORDER BY id DESC LIMIT ?", Math.min(200, Number(limit) || 50)); } catch { return []; }
}
export function clearServerErrors() { try { table(); db.run("DELETE FROM server_errors"); } catch { /* nothing to clear */ } }
