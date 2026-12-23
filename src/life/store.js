// v2.96 the shared ground of Simrah Safe, Handshake and Ajo: their tables, sealed text, unguessable links and a record that shows tampering.
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { config } from "../config.js";
import { db } from "../db.js";
import { featureOn } from "../control.js";
import { HttpError } from "../http.js";
import { masterKey, seal, unseal } from "../secretBox.js";

let made = false;
export function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS safe_people (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', member_id TEXT, status TEXT NOT NULL, token TEXT, at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS safe_people_user ON safe_people (user_id); CREATE INDEX IF NOT EXISTS safe_people_member ON safe_people (member_id);
    CREATE TABLE IF NOT EXISTS safe_cards (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS safe_watch (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, dest TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', due_at TEXT, grace INTEGER NOT NULL DEFAULT 15, key TEXT NOT NULL UNIQUE, spot TEXT, spot_at TEXT, card INTEGER NOT NULL DEFAULT 0, asked_at TEXT, alerted_at TEXT, told INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, ended_at TEXT);
    CREATE INDEX IF NOT EXISTS safe_watch_user ON safe_watch (user_id, status); CREATE INDEX IF NOT EXISTS safe_watch_due ON safe_watch (status, due_at);
    CREATE TABLE IF NOT EXISTS deals (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, by_user TEXT, with_user TEXT, invited TEXT, status TEXT NOT NULL, data TEXT NOT NULL, hash TEXT NOT NULL, sig_by TEXT NOT NULL, sig_with TEXT, seal TEXT, created_at TEXT NOT NULL, signed_at TEXT, ended_at TEXT, reminded TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS deals_by ON deals (by_user); CREATE INDEX IF NOT EXISTS deals_with ON deals (with_user);
    CREATE TABLE IF NOT EXISTS deal_pays (id TEXT PRIMARY KEY, deal_id TEXT NOT NULL, by_user TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, at TEXT NOT NULL, answered_at TEXT); CREATE INDEX IF NOT EXISTS deal_pays_deal ON deal_pays (deal_id);
    CREATE TABLE IF NOT EXISTS ajos (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, owner_id TEXT, name TEXT NOT NULL, amount INTEGER NOT NULL, every TEXT NOT NULL, start TEXT NOT NULL, status TEXT NOT NULL, seed TEXT NOT NULL, promise TEXT NOT NULL, created_at TEXT NOT NULL, reminded TEXT NOT NULL DEFAULT ''); CREATE INDEX IF NOT EXISTS ajos_owner ON ajos (owner_id);
    CREATE TABLE IF NOT EXISTS ajo_people (id TEXT PRIMARY KEY, ajo_id TEXT NOT NULL, name TEXT NOT NULL, user_id TEXT, pos INTEGER, status TEXT NOT NULL, at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS ajo_people_ajo ON ajo_people (ajo_id); CREATE INDEX IF NOT EXISTS ajo_people_user ON ajo_people (user_id);
    CREATE TABLE IF NOT EXISTS ajo_pays (ajo_id TEXT NOT NULL, round INTEGER NOT NULL, person_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (ajo_id, round, person_id, kind));
    CREATE TABLE IF NOT EXISTS ajo_log (ajo_id TEXT NOT NULL, n INTEGER NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (ajo_id, n));`);
  made = true;
}
export const need = (user, flag, name) => { ensure(); if (!featureOn(flag, user)) throw new HttpError(403, `${name} is switched off at the moment.`); return user; };
export const id = (p) => `${p}_${randomUUID().slice(0, 18).replace(/-/g, "")}`;
export const secret = () => randomBytes(18).toString("base64url");
export const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
export const str = (v, n = 200) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, n);
export const money = (v) => { const n = Math.round(Number(String(v ?? "").replace(/[₦,\s]/g, ""))); return Number.isFinite(n) && n > 0 && n <= 1e12 ? n : 0; };
export const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) && Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** Today in Nigeria (UTC+1, no summer time). */
export const today = () => new Date(Date.now() + 36e5).toISOString().slice(0, 10);
export const lock = (v) => seal(config.dataDir, JSON.stringify(v));
export const open = (s) => { try { return s ? JSON.parse(unseal(config.dataDir, s)) : null; } catch { return null; } };
/** Simrah's own stamp: it can only be made with the server's key, so a changed record no longer matches it. */
export const stamp = (what, text) => createHmac("sha256", masterKey(config.dataDir)).update(`${what}|${text}`).digest("hex");
export const nameOf = (uid) => db.get("SELECT name FROM users WHERE id=?", uid)?.name || "Someone";
export const first = (n) => String(n || "").trim().split(/\s+/)[0] || "Someone";

/** Account deletion: what was theirs alone goes; what another person signed or saves with stays theirs, without the link to this account. */
export function forgetLife(uid) {
  ensure();
  for (const t of ["safe_people", "safe_cards", "safe_watch"]) db.run(`DELETE FROM ${t} WHERE user_id=?`, uid);
  db.run("DELETE FROM safe_people WHERE member_id=?", uid); db.run("DELETE FROM deals WHERE by_user=? AND signed_at IS NULL", uid);
  db.run("UPDATE deals SET by_user=NULL WHERE by_user=?", uid); db.run("UPDATE deals SET with_user=NULL WHERE with_user=?", uid); db.run("UPDATE deals SET invited=NULL WHERE invited=?", uid);
  for (const t of ["deal_pays WHERE deal_id NOT IN (SELECT id FROM deals)", "deals WHERE by_user IS NULL AND with_user IS NULL"]) db.run(`DELETE FROM ${t}`);
  db.run("UPDATE ajo_people SET user_id=NULL WHERE user_id=?", uid);
  for (const a of db.all("SELECT id FROM ajos WHERE owner_id=?", uid)) { if (db.get("SELECT 1 AS x FROM ajo_people WHERE ajo_id=? AND user_id IS NOT NULL LIMIT 1", a.id)) db.run("UPDATE ajos SET owner_id=NULL, status='closed' WHERE id=?", a.id); else { for (const t of ["ajo_people", "ajo_pays", "ajo_log"]) db.run(`DELETE FROM ${t} WHERE ajo_id=?`, a.id); db.run("DELETE FROM ajos WHERE id=?", a.id); } }
}
