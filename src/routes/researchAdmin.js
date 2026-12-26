// v2.18 Administration → Research: status, test, access limits and management of every research project.
import { db, memberNoOf, now, parse } from "../db.js";
import { config } from "../config.js";
import { HttpError, readJson } from "../http.js";
import { getSetting, putSetting } from "../settings.js";
import { completeFull, AiError } from "../engine/ai.js";
import { researchRouted } from "../engine/researchAi.js";
import { activeResearchSub, researchPlans, saveResearchPlans, grantResearchPlan, revokeResearchPlan, researchSubsOf, researchAccess, researchSummary, subscriptionsOn, researchTrial, researchTrialDays, setResearchTrial } from "../researchPlans.js";
import { passOf, passSettings } from "../passes.js";
import { allTrialDays, saveTrialDays } from "../trials.js";
import { sendEnvPlanMail } from "../notify/envPlanMail.js";
import { writerAdmin, saveWriterAdmin, grantWriter } from "../researchWriterAccess.js";
import { BENCH, benchRuns, benchRunning, startBench } from "../researchBench.js";

const DEFAULTS = { on: true, dailyCalls: 60, autopilot: true, web: true, openAlex: true, subscriptions: true, chatUnlimited: true }; // v2.41.2 chatUnlimited: the research chat ignores the daily allowances
export const researchSettings = () => ({ ...DEFAULTS, ...(getSetting("researchAdmin", {}) || {}) });
/* v2.69 the administrator switches each research tool on or off. Tools are named by id (the research task ids, plus
   the tools that have their own screens). research.js registers the list with its labels. */
let catalogue = () => [];
export const registerToolCatalogue = (fn) => { catalogue = fn; };
export const toolsOff = () => new Set(Array.isArray(researchSettings().toolsOff) ? researchSettings().toolsOff : []);
export const toolOn = (id) => !toolsOff().has(id);
export function assertToolOn(user, id, label = "") { if (user?.role !== "admin" && !toolOn(id)) throw new HttpError(403, `${label || "This research tool"} is switched off by the administrator.`); }

/** Calls a learner's research AI may still make today (0 limit = unlimited). Used by the learner route. */
export function researchCallsLeft(userId) {
  // v2.30 a research plan sets its own daily allowance; the trial (and no plan) uses the general one.
  const pass = passOf(userId, "research"); if (pass?.usable) return 999; // v2.97 counted in tokens
  const sub = activeResearchSub(userId);
  const planCalls = sub ? researchPlans()[sub.plan]?.dailyCalls : null;
  const freeOnly = !sub && subscriptionsOn() && !researchTrial(userId, { start: false }).active;
  const lim = freeOnly ? passSettings().researchFree : Number(planCalls ?? researchSettings().dailyCalls) || 0;
  if (freeOnly && !lim) return 0;
  if (!lim) return 999;
  const day = new Date().toISOString().slice(0, 10);
  const used = Number(db.get("SELECT COUNT(*) n FROM ai_usage WHERE user_id=? AND (purpose='research' OR purpose LIKE 'research-%') AND created_at>=?", userId, day)?.n || 0);
  return Math.max(0, lim - used);
}

/** v2.97 the one message when the day's research AI is used up, with the way to carry on. */
export const outOfResearch = (text = "You've used today's research allowance. More opens tomorrow, or carry on now with a Research pass.") => new HttpError(402, text, { upgrade: true, pass: "research" });
const clip = (v, n) => String(v || "").trim().slice(0, n);

