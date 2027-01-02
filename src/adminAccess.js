// v2.65 Who can do what in Administration.
//  - Super admin: everything, including Developer (code, server settings, keys, updates, the database) and deciding
//    what the other administrators may open. With nobody chosen yet, the first administrator account is the super admin.
//  - Full admin: every area except the super-admin ones.
//  - Area admin: only the areas ticked for them (for example People and Content), and Reports about those people.
// Enforced once for every /api/admin/… and /api/v2/admin/… request (src/app.v1.99.14.js), so no admin route can be
// missed; the Administration screens use the same list to show only what each administrator can open.
import { db } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { HttpError } from "./http.js";

/** The areas, each with the admin API sections and the screens (under /admin) that belong to it. */
export const AREAS = [
  { id: "monitor", label: "Monitor & reports", about: "Live numbers, command centre, who uses what, AI usage, activity log, usage and cost reports",
    api: ["live", "ops", "control", "who", "log", "ai-live", "overview", "reports", "rollout", "builds", "assistant-gaps"],
    pages: ["/admin/live", "/admin/control", "/admin/who", "/admin/activity", "/admin/ai-live", "/admin/reports", "/admin/builds"] },
  { id: "people", label: "People & support", about: "Accounts, plans for a person, allowances, support, messages, community, Reset & Rise, uploads",
    api: ["users", "unlock", "trials", "invites", "recovery", "learner-paths", "quota", "support", "broadcast", "occasions", "parent-report", "beta", "community", "uploads", "sources", "storyboards", "chats", "migrations", "winback", "emails", "greetings"],
    pages: ["/admin/learners", "/admin/users", "/admin/requests", "/admin/support", "/admin/community", "/admin/occasions", "/admin/allowances", "/admin/learner-paths", "/admin/uploads", "/admin/recovery", "/admin/chats", "/admin/winback", "/admin/emails"] },
  { id: "content", label: "Content & learning", about: "Library, school and university courses, past papers, training programmes, certificates, games, modules",
    api: ["school", "catalogue", "books", "library", "build-ahead", "uni", "law", "hadith-books", "certificates", "training-programs", "lesson-videos", "lesson-upgrade-check", "packs", "media", "videos", "games", "modules", "ai-video"],
    pages: ["/admin/library", "/admin/school", "/admin/catalogue", "/admin/books", "/admin/build-ahead", "/admin/university", "/admin/law", "/admin/training-programs", "/admin/certificates", "/admin/games", "/admin/modules", "/admin/videos"] },
  { id: "deen", label: "My Deen", about: "Recordings, Hijri date, Zakat prices, hadith notes, Usrah",
    api: ["deen", "usrah"], pages: ["/admin/deen"] },
  { id: "pro", label: "Professional Center", about: "Professional courses, past questions, requests and how ready learners are",
    api: ["pro"], pages: ["/admin/pro"] },
  { id: "faith", label: "My Faith", about: "Daily devotions and how My Faith is used",
    api: ["faith"], pages: ["/admin/faith"] },
  { id: "simrah", label: "Simrah & chat", about: "Her voice and rules, chat, knowledge, Simrah Next, Work, AI live voice",
    api: ["simrah", "chat", "next", "work", "companion", "portrait", "pocket", "chef", "agent", "mind", "architecture", "workflows"],
    pages: ["/admin/simrah", "/admin/chat", "/admin/next", "/admin/work", "/admin/coding", "/admin/companion", "/admin/agent", "/admin/mind", "/admin/architecture"] },
  { id: "research", label: "Research", about: "The Academic research environment, its model, limits and projects",
    api: ["research"], pages: ["/admin/research", "/admin/plans/research"] },
  { id: "business", label: "Business", about: "Business accounts, subscriptions and the Business AI provider",
    api: ["business"], pages: ["/admin/business", "/admin/plans/business"] },
  { id: "app", label: "App settings & money", about: "Plans and prices, AI spending and provider payments, features, sign-up, Study plan page, customise, phone apps, sign-in options",
    api: ["settings", "plans", "customize", "home", "apps", "seo", "link-card", "signin", "features", "ai-cache", "ai-savings", "budget", "ai-usage", "ai", "paystack", "wallet", "passes"],
    pages: ["/admin/settings", "/admin/plans", "/admin/home", "/admin/customize", "/admin/link-card", "/admin/apps", "/admin/signin", "/admin/features", "/admin/wallet", "/admin/passes"] },
  { id: "developer", label: "Developer & keys", super: true, about: "Code and files, server settings, keys and services, updates, database, integrations and API keys",
    api: ["dev", "code", "env", "services", "data", "storage", "safe", "webhooks", "api-keys", "oauth", "integrations", "connect", "access"],
    pages: ["/admin/dev", "/admin/storage", "/admin/code", "/admin/env", "/admin/services", "/admin/integrations", "/admin/access"] },
];
const BY_API = new Map(AREAS.flatMap((a) => a.api.map((p) => [p, a.id])));
const AREA = new Map(AREAS.map((a) => [a.id, a]));
/** What every administrator may open whatever their areas: the Administration home and their own access. */
const ALWAYS = new Set(["me-access", "alerts"]); // v3.4 every administrator is sent the alerts, so each can open them

