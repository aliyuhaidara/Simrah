// v2.49 Administration → Live: the whole app at a glance and in hand, from a phone, refreshed every few seconds.
//   GET  /api/admin/live                 who is online, requests, AI health and spend, background jobs, errors, switches
//   POST /api/admin/live/feature         { key, on }            switch a part of the app on or off for everyone
//   PUT  /api/admin/live/feature-plans   { key, plans: [...] }  which plans include a part of the app
//   POST /api/admin/live/ai-resume       clear the AI's automatic pause and the models set aside
//   POST /api/admin/live/errors/clear    empty the server error list
//   GET  /api/admin/live/users?q=        find anyone by name or email (plan, last seen, paused)
//   GET/PUT /api/admin/seo, POST /api/admin/seo/check, POST /api/admin/seo/indexnow   search engines
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { db, memberId, memberNoOf, now, parse } from "../db.js";
import { HttpError, readJson, requestOrigin } from "../http.js";
import { FEATURES, PLAN_KEYS, billingOn, featurePlans, getFeatures, saveFeaturePlans, saveFeatures } from "../control.js";
import { getPlans, planOf, savePlans } from "../plans.js";
import { opsState, setAiPaused } from "../ops.js";
import { aiPaused as autoPaused, clearAiPause, missingModelList } from "../engine/ai.js";
import { clearServerErrors, recentServerErrors } from "../liveLog.js";
import { runningHandoffs } from "../handoff.js";
import { pingIndexNow, saveSeoSettings, seoCheck, seoSettings, siteOrigin, indexNowKey } from "../seo.js";

const started = Date.now();
const VERSION = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version;
const one = (sql, ...a) => { try { return db.get(sql, ...a) || {}; } catch { return {}; } };
const all = (sql, ...a) => { try { return db.all(sql, ...a); } catch { return []; } };
const ago = (ms) => new Date(Date.now() - ms).toISOString();

