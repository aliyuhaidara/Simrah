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
  const calls = { set: [], cancel: 0 };
  globalThis.window = { SimrahAndroid: { schedule: (...a) => calls.set.push(a), cancel: () => calls.cancel++, canNotify: () => true } };
  const d = { subscribed: 1, settings: { place: { lat: 6.5244, lng: 3.3792, zone: "Africa/Lagos" }, method: "mwl", asr: "standard", adjust: {}, notify: { prayers: true } } };
  syncAndroidAlarms(d);
  assert.ok(calls.set.length >= 66 && calls.set.length <= 70, `${calls.set.length}`);
  assert.ok(calls.set.every(([, at, title, , path]) => at > Date.now() && /^Time for /.test(title) && path === "/deen"));
  const ids = new Set(calls.set.map((a) => a[0])); assert.equal(ids.size, calls.set.length, "each alarm has its own id");
  calls.set.length = 0; d.settings.notify.prayers = false; syncAndroidAlarms(d); assert.equal(calls.set.length, 0);
  d.settings.notify.prayers = true; d.subscribed = 0; syncAndroidAlarms(d); assert.equal(calls.set.length, 0, "reminders off on this phone");
  delete globalThis.window;
});
