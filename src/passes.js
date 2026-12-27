// v2.97 AI passes: the one way Simrah charges for AI, the same in every environment.
//
//   A pass is a bundle of AI tokens with an end date, bought (or given by an administrator) for ONE environment:
//   learn (students, professionals and everyone else), research, or business. Tokens never move between them.
//   · While a pass runs, that environment's limits are lifted and its paid tools open. Each finished AI answer takes
//     tokens. Failed answers take none. Lessons already built and every tool without AI take none.
//   · Buying again before the end date (or within the grace time after it) carries every unused token over to the new
//     end date. There is a most a person can hold; checkout stops there, so nobody ever pays for tokens they lose.
//   · Without a pass, or when its tokens are finished, the free daily allowance applies. Nothing is locked away.
//
// Profit is protected in the metering, not only in the price: an answer takes its token count, or more when the model
// used is so dear that the tokens sold would not cover it (see tokensFor). So changing the AI model can never turn a
// pass into a loss. Money and tokens are append-only in ai_pass_ledger; a payment reference is applied once.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { unlimited } from "./access.js";
import { audioCostNgn, usageCostNgn } from "./cost.js";
import { localDay } from "./study.js";

export const ENVS = {
  learn: { name: "Learn", icon: "library", for: "Students, professionals and everyone on the main app" },
  research: { name: "Research", icon: "flask", for: "Academic researchers" },
  business: { name: "Business", icon: "briefcase", for: "Business owners" },
};
export const ENV_IDS = Object.keys(ENVS);
const DAY = 86_400_000;
const M = 1_000_000;

/* ---------- settings (Administration → Plans & prices) ---------- */
const pack = (id, name, price, tokens, days, best = false) => ({ id, name, price, tokens, days, best, on: true });
const DEFAULTS = {
  packs: {
    learn: [pack("week", "Week", 1000, 500_000, 7), pack("month", "Month", 3000, 2 * M, 30, true), pack("term", "Term", 8000, 6 * M, 90)],
    research: [pack("week", "Week", 1500, 500_000, 7), pack("month", "Month", 4500, 2 * M, 30, true), pack("term", "Semester", 12_000, 6 * M, 90)],
    business: [pack("week", "Week", 2000, 500_000, 7), pack("month", "Month", 6000, 2 * M, 30, true), pack("term", "Quarter", 16_000, 6 * M, 90)],
  },
  graceHours: 48,      // buying this long after the end still carries the unused tokens over
  maxHold: 12 * M,     // the most a person can hold in one environment
  margin: 65,          // % of a token's price that must be left after the AI bill
  researchFree: 3,     // free research AI requests a day, without a pass
  businessFree: 3,     // free business AI requests a day, without a pass
  businessTrialDay: 15, // the same, during the free trial
  rate: { learn: 500, research: 333, business: 250 }, // v2.98 tokens for one AI credit (one naira)
  sellPlans: false,    // also sell the older monthly plans (people who already pay keep theirs either way)
  school: { on: true, dayMinutes: 90, weekMinutes: 420 }, // free secondary students: lesson time
};
const LIMITS = { graceHours: [0, 720], maxHold: [100_000, 500 * M], margin: [0, 95], researchFree: [0, 500], businessFree: [0, 500], businessTrialDay: [0, 1000] };
const int = (v, lo, hi) => { const t = String(v ?? "").replace(/[,\s₦]/g, ""), n = t === "" ? NaN : Number(t); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

export function passSettings() {
  const s = getSetting("aiPasses", {}) || {};
  const out = { ...DEFAULTS };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) out[k] = int(s[k], lo, hi) ?? DEFAULTS[k];
  out.sellPlans = s.sellPlans === true;
  out.rate = Object.fromEntries(ENV_IDS.map((e) => [e, int(s.rate?.[e], 10, 100_000) ?? DEFAULTS.rate[e]]));
  out.school = { on: s.school?.on !== false, dayMinutes: int(s.school?.dayMinutes, 5, 1440) ?? DEFAULTS.school.dayMinutes, weekMinutes: int(s.school?.weekMinutes, 5, 10_080) ?? DEFAULTS.school.weekMinutes };
  out.packs = Object.fromEntries(ENV_IDS.map((env) => [env, DEFAULTS.packs[env].map((d) => {
    const p = s.packs?.[env]?.[d.id] || {};
    return { ...d, name: typeof p.name === "string" && p.name.trim() ? p.name.trim().slice(0, 24) : d.name, price: int(p.price, 100, 10 * M) ?? d.price, tokens: int(p.tokens, 10_000, 200 * M) ?? d.tokens, days: int(p.days, 1, 366) ?? d.days, on: p.on !== false };
  })]));
  return out;
}
/**
 * v2.98 A pass's tokens worked out from "one AI credit is N tokens": the smallest pass gets exactly that for its price, and
 * the longer ones keep the extra they already give for buying more. Nobody's tokens change; this is for what is sold next.
 */