export function registerLive(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/live", (ctx) => {
    requireAdmin(ctx);
    const ops = opsState();
    const hour = ago(3_600_000), day = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    const aiHour = one("SELECT COUNT(*) n, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) bad, ROUND(AVG(duration_ms)) ms FROM ai_usage WHERE created_at>=?", hour);
    const aiDay = one("SELECT COUNT(*) n, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) bad, SUM(input_tokens) i, SUM(output_tokens) o FROM ai_usage WHERE created_at>=?", day);
    const lastFail = one("SELECT purpose, model, error, created_at FROM ai_usage WHERE ok=0 ORDER BY created_at DESC LIMIT 1");
    const busiest = all("SELECT purpose, COUNT(*) n, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) bad FROM ai_usage WHERE created_at>=? GROUP BY purpose ORDER BY n DESC LIMIT 6", hour);
    const online = all("SELECT id, name, email, plan, last_seen, profile FROM users WHERE last_seen>=? ORDER BY last_seen DESC LIMIT 40", ago(5 * 60_000))
      .map((u) => ({ id: u.id, name: u.name, email: u.email, plan: planOf(u).name, type: parse(u.profile, {})?.role || "", seen: u.last_seen }));
    const f = getFeatures(), fp = featurePlans(), plans = getPlans();
    const mem = process.memoryUsage();
    return {
      at: now(), version: VERSION, uptime: Math.round((Date.now() - started) / 1000), node: process.version,
      memoryMb: Math.round(mem.rss / 1048576),
      numbers: { onlineNow: ops.numbers?.onlineNow ?? online.length, activeToday: ops.numbers?.activeToday ?? 0, signupsToday: ops.numbers?.signupsToday ?? 0, learners: ops.numbers?.learners ?? 0, paused: ops.numbers?.paused ?? 0 },
      controls: ops.controls,
      billing: billingOn(),
      ai: {
        hour: { calls: aiHour.n || 0, failed: aiHour.bad || 0, avgMs: aiHour.ms || 0 },
        today: { calls: aiDay.n || 0, failed: aiDay.bad || 0, tokensIn: aiDay.i || 0, tokensOut: aiDay.o || 0 },
        spend: ops.ai, autoPaused: autoPaused() || "", missingModels: missingModelList(),
        models: { main: config.ai.model || "", fast: config.ai.fastModel || "", solve: config.ai.solveModel || "", research: config.researchAi?.provider === "openrouter" ? config.researchAi.model || "" : "" },
        lastFailure: lastFail.created_at ? { task: lastFail.purpose, model: lastFail.model, error: String(lastFail.error || "").slice(0, 240), at: lastFail.created_at } : null,
        busiest,
      },
      background: runningHandoffs().map((x) => ({ ...x, seconds: Math.round((Date.now() - x.created_at) / 1000) })),
      errors: recentServerErrors(25).map((e) => ({ at: new Date(e.at).toISOString(), method: e.method, path: e.path, message: e.message })),
      attention: ops.attention || [],
      online,
      features: Object.entries(FEATURES).map(([id, x]) => ({ id, label: x.label, on: f[id] !== false, plans: fp[id] || null })),
      planList: PLAN_KEYS.map((id) => ({ id, name: plans[id]?.name || id })),
      planAi: PLAN_KEYS.map((id) => ({ id, name: plans[id]?.name || id, assistantDay: plans[id]?.allow?.assistantDay ?? 0, chatDay: plans[id]?.allow?.chatDay ?? 0 })),
    };
  });

  router.post("/api/admin/live/feature", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    if (!FEATURES[b.key] || typeof b.on !== "boolean") throw new HttpError(400, "Choose a feature.");
    saveFeatures({ [b.key]: b.on });
    adminLog(admin, "feature", null, `${b.key} ${b.on ? "on" : "off"} (Live)`);
    return { ok: true, on: getFeatures()[b.key] };
  });
  router.put("/api/admin/live/feature-plans", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    if (!FEATURES[b.key]) throw new HttpError(400, "Choose a feature.");
    const saved = saveFeaturePlans({ [b.key]: Array.isArray(b.plans) ? b.plans : [] });
    adminLog(admin, "feature-plans", null, `${b.key}: ${(saved[b.key] || ["every plan"]).join(", ")}`);
    return { ok: true, plans: saved[b.key] || null };
  });
  // v2.50 the daily AI calls of a plan: Simrah questions (tools and companion) and Simrah Chat messages
  router.put("/api/admin/live/plan-ai", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    if (!PLAN_KEYS.includes(b.plan)) throw new HttpError(400, "Choose a plan.");
    const allow = {};
    for (const k of ["assistantDay", "chatDay"]) if (b[k] !== undefined) allow[k] = Number(b[k]);
    try { savePlans({ [b.plan]: { allow } }); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "plan-ai", null, `${b.plan}: ${Object.entries(allow).map(([k, v]) => `${k}=${v}`).join(", ")}`);
    const p = getPlans()[b.plan];
    return { ok: true, assistantDay: p.allow.assistantDay, chatDay: p.allow.chatDay };
  });
  router.post("/api/admin/live/ai-resume", (ctx) => {
    const admin = requireAdmin(ctx);
    clearAiPause(); setAiPaused(false);
    adminLog(admin, "ai-resume", null, "Live: AI pause cleared");
    return { ok: true };
  });
  router.post("/api/admin/live/errors/clear", (ctx) => { const admin = requireAdmin(ctx); clearServerErrors(); adminLog(admin, "errors-clear", null, ""); return { ok: true }; });
  router.get("/api/admin/live/users", (ctx) => {
    requireAdmin(ctx);
    const q = String(ctx.url.searchParams.get("q") || "").trim().slice(0, 80);
    if (q.length < 2) return { users: [] };
    const like = `%${q.replace(/[%_]/g, "")}%`;
    return { users: all("SELECT id, name, email, role, plan, plan_until, last_seen, COALESCE(suspended,0) suspended, access, profile, member_no FROM users WHERE name LIKE ? OR email LIKE ? OR member_no=? ORDER BY last_seen DESC LIMIT 20", like, like, memberNoOf(q))
      .map((u) => ({ id: u.id, userId: memberId(u.member_no), name: u.name, email: u.email, role: u.role, plan: u.plan || "free", planName: planOf(u).name, planUntil: u.plan_until, seen: u.last_seen, suspended: !!u.suspended, unlimited: !!parse(u.access, {})?.unlimited, bonus: parse(u.access, {})?.bonus || null, usedToday: all("SELECT COUNT(*) n FROM quota_events WHERE user_id=? AND kind='ask' AND created_at>=?", u.id, new Date(Date.now() - 86_400_000).toISOString())[0]?.n || 0, dayLimit: planOf(u).allow?.assistantDay ?? 0, type: parse(u.profile, {})?.role || "" })) };
  });

  /* ---------- search engines ---------- */
  const seoState = (req) => {
    const s = seoSettings(), origin = siteOrigin(requestOrigin(req));
    return { ...s, origin, suggested: requestOrigin(req), sitemap: `${origin}/sitemap.xml`, robots: `${origin}/robots.txt`, indexNowFile: s.indexNowKey ? `${origin}/${s.indexNowKey}.txt` : "",
      links: { google: `https://search.google.com/search-console?resource_id=${encodeURIComponent(origin + "/")}`, googleAdd: "https://search.google.com/search-console/welcome", bing: "https://www.bing.com/webmasters", inspect: `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(origin + "/")}&id=${encodeURIComponent(origin + "/")}`, richResults: `https://search.google.com/test/rich-results?url=${encodeURIComponent(origin + "/")}`, siteSearch: `https://www.google.com/search?q=site%3A${encodeURIComponent(new URL(origin).host)}` } };
  };
  router.get("/api/admin/seo", (ctx) => { requireAdmin(ctx); return seoState(ctx.req); });
  router.put("/api/admin/seo", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    try { saveSeoSettings(b); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "seo", null, Object.keys(b).join(", "));
    return seoState(ctx.req);
  });
  router.post("/api/admin/seo/check", async (ctx) => { requireAdmin(ctx); return seoCheck(siteOrigin(requestOrigin(ctx.req))); });
  router.post("/api/admin/seo/indexnow", async (ctx) => {
    const admin = requireAdmin(ctx), origin = siteOrigin(requestOrigin(ctx.req));
    if (!/^https:\/\//.test(origin) || /localhost|127\.0\.0\.1/.test(origin)) throw new HttpError(400, "Set the site address first (for example https://study.haidar.com.ng).");
    indexNowKey();
    let r; try { r = await pingIndexNow(origin); } catch (e) { throw new HttpError(502, `Couldn't reach IndexNow: ${e.message}`); }
    adminLog(admin, "seo-indexnow", null, `${r.status} · ${r.urls} addresses`);
    return { ...r, ...seoState(ctx.req) };
  });
}
