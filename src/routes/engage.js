import { db, json, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { listNotifications, markRead, unreadCount } from "../inbox.js";
import { nudgePrefs } from "../nudges.js";

/* The learner's inbox (the bell) and their study-nudge settings. (Achievements were taken out in 1.5.) */
export function registerEngage(router, { requireUser }) {
  router.get("/api/notifications", (ctx) => {
    const user = requireUser(ctx);
    return { items: listNotifications(user.id), unread: unreadCount(user.id) };
  });
  router.get("/api/notifications/count", (ctx) => ({ unread: ctx.user ? unreadCount(ctx.user.id) : 0 }));
  router.post("/api/notifications/read", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req).catch(() => ({}));
    return { unread: markRead(user.id, Array.isArray(b.ids) ? b.ids : null) };
  });

  router.get("/api/badges", (ctx) => {
    requireUser(ctx);
    return { on: false, list: [], earned: 0, total: 0, fresh: [] }; // achievements were taken out in 1.5
  });

  router.get("/api/me/nudges", (ctx) => nudgePrefs(db.get("SELECT notify FROM users WHERE id=?", requireUser(ctx).id)));
  router.put("/api/me/nudges", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    const n = parse(db.get("SELECT notify FROM users WHERE id=?", user.id)?.notify, {}) || {};
    if (b.on !== undefined) n.nudges = !!b.on;
    if (b.time !== undefined) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.time))) throw new HttpError(400, "Choose a time like 19:00.");
      n.nudgeTime = b.time;
    }
    db.run("UPDATE users SET notify=? WHERE id=?", json(n), user.id);
    return nudgePrefs({ notify: json(n) });
  });
}