export function packsAt(packs, rate) {
  const base = packs.reduce((a, b) => (b.price < a.price ? b : a)), was = base.tokens / base.price;
  return packs.map((p) => ({ ...p, tokens: Math.min(200 * M, Math.max(10_000, Math.round((p.price * rate * Math.max(1, p.tokens / p.price / was)) / 1000) * 1000)) }));
}
export function savePassSettings(b = {}) {
  const s = { ...(getSetting("aiPasses", {}) || {}) };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (b[k] !== undefined) {
    const n = int(b[k], lo, hi);
    if (n === null) throw new HttpError(400, `That number must be from ${lo.toLocaleString()} to ${hi.toLocaleString()}.`);
    s[k] = n;
  }
  if (typeof b.sellPlans === "boolean") s.sellPlans = b.sellPlans;
  if (b.rate && typeof b.rate === "object") {
    s.rate = { ...(s.rate || {}) }; const before = passSettings();
    for (const env of ENV_IDS) if (b.rate[env] !== undefined) {
      const n = int(b.rate[env], 10, 100_000);
      if (n === null) throw new HttpError(400, `${ENVS[env].name}: tokens for one AI credit must be from 10 to 100,000.`);
      s.rate[env] = n;
      if (b.fill) { s.packs = { ...(s.packs || {}), [env]: { ...(s.packs?.[env] || {}) } }; for (const p of packsAt(before.packs[env], n)) { s.packs[env][p.id] = { ...(s.packs[env][p.id] || {}), tokens: p.tokens }; if (p.tokens > (s.maxHold ?? DEFAULTS.maxHold)) s.maxHold = p.tokens; } }
    }
  }
  if (b.school && typeof b.school === "object") {
    s.school = { ...(s.school || {}) };
    if (typeof b.school.on === "boolean") s.school.on = b.school.on;
    for (const [k, hi] of [["dayMinutes", 1440], ["weekMinutes", 10_080]]) if (b.school[k] !== undefined) {
      const n = int(b.school[k], 5, hi);
      if (n === null) throw new HttpError(400, `Lesson time must be from 5 to ${hi.toLocaleString()} minutes.`);
      s.school[k] = n;
    }
  }
  if (b.packs && typeof b.packs === "object") {
    s.packs = { ...(s.packs || {}) };
    for (const env of ENV_IDS) for (const d of DEFAULTS.packs[env]) {
      const p = b.packs[env]?.[d.id]; if (!p) continue;
      const cur = { ...(s.packs[env]?.[d.id] || {}) };
      for (const [k, lo, hi, word] of [["price", 100, 10 * M, "price"], ["tokens", 10_000, 200 * M, "tokens"], ["days", 1, 366, "days"]]) if (p[k] !== undefined) {
        const n = int(p[k], lo, hi);
        if (n === null) throw new HttpError(400, `${ENVS[env].name} ${d.name}: ${word} must be a whole number from ${lo.toLocaleString()} to ${hi.toLocaleString()}.`);
        cur[k] = n;
      }
      if (typeof p.name === "string") cur.name = p.name.trim().slice(0, 24);
      if (typeof p.on === "boolean") cur.on = p.on;
      s.packs[env] = { ...(s.packs[env] || {}), [d.id]: cur };
    }
  }
  putSetting("aiPasses", s);
  return passSettings();
}

