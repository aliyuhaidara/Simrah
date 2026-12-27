// v3.6 Passkeys: signing in with the fingerprint, face or screen lock of the phone or computer (WebAuthn), with no
// password and nothing to type. The device keeps the private key; Simrah keeps only the public one, so there is nothing
// here that anyone could steal and use. Written on Node's own crypto, no packages.
import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import { db, now } from "./db.js";
import { HttpError, requestOrigin } from "./http.js";
import { config } from "./config.js";

const sha256 = (b) => createHash("sha256").update(b).digest();
const b64u = (b) => Buffer.from(b).toString("base64url");
const un64 = (s, max = 20000) => { if (typeof s !== "string" || s.length > max || !/^[A-Za-z0-9_-]*$/.test(s)) throw bad(); return Buffer.from(s, "base64url"); };
const bad = (m = "That didn't work. Try again, or use your password.") => new HttpError(400, m);
const MAX = 10;

/* ---------- reading what the device sends (CBOR, only the parts passkeys use) ---------- */
export function cbor(buf, at = 0, depth = 0) {
  if (depth > 8 || at >= buf.length) throw bad();
  const first = buf[at++], kind = first >> 5, low = first & 31; let n = low;
  if (low === 24) n = buf.readUInt8(at), at += 1; else if (low === 25) n = buf.readUInt16BE(at), at += 2; else if (low === 26) n = buf.readUInt32BE(at), at += 4;
  else if (low === 27) n = Number(buf.readBigUInt64BE(at)), at += 8; else if (low > 27) throw bad();
  if (kind === 0) return [n, at];
  if (kind === 1) return [-1 - n, at];
  if (kind === 2 || kind === 3) { if (at + n > buf.length) throw bad(); const v = buf.subarray(at, at + n); return [kind === 2 ? v : v.toString("utf8"), at + n]; }
  if (kind === 4) { const out = []; for (let i = 0; i < n; i++) { const [v, e] = cbor(buf, at, depth + 1); out.push(v); at = e; } return [out, at]; }
  if (kind === 5) { const out = new Map(); for (let i = 0; i < n; i++) { const [k, e] = cbor(buf, at, depth + 1), [v, e2] = cbor(buf, e, depth + 1); out.set(k, v); at = e2; } return [out, at]; }
  if (kind === 7 && low >= 20 && low <= 23) return [[false, true, null, undefined][low - 20], at];
  throw bad();
}
/** The device's public key as Node can use it. ES256, RS256 and Ed25519: every phone and computer has one of them. */
export function coseKey(map) {
  const alg = map.get(3), kty = map.get(1);
  if (kty === 2 && alg === -7 && map.get(-1) === 1) return { alg, jwk: { kty: "EC", crv: "P-256", x: b64u(map.get(-2)), y: b64u(map.get(-3)) } };
  if (kty === 3 && alg === -257) return { alg, jwk: { kty: "RSA", n: b64u(map.get(-1)), e: b64u(map.get(-2)) } };
  if (kty === 1 && alg === -8 && map.get(-1) === 6) return { alg, jwk: { kty: "OKP", crv: "Ed25519", x: b64u(map.get(-2)) } };
  throw bad("This device uses a kind of key Simrah can't read yet.");
}
export function authData(buf) {
  if (buf.length < 37) throw bad();
  const flags = buf[32], out = { rpHash: buf.subarray(0, 32), present: !!(flags & 1), verified: !!(flags & 4), count: buf.readUInt32BE(33) };
  if (flags & 64) { const len = buf.readUInt16BE(53); if (len > 1023 || 55 + len > buf.length) throw bad(); out.id = buf.subarray(55, 55 + len); out.key = cbor(buf, 55 + len)[0]; }
  return out;
}

/* ---------- one-time questions ---------- */
const site = (req) => { const o = requestOrigin(req) || config.origin; try { return new URL(o); } catch { throw bad(); } };
function challenge(kind, userId = "") {
  const c = randomBytes(32);
  db.run("DELETE FROM passkey_challenges WHERE expires_at<?", now());
  db.run("INSERT INTO passkey_challenges (hash, kind, user_id, expires_at) VALUES (?,?,?,?)", sha256(c).toString("hex"), kind, userId, new Date(Date.now() + 5 * 60_000).toISOString());
  return b64u(c);
}
/** Checks the browser's own statement: the right question, answered once, on our own address. */
function checkClient(req, raw, kind, userId = "") {
  let c; try { c = JSON.parse(raw.toString("utf8")); } catch { throw bad(); }
  const hash = sha256(un64(String(c.challenge || ""), 200)).toString("hex");
  const row = db.get("SELECT kind, user_id, expires_at FROM passkey_challenges WHERE hash=?", hash);
  db.run("DELETE FROM passkey_challenges WHERE hash=?", hash);
  if (!row || row.kind !== kind || row.user_id !== userId || row.expires_at < now()) throw bad("That took too long. Try again.");
  if (c.type !== (kind === "add" ? "webauthn.create" : "webauthn.get") || c.origin !== site(req).origin || c.crossOrigin === true) throw bad();
}

