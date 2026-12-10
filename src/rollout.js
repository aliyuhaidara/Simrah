import { createHash } from "node:crypto";
import { getSetting, putSetting } from "./settings.js";

/*
 * v1.34 Rolling a feature out gradually (Administration → Customise → Roll-out). For any switch in App settings →
 * Features, an administrator can say who gets it before everyone does:
 *   beta     – only the beta testers (learners an administrator marked)
 *   percent  – a share of learners (the same learners every time: a learner's place comes from their id), plus the testers
 *   from / until – the feature switches itself on and off at those times
 * A feature with no rule is for everyone, as before. Administrators always see everything.
 */
const MAX_TESTERS = 500;
const iso = (v) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");

export const betaTesters = () => (getSetting("betaTesters", []) || []).filter((x) => typeof x === "string").slice(0, MAX_TESTERS);
export const isBetaTester = (user) => !!user?.id && betaTesters().includes(user.id);
export function setBetaTester(userId, on) {
  const list = betaTesters().filter((x) => x !== userId);
  if (on) {
    if (list.length >= MAX_TESTERS) throw new Error(`There are ${MAX_TESTERS} beta testers already.`);
    list.push(userId);
  }
  putSetting("betaTesters", list);
  return list;
}

/** Where this learner sits, 0–99, for a feature: stable, and different per feature so the same people aren't always first. */
export const bucket = (userId, key) => parseInt(createHash("sha1").update(`${key}:${userId}`).digest("hex").slice(0, 8), 16) % 100;

export function cleanRule(r = {}) {
  const mode = ["beta", "percent"].includes(r.mode) ? r.mode : "all";
  const percent = Math.max(0, Math.min(100, Math.round(Number(r.percent) || 0)));
  const out = { mode, percent: mode === "percent" ? percent : undefined, from: iso(r.from), until: iso(r.until) };
  if (out.from && out.until && out.until <= out.from) throw new Error("The end must come after the start.");
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== ""));
}
const empty = (r) => r.mode === "all" && !r.from && !r.until;

export function rolloutRules() {
  const saved = getSetting("featureRollout", {}) || {};
  const out = {};
  for (const [k, r] of Object.entries(saved)) { try { const c = cleanRule(r); if (!empty(c)) out[k] = c; } catch { /* a broken rule is dropped */ } }
  return out;
}
export function saveRolloutRules(input = {}, known = null) {
  const next = rolloutRules();
  for (const [k, r] of Object.entries(input || {})) {
    if (known && !known.includes(k)) continue;
    const c = cleanRule(r || {});
    if (empty(c)) delete next[k]; else next[k] = c;
  }
  putSetting("featureRollout", next);
  return next;
}

/** Is a feature that is switched on also rolled out to this learner, now? */
export function rolledOut(rule, user, key, at = new Date().toISOString()) {
  if (!rule) return true;
  if (rule.from && at < rule.from) return false;
  if (rule.until && at >= rule.until) return false;
  if (rule.mode === "all") return true;
  if (isBetaTester(user)) return true;
  if (rule.mode === "beta") return false;
  return !!user?.id && bucket(user.id, key) < (rule.percent || 0);
}