/* ---------- tables ---------- */
let made = false;
export function passTables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS ai_passes (user_id TEXT NOT NULL, env TEXT NOT NULL, tokens INTEGER NOT NULL DEFAULT 0, size INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL, told TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, env));
    CREATE TABLE IF NOT EXISTS ai_pass_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, env TEXT NOT NULL, kind TEXT NOT NULL, tokens INTEGER NOT NULL, balance INTEGER NOT NULL, naira INTEGER NOT NULL DEFAULT 0, ref TEXT, title TEXT NOT NULL, by_id TEXT, expires_at TEXT, created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS ai_pass_ledger_ref ON ai_pass_ledger(ref) WHERE ref IS NOT NULL;
    CREATE INDEX IF NOT EXISTS ai_pass_ledger_user ON ai_pass_ledger(user_id, created_at);
    CREATE TABLE IF NOT EXISTS ai_pass_holds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, env TEXT NOT NULL, tokens INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_pass_holds_user ON ai_pass_holds(user_id, env);
    CREATE TABLE IF NOT EXISTS ai_pass_days (user_id TEXT NOT NULL, env TEXT NOT NULL, day TEXT NOT NULL, purpose TEXT NOT NULL, tokens INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, cost_ngn REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, env, day, purpose));
    CREATE TABLE IF NOT EXISTS ai_pass_used (ref TEXT PRIMARY KEY, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS lesson_time (user_id TEXT NOT NULL, day TEXT NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, last_at TEXT, topic_id TEXT, PRIMARY KEY (user_id, day));`);
}

/* ---------- whose pass, and where it stands ---------- */
const profileOf = (user) => { const p = user?.profile ?? (user?.id ? db.get("SELECT profile FROM users WHERE id=?", user.id)?.profile : null); return (typeof p === "string" ? parse(p, {}) : p) || {}; };
/** The environment an account lives in. It comes from the account, never from the request, so tokens can't be moved. */
export const envOf = (user) => { const role = profileOf(user).role; return role === "researcher" ? "research" : role === "self-employed" ? "business" : "learn"; };
const HOLD_LIFE = 20 * 60_000; // a hold left by a request that never finished stops counting

/** null when there has never been a pass here, or it ended and the grace time is over. */
export function passOf(userId, env) {
  if (!userId) return null;
  passTables();
  const r = db.get("SELECT * FROM ai_passes WHERE user_id=? AND env=?", userId, env);
  if (!r) return null;
  const running = r.expires_at > now();
  const held = db.get("SELECT COALESCE(SUM(tokens),0) n FROM ai_pass_holds WHERE user_id=? AND env=? AND created_at>?", userId, env, new Date(Date.now() - HOLD_LIFE).toISOString()).n;
  return { env, tokens: r.tokens, free: Math.max(0, r.tokens - held), size: r.size, until: r.expires_at, running, usable: running && r.tokens > 0, saved: !running && r.tokens > 0 && Date.parse(r.expires_at) + passSettings().graceHours * 3_600_000 > Date.now() };
}
/** The pass that pays for this person's AI right now, or null (free allowance). */
export function livePass(user) {
  if (!user?.id || user.role === "admin") return null;
  const p = passOf(user.id, envOf(user));
  return p?.usable ? p : null;
}
/** The pass period is running, even if its tokens are finished: the environment's paid tools stay open. */
export const passRunning = (userId, env) => { const p = passOf(userId, env); return p?.running ? p : null; };

const ledger = (userId, env, kind, tokens, { naira = 0, ref = null, title, by = null, until = null }) => {
  const bal = db.get("SELECT tokens FROM ai_passes WHERE user_id=? AND env=?", userId, env)?.tokens || 0;
  db.run("INSERT INTO ai_pass_ledger (id,user_id,env,kind,tokens,balance,naira,ref,title,by_id,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", "ap_" + randomUUID(), userId, env, kind, tokens, bal, Math.round(naira), ref, String(title).slice(0, 160), by, until, now());
};

/** Adds tokens and time. `ref` makes it happen once. Returns { until, tokens, carried } or null for a repeat. */
export function addPass(userId, env, { tokens, days, naira = 0, ref = null, kind = "buy", title = "", by = null }) {
  if (!ENVS[env]) throw new HttpError(400, "Choose Learn, Research or Business.");
  passTables();
  return db.tx(() => {
    if (ref && db.get("SELECT 1 FROM ai_pass_ledger WHERE ref=?", ref)) return null;
    const cur = passOf(userId, env);
    const keep = cur && (cur.running || cur.saved) ? cur.tokens : 0;
    if (cur && !keep && cur.tokens > 0) { db.run("UPDATE ai_passes SET tokens=0 WHERE user_id=? AND env=?", userId, env); ledger(userId, env, "expire", -cur.tokens, { title: "Unused tokens ended with the pass" }); }
    const until = new Date(Math.max(cur?.running ? Date.parse(cur.until) : 0, Date.now() + days * DAY)).toISOString();
    db.run("INSERT INTO ai_passes (user_id,env,tokens,size,expires_at,told,updated_at) VALUES (?,?,?,?,?,NULL,?) ON CONFLICT(user_id,env) DO UPDATE SET tokens=excluded.tokens, size=excluded.size, expires_at=excluded.expires_at, told=NULL, updated_at=excluded.updated_at",
      userId, env, keep + tokens, keep + tokens, until, now());
    ledger(userId, env, kind, tokens, { naira, ref, title: title || `${ENVS[env].name} pass`, by, until });
    return { until, tokens: keep + tokens, carried: keep };
  });
}
/** Takes tokens back (a refund, or a correction by an administrator). Never below zero. */
export function takeTokens(userId, env, tokens, { ref = null, kind = "refund", title, by = null, end = false } = {}) {
  passTables();
  return db.tx(() => {
    if (ref && db.get("SELECT 1 FROM ai_pass_ledger WHERE ref=?", ref)) return null;
    const have = db.get("SELECT tokens FROM ai_passes WHERE user_id=? AND env=?", userId, env);
    if (!have) return null;
    const n = Math.min(have.tokens, Math.max(0, tokens));
    db.run(`UPDATE ai_passes SET tokens=tokens-?${end ? ", expires_at='" + now() + "'" : ""}, updated_at=? WHERE user_id=? AND env=?`, n, now(), userId, env);
    ledger(userId, env, kind, -n, { ref, title, by });
    return { tokens: have.tokens - n };
  });
}

/* ---------- metering ---------- */
/** The least a token is sold for here, in naira: the profit floor is worked out from it, so it holds on every pass. */
export function tokenPrice(env, s = passSettings()) { const on = s.packs[env].filter((p) => p.on); return Math.min(...(on.length ? on : s.packs[env]).map((p) => p.price / p.tokens)); }
const forNaira = (env, ngn) => { const s = passSettings(), left = (1 - s.margin / 100) * tokenPrice(env, s); return ngn > 0 && left > 0 ? Math.ceil(ngn / left) : 0; };
/** What one finished AI call takes: its tokens (text the AI has already read counts a tenth), or more if it cost more. */
export function tokensFor(env, u) {
  const cached = Math.min(Number(u.input) || 0, Number(u.cachedInput) || 0);
  const plain = Math.ceil((Number(u.input) || 0) - cached + cached / 10 + (Number(u.output) || 0));
  return Math.max(1, plain, forNaira(env, usageCostNgn(u) || 0));
}
const note = (userId, env, purpose, tokens, cost) => db.run("INSERT INTO ai_pass_days (user_id,env,day,purpose,tokens,calls,cost_ngn) VALUES (?,?,?,?,?,1,?) ON CONFLICT(user_id,env,day,purpose) DO UPDATE SET tokens=tokens+excluded.tokens, calls=calls+1, cost_ngn=cost_ngn+excluded.cost_ngn", userId, env, localDay(), String(purpose || "other").slice(0, 40), tokens, cost || 0);
const spend = (userId, env, tokens) => db.run("UPDATE ai_passes SET tokens=MAX(0,tokens-?), updated_at=? WHERE user_id=? AND env=?", tokens, now(), userId, env);

/** Before an AI call. Returns a hold id when a pass pays, or null when the free allowance (or a plan) covers it. */
export function holdTokens(userId, estimate) {
  if (!userId) return null;
  const user = db.get("SELECT id, role, profile, access FROM users WHERE id=?", userId);
  if (!user || unlimited(user)) return null;
  const pass = livePass(user);
  if (!pass) return null;
  // Nearly finished passes still answer (the last answer may run a little over), but not many at the same moment.
  if (!pass.free && db.get("SELECT COUNT(*) n FROM ai_pass_holds WHERE user_id=? AND env=? AND created_at>?", userId, pass.env, new Date(Date.now() - HOLD_LIFE).toISOString()).n >= 6) throw new HttpError(429, "Simrah is still working on your last requests, and your tokens are nearly finished. Try again in a moment.", { pass: pass.env });
  const id = "tp_" + randomUUID();
  db.run("DELETE FROM ai_pass_holds WHERE created_at<?", new Date(Date.now() - HOLD_LIFE).toISOString());
  db.run("INSERT INTO ai_pass_holds (id,user_id,env,tokens,created_at) VALUES (?,?,?,?,?)", id, userId, pass.env, Math.min(pass.free, Math.max(1, Math.ceil(estimate))), now());
  return id;
}
export const isTokenHold = (id) => typeof id === "string" && id.startsWith("tp_");
/** After it: takes what was really used and lets the rest go. A failed call takes nothing; one the person stopped takes what was written. */
export function settleTokens(id, usage) {
  const hold = db.tx(() => {
    const x = db.get("SELECT * FROM ai_pass_holds WHERE id=?", id);
    if (!x) return null;
    db.run("DELETE FROM ai_pass_holds WHERE id=?", id);
    if (!usage.ok && !usage.partial) return null;
    const n = usage.tokens ?? tokensFor(x.env, usage);
    spend(x.user_id, x.env, n); note(x.user_id, x.env, usage.purpose, n, usage.costNgn ?? usageCostNgn(usage));
    return x;
  });
  if (hold) warn(hold.user_id, hold.env);
}
export const audioTokens = (env, minutes) => forNaira(env, audioCostNgn(minutes));
/** AI billed outside the main engine (Business images, videos, a separate text provider): charged once per call id. */
export function chargeOnce(userId, env, ref, { ngn = 0, input = 0, output = 0, purpose = "business" }) {
  passTables();
  const p = passRunning(userId, env);
  if (!p) return 0;
  const n = Math.max(1, input + output, forNaira(env, ngn));
  const did = db.tx(() => {
    if (!db.run("INSERT OR IGNORE INTO ai_pass_used (ref,created_at) VALUES (?,?)", ref, now()).changes) return 0;
    spend(userId, env, n); note(userId, env, purpose, n, ngn);
    return n;
  });
  if (did) warn(userId, env);
  return did;
}

/** A picture or a video has a known price, so it is checked before the work starts. */
function canAfford(p, need) { if (p.free < need) throw new HttpError(402, `That needs about ${big(need)} tokens and you have ${big(p.free)}. Get more tokens to make it.`, { upgrade: true, pass: p.env }); }
export function holdImage(userId, row) {
  const user = userId && db.get("SELECT id, role, profile, access FROM users WHERE id=?", userId);
  if (!user || unlimited(user)) return null;
  const p = livePass(user); if (!p) return null;
  const need = tokensFor(p.env, row); canAfford(p, need);
  return holdTokens(userId, need);
}
/** A video is paid for when it is finished; one that fails takes nothing. */
export const videoOnPass = (id) => { passTables(); db.run("INSERT OR IGNORE INTO ai_pass_used (ref,created_at) VALUES (?,?)", "video:" + id, now()); };
export const videoDone = (userId, id, ngn) => { passTables(); if (db.get("SELECT 1 FROM ai_pass_used WHERE ref=?", "video:" + id)) chargeOnce(userId, "business", "video-done:" + id, { ngn, purpose: "video" }); };

/* ---------- business AI, which has its own engine ---------- */
/** Throws when a business has no AI left today. Returns "pass" when tokens pay, "free" when the allowance does. */
export function businessAi(user, { plan = "", trial = false, media = false, ngn = 0 } = {}) {
  if (!user || user.role === "admin" || unlimited(user)) return "none";
  const p = passOf(user.id, "business");
  if (p?.usable) { canAfford(p, forNaira("business", ngn)); return "pass"; }
  const s = passSettings(), cap = { starter: 10, growth: 30, scale: 100 }[plan] ?? (trial ? s.businessTrialDay : s.businessFree);
  const buy = { upgrade: true, pass: "business" };
  if (media && !plan && !trial) throw new HttpError(402, "Pictures and videos made by Simrah need a Business pass.", buy);
  const used = db.get("SELECT calls FROM ai_pass_days WHERE user_id=? AND env='business' AND day=? AND purpose='free'", user.id, localDay())?.calls || 0;
  const cost = media ? 5 : 1; // a picture uses five of the day's requests
  if (used + cost > cap) throw new HttpError(402, cap ? `You've used today's ${cap} Simrah requests${trial ? " in your free trial" : ""}. More open tomorrow, or carry on now with a Business pass.` : "Simrah's business help needs a Business pass.", buy);
  return "free";
}
export const noteBusinessFree = (userId, n = 1) => { passTables(); db.run("INSERT INTO ai_pass_days (user_id,env,day,purpose,calls) VALUES (?,'business',?,'free',?) ON CONFLICT(user_id,env,day,purpose) DO UPDATE SET calls=calls+excluded.calls", userId, localDay(), n); };

/* ---------- free lessons for secondary students, by time ---------- */
const NEXT = 120; // the most seconds one gap between two signs of life can add
/** Whether this person's lessons are timed: a secondary student with no pass, plan, trial or sponsor. */
export const timed = (user, plan) => !!user && !unlimited(user) && profileOf(user).role === "secondary" && plan?.id === "free" && !plan.pass && !plan.trial && passSettings().school.on;
export function lessonTime(userId) {
  passTables();
  const s = passSettings().school, today = localDay(), d = new Date(today + "T12:00:00Z"), monday = new Date(d - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
  const day = db.get("SELECT seconds, topic_id FROM lesson_time WHERE user_id=? AND day=?", userId, today) || { seconds: 0, topic_id: null };
  const week = db.get("SELECT COALESCE(SUM(seconds),0) n FROM lesson_time WHERE user_id=? AND day>=?", userId, monday).n;
  const left = Math.max(0, Math.min(s.dayMinutes * 60 - day.seconds, s.weekMinutes * 60 - week));
  return { dayMinutes: s.dayMinutes, weekMinutes: s.weekMinutes, usedToday: Math.floor(day.seconds / 60), usedWeek: Math.floor(week / 60), leftMinutes: Math.ceil(left / 60), over: left <= 0, weekOver: week >= s.weekMinutes * 60, topic: day.topic_id };
}
/** A lesson was opened, or is still being read. The server counts the time between these, so it can't be skipped. */
export function lessonTick(userId, topicId, { open = false } = {}) {
  passTables();
  const today = localDay(), r = db.get("SELECT * FROM lesson_time WHERE user_id=? AND day=?", userId, today);
  const t = lessonTime(userId);
  // The lesson being read when time runs out can be finished; the next one waits.
  if (open && t.over && t.topic !== topicId) throw new HttpError(429, t.weekOver ? `That's this week's ${hours(t.weekMinutes)} of free lessons. They start again on Monday. A Learn pass opens lessons without a time limit.` : `That's today's ${hours(t.dayMinutes)} of free lessons. Well done. Come back tomorrow, or get a Learn pass for no time limit.`, { upgrade: true, pass: "learn", schoolTime: t });
  const add = r?.last_at ? Math.min(NEXT, Math.max(0, Math.round((Date.now() - Date.parse(r.last_at)) / 1000))) : 0;
  db.run("INSERT INTO lesson_time (user_id,day,seconds,last_at,topic_id) VALUES (?,?,0,?,?) ON CONFLICT(user_id,day) DO UPDATE SET seconds=seconds+?, last_at=excluded.last_at, topic_id=excluded.topic_id", userId, today, now(), topicId, add);
  return lessonTime(userId);
}
const hours = (m) => (m % 60 ? (m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} minutes`) : `${m / 60} hour${m === 60 ? "" : "s"}`);

