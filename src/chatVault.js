// v2.95 Simrah AI chats and memory on the server: compressed, then encrypted for each person.
//
// Chats used to live only in the browser, so clearing Chrome's data erased them. The phone's copy stays (it is what makes
// chat fast and work offline); a compressed, encrypted copy of every chat is kept here and comes back by itself.
//   • Each person has their own key, worked out from the server's secret (DATA_DIR/secrets.key) and their account id. The
//     database alone, or a backup of it, shows only scrambled bytes; a chat can't be opened as another person's either.
//   • No screen, administrators' included, shows anyone else's chats. The server itself opens them to send them back to
//     their owner's phone and to let Simrah look up what they said before (recall, below), which costs no AI call.
//   • Deleting a chat, or all of them, deletes the server's copy at once; only the id is kept, so other phones delete theirs.
// secrets.key must move with the data folder when the server moves: without it these can't be read again.
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { config } from "./config.js";
import { db } from "./db.js";
import { HttpError } from "./http.js";
import { masterKey } from "./secretBox.js";

/* ---------- compress, then encrypt ---------- */
const keys = new Map();
const keyOf = (uid) => { let k = keys.get(uid); if (!k) { if (keys.size > 2000) keys.clear(); k = Buffer.from(hkdfSync("sha256", masterKey(config.dataDir), "simrah-chat-v1", String(uid), 32)); keys.set(uid, k); } return k; };
/** Any JSON value → a small Buffer only this person's key opens. `label` ties it to its place (it can't be swapped with another row). */
export function lock(uid, label, value) {
  const plain = Buffer.from(JSON.stringify(value)), small = brotliCompressSync(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT } });
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", keyOf(uid), iv); c.setAAD(Buffer.from(`${uid}|${label}`));
  const body = Buffer.concat([c.update(small), c.final()]); return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body]);
}
export function unlock(uid, label, box) {
  const b = Buffer.from(box); if (b[0] !== 1) throw new Error("unknown box");
  const d = createDecipheriv("aes-256-gcm", keyOf(uid), b.subarray(1, 13)); d.setAAD(Buffer.from(`${uid}|${label}`)); d.setAuthTag(b.subarray(13, 29));
  return JSON.parse(brotliDecompressSync(Buffer.concat([d.update(b.subarray(29)), d.final()]), { maxOutputLength: 32 * 1048576 }).toString("utf8"));
}

