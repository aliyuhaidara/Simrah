import { createSign } from "node:crypto";
import { appSettings } from "../nativeApps.js";

/*
 * v3.6 Android push through Firebase Cloud Messaging (HTTP v1), for the standalone Android app. The Firebase project's
 * service-account JSON is saved by the administrator (Administration → Phone apps → Android app notifications).
 * The phone registers its FCM token as "fcm:<token>" in push_subs; messages are data-only so the app draws the
 * notification itself (the same channel and tap target for every kind of reminder).
 */
const b64u = (b) => Buffer.from(b).toString("base64url");
let cached = null; // { token, until, key }

export function parseServiceAccount(raw) {
  let j;
  try { j = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { throw new Error("That isn't the service-account file. Open the .json file you downloaded from Firebase and paste everything."); }
  if (!j || j.type !== "service_account" || !j.private_key || !j.client_email || !j.project_id) throw new Error("That file is missing the private key or the client email. In Firebase: Project settings → Service accounts → Generate new private key.");
  return { type: "service_account", project_id: String(j.project_id), client_email: String(j.client_email), private_key: String(j.private_key), token_uri: String(j.token_uri || "https://oauth2.googleapis.com/token") };
}

export const fcmReady = (s = appSettings()) => { try { parseServiceAccount(s.fcmServiceAccount); return true; } catch { return false; } };
export const forgetFcmToken = () => { cached = null; };

async function accessToken(sa) {
  if (cached && cached.key === sa.private_key && cached.until > Date.now() + 60000) return cached.token;
  const iat = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: sa.token_uri, iat, exp: iat + 3000 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key).toString("base64url");
  const r = await fetch(sa.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${sig}` }), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Google refused the Firebase key (${j.error_description || j.error || r.status}).`);
  cached = { token: j.access_token, until: Date.now() + (Number(j.expires_in) || 3000) * 1000, key: sa.private_key };
  return cached.token;
}

/** What the Android app needs to draw Simrah's portrait and the buttons (the prayer tick), as one JSON string. */
export function phoneExtra(d = {}) {
  const x = { kind: d.kind, done: d.done, decline: d.decline, actions: d.actions, doneTitle: d.doneMsg?.title, doneBody: d.doneMsg?.body };
  return JSON.stringify(Object.fromEntries(Object.entries(x).filter(([, v]) => v && (!Array.isArray(v) || v.length))));
}

/** One message to one phone. Returns "sent" or "gone" (the app was removed: delete the row). */
export async function sendFcm(token, data, { ttl = 3600, urgency = "normal" } = {}) {
  const s = appSettings();
  if (!fcmReady(s)) throw new Error("Android notifications aren't set up yet (Administration → Phone apps).");
  const sa = parseServiceAccount(s.fcmServiceAccount);
  const at = await accessToken(sa);
  const strings = Object.fromEntries(Object.entries({ title: data.title, body: data.body, url: data.url, tag: data.tag, sound: data.sound, extra: phoneExtra(data) }).filter(([, v]) => v != null && v !== "").map(([k, v]) => [k, String(v).slice(0, k === "extra" ? 1500 : 1000)]));
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, data: strings, android: { priority: urgency === "high" ? "HIGH" : "NORMAL", ttl: `${Math.max(60, ttl)}s` } } }),
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 404 || r.status === 410) return "gone";
  const t = await r.text();
  if (r.status === 400 && /UNREGISTERED|INVALID_ARGUMENT.*token/i.test(t)) return "gone";
  if (!r.ok) throw new Error(`Firebase said ${r.status}: ${t.slice(0, 160)}`);
  return "sent";
}
