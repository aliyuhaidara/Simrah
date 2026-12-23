// v2.30 Research plans. Every new researcher gets a free trial (v2.33: one day, changeable in Administration → Free trials;
// it starts the first time they open the research environment). After it, a plan is needed for Simrah's research tools; projects stay readable and exportable.
// Plans are prepaid for a month or a year (Paystack), or given by an administrator. Each plan has its own icon, a daily
// research AI allowance and a list of benefits, all editable in Administration → Research.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { unlimited } from "./access.js";
import { trialDays, trialMs } from "./trials.js";
import { passOf, passRunning, passSettings } from "./passes.js";

/** Days of free trial for new researchers (Administration → Free trials). */
export const researchTrialDays = () => trialDays("research");
export const RESEARCH_PLAN_IDS = ["scholar", "postgrad", "faculty"];
const DEFAULTS = {
  scholar: { id: "scholar", name: "Scholar", icon: "book", color: "#0f766e", price: 4000, yearly: 40000, dailyCalls: 40, visible: true, highlight: false,
    tagline: "For final-year projects, diplomas and first research papers.",
    benefits: ["40 Simrah research requests a day", "Unlimited projects, sections and library papers", "Gap Finder: the weaknesses and gaps in your papers, compared with published work", "Ask your library: answers from your own papers, cited", "Every tool from topic to defence: proposal, method, results, discussion", "Literature search across millions of papers", "Export to Word, PDF, BibTeX and RIS in your citation style"] },
  postgrad: { id: "postgrad", name: "Postgraduate", icon: "cap", color: "#4338ca", price: 8000, yearly: 80000, dailyCalls: 120, visible: true, highlight: true,
    tagline: "For master's and doctoral theses, from proposal to defence.",
    benefits: ["120 Simrah research requests a day: room for a whole thesis", "Everything in Scholar", "Long working sessions: full proposals, chapters and autopilot runs", "Gap Finder on many papers at once", "Viva and defence preparation, slides and posters", "Deep literature search and claim checking"] },
  faculty: { id: "faculty", name: "Faculty & Professional", icon: "award", color: "#b45309", price: 15000, yearly: 150000, dailyCalls: 300, visible: true, highlight: false,
    tagline: "For lecturers, professors and professional researchers who publish.",
    benefits: ["300 Simrah research requests a day", "Everything in Postgraduate", "Enough for several projects and papers at once", "Journal targeting, cover letters and reviewer responses", "Grant and funding proposals", "Priority help from the Simrah team"] },
};
const whole = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** Every research plan, with the administrator's changes. */
export function researchPlans() {
  const saved = getSetting("researchPlans", {}) || {};
  return Object.fromEntries(RESEARCH_PLAN_IDS.map((id) => {
    const d = DEFAULTS[id], s = saved[id] || {};
    return [id, { ...d, name: clip(s.name, 40) || d.name, tagline: typeof s.tagline === "string" ? clip(s.tagline, 160) : d.tagline,
      price: whole(s.price, 10_000_000) ?? d.price, yearly: whole(s.yearly, 100_000_000) ?? d.yearly, dailyCalls: whole(s.dailyCalls, 5000) ?? d.dailyCalls,
      visible: typeof s.visible === "boolean" ? s.visible : d.visible, highlight: typeof s.highlight === "boolean" ? s.highlight : d.highlight,
      benefits: Array.isArray(s.benefits) ? s.benefits.map((x) => clip(x, 120)).filter(Boolean).slice(0, 12) : d.benefits }];
  }));
}
export function saveResearchPlans(input = {}) {
  const saved = getSetting("researchPlans", {}) || {};
  for (const id of RESEARCH_PLAN_IDS) {
    const p = input[id]; if (!p || typeof p !== "object") continue;
    const s = { ...(saved[id] || {}) };
    if (p.name !== undefined) { if (!clip(p.name, 40)) throw new HttpError(400, "Every plan needs a name."); s.name = clip(p.name, 40); }
    if (p.tagline !== undefined) s.tagline = clip(p.tagline, 160);
    for (const [k, max, min] of [["price", 10_000_000, 100], ["yearly", 100_000_000, 100], ["dailyCalls", 5000, 1]]) if (p[k] !== undefined) {
      const n = Number(String(p[k]).replace(/[,\s₦]/g, ""));
      if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${s.name || DEFAULTS[id].name}: ${k === "dailyCalls" ? "daily requests" : k === "price" ? "monthly price" : "yearly price"} must be a whole number from ${min} to ${max.toLocaleString("en-NG")}.`);
      s[k] = n;
    }
    if (p.visible !== undefined) s.visible = !!p.visible;
    if (p.highlight !== undefined) s.highlight = !!p.highlight;
    if (p.benefits !== undefined) s.benefits = (Array.isArray(p.benefits) ? p.benefits : String(p.benefits).split("\n")).map((x) => clip(x, 120)).filter(Boolean).slice(0, 12);
    saved[id] = s;
  }
  putSetting("researchPlans", saved);
  return researchPlans();
}

/** Whether a plan is needed after the trial (Administration → Research). */
export const subscriptionsOn = () => (getSetting("researchAdmin", {}) || {}).subscriptions !== false;

const DAY = 86_400_000;
/** The trial (started the first time it is asked for, when `start` is true). */
export function researchTrial(userId, { start = true } = {}) {
  let t = db.get("SELECT starts_at, ends_at FROM research_trials WHERE user_id=?", userId);
  if (!t && start) {
    const at = new Date();
    db.run("INSERT OR IGNORE INTO research_trials (user_id, starts_at, ends_at) VALUES (?,?,?)", userId, at.toISOString(), new Date(at.getTime() + trialMs("research")).toISOString());
    t = db.get("SELECT starts_at, ends_at FROM research_trials WHERE user_id=?", userId);
  }
  if (!t) return { active: false, startsAt: null, endsAt: null, daysLeft: 0, hoursLeft: 0, started: false };
  const left = Date.parse(t.ends_at) - Date.now();
  return { active: left > 0, startsAt: t.starts_at, endsAt: t.ends_at, daysLeft: left > 0 ? Math.ceil(left / DAY) : 0, hoursLeft: left > 0 ? Math.ceil(left / 3_600_000) : 0, started: true };
}
/** An administrator sets one researcher's trial: `days` from now (0 ends it). Starts the trial if it had not begun. */
export function setResearchTrial(userId, days) {
  const n = Number(days);
  if (!Number.isFinite(n) || n < 0 || n > 365) throw new HttpError(400, "Trial days must be from 0 to 365.");
  const at = new Date(), end = new Date(at.getTime() + n * DAY).toISOString();
  const t = db.get("SELECT starts_at FROM research_trials WHERE user_id=?", userId);
  if (t) db.run("UPDATE research_trials SET ends_at=? WHERE user_id=?", end, userId);
  else db.run("INSERT INTO research_trials (user_id, starts_at, ends_at) VALUES (?,?,?)", userId, at.toISOString(), end);
  return researchTrial(userId, { start: false });
}
/** The plan in force (the one ending last), or null. */
export function activeResearchSub(userId) {
  return db.get("SELECT * FROM research_subs WHERE user_id=? AND revoked=0 AND ends_at>? AND starts_at<=? ORDER BY ends_at DESC LIMIT 1", userId, now(), now()) || null;
}

/** Everything the research pages and the admin need to know about one researcher's access. */
export function researchAccess(user, { start = true } = {}) {
  const plans = researchPlans();
  const exempt = user?.role === "admin" || unlimited(user);
  const trial = researchTrial(user.id, { start: start && !exempt });
  const sub = activeResearchSub(user.id);
  const plan = sub ? plans[sub.plan] || null : null;
  const enforce = subscriptionsOn();
  return {
    // v2.97 the research tools are open to every researcher. What AI they get a day depends on this: a pass, an older
    // plan, the trial, or the free allowance.
    allowed: true, freeDaily: passSettings().researchFree, full: exempt || !enforce || !!sub || trial.active || !!passOf(user.id, "research")?.usable, pass: passRunning(user.id, "research"),
    exempt, enforce, trial,
    subscription: sub ? { active: true, id: sub.id, plan: sub.plan, name: plan?.name || sub.plan, icon: plan?.icon || "crown", color: plan?.color || "", until: sub.ends_at, interval: sub.interval, source: sub.source } : { active: false },
    dailyCalls: plan?.dailyCalls ?? null,
  };
}

/** v2.97 nothing is locked after the trial any more: the daily AI allowance decides (researchCallsLeft). */
export const requireResearchPlan = (user) => researchAccess(user);

/**
 * Adds a plan period. A payment for the plan already in force runs on from its end; a different plan starts now.
 * Returns the new row. `reference` makes a payment idempotent.
 */
export function grantResearchPlan(userId, planId, { days, until = null, interval = "month", source = "admin", reference = null, by = null, note = "" } = {}) {
  if (!researchPlans()[planId]) throw new HttpError(400, "Choose a research plan.");
  return db.tx(() => {
    if (reference) { const seen = db.get("SELECT * FROM research_subs WHERE reference=?", reference); if (seen) return { ...seen, duplicate: true }; }
    const cur = activeResearchSub(userId);
    const startMs = cur && cur.plan === planId ? Date.parse(cur.ends_at) : Date.now();
    const endMs = until ? Date.parse(until) : startMs + Math.max(1, Math.min(5 * 366, Number(days) || 30)) * DAY;
    if (!Number.isFinite(endMs) || endMs <= Date.now()) throw new HttpError(400, "The end date must be after today.");
    // A different plan replaces the current one from today.
    if (cur && cur.plan !== planId) db.run("UPDATE research_subs SET revoked=1, note=? WHERE id=?", `${cur.note ? cur.note + " · " : ""}replaced by ${planId}`, cur.id);
    const id = "rsub_" + randomUUID();
    db.run("INSERT INTO research_subs (id,user_id,plan,interval,starts_at,ends_at,source,reference,revoked,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,0,?,?,?)",
      id, userId, planId, interval, new Date(Math.min(startMs, Date.now())).toISOString(), new Date(endMs).toISOString(), source, reference, clip(note, 300), by, now());
    return db.get("SELECT * FROM research_subs WHERE id=?", id);
  });
}
export function revokeResearchPlan(userId, subId) {
  const r = db.run("UPDATE research_subs SET revoked=1 WHERE id=? AND user_id=? AND revoked=0", subId, userId);
  if (!r.changes) throw new HttpError(404, "That plan is not active.");
  return { ok: true };
}
export const researchSubsOf = (userId) => db.all("SELECT id, plan, interval, starts_at, ends_at, source, revoked, note, created_at FROM research_subs WHERE user_id=? ORDER BY created_at DESC LIMIT 20", userId);

/** For the Users list in Administration: each researcher's plan or trial, in one query. */
export function researchSummary() {
  const plans = researchPlans(), at = now(), out = {};
  for (const t of db.all("SELECT user_id, ends_at FROM research_trials")) out[t.user_id] = { trialEnds: t.ends_at, trialActive: t.ends_at > at };
  for (const s of db.all("SELECT user_id, plan, ends_at FROM research_subs WHERE revoked=0 AND ends_at>? ORDER BY ends_at", at)) out[s.user_id] = { ...(out[s.user_id] || {}), plan: s.plan, planName: plans[s.plan]?.name || s.plan, icon: plans[s.plan]?.icon || "crown", until: s.ends_at };
  return out;
}

/** What the Plans page shows. */
export function publicResearchPlans(user, { checkout = false } = {}) {
  const plans = researchPlans();
  const profile = parse(user.profile || "{}", {}) || {};
  const lvl = String(profile.researchLevel || "").toLowerCase();
  const recommended = /professor|lecturer|reader|fellow|post-doctoral|researcher|staff/.test(lvl) ? "faculty" : /master|phd|doctor|mphil|mres|mba|mph|llm|postgraduate|residency|fellowship/.test(lvl) ? "postgrad" : "scholar";
  return { access: researchAccess(user), checkout, sellPlans: passSettings().sellPlans, recommended: plans[recommended]?.visible ? recommended : null, trialDays: researchTrialDays(),
    plans: RESEARCH_PLAN_IDS.map((id) => plans[id]).filter((p) => p.visible) };
}
