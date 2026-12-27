import { db, json, now } from "../db.js";
import { HttpError, readJson } from "../http.js";
import * as auth from "../auth.js";
import { readNotify } from "../reminders.js";
import { sendPush } from "../notify/webpush.js";
import { appSettings, iosPushReady, publicAppSettings, saveAppSettings } from "../nativeApps.js";
import { removeAccount } from "./control.js";

/*
 * v1.41 The Android and iPhone apps (see nativeApps.js):
 *   POST   /api/push/native        { platform: "ios"|"android", token } the iPhone app's Apple push token, or the Android app's own id, for reminders and alarms
 *   GET    /api/admin/apps         settings, fingerprints, how many phones have each app's notifications on
 *   PUT    /api/admin/apps         { androidSha256, iosTeam, apnsKeyId, apnsKey, sellInIos, … }
 *   POST   /api/admin/apps/test    a test notification to the administrator's own iPhones
 *   POST   /api/me/delete          { password } a learner deletes their own account (both stores require it in-app)
 */
export function registerApps(router, { requireUser, requireAdmin, adminLog, deletePack }) {
  router.post("/api/push/native", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    const token = String(b.token || "").toLowerCase();
    if (!["ios", "android"].includes(b.platform) || !/^[0-9a-f]{64,200}$/.test(token)) throw new HttpError(400, "That notification registration isn't valid.");
    // v3.6 the standalone Android app rings its alarms itself (no push is sent); the row only marks that this phone has reminders on.
    const endpoint = b.platform === "android" ? `android:${token}` : `apns:${token}`;
    if (db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", user.id).n >= 10) db.run("DELETE FROM push_subs WHERE endpoint=(SELECT endpoint FROM push_subs WHERE user_id=? ORDER BY created_at LIMIT 1)", user.id);
    // A phone passed to someone else: the token now belongs to whoever signed in last.
    db.run("INSERT OR REPLACE INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?,?,?,?,?)", endpoint, user.id, "", "", now());
    const row = db.get("SELECT * FROM users WHERE id=?", user.id);
    db.run("UPDATE users SET notify=? WHERE id=?", json({ ...readNotify(row), push: true }), user.id);
    return { ok: true, ready: iosPushReady() };
  });

  router.get("/api/admin/apps", (ctx) => {
    requireAdmin(ctx);
    const count = (where) => db.get(`SELECT COUNT(DISTINCT user_id) AS n FROM push_subs WHERE ${where}`).n;
    return {
      settings: publicAppSettings(),
      phones: { ios: count("endpoint LIKE 'apns:%'"), web: count("endpoint NOT LIKE 'apns:%'") },
      origin: ctx.url.origin,
    };
  });

  router.put("/api/admin/apps", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let s;
    try { s = saveAppSettings(b); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "phone-apps", "", Object.keys(b).filter((k) => k !== "apnsKey").join(", ") + (b.apnsKey ? ", push key" : ""));
    return { settings: s };
  });

  router.post("/api/admin/apps/test", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (!iosPushReady()) throw new HttpError(400, "Add the Team ID, the push Key ID and the .p8 key first.");
    const subs = db.all("SELECT * FROM push_subs WHERE user_id=? AND endpoint LIKE 'apns:%'", admin.id);
    if (!subs.length) throw new HttpError(400, "Open the iPhone app, sign in as yourself and turn on notifications (My Deen or Timetable), then try again.");
    let sent = 0, gone = 0, error = "";
    for (const s of subs) {
      try {
        const r = await sendPush(s, { title: "Simrah on iPhone", body: "Notifications work. Prayer alarms and study reminders will arrive here.", url: "/admin/apps", tag: "apps-test" }, { urgency: "high" });
        if (r === "gone") { gone++; db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint); } else sent++;
      } catch (e) { error = e.message; }
    }
    if (!sent) throw new HttpError(502, error ? `${error}. If the app came from Xcode on your Mac rather than TestFlight or the App Store, turn on "Apple test server (sandbox)".` : "That iPhone no longer has the app. Open it again and turn notifications on.");
    return { sent, gone, sandbox: appSettings().apnsSandbox };
  });

  router.post("/api/me/delete", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    if (!(await auth.checkPassword(user.id, b.password))) throw new HttpError(400, "That password isn't right.");
    const u = db.get("SELECT * FROM users WHERE id=?", user.id);
    if (u.role === "admin" && !db.get("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND id<>? AND COALESCE(suspended,0)=0", u.id).n)
      throw new HttpError(409, "You're the only administrator. Make someone else an administrator first.");
    auth.logout(ctx.req, ctx.res);
    await removeAccount(u, { deletePack });
    adminLog({ id: u.id, email: u.email }, "self-delete", u.id, u.email);
    return { ok: true };
  });
}
