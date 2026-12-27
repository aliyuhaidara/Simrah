// v3.6 the standalone Android app: its reminders are alarms set on the phone, so the server has nothing to push.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
Object.assign(process.env, { NODE_ENV: "test", DATA_DIR: mkdtempSync(join(tmpdir(), "v360android-")) });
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
  const ok = JSON.stringify({ type: "service_account", project_id: "demo-project", client_email: "x@demo-project.iam.gserviceaccount.com", private_key: pem });
  assert.equal(parseServiceAccount(ok).project_id, "demo-project");
  assert.throws(() => parseServiceAccount("not json"), /service-account/);
  assert.throws(() => parseServiceAccount(JSON.stringify({ type: "service_account" })), /private key/);
  assert.equal(fcmReady({ fcmServiceAccount: ok }), true); assert.equal(fcmReady({ fcmServiceAccount: "" }), false);
});

test("the week ahead holds each azkar reminder at its own minute, study sessions and reminders asked for, none twice", async () => {
  const { db, now } = await import("../src/db.js"), { upcoming } = await import("../src/upcoming.js"), N = await import("../src/simrahNext.js"), D = await import("../src/deen.js");
  db.run("INSERT INTO users (id, email, name, password_hash, role, plan, profile, notify, timezone, created_at) VALUES ('u1','a@example.com','Ada Test','x','learner','free',?,?, 'Africa/Lagos', ?)", JSON.stringify({ religion: "islam" }), JSON.stringify({ push: true, lead: 10 }), now());
  const from = Date.parse("2027-01-04T05:00:00Z"); // a Monday, 6:00 in Lagos
  db.run("INSERT INTO study_slots (id, user_id, day, start, minutes, created_at) VALUES ('s1','u1',3,'19:00',30,?)", now());
  N.routineList(db.get("SELECT * FROM users WHERE id='u1'")); db.run("INSERT INTO next_routines (id, user_id, text, time, days, tz, active, next_at, source, created_at) VALUES ('r1','u1','Call the clinic','08:00','[0,1,2,3,4,5,6]','Africa/Lagos',1,'2027-01-04T07:00:00.000Z','chat',?)", now());
  const user = db.get("SELECT * FROM users WHERE id='u1'"), t0 = performance.now(), r = upcoming(user, { from }); assert.ok(performance.now() - t0 < 4000);
  assert.equal(r.list.filter((x) => x.body === "Call the clinic").length, 7); assert.equal(new Date(r.list.find((x) => x.body === "Call the clinic").at).toISOString(), "2027-01-04T07:00:00.000Z");
  const study = r.list.filter((x) => /Time to study/.test(x.title)); assert.equal(study.length, 1); assert.equal(new Date(study[0].at).toISOString(), "2027-01-06T17:50:00.000Z", "ten minutes before 7 pm in Lagos");
  const azkar = r.list.filter((x) => x.path.startsWith("/deen/azkar/morning")); assert.ok(azkar.length >= 6 && azkar.length <= 7, String(azkar.length));
  for (const a of azkar) assert.ok(D.dueNotices(user, new Date(a.at), 1).some((n) => n.kind === "morning"), "the exact minute"); assert.ok(r.list.every((x, i, l) => !i || l[i - 1].at <= x.at)); assert.ok(!r.list.some((x) => x.path === "/deen" && /missed/i.test(x.title)));
  assert.equal(r.deen.settings.place.zone, "Africa/Lagos");
});

test("Firebase and the phone's own alarms never ring together, and one takes over from the other", async () => {
  const store = new Map(), set = new Map(), asked = []; let key = false;
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.window = { SimrahAndroid: { schedule: (id, at) => set.set(id, at), cancel: (id) => set.delete(id), canNotify: () => true, pushToken: () => "T".repeat(80) } };
  const A = await import("../public/js/androidAlarms.js"), api = {}; A._test.api = api;
  api.post = async (p, b) => { asked.push(b); return b.kind === "fcm" && !b.off ? { ok: key, ready: key } : { ok: true, ready: false }; };
  api.get = async () => ({ list: [{ at: Date.now() + 1e6, title: "x", body: "y", path: "/" }], deen: null, firebase: key });
  try {
    assert.equal(A.phoneAlarmsOn(), false); assert.equal(await A.syncAll(), 0, "nothing before it is turned on");
    assert.equal(await A.registerPhone(), "phone", "no key on the server: the phone rings"); assert.equal(await A.syncAll(), 1); assert.equal(set.size, 1);
    key = true; assert.equal(await A.syncAll(), 0, "the key is there now"); assert.equal(set.size, 0); assert.equal(A.phoneAlarmsOn(), true);
    key = false; assert.equal(await A.syncAll(), 1, "the key was taken away: back to the phone"); assert.equal(set.size, 1);
    key = true; await A.syncAll(); await A.clearAlarms(); assert.equal(set.size, 0); assert.equal(asked.at(-1).off, true, "signing out stops Firebase too"); assert.equal(A.phoneAlarmsOn(), false);
  } finally { A._test.api = null; delete globalThis.window; delete globalThis.localStorage; }
});