/* ---------- notices ---------- */
const tell = async (userId, title, body, url) => { try { const { notifyUser } = await import("./inbox.js"); await notifyUser(userId, { kind: "billing", title, body, url }); } catch { /* a courtesy */ } };
export const passPage = (env) => ({ learn: "/plans", research: "/research/plans", business: "/business/plans" })[env];
const big = (n) => Number(n).toLocaleString("en-NG");
/** Once when a fifth is left, once when it is finished. */
function warn(userId, env) {
  const r = db.get("SELECT * FROM ai_passes WHERE user_id=? AND env=?", userId, env); if (!r) return;
  const told = parse(r.told, {}) || {}, mark = (k) => db.run("UPDATE ai_passes SET told=? WHERE user_id=? AND env=?", JSON.stringify({ ...told, [k]: 1 }), userId, env);
  if (r.tokens <= 0 && !told.out) { mark("out"); tell(userId, `Your ${ENVS[env].name} tokens are finished`, "You're back on the free daily allowance. Your work is all here. Get more tokens any time.", passPage(env)); }
  else if (r.tokens > 0 && r.size && r.tokens < r.size / 5 && !told.low && !told.out) { mark("low"); tell(userId, `${big(r.tokens)} ${ENVS[env].name} tokens left`, "Buy again before they finish and what is left carries over.", passPage(env)); }
}
/** Every half hour: a reminder the day before a pass with unused tokens ends, and the clearing of those past grace. */
export function sweepPasses() {
  passTables();
  const s = passSettings(), at = now(), soon = new Date(Date.now() + DAY).toISOString(), gone = new Date(Date.now() - s.graceHours * 3_600_000).toISOString();
  let told = 0, ended = 0;
  for (const r of db.all("SELECT * FROM ai_passes WHERE tokens>0 AND expires_at>? AND expires_at<=?", at, soon)) {
    const t = parse(r.told, {}) || {}; if (t.end) continue;
    db.run("UPDATE ai_passes SET told=? WHERE user_id=? AND env=?", JSON.stringify({ ...t, end: 1 }), r.user_id, r.env); told++;
    tell(r.user_id, `Your ${ENVS[r.env].name} pass ends within a day`, `You have ${big(r.tokens)} tokens left. Buy any pass before it ends and they all carry over.`, passPage(r.env));
  }
  for (const r of db.all("SELECT * FROM ai_passes WHERE tokens>0 AND expires_at<=?", gone)) db.tx(() => { db.run("UPDATE ai_passes SET tokens=0 WHERE user_id=? AND env=?", r.user_id, r.env); ledger(r.user_id, r.env, "expire", -r.tokens, { title: "Unused tokens ended with the pass" }); ended++; });
  db.run("DELETE FROM lesson_time WHERE day<?", new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10));
  return { told, ended };
}
let timer = null;
export function startPassTimer() { if (timer) return; const go = () => { try { sweepPasses(); } catch (e) { console.warn("[passes]", e.message); } }; timer = setInterval(go, 30 * 60_000); timer.unref?.(); setTimeout(go, 3 * 60_000).unref?.(); }

