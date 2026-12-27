import { createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign, createCipheriv } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { sendApns } from "../nativeApps.js";
import { sendFcm } from "./fcm.js";
import { polishPush } from "./pushStyle.js"; // v2.65 every notification, made over

/*
 * Web Push with no dependencies: VAPID (RFC 8292) + aes128gcm payload encryption (RFC 8291).
 * Works with Chrome/Edge/Firefox on Android and desktop, and Safari on iPhone when the app is added to the Home Screen.
 */

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const unb64u = (s) => Buffer.from(String(s), "base64url");

let keys = null;
/** VAPID keys are created once and kept in the data folder (so subscriptions survive restarts). */
export function vapidKeys() {
  if (keys) return keys;
  const file = resolve(config.dataDir, "vapid.json");
  if (existsSync(file)) {
    keys = JSON.parse(readFileSync(file, "utf8"));
  } else {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const jwk = publicKey.export({ format: "jwk" });
    keys = {
      publicKey: b64u(Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)])),
      privatePem: privateKey.export({ format: "pem", type: "pkcs8" }),
    };
    mkdirSync(config.dataDir, { recursive: true });
    writeFileSync(file, JSON.stringify(keys), { mode: 0o600 });
  }
  return keys;
}

function vapidHeader(endpoint) {
  const { publicKey, privatePem } = vapidKeys();
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: config.support.email ? `mailto:${config.support.email}` : config.origin || "mailto:admin@example.com" }));
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key: createPrivateKey(privatePem), dsaEncoding: "ieee-p1363" });
  return `vapid t=${header}.${claims}.${b64u(signature)}, k=${publicKey}`;
}

/** Encrypts a payload for one subscription (RFC 8291, single record). Exported for tests. */
export function encryptPayload(payload, { p256dh, auth }, { salt = randomBytes(16), ecdh } = {}) {
  const uaPublic = unb64u(p256dh);
  const authSecret = unb64u(auth);
  if (!ecdh) {
    ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
  }
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const ikm = Buffer.from(hkdfSync("sha256", shared, authSecret, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]), 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/**
 * Sends one notification. Returns "sent", "gone" (subscription expired — delete it) or throws.
 * data: { title, body, url, tag }
 */
export async function sendPush(sub, data, { ttl = 3600, urgency = "normal" } = {}) {
  data = polishPush(data);
  // v1.41 the iPhone app registers an Apple push token (kept as "apns:<token>"), since Apple's web view has no web push.
  if (String(sub.endpoint).startsWith("apns:")) return sendApns(sub.endpoint.slice(5), data, { ttl, urgency });
  // v3.6 the standalone Android app: Firebase Cloud Messaging ("fcm:<token>").
  if (String(sub.endpoint).startsWith("fcm:")) return sendFcm(sub.endpoint.slice(4), data, { ttl, urgency });
  // v3.6 the standalone Android app sets its own alarms on the phone; there is nothing to send.
  if (String(sub.endpoint).startsWith("android:")) return "sent";
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidHeader(sub.endpoint),
      TTL: String(ttl),
      Urgency: urgency, // v1.30 prayer alarms go "high" so a sleeping phone shows them on time
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
    },
    body: encryptPayload(JSON.stringify(data), sub),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404 || res.status === 410) return "gone";
  if (!res.ok) throw new Error(`Push service said ${res.status}: ${(await res.text()).slice(0, 160)}`);
  return "sent";
}
