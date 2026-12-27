import { connect } from "node:http2";
import { createPrivateKey, sign } from "node:crypto";
import { getSetting, putSetting } from "./settings.js";
import { fcmReady, forgetFcmToken, parseServiceAccount } from "./notify/fcm.js";

/*
 * v1.41 The phone apps (Administration → Phone apps).
 *
 * Android is a Trusted Web Activity: Chrome shows this site full screen inside an app from Google Play. Android trusts
 * it once /.well-known/assetlinks.json lists the app's package and the SHA-256 fingerprints of its signing keys (the
 * upload key, and Google Play's own app signing key, which Play Console shows after the first upload). Web push,
 * offline and the microphone work as they do in Chrome.
 *
 * iPhone is a Capacitor app that opens this site in Apple's web view. Apple's web view has no web push, so the app
 * registers with Apple's push service (APNs) and the server sends to it straight: a token-based .p8 key from the Apple
 * developer account, its Key ID and the Team ID. Universal links (/.well-known/apple-app-site-association) open
 * shared links in the app.
 *
 * Both stores take a cut of digital subscriptions sold inside an app and don't allow other ways to pay, so by default
 * the apps don't show plan buying: learners upgrade on the website and their plan works in the app.
 */

export const DEFAULT_UPLOAD_SHA256 = "75:DD:94:EC:5A:0C:92:F4:4E:59:96:AA:08:69:18:51:84:20:C5:CD:EA:8E:5D:0D:12:17:3B:54:BF:B0:CA:01";
const DEFAULTS = {
  androidPackage: "ng.com.haidar.simrah",
  androidSha256: [DEFAULT_UPLOAD_SHA256],
  androidLink: "",
  iosBundle: "ng.com.haidar.simrah",
  iosTeam: "",
  iosLink: "",
  apnsKeyId: "",
  apnsKey: "",
  apnsSandbox: false,
  fcmServiceAccount: "",
  sellInAndroid: false,
  sellInIos: false,
};

const ID = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const appSettings = () => ({ ...DEFAULTS, ...getSetting("nativeApps", {}) });

/** What the admin page shows: everything but the .p8 key itself. */
export function publicAppSettings() {
  const s = appSettings();
  const { apnsKey, fcmServiceAccount, ...rest } = s;
  let fcmProject = "";
  try { fcmProject = parseServiceAccount(fcmServiceAccount).project_id; } catch { /* none saved */ }
  return { ...rest, apnsKeySet: !!apnsKey, iosPushReady: iosPushReady(s), fcmSet: !!fcmProject, fcmProject, androidPushReady: fcmReady(s) };
}

/** A fingerprint as Play Console and keytool print it, in any case, with or without colons. */
export function cleanSha256(v) {
  const hex = String(v || "").replace(/^SHA-?256:?/i, "").replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (hex.length !== 64) return null;
  return hex.match(/../g).join(":");
}