/* ---------- what the pages show ---------- */
export function passPayload(user, { checkout = false } = {}) {
  const env = envOf(user), s = passSettings(), p = passOf(user.id, env);
  const mine = p && (p.running || p.saved) ? { tokens: p.tokens, size: p.size, until: p.until, running: p.running, saved: p.saved } : null;
  const since = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
  return { env, envName: ENVS[env].name, pass: mine, exempt: unlimited(user), checkout, graceHours: s.graceHours, maxHold: s.maxHold,
    packs: s.packs[env].filter((x) => x.on).map((x) => ({ ...x, fits: (mine?.tokens || 0) + x.tokens <= s.maxHold })),
    prices: Object.fromEntries(ENV_IDS.map((e) => { const on = s.packs[e].filter((x) => x.on); return [e, on.length ? Math.min(...on.map((x) => x.price)) : null]; })),
    others: ENV_IDS.filter((e) => e !== env).map((e) => ({ env: e, name: ENVS[e].name, ...passOf(user.id, e) })).filter((x) => x.running && x.tokens > 0).map((x) => ({ env: x.env, name: ENVS[x.env].name, tokens: x.tokens, until: x.until })),
    use: db.all("SELECT day, SUM(tokens) tokens, SUM(calls) calls FROM ai_pass_days WHERE user_id=? AND env=? AND day>=? AND tokens>0 GROUP BY day ORDER BY day DESC LIMIT 30", user.id, env, since),
    history: db.all("SELECT kind, tokens, naira, title, env, expires_at until, created_at at FROM ai_pass_ledger WHERE user_id=? ORDER BY created_at DESC LIMIT 20", user.id),
    free: { research: s.researchFree, business: s.businessFree }, school: s.school };
}
/** The pass someone wants to buy, checked. */
export function chosenPack(user, packId) {
  const env = envOf(user), s = passSettings(), x = s.packs[env].find((p) => p.id === packId && p.on);
  if (!x) throw new HttpError(400, "Choose one of the passes shown.");
  if (unlimited(user)) throw new HttpError(409, "Your account already has unlimited access.");
  const p = passOf(user.id, env), have = p && (p.running || p.saved) ? p.tokens : 0;
  if (have + x.tokens > s.maxHold) throw new HttpError(409, `You already have ${big(have)} tokens. The most you can hold is ${big(s.maxHold)}, so use some first.`);
  return { env, ...x };
}