export function registerResearchAdmin(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/research", (ctx) => {
    requireAdmin(ctx);
    const r = config.researchAi, set = researchSettings();
    const n = (sql, ...a) => Number(db.get(sql, ...a)?.n || 0);
    const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
    const usage = db.get("SELECT COUNT(*) calls, COALESCE(SUM(input_tokens),0) input, COALESCE(SUM(output_tokens),0) output, COALESCE(SUM(ok=0),0) failed FROM ai_usage WHERE (purpose='research' OR purpose LIKE 'research-%') AND created_at>=?", since30) || {};
    const top = db.all(`SELECT u.name, u.email, COUNT(*) calls FROM ai_usage a JOIN users u ON u.id=a.user_id WHERE (a.purpose='research' OR a.purpose LIKE 'research-%') AND a.created_at>=? GROUP BY a.user_id ORDER BY calls DESC LIMIT 8`, since30);
    const recentErrors = db.all("SELECT created_at, model, error FROM ai_usage WHERE (purpose='research' OR purpose LIKE 'research-%') AND ok=0 ORDER BY id DESC LIMIT 5");
    return {
      provider: { name: r.provider, model: r.model, fastModel: r.fastModel, keySet: !!r.apiKey, baseUrl: r.baseUrl, routed: researchRouted(), webSearch: r.web,
        usingMain: r.provider !== "openrouter" || !researchRouted(), mainModel: config.ai.researchModel || config.ai.solveModel || config.ai.model || "" },
      settings: set,
      stats: { projects: n("SELECT COUNT(*) n FROM research_projects"), items: n("SELECT COUNT(*) n FROM research_items"),
        researchers: n("SELECT COUNT(*) n FROM users WHERE profile LIKE '%\"role\":\"researcher\"%'"),
        activeWeek: n("SELECT COUNT(DISTINCT user_id) n FROM research_projects WHERE updated_at>=?", new Date(Date.now() - 7 * 864e5).toISOString()),
        calls30: Number(usage.calls || 0), input30: Number(usage.input || 0), output30: Number(usage.output || 0), failed30: Number(usage.failed || 0) },
      top, recentErrors,
    };
  });

  router.put("/api/admin/research/settings", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 2_000);
    const cur = researchSettings();
    const next = { ...cur,
      ...(typeof b.on === "boolean" ? { on: b.on } : {}), ...(typeof b.autopilot === "boolean" ? { autopilot: b.autopilot } : {}),
      ...(typeof b.web === "boolean" ? { web: b.web } : {}), ...(typeof b.openAlex === "boolean" ? { openAlex: b.openAlex } : {}),
      ...(typeof b.subscriptions === "boolean" ? { subscriptions: b.subscriptions } : {}),
      ...(typeof b.chatUnlimited === "boolean" ? { chatUnlimited: b.chatUnlimited } : {}),
      ...(b.dailyCalls != null ? { dailyCalls: Math.max(0, Math.min(5000, Math.floor(Number(b.dailyCalls) || 0))) } : {}) };
    putSetting("researchAdmin", next);
    adminLog(admin, "research-settings", "", JSON.stringify(next).slice(0, 200));
    return { settings: researchSettings() };
  });

  router.get("/api/admin/research/tools", (ctx) => {
    requireAdmin(ctx); const off = toolsOff();
    return { tools: catalogue().map((t) => ({ ...t, on: !off.has(t.id) })) };
  });
  router.put("/api/admin/research/tools", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 20_000);
    const known = new Set(catalogue().map((t) => t.id)), off = toolsOff();
    for (const [id, on] of Object.entries(b.tools || {})) if (known.has(id) && typeof on === "boolean") on ? off.delete(id) : off.add(id);
    putSetting("researchAdmin", { ...researchSettings(), toolsOff: [...off] });
    adminLog(admin, "research-tools", "", `off: ${[...off].join(", ")}`.slice(0, 200));
    return { tools: catalogue().map((t) => ({ ...t, on: !off.has(t.id) })) };
  });

  // v2.77 the whole-paper writer: on for everyone, only for people you grant, or off; plus the ceilings
  router.get("/api/admin/research/writer", (ctx) => { requireAdmin(ctx); return { writer: writerAdmin() }; });
  router.put("/api/admin/research/writer", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 20_000);
    const w = saveWriterAdmin(b); adminLog(admin, "research-writer", "", `mode ${w.mode}, depth ≤ ${w.maxDepth}, new sources ≤ ${w.maxNewSources}`);
    return { writer: w };
  });
  router.get("/api/admin/research/writer/find", (ctx) => {
    requireAdmin(ctx); const q = String(new URL(ctx.req.url, "http://x").searchParams.get("q") || "").trim().slice(0, 80);
    if (q.length < 2) return { users: [] };
    const like = `%${q.replace(/[%_]/g, "")}%`;
    return { users: db.all("SELECT id, name, email FROM users WHERE name LIKE ? OR email LIKE ? OR member_no=? ORDER BY name LIMIT 12", like, like, memberNoOf(q)) };
  });
  router.post("/api/admin/research/writer/grant", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 4_000);
    const w = grantWriter(String(b.userId || ""), b.on !== false);
    if (!w) throw new HttpError(404, "User not found.");
    adminLog(admin, "research-writer-grant", String(b.userId), b.on === false ? "revoked" : "granted");
    return { writer: w };
  });
  router.post("/api/admin/research/test", async (ctx) => {
    const admin = requireAdmin(ctx);
    const t0 = Date.now();
    try {
      const r = await completeFull({ system: "You are a research assistant. Answer in one short sentence.", messages: [{ role: "user", content: "Name one reputable open index of scholarly papers." }], maxTokens: 120, purpose: "research", task: "test", userId: admin.id, test: true, fresh: true, smart: true });
      adminLog(admin, "research-test", "", "ok");
      return { ok: true, ms: Date.now() - t0, model: r.model || config.researchAi.model || config.ai.researchModel || config.ai.model, provider: r.provider || config.ai.provider, answer: String(r.text).slice(0, 240) };
    } catch (e) {
      adminLog(admin, "research-test", "", String(e.message).slice(0, 120));
      return { ok: false, ms: Date.now() - t0, message: e instanceof AiError || e instanceof HttpError ? e.message : String(e.message || e).slice(0, 240) };
    }
  });

  /* v2.67 Quality test: fixed research tasks, scored automatically (src/researchBench.js). Runs in the background. */
  router.get("/api/admin/research/bench", (ctx) => { requireAdmin(ctx); return { running: benchRunning(), tasks: BENCH.map((b) => ({ id: b.id, area: b.area, title: b.title })), runs: benchRuns(10) }; });
  router.post("/api/admin/research/bench", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = (await readJson(ctx.req).catch(() => ({}))) || {};
    if (benchRunning()) throw new HttpError(409, "A quality test is already running. Wait for it to finish.");
    const model = clip(b.model, 160);
    const run = startBench({ by: admin.id, model, complete: completeFull });
    adminLog(admin, "research-bench", run.id, model || "current research model");
    return { id: run.id, total: run.total };
  });

  /* v2.30 research plans: edit them, and give or take away a researcher's plan. */
  router.get("/api/admin/research/plans", (ctx) => { requireAdmin(ctx); return { plans: researchPlans(), subscriptions: subscriptionsOn(), trialDays: researchTrialDays() }; });
  router.put("/api/admin/research/plans", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 30_000);
    const plans = saveResearchPlans(b.plans || {});
    adminLog(admin, "research-plans", "", Object.keys(b.plans || {}).join(","));
    return { plans };
  });
  /* v2.33 free trials: the length for each category of user, and one person's trial. */
  router.get("/api/admin/trials", (ctx) => { requireAdmin(ctx); return { trials: allTrialDays() }; });
  router.put("/api/admin/trials", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 2_000);
    const trials = saveTrialDays(b.trials || b);
    adminLog(admin, "trial-days", "", trials.map((t) => `${t.id}=${t.days}`).join(","));
    return { trials };
  });
  router.post("/api/admin/users/:id/trial", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 1_000);
    const u = db.get("SELECT id, email FROM users WHERE id=?", ctx.params.id);
    if (!u) throw new HttpError(404, "No such account.");
    const days = Number(b.days), cat = String(b.category || "research");
    if (!Number.isFinite(days) || days < 0 || days > 365) throw new HttpError(400, "Trial days must be from 0 to 365.");
    let trial;
    if (cat === "research") trial = setResearchTrial(u.id, days);
    else if (cat === "business") { if (!globalThis.__simrahBusinessAdmin?.setTrial) throw new HttpError(503, "The Business workspace is not ready."); trial = globalThis.__simrahBusinessAdmin.setTrial(u.id, days); }
    else throw new HttpError(400, "Choose research or business.");
    adminLog(admin, "user-trial", u.id, `${u.email} · ${cat} · ${days} day(s)`);
    return { ok: true, trial };
  });
  router.get("/api/admin/users/:id/research-plan", (ctx) => {
    requireAdmin(ctx);
    const u = db.get("SELECT id, name, email, role, access, profile FROM users WHERE id=?", ctx.params.id);
    if (!u) throw new HttpError(404, "No such account.");
    return { access: researchAccess(u, { start: false }), history: researchSubsOf(u.id), plans: Object.values(researchPlans()) };
  });
  router.post("/api/admin/users/:id/research-plan", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 4_000);
    const u = db.get("SELECT id, name, email FROM users WHERE id=?", ctx.params.id);
    if (!u) throw new HttpError(404, "No such account.");
    let until = null;
    if (b.until) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.until));
      const t = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 22, 59, 59) : NaN;
      if (!Number.isFinite(t)) throw new HttpError(400, "Choose a valid end date.");
      until = new Date(t).toISOString();
    }
    const months = Math.max(0, Math.min(60, Number(b.months) || 0));
    const sub = grantResearchPlan(u.id, String(b.plan || ""), { until, days: Math.round((months || 1) * 30.44), interval: months >= 12 ? "year" : "month", source: "admin", by: admin.id, note: clip(b.note, 300) });
    adminLog(admin, "research-plan", u.id, `${u.email} · ${sub.plan} until ${sub.ends_at.slice(0, 10)}`);
    const emailed = b.email !== false;
    if (emailed) sendEnvPlanMail({ userId: u.id, env: "research", planId: sub.plan, until: sub.ends_at, by: "admin" });
    return { ok: true, sub, access: researchAccess(u, { start: false }) };
  });
  router.post("/api/admin/users/:id/research-plan/:sub/revoke", (ctx) => {
    const admin = requireAdmin(ctx);
    revokeResearchPlan(ctx.params.id, ctx.params.sub);
    adminLog(admin, "research-plan-revoke", ctx.params.id, ctx.params.sub);
    return { ok: true };
  });
  // v2.31 business plans from the Users page (all plan types in one place).
  router.post("/api/admin/users/:id/business-plan", async (ctx) => {
    const admin = requireAdmin(ctx); const b = await readJson(ctx.req, 2_000);
    const u = db.get("SELECT id, email FROM users WHERE id=? OR email=?", ctx.params.id, String(ctx.params.id).toLowerCase());
    if (!u) throw new HttpError(404, "No such account.");
    const biz = globalThis.__simrahBusinessAdmin; if (!biz) throw new HttpError(503, "The business workspace isn't running.");
    try { const r = biz.assign({ id: admin.id }, u.id, { plan: String(b.plan || ""), days: Math.max(1, Math.min(366, Math.round(Number(b.days) || 30))), reason: clip(b.reason, 300) || "Given from Administration → Users" }); adminLog(admin, "business-plan", u.id, `${u.email} · ${b.plan}`); return { ok: true, ...r }; }
    catch (e) { throw new HttpError(e.status || 400, e.message); }
  });
  router.get("/api/admin/research/summary", (ctx) => { requireAdmin(ctx); return { users: researchSummary(), plans: researchPlans() }; });

  router.get("/api/admin/research/projects", (ctx) => {
    requireAdmin(ctx);
    const q = clip(new URL(ctx.req.url, "http://x").searchParams.get("q"), 80).toLowerCase();
    const rows = db.all(`SELECT p.id, p.title, p.field, p.level, p.mode, p.stage, p.updated_at, p.user_id, u.name, u.email,
      (SELECT COUNT(*) FROM research_items i WHERE i.project_id=p.id) items,
      (SELECT COUNT(*) FROM research_log l WHERE l.project_id=p.id AND l.actor='simrah') simrah
      FROM research_projects p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.updated_at DESC LIMIT 200`);
    return { projects: q ? rows.filter((r) => `${r.title} ${r.name} ${r.email} ${r.field}`.toLowerCase().includes(q)) : rows };
  });

  router.get("/api/admin/research/projects/:id", (ctx) => {
    requireAdmin(ctx);
    const p = db.get("SELECT p.*, u.name, u.email FROM research_projects p LEFT JOIN users u ON u.id=p.user_id WHERE p.id=?", ctx.params.id);
    if (!p) throw new HttpError(404, "Project not found.");
    const items = db.all("SELECT id, kind, title, body, author, created_at FROM research_items WHERE project_id=? ORDER BY position", p.id);
    const log = db.all("SELECT at, actor, action, detail FROM research_log WHERE project_id=? ORDER BY at DESC LIMIT 60", p.id);
    return { ...p, meta: parse(p.meta, {}), items, log };
  });

  router.delete("/api/admin/research/projects/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    const p = db.get("SELECT id, title FROM research_projects WHERE id=?", ctx.params.id);
    if (!p) throw new HttpError(404, "Project not found.");
    db.tx(() => { db.run("DELETE FROM research_items WHERE project_id=?", p.id); db.run("DELETE FROM research_log WHERE project_id=?", p.id); db.run("DELETE FROM research_manuscript WHERE project_id=?", p.id); db.run("DELETE FROM research_layout WHERE project_id=?", p.id); db.run("DELETE FROM research_projects WHERE id=?", p.id); });
    adminLog(admin, "research-delete", p.id, p.title.slice(0, 80));
    return { ok: true };
  });
}