/** The area an admin API path belongs to ("/api/admin/users/…" → "people"). Unknown sections need a full admin. */
export function areaOfApi(path) {
  const m = /^\/api\/(?:v2\/)?admin\/([a-z0-9-]+)/.exec(String(path));
  if (!m) return null;
  if (/^\/api\/v2\/admin\//.test(path)) return "business";
  if (ALWAYS.has(m[1])) return "always";
  return BY_API.get(m[1]) || "unlisted";
}
/** The area a screen belongs to ("/admin/library/law" → "content"). */
export function areaOfPage(path) {
  const p = String(path).split("?")[0].replace(/\/+$/, "");
  if (p === "/admin" || p.startsWith("/admin/alerts")) return "always";
  let best = null;
  for (const a of AREAS) for (const x of a.pages) if ((p === x || p.startsWith(x + "/")) && (!best || x.length > best.len)) best = { id: a.id, len: x.length };
  return best?.id || "unlisted";
}

const read = () => { const s = getSetting("adminAccess", null); return { supers: Array.isArray(s?.supers) ? s.supers : [], people: s?.people && typeof s.people === "object" ? s.people : {} }; };
const envSupers = () => String(process.env.SUPER_ADMIN_EMAILS || "").split(/[,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
const admins = () => db.all("SELECT id, name, email, created_at FROM users WHERE role='admin' AND COALESCE(suspended,0)=0 ORDER BY created_at, id");

/**
 * The super admins' ids. Until a super admin first saves Admin access, every administrator is a super admin, so
 * installing this changes nothing for anyone; after that, the chosen ones plus SUPER_ADMIN_EMAILS.
 */
export function superAdminIds() {
  const list = admins();
  const saved = getSetting("adminAccess", null);
  const mail = envSupers();
  const ids = new Set();
  for (const a of list) if (mail.includes(String(a.email).toLowerCase())) ids.add(a.id);
  if (!saved) { if (!ids.size) for (const a of list) ids.add(a.id); return ids; }
  for (const id of read().supers) if (list.some((a) => a.id === id)) ids.add(id);
  if (!ids.size && list[0]) ids.add(list[0].id); // never none: the first administrator account
  return ids;
}
/** Whether a super admin has saved Admin access yet (before that, everyone is a super admin). */
export const accessConfigured = () => !!getSetting("adminAccess", null);

/** One administrator's access: { level: "super" | "full" | "areas", areas: [...] }, or null for anyone else. */
export function accessOf(user) {
  if (!user || user.role !== "admin") return null;
  if (superAdminIds().has(user.id)) return { level: "super", areas: AREAS.map((a) => a.id) };
  const p = read().people[user.id];
  if (p?.level === "areas") return { level: "areas", areas: (p.areas || []).filter((a) => AREA.has(a) && !AREA.get(a).super) };
  return { level: "full", areas: AREAS.filter((a) => !a.super).map((a) => a.id) };
}
export function canOpen(user, area) {
  const a = accessOf(user);
  if (!a) return false;
  if (a.level === "super" || area === "always") return true;
  if (area === "unlisted") return a.level === "full";
  return a.areas.includes(area);
}

/** Called for every admin API request. Throws 403 with a clear reason when this administrator can't use it. */
export function assertAdminPath(user, path) {
  if (!user || user.role !== "admin" || user.acting_admin) return; // the route's own check answers non-admins
  const area = areaOfApi(path);
  if (!area || canOpen(user, area)) return;
  const label = AREA.get(area)?.label;
  throw new HttpError(403, AREA.get(area)?.super
    ? `${label} is for the super admin only. Ask them if you need something changed there.`
    : `Your administrator access doesn't include ${label ? `"${label}"` : "this area"}. A super admin can add it in Administration → Admin access.`);
}

/** For the Administration screens of one administrator. */
export function myAccess(user) {
  const a = accessOf(user);
  if (!a) return null;
  return { ...a, pages: Object.fromEntries(AREAS.map((x) => [x.id, x.pages])), names: Object.fromEntries(AREAS.map((x) => [x.id, x.label])) };
}

/** The super admin's view: every administrator, their level and areas. */
export function accessList() {
  const supers = superAdminIds();
  const people = read().people;
  return {
    areas: AREAS.map(({ id, label, about, super: s }) => ({ id, label, about, superOnly: !!s })),
    fromEnv: envSupers().length > 0,
    configured: accessConfigured(),
    admins: admins().map((a) => ({ id: a.id, name: a.name, email: a.email, since: a.created_at, ...(supers.has(a.id) ? { level: "super", areas: [] } : people[a.id]?.level === "areas" ? { level: "areas", areas: people[a.id].areas || [] } : { level: "full", areas: [] }) })),
  };
}

/** Saves one administrator's access. A super admin can't remove the last super admin (themselves included). */
export function setAccess(actor, userId, { level, areas = [] }) {
  if (!["super", "full", "areas"].includes(level)) throw new HttpError(400, "Choose super admin, full admin or chosen areas.");
  const target = db.get("SELECT id, role FROM users WHERE id=?", userId);
  if (!target || target.role !== "admin") throw new HttpError(404, "That person isn't an administrator. Make them one in Users first.");
  const s = read();
  const supers = superAdminIds();
  if (level !== "super" && supers.has(userId) && supers.size <= 1) throw new HttpError(400, "There must always be one super admin. Make someone else super admin first.");
  if (level !== "super" && supers.has(userId) && envSupers().includes(String(db.get("SELECT email FROM users WHERE id=?", userId)?.email || "").toLowerCase()))
    throw new HttpError(400, "This person is super admin through the SUPER_ADMIN_EMAILS server setting. Change it there.");
  const nextSupers = new Set([...supers]);
  if (level === "super") nextSupers.add(userId); else nextSupers.delete(userId);
  const people = { ...s.people };
  if (level === "areas") {
    const clean = [...new Set(areas)].filter((a) => AREA.has(a) && !AREA.get(a).super);
    if (!clean.length) throw new HttpError(400, "Tick at least one area, or make them a full admin.");
    people[userId] = { level: "areas", areas: clean, by: actor.id, at: new Date().toISOString() };
  } else delete people[userId];
  putSetting("adminAccess", { supers: [...nextSupers], people });
  return accessList();
}

