import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * v1.42 the encryption shared by Keys & services (v1.41) and Server settings: AES-256-GCM with a key made once in the
 * data folder (DATA_DIR/secrets.key). No other imports, so server.js can read the app's settings before the app loads.
 */
const keys = new Map();
function key(dataDir) {
  if (keys.has(dataDir)) return keys.get(dataDir);
  const file = resolve(dataDir, "secrets.key");
  let k;
  if (existsSync(file)) k = Buffer.from(readFileSync(file, "utf8").trim(), "base64");
  else {
    k = randomBytes(32);
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(file, k.toString("base64"), { mode: 0o600 });
  }
  keys.set(dataDir, k);
  return k;
}
/** v2.95 the same key, for boxes made per person (src/chatVault.js). */
export const masterKey = (dataDir) => key(dataDir);
export function seal(dataDir, text) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(dataDir), iv);
  const body = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64")}`;
}
export function unseal(dataDir, sealed) {
  const raw = Buffer.from(String(sealed).slice(3), "base64");
  const d = createDecipheriv("aes-256-gcm", key(dataDir), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