/* ---------- administration ---------- */
export function passAdmin(days = 30) {
  passTables();
  const s = passSettings(), since = new Date(Date.now() - days * DAY), n = (sql, ...a) => db.get(sql, ...a)?.n || 0;
  const by = ENV_IDS.map((env) => ({ env, name: ENVS[env].name, for: ENVS[env].for, packs: s.packs[env], price1k: Math.round(tokenPrice(env, s) * 1e5) / 100,
    active: n("SELECT COUNT(*) n FROM ai_passes WHERE env=? AND expires_at>?", env, now()), sold: n("SELECT COUNT(*) n FROM ai_pass_ledger WHERE env=? AND kind='buy' AND created_at>=?", env, since.toISOString()),
    income: n("SELECT COALESCE(SUM(naira),0) n FROM ai_pass_ledger WHERE env=? AND created_at>=?", env, since.toISOString()),
    used: n("SELECT COALESCE(SUM(tokens),0) n FROM ai_pass_days WHERE env=? AND day>=?", env, since.toISOString().slice(0, 10)),
    cost: Math.round(n("SELECT COALESCE(SUM(cost_ngn),0) n FROM ai_pass_days WHERE env=? AND day>=?", env, since.toISOString().slice(0, 10))) }));
  return { settings: s, days, envs: by,
    people: db.all("SELECT p.*, u.name, u.email FROM ai_passes p JOIN users u ON u.id=p.user_id WHERE p.expires_at>? ORDER BY p.updated_at DESC LIMIT 100", now()).map((r) => ({ id: r.user_id, name: r.name || r.email, email: r.email, env: r.env, tokens: r.tokens, until: r.expires_at })),
    recent: db.all("SELECT l.*, u.name, u.email FROM ai_pass_ledger l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 60").map((r) => ({ who: r.name || r.email || "Deleted account", env: r.env, kind: r.kind, tokens: r.tokens, naira: r.naira, title: r.title, at: r.created_at })) };
}
export function giveTokens(admin, { user: who, env, tokens, days, note: why } = {}) {
  const u = db.get("SELECT id, name, email, role, profile FROM users WHERE id=? OR lower(email)=?", String(who || ""), String(who || "").trim().toLowerCase());
  if (!u) throw new HttpError(404, "No account has that email address.");
  const place = env || envOf(u), n = int(tokens, -200 * M, 200 * M), d = int(days ?? 7, 1, 366);
  if (!ENVS[place]) throw new HttpError(400, "Choose Learn, Research or Business.");
  if (!n) throw new HttpError(400, "Type how many tokens (a minus sign takes them back).");
  if (d === null) throw new HttpError(400, "Days must be from 1 to 366.");
  const reason = String(why || "").trim().slice(0, 120);
  if (n < 0) { const r = takeTokens(u.id, place, -n, { kind: "adjust", title: reason || "Taken back by the Simrah team", by: admin.id }); if (!r) throw new HttpError(409, `${u.name || u.email} has no ${ENVS[place].name} tokens.`); return { id: u.id, name: u.name || u.email, env: place, ...r }; }
  const r = addPass(u.id, place, { tokens: n, days: d, kind: "gift", title: reason || "A gift from Simrah", by: admin.id });
  tell(u.id, `🎁 ${big(n)} ${ENVS[place].name} tokens for you`, `${reason ? reason + ". " : ""}Use them before ${new Date(r.until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.`, passPage(place));
  return { id: u.id, name: u.name || u.email, env: place, elsewhere: place !== envOf(u), ...r };
}
globalThis.__simrahPasses = { businessAi, noteBusinessFree, chargeOnce, videoOnPass, videoDone, passRunning, passOf, passSettings };
