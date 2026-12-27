// v2.87 Changing what you use Simrah for. A person's type (school or university learner, professional, Research,
// Business) decides which environment they get, so moving between Learning, Research and Business is never done by
// the learner alone: they send a request, an administrator approves or declines it, and only then does their profile
// change. (First-time setup, and changes inside Learning, such as school to university, stay open.) Administrators
// can still change anyone's type directly.
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { cleanProfile, readProfile } from "./engine/profile.js";
import { notifyAdmin, whoFacts } from "./notify/alerts.js";
import { notifyUser } from "./inbox.js";

const TYPES = ["secondary", "university", "tertiary", "professional", "self-employed", "researcher"];
const NAME = { researcher: "Research", "self-employed": "Business", secondary: "Secondary school", university: "University", tertiary: "Polytechnic / college", professional: "Professional" };
export const envOfType = (r) => (r === "researcher" ? "research" : r === "self-employed" ? "business" : "learning");
const canon = (r) => (r === "student" ? "university" : r === "both" ? "professional" : String(r || ""));
const clip = (s, n) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);
let made = false;
function tables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS role_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, from_type TEXT, to_type TEXT NOT NULL, reason TEXT, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT);
    CREATE INDEX IF NOT EXISTS role_requests_user ON role_requests(user_id, created_at);`);
}

/** The type a profile change would move this person to when it crosses Learning / Research / Business, else null. */
export function crossing(user, incomingRole) {
  if (!user || user.role === "admin" || user.acting_admin || incomingRole === undefined) return null;
  const from = canon(readProfile(user).role), to = canon(incomingRole);
  if (!from || !to || from === to || from === "organization-admin") return null; // first-time setup is open
  return envOfType(from) !== envOfType(to) ? { from, to } : null;
}
export function assertMayChange(user, incomingRole) {
  const c = crossing(user, incomingRole);
  if (!c) return;
  throw new HttpError(403, `Moving from ${NAME[c.from] || "your current type"} to ${NAME[c.to] || "another type"} needs an administrator's approval. Send a request and you'll be told when it is decided.`);
}

const pub = (r) => ({ id: r.id, from: r.from_type, to: r.to_type, toName: NAME[r.to_type] || r.to_type, reason: r.reason || "", status: r.status, note: r.note || "", at: r.created_at, decidedAt: r.decided_at });

export function registerProfileMigration(router, { requireUser, requireAdmin, adminLog }) {
  router.get("/api/me/migration", (ctx) => {
    const user = requireUser(ctx); tables();
    const rows = db.all("SELECT * FROM role_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 5", user.id);
    return { pending: rows.find((r) => r.status === "pending") ? pub(rows.find((r) => r.status === "pending")) : null, last: rows.find((r) => r.status !== "pending") ? pub(rows.find((r) => r.status !== "pending")) : null, current: canon(readProfile(user).role) };
  });

  router.post("/api/me/migration", async (ctx) => {
    const user = requireUser(ctx); tables();
    if (user.role === "admin") throw new HttpError(400, "Administrators change a profile type directly.");
    const b = await readJson(ctx.req, 4000);
    const to = canon(b.to);
    if (!TYPES.includes(to)) throw new HttpError(400, "Choose what you want to move to.");
    const from = canon(readProfile(user).role);
    if (from === to) throw new HttpError(400, "That is already your profile type.");
    if (db.get("SELECT id FROM role_requests WHERE user_id=? AND status='pending'", user.id)) throw new HttpError(409, "You already have a request waiting for an administrator.");
    const id = "rr_" + randomUUID();
    db.run("INSERT INTO role_requests (id, user_id, from_type, to_type, reason, created_at) VALUES (?,?,?,?,?,?)", id, user.id, from || null, to, clip(b.reason, 500), new Date().toISOString());
    notifyAdmin("profile", { title: `${user.name || "A user"} asks to move to ${NAME[to]}`, lines: [`From ${NAME[from] || "not set"} to ${NAME[to]}.`, ...(b.reason ? [`Reason: ${clip(b.reason, 300)}`] : []), "Approve or decline it under Administration → Users."], facts: whoFacts(user), href: "/admin/learners", key: `rr:${id}`, every: 0 });
    return { ok: true, request: pub(db.get("SELECT * FROM role_requests WHERE id=?", id)) };
  });

  router.get("/api/admin/migrations", (ctx) => {
    requireAdmin(ctx); tables();
    const rows = db.all("SELECT r.*, u.name, u.email FROM role_requests r JOIN users u ON u.id=r.user_id ORDER BY (r.status='pending') DESC, r.created_at DESC LIMIT 60");
    return { requests: rows.map((r) => ({ ...pub(r), user: { id: r.user_id, name: r.name, email: r.email }, fromName: NAME[r.from_type] || "Not set" })), pending: rows.filter((r) => r.status === "pending").length };
  });

  router.post("/api/admin/migrations/:id", async (ctx) => {
    const admin = requireAdmin(ctx); tables();
    const b = await readJson(ctx.req, 2000);
    const r = db.get("SELECT * FROM role_requests WHERE id=?", ctx.params.id);
    if (!r) throw new HttpError(404, "That request wasn't found.");
    if (r.status !== "pending") throw new HttpError(409, `It was already ${r.status}.`);
    const approve = b.action === "approve";
    if (!approve && b.action !== "decline") throw new HttpError(400, "Choose approve or decline.");
    const note = clip(b.note, 300);
    db.run("UPDATE role_requests SET status=?, note=?, decided_at=?, decided_by=? WHERE id=?", approve ? "approved" : "declined", note, new Date().toISOString(), admin.id, r.id);
    if (approve) {
      const u = db.get("SELECT * FROM users WHERE id=?", r.user_id);
      if (u) {
        const merged = cleanProfile({ role: r.to_type }, readProfile(u));
        db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify(merged), u.id);
      }
    }
    try { adminLog?.(admin, approve ? "profile-migrate-approve" : "profile-migrate-decline", r.user_id, `${r.from_type || "-"} → ${r.to_type}`); } catch { /* log is best effort */ }
    notifyUser(r.user_id, approve
      ? { kind: "account", title: `You're now in ${NAME[r.to_type]}`, body: note || "An administrator approved your request. Finish any details Simrah asks for.", url: r.to_type === "researcher" ? "/research/setup" : "/welcome" }
      : { kind: "account", title: "Your request wasn't approved", body: note || `An administrator declined moving your profile to ${NAME[r.to_type]}. You can write to the Simrah team if you have questions.`, url: "/me" }).catch(() => {});
    return { ok: true };
  });
}
