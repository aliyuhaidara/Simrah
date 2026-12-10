import { db } from "../db.js";

const norm = (q) => String(q).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

/** Remember a question Simrah had no good answer for, so the administrator can teach her. No names, no account ids. */
export function logGap(question) {
  try {
    const key = norm(question);
    if (key.split(" ").length < 2) return;
    const now = new Date().toISOString();
    const r = db.run("UPDATE assistant_gaps SET n=n+1, last_at=?, resolved=0 WHERE key=?", now, key);
    if (!r.changes) db.run("INSERT INTO assistant_gaps (key, question, n, first_at, last_at) VALUES (?,?,1,?,?)", key, String(question).trim().slice(0, 200), now, now);
    db.run("DELETE FROM assistant_gaps WHERE key IN (SELECT key FROM assistant_gaps ORDER BY resolved DESC, last_at ASC LIMIT -1 OFFSET 300)");
  } catch { /* never let logging break an answer */ }
}
export const listGaps = (limit = 40) => db.all("SELECT key, question, n, last_at FROM assistant_gaps WHERE resolved=0 ORDER BY n DESC, last_at DESC LIMIT ?", limit);
export const resolveGap = (key) => db.run("UPDATE assistant_gaps SET resolved=1 WHERE key=?", key).changes > 0;