/* ---------- adding one ---------- */
export function addOptions(req, user) {
  const mine = db.all("SELECT id FROM passkeys WHERE user_id=?", user.id);
  if (mine.length >= MAX) throw new HttpError(400, `You have ${MAX} already. Remove one you no longer use first.`);
  return { challenge: challenge("add", user.id), rp: { id: site(req).hostname, name: config.appName }, user: { id: b64u(sha256("passkey:" + user.id)), name: user.email, displayName: user.name || user.email },
    exclude: mine.map((r) => r.id), algs: [-7, -257, -8] };
}
export function addPasskey(req, user, { clientDataJSON, attestationObject, transports, label } = {}) {
  checkClient(req, un64(clientDataJSON), "add", user.id);
  const att = cbor(un64(attestationObject, 60000))[0], raw = att instanceof Map ? att.get("authData") : null; if (!Buffer.isBuffer(raw)) throw bad();
  const a = authData(raw);
  if (!a.rpHash.equals(sha256(site(req).hostname)) || !a.present || !a.verified || !a.id || !(a.key instanceof Map)) throw bad("Your phone didn't confirm it was you. Try again.");
  const { alg, jwk } = coseKey(a.key); createPublicKey({ key: jwk, format: "jwk" }); // refuses a broken key here, not at the next sign-in
  const id = b64u(a.id);
  if (db.get("SELECT 1 FROM passkeys WHERE id=?", id)) throw new HttpError(409, "This device is already set up.");
  const name = String(label || "").trim().slice(0, 60) || "This device";
  db.run("INSERT INTO passkeys (id, user_id, label, alg, jwk, count, transports, created_at) VALUES (?,?,?,?,?,?,?,?)", id, user.id, name, alg, JSON.stringify(jwk), a.count,
    JSON.stringify((Array.isArray(transports) ? transports : []).filter((t) => /^[a-z-]{2,12}$/.test(t)).slice(0, 6)), now());
  return { id, label: name };
}
export const listPasskeys = (userId) => db.all("SELECT id, label, created_at AS added, last_at AS last FROM passkeys WHERE user_id=? ORDER BY created_at", userId);
export const removePasskey = (userId, id) => Number(db.run("DELETE FROM passkeys WHERE user_id=? AND id=?", userId, String(id || "")).changes || 0);

/* ---------- signing in with one ---------- */
export const signinOptions = (req) => ({ challenge: challenge("in"), rpId: site(req).hostname });
/** Returns the account the passkey belongs to, or refuses. */
export function checkPasskey(req, { id, clientDataJSON, authenticatorData, signature } = {}) {
  const client = un64(clientDataJSON), auth = un64(authenticatorData);
  checkClient(req, client, "in");
  const key = db.get("SELECT p.*, u.suspended FROM passkeys p JOIN users u ON u.id=p.user_id WHERE p.id=?", String(id || "").slice(0, 1400));
  if (!key) throw bad("This fingerprint or face sign-in is no longer on your account. Sign in with your password, then add it again.");
  const a = authData(auth);
  if (!a.rpHash.equals(sha256(site(req).hostname)) || !a.present || !a.verified) throw bad();
  const pub = createPublicKey({ key: JSON.parse(key.jwk), format: "jwk" });
  let ok = false; try { ok = verify(key.alg === -8 ? null : "sha256", Buffer.concat([auth, sha256(client)]), pub, un64(signature)); } catch { ok = false; }
  if (!ok) throw bad();
  if (a.count && a.count <= key.count) throw bad("This device's key looks copied, so it was refused. Sign in with your password and add it again.");
  if (key.suspended) throw new HttpError(403, "This account is paused. Please contact support.");
  db.run("UPDATE passkeys SET count=?, last_at=? WHERE id=?", a.count, now(), key.id);
  return key.user_id;
}
