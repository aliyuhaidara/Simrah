import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db, memberId, now, parse } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { learnerType } from "./engine/profile.js";

/*
 * v1.34 API keys (Administration → Integrations): read-only access to the app's numbers and lists from other tools
 * (a Google Sheet, Excel, Power BI, Looker Studio, a website, a script), with no sign-in. A key is shown once when it
 * is made; only a fingerprint of it is kept. Each key has scopes: stats, learners, who, modules.
 *
 *   GET /api/v1                         which key this is and what it may read
 *   GET /api/v1/stats                   learners, new this week, active today, courses, paid plans, AI calls today
 *   GET /api/v1/learners?since=&limit=  learners (newest first)
 *   GET /api/v1/who  ·  /api/v1/who/:list   every "Who uses what" list, and the learners on one
 *   GET /api/v1/modules/:slug/entries  what learners sent from a module you built
 * Send the key as "Authorization: Bearer slk_…" or, where a tool can only open a link (Google Sheets' IMPORTDATA),
 * as ?key=slk_…; add ?format=csv for a spreadsheet.
 */
export const SCOPES = { stats: "Numbers", learners: "Learners (names, emails, phones)", who: "Who uses what", modules: "What learners send from your modules" };
const MAX_KEYS = 20;
const PER_MINUTE = 120;
const fp = (key) => createHash("sha256").update(key).digest("hex");

export const getKeys = () => (getSetting("apiKeys", []) || []).filter((k) => k && /^ak_[a-f0-9]{8}$/.test(k.id));
export const publicKeys = () => getKeys().map(({ hash: _h, ...k }) => k);

export function createKey({ name, scopes } = {}) {
  const list = getKeys();
  if (list.length >= MAX_KEYS) throw new Error(`${MAX_KEYS} keys at most. Remove one you no longer use.`);
  const sc = (Array.isArray(scopes) ? scopes : []).filter((s) => Object.hasOwn(SCOPES, s));
  if (!sc.length) throw new Error("Choose what the key may read.");
  const key = "slk_" + randomBytes(20).toString("hex");
  const k = { id: "ak_" + randomBytes(4).toString("hex"), name: String(name || "").trim().slice(0, 60) || "API key", prefix: key.slice(0, 10), hash: fp(key), scopes: sc, created: now(), lastUsed: null, uses: 0 };
  putSetting("apiKeys", [...list, k]);
  return { key, ...publicKeys().find((x) => x.id === k.id) };
}
export function removeKey(id) {
  const list = getKeys();
  const next = list.filter((k) => k.id !== id);
  if (next.length === list.length) return false;
  putSetting("apiKeys", next);
  return true;
}

const hits = new Map();
const lastSaved = new Map();
/** The key a request carries, checked: throws with a status for the caller to answer with. */
export function keyFrom(req, url, scope) {
  const auth = String(req.headers.authorization || "");
  const key = (/^Bearer\s+(slk_[a-f0-9]{40})$/.exec(auth)?.[1]) || (/^slk_[a-f0-9]{40}$/.test(url.searchParams.get("key") || "") ? url.searchParams.get("key") : "");
  if (!key) throw Object.assign(new Error("Send an API key: Authorization: Bearer slk_… (make one in Administration → Integrations)."), { status: 401 });
  const want = Buffer.from(fp(key), "hex");
  const k = getKeys().find((x) => { const have = Buffer.from(x.hash, "hex"); return have.length === want.length && timingSafeEqual(have, want); });
  if (!k) throw Object.assign(new Error("That API key isn't valid (it may have been removed)."), { status: 401 });
  if (scope && !k.scopes.includes(scope)) throw Object.assign(new Error(`This key can't read "${scope}". Make a key with that scope.`), { status: 403 });
  const minute = Math.floor(Date.now() / 60_000);
  const h = hits.get(k.id);
  if (h?.minute === minute && h.n >= PER_MINUTE) throw Object.assign(new Error(`Too many requests: ${PER_MINUTE} a minute per key.`), { status: 429 });
  hits.set(k.id, h?.minute === minute ? { minute, n: h.n + 1 } : { minute, n: 1 });
  // How often it is used, saved at most once a minute so a busy sheet doesn't write on every call.
  if (Date.now() - (lastSaved.get(k.id) || 0) > 60_000) {
    lastSaved.set(k.id, Date.now());
    putSetting("apiKeys", getKeys().map((x) => (x.id === k.id ? { ...x, lastUsed: now(), uses: (x.uses || 0) + (h?.n || 1) } : x)));
  }
  return k;
}

const TYPE = { secondary: "Secondary", university: "University", tertiary: "Polytechnic / college", professional: "Professional", both: "Working and studying" };
export function apiStats() {
  const day = new Date().toISOString().slice(0, 10);
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const one = (sql, ...p) => { try { return db.get(sql, ...p)?.n || 0; } catch { return 0; } };
  return {
    at: now(),
    learners: one("SELECT COUNT(*) AS n FROM users WHERE role='learner'"),
    newThisWeek: one("SELECT COUNT(*) AS n FROM users WHERE role='learner' AND created_at>=?", week),
    activeToday: one("SELECT COUNT(*) AS n FROM users WHERE last_seen>=?", day),
    activeThisWeek: one("SELECT COUNT(*) AS n FROM users WHERE last_seen>=?", week),
    courses: one("SELECT COUNT(*) AS n FROM packs"),
    paidPlans: one("SELECT COUNT(*) AS n FROM users WHERE plan<>'free' AND plan_until>=?", now()),
    paymentsThisMonth: one("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status='success' AND paid_at>=?", day.slice(0, 7) + "-01"),
    aiCallsToday: one("SELECT COUNT(*) AS n FROM ai_usage WHERE created_at>=?", day),
    quickSolvesToday: one("SELECT COUNT(*) AS n FROM solves WHERE created_at>=?", day),
  };
}
export function apiLearners({ since = "", limit = 500 } = {}) {
  const lim = Math.max(1, Math.min(5000, Number(limit) || 500));
  const rows = db.all(`SELECT id, name, email, plan, created_at, last_seen, profile, wa_phone, member_no FROM users WHERE role='learner' ${since ? "AND created_at>=?" : ""} ORDER BY created_at DESC LIMIT ?`, ...(since ? [since] : []), lim);
  return rows.map((u) => { const p = parse(u.profile, {}) || {}; return { id: u.id, userId: memberId(u.member_no), name: u.name, email: u.email, phone: p.phone || u.wa_phone || "", type: TYPE[learnerType(p)] || "", state: p.state || "", plan: u.plan, joined: u.created_at, lastSeen: u.last_seen || "" }; });
}