export function saveAppSettings(input = {}) {
  const cur = appSettings();
  const next = { ...cur };
  if (input.androidPackage !== undefined) {
    const p = text(input.androidPackage, 150);
    if (!ID.test(p)) throw new Error("The Android package name looks like ng.com.haidar.simrah.");
    next.androidPackage = p;
  }
  if (input.androidSha256 !== undefined) {
    // Pasted as Play Console or keytool show them: one or more, with or without colons, any words around them.
    const raw = Array.isArray(input.androidSha256) ? input.androidSha256.join("\n") : String(input.androidSha256 || "");
    const found = raw.match(/(?:[0-9a-f]{2}:){31}[0-9a-f]{2}|\b[0-9a-f]{64}\b/gi) || [];
    if (raw.trim() && !found.length) throw new Error("That isn't a SHA-256 fingerprint. Copy it from Play Console → Test and release → App integrity → App signing.");
    next.androidSha256 = [...new Set(found.map(cleanSha256))].slice(0, 6);
  }
  if (input.iosBundle !== undefined) {
    const b = text(input.iosBundle, 150);
    if (!ID.test(b)) throw new Error("The iPhone bundle ID looks like ng.com.haidar.simrah.");
    next.iosBundle = b;
  }
  if (input.iosTeam !== undefined) {
    const t = text(input.iosTeam, 20).toUpperCase();
    if (t && !/^[A-Z0-9]{10}$/.test(t)) throw new Error("The Apple Team ID is 10 letters and numbers (Apple developer account → Membership).");
    next.iosTeam = t;
  }
  if (input.apnsKeyId !== undefined) {
    const k = text(input.apnsKeyId, 20).toUpperCase();
    if (k && !/^[A-Z0-9]{10}$/.test(k)) throw new Error("The push Key ID is 10 letters and numbers (shown beside the key in Certificates, Identifiers & Profiles → Keys).");
    next.apnsKeyId = k;
  }
  if (typeof input.apnsKey === "string" && input.apnsKey.trim()) {
    const pem = input.apnsKey.trim();
    try { createPrivateKey(pem); } catch { throw new Error("That isn't the .p8 key. Open the AuthKey_….p8 file in Notepad and paste everything, including the BEGIN and END lines."); }
    next.apnsKey = pem;
  }
  if (input.removeApnsKey) next.apnsKey = "";
  if (typeof input.fcmServiceAccount === "string" && input.fcmServiceAccount.trim()) next.fcmServiceAccount = JSON.stringify(parseServiceAccount(input.fcmServiceAccount));
  if (input.removeFcm) next.fcmServiceAccount = "";
  for (const k of ["androidLink", "iosLink"]) if (input[k] !== undefined) {
    const u = text(input[k], 300);
    if (u && !/^https:\/\//.test(u)) throw new Error("Store links start with https://");
    next[k] = u;
  }
  for (const k of ["apnsSandbox", "sellInAndroid", "sellInIos"]) if (input[k] !== undefined) next[k] = !!input[k];
  putSetting("nativeApps", next);
  apnsToken = null;
  forgetFcmToken();
  return publicAppSettings();
}

/** /.well-known/assetlinks.json: lets the Android app open this site full screen, with no address bar. */
export function assetLinks() {
  const s = appSettings();
  if (!s.androidSha256.length) return [];
  return [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: s.androidPackage, sha256_cert_fingerprints: s.androidSha256 } }];
}

/** /.well-known/apple-app-site-association: shared links open in the iPhone app; also needed for the app-bound domain. */
export function appleAssociation() {
  const s = appSettings();
  const appID = s.iosTeam ? `${s.iosTeam}.${s.iosBundle}` : "";
  return {
    applinks: { details: appID ? [{ appIDs: [appID], components: [{ "/": "/api/*", exclude: true }, { "/": "/cal/*", exclude: true }, { "/": "/paystack/*", exclude: true }, { "/": "/*" }] }] : [] },
    webcredentials: { apps: appID ? [appID] : [] },
  };
}

/** Which app a request comes from: the page tells the server with X-Simrah-Shell (see public/js/native.js). */
export function shellOf(req) {
  const h = String(req?.headers?.["x-simrah-shell"] || "");
  if (h === "ios" || /SimrahApp-iOS/.test(req?.headers?.["user-agent"] || "")) return "ios";
  if (h === "android") return "android";
  return "";
}

/** Whether plans can be bought where this learner is. */
export function canSellIn(shell) {
  const s = appSettings();
  if (shell === "ios") return s.sellInIos;
  if (shell === "android") return s.sellInAndroid;
  return true;
}

/** Settings the page needs (no secrets). */
export function appsForPage() {
  const s = appSettings();
  return { sellInAndroid: s.sellInAndroid, sellInIos: s.sellInIos, links: { android: s.androidLink, ios: s.iosLink } };
}

/* ---------- Apple push (APNs) ---------- */

