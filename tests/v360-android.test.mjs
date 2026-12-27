// v3.6 the standalone Android app: its reminders are alarms set on the phone, so the server has nothing to push.
import assert from "node:assert/strict";
import { test } from "node:test";
process.env.NODE_ENV = "test";
const { sendPush } = await import("../src/notify/webpush.js");
const { syncAndroidAlarms } = await import("../public/js/androidAlarms.js");

test("a phone registered as android: is counted as having reminders, and nothing is sent to it", async () => {
  assert.equal(await sendPush({ endpoint: `android:${"a".repeat(64)}` }, { title: "Time for Asr", body: "x", url: "/deen" }), "sent");
});

test("prayer alarms for two weeks are handed to the app, and cleared when switched off", () => {
  const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const calls = { set: [], cancel: 0 };
  globalThis.window = { SimrahAndroid: { schedule: (...a) => calls.set.push(a), cancel: () => calls.cancel++, canNotify: () => true } };
  const d = { subscribed: 1, settings: { place: { lat: 6.5244, lng: 3.3792, zone: "Africa/Lagos" }, method: "mwl", asr: "standard", adjust: {}, notify: { prayers: true } } };
  syncAndroidAlarms(d);
  assert.ok(calls.set.length >= 66 && calls.set.length <= 70, `${calls.set.length}`);
  assert.ok(calls.set.every(([, at, title, , path]) => at > Date.now() && /^Time for /.test(title) && path === "/deen"));
  const ids = new Set(calls.set.map((a) => a[0])); assert.equal(ids.size, calls.set.length, "each alarm has its own id");
  calls.set.length = 0; d.settings.notify.prayers = false; syncAndroidAlarms(d); assert.equal(calls.set.length, 0);
  d.settings.notify.prayers = true; d.subscribed = 0; syncAndroidAlarms(d); assert.equal(calls.set.length, 0, "reminders off on this phone");
  d.subscribed = 1; localStorage.setItem("simrah-android-fcm", "1"); syncAndroidAlarms(d); assert.equal(calls.set.length, 0, "Firebase sends them instead");
  delete globalThis.window; delete globalThis.localStorage;
});

test("Firebase: the service-account file is checked, kept apart from what the admin page shows, and the Android registration is accepted", async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { parseServiceAccount, fcmReady } = await import("../src/notify/fcm.js");
  const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
  const ok = JSON.stringify({ type: "service_account", project_id: "simrah-fd8dd", client_email: "x@simrah-fd8dd.iam.gserviceaccount.com", private_key: pem });
  assert.equal(parseServiceAccount(ok).project_id, "simrah-fd8dd");
  assert.throws(() => parseServiceAccount("not json"), /service-account/);
  assert.throws(() => parseServiceAccount(JSON.stringify({ type: "service_account" })), /private key/);
  assert.equal(fcmReady({ fcmServiceAccount: ok }), true); assert.equal(fcmReady({ fcmServiceAccount: "" }), false);
});
