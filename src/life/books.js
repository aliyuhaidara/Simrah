// v2.96 small personal books (a logbook, classes attended, payslips, a shop's day) that live on the phone and are copied to the account, sealed.
// The newest change to each page wins; a deleted page stays deleted on every phone.
import { db, now } from "../db.js";
import { HttpError } from "../http.js";
import { lock, need, open, str } from "./store.js";

export const BOOKS = { logbook: ["logbook", "Logbook"], classes: ["classCount", "Class Count"], pay: ["payslip", "Payslip Check"], shop: [null, "Shop book"] };
const PAGE = 220_000, TOTAL = 30_000_000, PAGES = 20_000;
let made = false;
export function ensureBooks() { if (made) return; db.exec(`CREATE TABLE IF NOT EXISTS life_books (user_id TEXT NOT NULL, app TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, seq INTEGER NOT NULL, data TEXT, size INTEGER NOT NULL DEFAULT 0, saved_at TEXT NOT NULL, PRIMARY KEY (user_id, app, id)); CREATE INDEX IF NOT EXISTS life_books_seq ON life_books (user_id, app, seq);`); made = true; }

export function syncBook(user, app, b) {
  const B = Object.hasOwn(BOOKS, app) ? BOOKS[app] : null; if (!B) throw new HttpError(404, "No such book."); if (B[0]) need(user, B[0], B[1]); ensureBooks();
  const items = Array.isArray(b?.items) ? b.items.slice(0, 200) : [], since = Math.max(0, Math.floor(Number(b?.since)) || 0), latest = Date.now() + 3e5;
  db.tx(() => {
    if (!items.length) return;
    let seq = db.get("SELECT COALESCE(MAX(seq),0) n FROM life_books WHERE user_id=? AND app=?", user.id, app).n; const held = db.get("SELECT COALESCE(SUM(size),0) s, COUNT(*) n FROM life_books WHERE user_id=?", user.id); let sum = held.s, n = held.n;
    for (const it of items) {
      const id = str(it?.id, 120), at = Math.min(latest, Math.floor(Number(it?.at)) || 0); if (!id || !at) continue;
      const old = db.get("SELECT at,size FROM life_books WHERE user_id=? AND app=? AND id=?", user.id, app, id); if (old && old.at >= at) continue;
      const gone = it.data == null, text = gone ? "" : JSON.stringify(it.data); if (text.length > PAGE) throw new HttpError(413, "One page is too large to back up. Use a smaller picture.");
      sum += text.length - (old?.size || 0); if (!old) n++; if (!gone && (sum > TOTAL || n > PAGES)) throw new HttpError(413, "Your backup space is full. Delete old pages or pictures first.");
      db.run("INSERT INTO life_books (user_id,app,id,at,seq,data,size,saved_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id,app,id) DO UPDATE SET at=excluded.at,seq=excluded.seq,data=excluded.data,size=excluded.size,saved_at=excluded.saved_at", user.id, app, id, at, ++seq, gone ? null : lock(it.data), text.length, now());
    }
  });
  const rows = db.all("SELECT id,at,seq,data FROM life_books WHERE user_id=? AND app=? AND seq>? ORDER BY seq LIMIT 500", user.id, app, since);
  return { items: rows.map((r) => ({ id: r.id, at: r.at, data: r.data ? open(r.data) : null })), seq: rows.at(-1)?.seq ?? since, more: rows.length === 500 };
}
export function forgetBooks(uid) { ensureBooks(); db.run("DELETE FROM life_books WHERE user_id=?", uid); }
