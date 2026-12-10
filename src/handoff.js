// v2.49 Slow requests are handed off instead of held open.
// The web host in front of Simrah (and many phone networks) cuts a request that is silent for one to two minutes and
// shows its own "500". Research tools, long documents and other deep AI jobs can take longer than that. So when the
// app says it can wait (header x-can-wait: 1) and the answer isn't ready after 25 seconds, the server replies at once
// with a ticket (202 {handoff}), keeps working, and stores the answer; the app collects it with POST /api/handoff/:id.
// Answers are kept in the database (not memory), so any server process can hand them back. Kept for 30 minutes.
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { HttpError } from "./http.js";

export let HANDOFF_AFTER_MS = 25_000;
export const setHandoffAfter = (ms) => { HANDOFF_AFTER_MS = ms; }; // tests
let ready = false;
function table() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS handoffs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, path TEXT, status INTEGER, body TEXT, created_at INTEGER NOT NULL, done_at INTEGER)`);
  ready = true;
}
const clean = () => { try { db.run("DELETE FROM handoffs WHERE created_at < ?", Date.now() - 30 * 60_000); } catch { /* next time */ } };

/** Only answers made for the app's own requests, never streams or the ticket desk itself. */
export const canHandOff = (req, path, user) => !!user && req.headers["x-can-wait"] === "1" && req.method !== "GET" && req.method !== "HEAD" && !/\/stream$|^\/api\/handoff\//.test(path);

/**
 * Runs the work; if it is still busy after HANDOFF_AFTER_MS (and nothing has been written yet) returns a ticket and
 * stores the answer when it comes. Returns { value } when the answer came in time, or { ticket } after a hand-off.
 * describeError turns a failure into { status, body } the same way the server would have answered.
 */
export async function maybeHandOff(work, { res, user, path, describeError }) {
  const settled = work.then((value) => ({ value }), (error) => ({ error }));
  const first = await Promise.race([settled, new Promise((r) => setTimeout(() => r(null), HANDOFF_AFTER_MS).unref?.())]);
  if (first || res.headersSent) { const r = first || await settled; if (r.error) throw r.error; return { value: r.value }; }
  table(); clean();
  const id = "ho_" + randomUUID();
  db.run("INSERT INTO handoffs (id, user_id, path, created_at) VALUES (?,?,?,?)", id, user.id, path.slice(0, 200), Date.now());
  settled.then((r) => {
    let status = 200, body;
    if (r.error) ({ status, body } = describeError(r.error));
    else body = r.value === undefined || r.value === null ? { ok: true } : Buffer.isBuffer(r.value) || r.value instanceof Uint8Array ? null : r.value;
    try { db.run("UPDATE handoffs SET status=?, body=?, done_at=? WHERE id=?", status, JSON.stringify(body ?? null), Date.now(), id); } catch (e) { console.error("[handoff]", e.message); }
  });
  return { ticket: { handoff: id, wait: 2500, note: "Still working. The app will collect the answer." } };
}

/** POST /api/handoff/:id → { pending: true } while it runs, then the stored answer (with its status). */
export function collect(id, user) {
  table();
  const row = db.get("SELECT * FROM handoffs WHERE id=?", String(id));
  if (!row || !user || row.user_id !== user.id) throw new HttpError(404, "That answer has expired. Please try again.");
  if (!row.done_at) {
    if (Date.now() - row.created_at > 20 * 60_000) throw new HttpError(504, "This is taking far longer than it should. Please try again.");
    return { status: 202, body: { pending: true, handoff: row.id, wait: 3000 } };
  }
  db.run("DELETE FROM handoffs WHERE id=?", row.id);
  return { status: row.status || 200, body: JSON.parse(row.body || "null") ?? { ok: true } };
}

/** Admin: requests still running in the background. */
export function runningHandoffs() {
  try { table(); return db.all("SELECT id, user_id, path, created_at FROM handoffs WHERE done_at IS NULL AND created_at > ? ORDER BY created_at DESC LIMIT 50", Date.now() - 30 * 60_000); } catch { return []; }
}