/* ---------- the chats ---------- */
export const MAX_CHAT = 3_000_000, MAX_CHATS = 3000, MAX_ALL = 60 * 1048576; // one chat as text; chats a person; all of them compressed
let ready = false;
function table() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS chat_archive (user_id TEXT NOT NULL, id TEXT NOT NULL, updated INTEGER NOT NULL, data BLOB, bytes INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS chat_archive_index (user_id TEXT PRIMARY KEY, data BLOB, cleared INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0);`);
  ready = true;
}
const okId = (id) => /^[\w-]{3,60}$/.test(String(id || ""));
const state = (uid) => { table(); return db.get("SELECT cleared, off FROM chat_archive_index WHERE user_id=?", uid) || { cleared: 0, off: 0 }; };
const setState = (uid, k, v) => { table(); db.run(`INSERT INTO chat_archive_index (user_id, ${k}) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET ${k}=excluded.${k}`, uid, v); };
export const archiveOn = (uid) => !state(uid).off;

/** What the server holds: ids and times only. The phone fetches what it lacks and sends what is newer. */
export function archiveList(uid) {
  const s = state(uid), rows = db.all("SELECT id, updated, gone FROM chat_archive WHERE user_id=? ORDER BY updated DESC", uid), size = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS b FROM chat_archive WHERE user_id=? AND gone=0", uid);
  return { on: !s.off, cleared: s.cleared, items: rows.filter((r) => !r.gone).map((r) => ({ id: r.id, updated: r.updated })), gone: rows.filter((r) => r.gone).map((r) => r.id), count: size.n, bytes: size.b };
}
export function archiveGet(uid, ids = []) {
  table(); const out = []; let n = 0;
  for (const id of (Array.isArray(ids) ? ids : []).slice(0, 60)) {
    const r = okId(id) && db.get("SELECT data, updated FROM chat_archive WHERE user_id=? AND id=? AND gone=0", uid, id); if (!r) continue;
    try { const c = unlock(uid, `chat:${id}`, r.data); c.updated = r.updated; out.push(c); n += r.data.length; } catch (e) { console.warn("[chat archive] a chat couldn't be opened:", e.message); }
    if (n > 1_500_000) break; // the phone asks again for the rest
  }
  return { chats: out };
}
/** Two phones added to the same chat: keep both sides' messages, in time order; the newer copy wins where they differ. */
export function mergeChats(older, newer) {
  const k = (m) => `${m.role}|${m.ts || String(m.content || "").slice(0, 80)}`, seen = new Set(newer.messages.map(k)), extra = older.messages.filter((m) => !seen.has(k(m)));
  if (!extra.length) return newer; const all = [...newer.messages, ...extra].map((m, i) => ({ m, i, t: Number(m.ts) || 0 }));
  if (all.some((x) => !x.t)) return { ...newer, messages: [...extra, ...newer.messages] };
  return { ...newer, messages: all.sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.m) };
}
/** Saves chats: [{ chat, base }], where base is the version the phone last had from here (0: never). */
export function archivePut(uid, list = []) {
  const s = state(uid), saved = [], gone = [], merged = []; if (s.off) return { on: false, saved, gone, merged, full: false }; let full = false; const idx = readIndex(uid); let touched = false;
  let size = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS b FROM chat_archive WHERE user_id=? AND gone=0", uid);
  for (const x of (Array.isArray(list) ? list : []).slice(0, 40)) {
    let c = x?.chat; if (!c || !okId(c.id) || !Array.isArray(c.messages) || !c.messages.length) continue; const at = Math.min(Number(c.updated) || Date.now(), Date.now() + 86400_000);
    const had = db.get("SELECT updated, data, gone, bytes FROM chat_archive WHERE user_id=? AND id=?", uid, c.id);
    if (had?.gone) { gone.push(c.id); continue; } let stamp = at;
    if (had && had.updated !== (Number(x.base) || 0) && had.updated !== at) { try { const mine = unlock(uid, `chat:${c.id}`, had.data); c = had.updated > at ? mergeChats(c, mine) : mergeChats(mine, c); stamp = Math.max(at, had.updated) + 1; merged.push(c.id); } catch { /* unreadable: the phone's copy replaces it */ } }
    c = slim(c); const text = JSON.stringify(c); if (text.length > MAX_CHAT) { full = true; continue; }
    const data = lock(uid, `chat:${c.id}`, c); if ((!had && size.n >= MAX_CHATS) || size.b + data.length - (had?.bytes || 0) > MAX_ALL) { full = true; continue; }
    db.run("INSERT INTO chat_archive (user_id, id, updated, data, bytes, gone) VALUES (?,?,?,?,?,0) ON CONFLICT(user_id, id) DO UPDATE SET updated=excluded.updated, data=excluded.data, bytes=excluded.bytes", uid, c.id, stamp, data, data.length);
    size = { n: size.n + (had ? 0 : 1), b: size.b + data.length - (had?.bytes || 0) }; saved.push({ id: c.id, updated: stamp }); const g = gist(c, stamp); if (g) idx[c.id] = g; touched = true;
  }
  if (touched) writeIndex(uid, idx); return { on: true, saved, gone, merged, full };
}
/** Pictures and files stay on the phone (they are large, and the person has them); the words are what is kept. */
function slim(c) { return JSON.parse(JSON.stringify(c, (k, v) => (k === "aiAttach" || k === "live" || k === "say" ? undefined : typeof v === "string" && v.length > 20_000 && /^data:/.test(v) ? "" : v))); }

export function archiveDelete(uid, id) {
  table(); if (!okId(id)) throw new HttpError(400, "That chat isn't known."); db.run("INSERT INTO chat_archive (user_id, id, updated, data, bytes, gone) VALUES (?,?,?,NULL,0,1) ON CONFLICT(user_id, id) DO UPDATE SET data=NULL, bytes=0, gone=1, updated=excluded.updated", uid, id, Date.now());
  const idx = readIndex(uid); if (idx[id]) { delete idx[id]; writeIndex(uid, idx); } return { ok: true };
}
/** Every chat, everywhere: each phone sees the new `cleared` time once and deletes what it had (chat/convos.js). */
export function archiveClear(uid) { table(); const n = db.run("DELETE FROM chat_archive WHERE user_id=?", uid).changes, at = Date.now(); setState(uid, "cleared", at); db.run("UPDATE chat_archive_index SET data=NULL WHERE user_id=?", uid); return { ok: true, removed: n, cleared: at }; }
/** "Keep my chats safe online" off: the server's copies go, the phones keep theirs. */
export function archiveSwitch(uid, on) { table(); if (!on) { db.run("DELETE FROM chat_archive WHERE user_id=?", uid); db.run("UPDATE chat_archive_index SET data=NULL WHERE user_id=?", uid); } setState(uid, "off", on ? 0 : 1); return { on: !!on }; }
export function forgetChats(uid) { table(); db.run("DELETE FROM chat_archive WHERE user_id=?", uid); db.run("DELETE FROM chat_archive_index WHERE user_id=?", uid); keys.delete(uid); }
export function archiveStats() { table(); const r = db.get("SELECT COUNT(DISTINCT user_id) AS people, COUNT(*) AS chats, COALESCE(SUM(bytes),0) AS bytes FROM chat_archive WHERE gone=0"); return r; }

/* ---------- recall: what was said in earlier chats, found without the AI ---------- */
const STOP = new Set("about above after again all also always and any are ask asked because been before being but can could did does doing done down each even ever every for from get give going good got had has have having help her here him his how into its just know last let like made make many may me mean more most much must need never new not now off one only other our out over please really said same say she should show simrah so some something still such take tell than thank thanks that the their them then there these they thing things think this those time today too try under up use very want was way we well were what when where which while who why will with would write yes yesterday you your don dont doesn isn earlier previous remember talked discussed spoke chat conversation continue abeg wetin una dey".split(" "));
export const wordsOf = (t) => (String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").match(/[\p{L}\p{N}]{3,}/gu) || []).map((w) => (w.length > 4 ? w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1") : w)).filter((w) => !STOP.has(w));
/** A line per chat: its title, when, and the words that stand for it. Kept together, locked like the chats. */
function gist(c, at) {
  const count = new Map(), said = c.messages.filter((m) => m.content && m.status !== "error"); if (!said.length) return null;
  for (const w of wordsOf(c.title)) count.set(w, 4); for (const m of said) for (const w of wordsOf(String(m.content).slice(0, 4000))) count.set(w, (count.get(w) || 0) + (m.role === "user" ? 3 : 1));
  return { t: String(c.title || said.find((m) => m.role === "user")?.content || "").slice(0, 80), e: c.env || "", at, k: [...count].sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]) };
}
function readIndex(uid) { table(); const r = db.get("SELECT data FROM chat_archive_index WHERE user_id=?", uid); if (!r?.data) return {}; try { return unlock(uid, "index", r.data); } catch { return {}; } }
function writeIndex(uid, idx) { table(); db.run("INSERT INTO chat_archive_index (user_id, data) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data", uid, lock(uid, "index", idx)); }

const BACK = /\b(earlier|before|previous(ly)?|last (time|week|month)|yesterday|the other day|we (talked|discussed|spoke|did|were)|you (said|told|gave|wrote|suggested|made)|i (told|asked|said|showed) (you|to you)|our (last|previous|earlier|other)|remember (when|the|my|our|what)|do you remember|continue (our|the|that|from|my)|where (did )?we (stop|left)|pick up)\b/i;
export const pointsBack = (q) => BACK.test(String(q || ""));
/**
 * The parts of earlier chats that bear on this message: only when the person points back, or when the message is clearly
 * about the same particular thing. Short on purpose (about 250 tokens at most), so remembering stays cheap.
 */
export function recall(uid, q, { chatId = "", env = "", max = 1100 } = {}) {
  if (state(uid).off) return []; const idx = readIndex(uid), ids = Object.keys(idx).filter((id) => id !== chatId); if (!ids.length) return [];
  const back = pointsBack(q), want = [...new Set(wordsOf(q))]; const df = new Map(); for (const id of ids) for (const w of idx[id].k) df.set(w, (df.get(w) || 0) + 1);
  const score = (g) => { let s = 0, n = 0; for (const w of want) if (g.k.includes(w)) { s += Math.log(1 + ids.length / df.get(w)); n++; } return { s: s * (g.e === env ? 1.15 : 1), n }; };
  let found = ids.map((id) => ({ id, g: idx[id], ...score(idx[id]) })).filter((x) => (back ? x.n >= 1 : x.n >= 3 && x.n >= want.length * 0.4)).sort((a, b) => b.s - a.s || b.g.at - a.g.at).slice(0, back ? 2 : 1);
  if (back && !found.length && want.length <= 2) found = ids.map((id) => ({ id, g: idx[id] })).sort((a, b) => b.g.at - a.g.at).slice(0, 1); // "continue from where we stopped"
  const out = []; let left = back ? max : Math.round(max * 0.55);
  for (const f of found) {
    const r = db.get("SELECT data FROM chat_archive WHERE user_id=? AND id=? AND gone=0", uid, f.id); if (!r || left < 120) continue; let c; try { c = unlock(uid, `chat:${f.id}`, r.data); } catch { continue; }
    const ms = c.messages.filter((m) => m.content && m.status !== "error"), rate = (m) => { const has = new Set(wordsOf(m.content)); return want.filter((w) => has.has(w)).length + (m.role === "user" ? 0.4 : 0); };
    const best = ms.map((m, i) => ({ m, i, r: rate(m) + i / ms.length / 2 })).sort((a, b) => b.r - a.r).slice(0, 3).sort((a, b) => a.i - b.i), bits = [];
    for (const { m } of best) { const t = snippet(m.content, want, Math.min(320, left)); if (t.length > 8) { bits.push(`${m.role === "user" ? "They said" : "You said"}: ${t}`); left -= t.length; } }
    if (bits.length) out.push(`[${new Date(f.g.at).toISOString().slice(0, 10)}, "${f.g.t}"] ${bits.join(" / ")}`);
  }
  return out;
}
function snippet(text, want, n) {
  const t = String(text).replace(/[#*_`>|]+/g, " ").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const low = t.toLowerCase(); let at = 0;
  for (const w of want) { const i = low.indexOf(w); if (i > 0) { at = Math.max(0, i - 60); break; } } return `${at ? "…" : ""}${t.slice(at, at + n).trim()}…`;
}