export const iosPushReady = (s = appSettings()) => !!(s.apnsKey && s.apnsKeyId && s.iosTeam && s.iosBundle);

let apnsToken = null;
/** Apple's push service takes a short signed token, valid up to an hour; a fresh one every 50 minutes. */
function providerToken(s) {
  if (apnsToken && apnsToken.at > Date.now() - 50 * 60_000 && apnsToken.kid === s.apnsKeyId) return apnsToken.jwt;
  const b64u = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
  const head = b64u({ alg: "ES256", kid: s.apnsKeyId });
  const claims = b64u({ iss: s.iosTeam, iat: Math.floor(Date.now() / 1000) });
  const sig = sign("sha256", Buffer.from(`${head}.${claims}`), { key: createPrivateKey(s.apnsKey), dsaEncoding: "ieee-p1363" });
  apnsToken = { jwt: `${head}.${claims}.${sig.toString("base64url")}`, at: Date.now(), kid: s.apnsKeyId };
  return apnsToken.jwt;
}

/** The tones the app carries for alarms (the spoken calls play when the app is open; a closed app uses a tone). */
const TONES = ["breeze", "clear", "dawn", "pulse", "rise"];
export function apnsSound(id) {
  if (TONES.includes(id)) return `simrah-${id}.caf`;
  if (!id || id === "phone") return "default";
  return "simrah-clear.caf";
}

/** The notification Apple is asked to show. Exported for tests. */
export function apnsPayload(data) {
  return {
    aps: { alert: { title: String(data.title || "").slice(0, 120), body: String(data.body || "").slice(0, 400) }, sound: apnsSound(data.sound), "thread-id": data.tag || undefined, "interruption-level": data.urgent ? "time-sensitive" : undefined },
    url: data.url || "/",
    tag: data.tag || "",
  };
}

/** Test hook: tests swap the network call. */
export const apnsTransport = { send: apnsRequest };

function apnsRequest({ host, path, headers, body }) {
  return new Promise((ok, fail) => {
    const client = connect(`https://${host}`);
    client.on("error", fail);
    const req = client.request({ ":method": "POST", ":path": path, ...headers });
    req.setTimeout(15000, () => { req.close(); fail(new Error("Apple's push service didn't answer.")); });
    let status = 0, out = "";
    req.on("response", (h) => (status = h[":status"]));
    req.on("data", (c) => (out += c));
    req.on("end", () => { client.close(); ok({ status, body: out }); });
    req.on("error", (e) => { client.close(); fail(e); });
    req.end(body);
  });
}

/** Sends one notification to an iPhone. Returns "sent", "gone" (the app was removed: forget the token) or throws. */
export async function sendApns(token, data, { ttl = 3600, urgency = "normal" } = {}) {
  const s = appSettings();
  if (!iosPushReady(s)) throw new Error("iPhone notifications aren't set up yet (Administration → Phone apps).");
  const urgent = urgency === "high";
  const r = await apnsTransport.send({
    host: s.apnsSandbox ? "api.sandbox.push.apple.com" : "api.push.apple.com",
    path: `/3/device/${token}`,
    headers: {
      authorization: `bearer ${providerToken(s)}`,
      "apns-topic": s.iosBundle,
      "apns-push-type": "alert",
      "apns-priority": urgent ? "10" : "5",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + ttl),
      ...(data.tag ? { "apns-collapse-id": String(data.tag).slice(0, 64) } : {}),
    },
    body: JSON.stringify(apnsPayload({ ...data, urgent })),
  });
  if (r.status === 200) return "sent";
  let reason = "";
  try { reason = JSON.parse(r.body || "{}").reason || ""; } catch { /* not JSON */ }
  // Only a removed app is forgotten. BadDeviceToken usually means the sandbox switch is wrong, which would otherwise
  // wipe every iPhone at once.
  if (r.status === 410 || reason === "Unregistered") return "gone";
  throw new Error(`Apple's push service said ${r.status}${reason ? ` (${reason})` : ""}`);
}
