// v2.74 Tools stay in their own workspace. Everyone uses the tools of the workspace their account is set up for
// (school or university learners: Learning; researchers: Research; self-employed: Business), plus the everyday,
// career and Deen tools. Research tools elsewhere need a paid Simrah Research plan, and Business tools elsewhere need
// a paid Business plan. A free trial unlocks only the trial's own workspace. Administrators and unlimited accounts
// can use everything.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";
import { parse } from "./db.js";
import { unlimited } from "./access.js";
import { activeResearchSub } from "./researchPlans.js";

const roleOf = (user) => { const p = typeof user?.profile === "string" ? parse(user.profile || "{}", {}) : user?.profile || {}; return p?.role || ""; };
/** The workspace an account belongs to: "research", "business" or "learning". */
export function homeEnv(user) { const r = roleOf(user); return r === "researcher" ? "research" : r === "self-employed" ? "business" : "learning"; }

const bizCache = new Map(); // userId → [until, yes]
/** A paid Business plan in force (from the business database); trials don't count. */
export function hasBusinessPlan(userId) {
  if (!userId) return false;
  const hit = bizCache.get(userId); if (hit && hit[0] > Date.now()) return hit[1];
  let yes = false, store;
  const path = resolve(config.dataDir, "v2", "v2.sqlite");
  if (existsSync(path)) {
    try { store = new DatabaseSync(path, { readOnly: true }); yes = !!store.prepare("SELECT 1 FROM v2_grants WHERE user_id=? AND feature='business_suite' AND kind='subscription' AND revoked=0 AND expires_at>? LIMIT 1").get(userId, Date.now()); }
    catch { yes = false; } finally { try { store?.close(); } catch { /* closed */ } }
  }
  bizCache.set(userId, [Date.now() + 60_000, yes]);
  return yes;
}
export const forgetBusinessPlan = (userId) => bizCache.delete(userId);
/** A paid Simrah Research plan in force; the free trial doesn't count outside the Research workspace. */
export function hasResearchPlan(userId) { try { return !!activeResearchSub(userId); } catch { return false; } }

/** May this person use the tools of `env` ("research", "business"; anything else is open to everyone)? */
export function canUseEnv(user, env) {
  if (env !== "research" && env !== "business") return true;
  if (!user) return false;
  if (user.role === "admin" || unlimited(user)) return true;
  if (homeEnv(user) === env) return true;
  return env === "research" ? hasResearchPlan(user.id) : hasBusinessPlan(user.id);
}
/** What the phone is told, so locked tools can show a lock instead of failing. */
export const envAccessOf = (user) => ({ home: homeEnv(user), research: canUseEnv(user, "research"), business: canUseEnv(user, "business") });
/** The words for a locked workspace. */
export function lockedMessage(env) {
  return env === "research"
    ? "Research tools are part of a Simrah Research plan. Your account is set up for another workspace, so they unlock when you add a Research plan (Plans → Research)."
    : "Business tools are part of a Simrah Business plan. Your account is set up for another workspace, so they unlock when you add a Business plan (Plans → Business).";
}

/** v2.76 Simrah Work uses the same workspace rule: the business-flavoured tools need Business access. Everything else in Work stays open. */
export const WORK_BUSINESS = {
  tools: ["breakeven", "roi"],
  templates: ["invoice", "payroll", "cashflow", "breakeven", "inventory", "sales", "expenses"],
};
/** What Work must not do for this person (null: nothing is held back). */
export function workDeny(user) {
  if (canUseEnv(user, "business")) return null;
  return { env: "business", tools: new Set(WORK_BUSINESS.tools), templates: new Set(WORK_BUSINESS.templates) };
}
