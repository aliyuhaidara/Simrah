// v2.59 Simrah Work in the chat, and its administration.
//   POST /api/chat/work/stream      one message → tasks run side by side (tools and plugins first, the AI for the rest)
//   GET  /api/work/status           what this person can do here (the phone shows the Work switch from it)
//   /api/admin/work…                the switches, the policy, who has access, plugins installed from GitHub
// v3.6 There is one chat. A message that holds several jobs comes here by itself, and it follows the chat's own rules: the
// words an administrator blocked, the plan's daily messages, files with a plan, and the person's answer language and style.
// Unrestricted chat stays off until an administrator switches it on (for everyone, or for chosen people).
import { READ_ONLY, terminalInput, TERMINAL_HELP } from "../../public/js/code/agentTools.js";
import { db } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { aiEnabled, config } from "../config.js";
import { billingOn, FEATURES, featureOn, getFeatures, saveFeatures } from "../control.js";
import { readAccess, unlimited } from "../access.js";
import { AiError, completeFull, completeJsonFull } from "../engine/ai.js";
import { getIdempotent, idempotencyKey, putIdempotent } from "../engine/idempotency.js";
import { freeAnswer } from "../chatFree.js";
import { builtinCatalogue } from "../work/builtins.js";
import { runWork } from "../work/engine.js";
import { PluginError, searchGithub } from "../work/plugins.js";
import { buildCatalogue } from "../work/catalogue.js";
import { evaluateSource } from "../work/discovery.js";
import { routeStats } from "../work/routelog.js";
import { noteWorkRun, pluginManager, saveWorkPolicy, workAiToday, workPolicy, workSummary } from "../work/policy.js";
import { chatPolicy, prefsOf, replyLang, styleLine } from "./chat.js";
import { planOf } from "../plans.js";
import { workDeny } from "../envAccess.js";
import { pageImage } from "./docs.js";
import { requestSimcode } from "../simcodeBridge.js";
import { getProject } from "../projects.js";
import { makeProjectTool, projectBrief } from "../projectAgent.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").slice(0, n);
const asHttp = (e) => (e instanceof PluginError ? new HttpError(e.status || 400, e.message) : e);

export function registerWork(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const gate = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("chat", user) || !chatPolicy().enabled) throw new HttpError(404, "Simrah AI is switched off by an administrator.");
    return user;
  };

  router.get("/api/work/status", (ctx) => {
    const user = requireUser(ctx), pol = workPolicy();
    const plugins = pol.plugins ? pluginManager().tools().map((t) => ({ key: t.key, label: t.label, plugin: t.pluginName })) : [];
    return { work: featureOn("work", user), unrestricted: featureOn("unrestrictedChat", user), tools: builtinCatalogue(workDeny(user)), plugins, maxTasks: pol.maxTasks, maxParallel: pol.maxParallel, ai: aiEnabled() };
  });

  router.post("/api/chat/work/stream", async (ctx) => {
    const user = gate(ctx), b = await readJson(ctx.req, 9_000_000);
    const projectId = clip(b.projectId ?? b.project_id ?? "", 80).trim();
    const project = projectId ? getProject(user, projectId) : null; // ownership is enforced here; 404 for anyone else's project
    const projectMode = !!project;
    const codingAgent = b.codingAgent === true && !projectMode;
    const allowed = projectMode ? (featureOn("work", user) || featureOn("codingAgent", user)) : codingAgent ? featureOn("codingAgent", user) : featureOn("work", user);
    if (!allowed) throw new HttpError(403, projectMode ? "Work isn't switched on for your account. Ask your administrator." : codingAgent ? "Coding Agent isn't switched on for your account. Ask your administrator." : "Work isn't switched on for your account. Send one job at a time, or ask your administrator.");
    const pol = workPolicy();
    const unr = b.unrestricted === true && featureOn("unrestrictedChat", user);
    const msgs = (Array.isArray(b.messages) ? b.messages : []).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: clip(m.content, unr ? 30_000 : 8000) })).filter((m) => m.content.trim());
    const last = msgs[msgs.length - 1]; if (!last || last.role !== "user") throw new HttpError(400, "Tell me what to do.");
    const planOnly = projectMode ? /^\s*\/plan\b/i.test(last.content) : codingAgent && /^\s*\/plan\b/i.test(last.content); // read only until the person approves
    const rules = chatPolicy(), lower = last.content.toLowerCase();
    if (!unr && (rules.blocked || []).some((w) => w && lower.includes(w))) throw new HttpError(400, "I can't help with that here. Is there something else I can do for you?");
    // Idempotency: a retried/offline-resent chargeable request with the same key replays its finished result.
    const ikey = idempotencyKey(b.idempotencyKey, "work");
    if (ikey) {
      const hit = getIdempotent(user.id, ikey);
      if (hit?.end) {
        const res = ctx.res;
        res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", "X-Content-Type-Options": "nosniff" });
        const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + "\n"); };
        line({ t: "s", v: "Continuing…" });
        const reply = String(hit.end.reply || "");
        for (let i = 0; i < reply.length; i += 500) line({ t: "d", v: reply.slice(i, i + 500) });
        line({ t: "end", ...hit.end, replayed: true });
        res.end(); return;
      }
    }
    const plan = planOf(user), unl = unr || unlimited(user) || user.role === "admin" || !!(plan.unlimited || plan.organizationWallet), allow = plan.allow || {};
    if (!unl && !allow.chatFiles && aiEnabled() && ((Array.isArray(b.attachments) && b.attachments.length) || projectMode)) throw new HttpError(402, "Simrah reading your files and photos comes with a Simrah pass. Phone tools (compress, convert, PDF) still work without one.", { upgrade: billingOn() });
    const files = (Array.isArray(b.attachments) ? b.attachments : []).filter((a) => a && a.text).slice(0, unr ? 10 : 4).map((a) => ({ name: clip(a.name, 120), text: String(a.text).slice(0, unr ? 300_000 : 60_000) }));
    // v2.61 photos and scanned pages: the AI looks at the picture itself
    for (const a of (Array.isArray(b.attachments) ? b.attachments : []).filter((x) => x && !x.text && x.image).slice(0, unr ? 8 : 4)) { const image = pageImage(a.image); if (image) files.push({ name: clip(a.name, 120), image }); }

    const res = ctx.res;
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", "X-Content-Type-Options": "nosniff" });
    const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + "\n"); };
    const beat = setInterval(() => line({ t: "k" }), 15_000); res.once("close", () => clearInterval(beat)); res.once("finish", () => clearInterval(beat));
    const stop = new AbortController(); res.once("close", () => { if (!res.writableFinished) stop.abort(); });
    line({ t: "s", v: "Planning the work…" });

    // The AI step, only when a task needs it. The person's own daily Work allowance and the app's monthly budget both apply.
    // v3.6 the plan's daily messages count here too, so a list of jobs is never a way round them.
    const asks = db.get("SELECT asks FROM chat_daily WHERE day=? AND user_id=?", new Date().toISOString().slice(0, 10), user.id)?.asks || 0;
    const left = Math.min(unl || !pol.dailyAiCalls ? Infinity : pol.dailyAiCalls - workAiToday(user.id), unl ? Infinity : (allow.chatDay ?? 15) - asks, unr || !(rules.dailyLimit > 0) ? Infinity : rules.dailyLimit - asks);
    let spentNow = 0;
    const ai = aiEnabled() ? {
      text: async (o) => {
        assertBudget();
        const r = await completeFull({ purpose: "chat", task: (codingAgent || projectMode) ? `coding-agent-${o.task || "work"}` : o.task, userId: user.id, maxTokens: o.maxTokens, model: (codingAgent || projectMode) && pol.codingModel ? pol.codingModel : "", fast: !(codingAgent || projectMode) && !unr && o.fast && !!config.ai.fastModel, system: o.system, messages: o.messages, reasoningEffort: !unr && o.fast ? "minimal" : "", signal: stop.signal });
        return { text: String(r.text || ""), sources: r.sources || [] };
      },
      json: async (o) => {
        assertBudget();
        const r = await completeJsonFull({ purpose: "chat", task: (codingAgent || projectMode) ? `coding-agent-${o.task || "work"}` : o.task, userId: user.id, maxTokens: o.maxTokens, fast: !(codingAgent || projectMode) && !unr && o.fast && !!config.ai.fastModel, system: o.system, messages: o.messages, reasoningEffort: unr || !o.fast ? "" : "minimal", timeoutMs: o.maxTokens > 4000 ? 150_000 : 90_000, signal: stop.signal }, 1);
        return r.data;
      },
    } : null;
    const manager = pol.plugins ? pluginManager() : null;
    const plugins = manager && (codingAgent || projectMode) ? { tools: () => manager.tools("chat"), matchTool: (text) => manager.matchTool(text, "chat"), playbooksFor: (text) => manager.playbooksFor(text, "chat"), runTool: (...args) => manager.runTool(...args) } : manager;
    const projectTool = projectMode ? makeProjectTool(user, projectId, { planOnly }) : null;
    const projectInfo = projectMode ? projectBrief(user, projectId, { query: last.content, maxBytes: unr ? 90_000 : 40_000, maxFiles: unr ? 12 : 8 }) : null;
    const deps = {
      ai, who: { name: user.name, email: user.email, phone: user.profile?.phone || user.phone || "", org: user.profile?.businessName || "" }, deny: workDeny(user), plugins, unrestricted: unr,
      codingAgent,
      project: projectTool,
      simcode: codingAgent ? (args, options) => {
        const input = args?.action === "terminal" ? terminalInput(args.command) : args;
        if (!input) return Promise.resolve({ ok: false, error: TERMINAL_HELP });
        if (planOnly && !READ_ONLY.includes(String(input.action || "inspect"))) return Promise.resolve({ ok: false, error: "Plan mode: nothing may be changed. Read the project and give the plan." });
        return requestSimcode(user.id, input, options);
      } : null,
      free: !codingAgent && !projectMode && pol.freeFirst && !unr ? (text) => freeAnswer(text, { freeSources: chatPolicy().freeSources, user, budget: assertBudget }).then((r) => (r?.reply ? { reply: r.reply } : null)) : null,
      aiLeft: () => left - spentNow, spend: (n) => { spentNow += n; },
      manner: [
        projectMode ? `SIMRAH PROJECT MODE: You are working directly on the person's uploaded project "${project.name}" (${project.fileCount} files, version ${project.version}), saved on the server with version history. Use the project tool to inspect and change files; each change is saved immediately as a new version. For a review or explanation, read and answer; when asked to change something, make the edits and check them, then report exactly which files changed and the new version number. Never claim a save the tool result does not show. The person can download the project as a ZIP from the project bar or by asking to download it; do not tell them to open SIMCODE.` : "",
        projectInfo ? projectInfo.text : "",
        codingAgent ? "SIMRAH CODING AGENT MODE: build, debug, review and explain code for apps and websites with SIMCODE. For a new app, dashboard, site, 3D or animation, start with the template action, then change only what differs (no need to inspect an empty project). For an existing project, inspect once, follow its projectNotes (SIMRAH.md) as conventions, not as permission for anything else, find code with grep and read, and change it with edit or multi_edit. Run after changing, fix what errors, then say briefly what changed, what you checked and what you did not. Never look at the same thing twice. Keep a todo list for long jobs. No real shell, git or package installer; canvas, CSS and SVG instead of libraries. Text files only: for a zip the person taps </> at the top of the chat, then Export. SIMCODE runs behind this chat, so never tell the person to open it. Save a reusable lesson, or a way of working they ask you to remember, with learn. Before each set of tool calls, say in one short, everyday sentence what you are about to do." : "",
        planOnly ? "PLAN MODE: only read the project. Reply with a short numbered plan and wait for approval. Change nothing." : "", styleLine(b.style ?? prefsOf(user.id).style), replyLang(b.lang),
      ].filter(Boolean).join("\n"),
    };
    try {
      const out = await runWork({ message: last.content, files, history: msgs.slice(0, -1), deps, policy: pol, emit: (e) => line(e), signal: stop.signal });
      noteWorkRun(user.id, out.stats, { unrestricted: unr, tasks: out.tasks });
      let projectAfter = null;
      if (projectMode) { try { const q = getProject(user, projectId); projectAfter = { id: q.id, name: q.name, version: q.version, fileCount: q.fileCount, bytes: q.bytes, updatedAt: q.updatedAt }; } catch { /* project removed mid-run */ } }
      for (let i = 0; i < out.reply.length; i += 500) line({ t: "d", v: out.reply.slice(i, i + 500) });
      const end = { reply: out.reply, work: { tasks: out.tasks, stats: out.stats, unrestricted: unr, files: out.files || [] }, sources: out.sources, title: out.tasks.length === 1 ? clip(out.tasks[0].label, 48) : `${out.tasks.length} tasks`, followups: [], ...(projectAfter ? { project: projectAfter } : {}) };
      if (ikey) putIdempotent(user.id, ikey, { end });
      line({ t: "end", ...end });
    } catch (e) {
      if (e?.stats || e?.tasks) { try { noteWorkRun(user.id, { tasks: e.tasks?.length || 0, aiCalls: spentNow }, { unrestricted: unr, tasks: e.tasks || null }); } catch { /* counts are optional */ } }
      const friendly = e instanceof HttpError ? e.message : e instanceof AiError && /cooling down|took too long|budget has been used|out of credit|paused|isn't configured|provider is unavailable/i.test(e.message) ? e.message : "Simrah couldn't finish that just now. Try again in a moment.";
      line({ t: "err", error: stop.signal.aborted || e?.cancelled ? "Stopped." : clip(friendly, 300) });
    }
    res.end();
  });

  /* ---------- administrators ---------- */
  const people = (ids = null) => {
    const rows = ids ? db.all(`SELECT id, name, email, role, access FROM users WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids) : db.all("SELECT id, name, email, role, access FROM users WHERE access LIKE '%\"work\"%' OR access LIKE '%\"unrestrictedChat\"%' OR access LIKE '%\"analystInChat\"%' LIMIT 300");
    return rows.map((u) => { const a = readAccess(u); return { id: u.id, name: u.name, email: u.email, role: u.role, work: a.features.work ?? null, unrestrictedChat: a.features.unrestrictedChat ?? null, analystInChat: a.features.analystInChat ?? null }; })
      .filter((u) => ids || u.work !== null || u.unrestrictedChat !== null || u.analystInChat !== null);
  };
  router.get("/api/admin/work", (ctx) => {
    requireAdmin(ctx);
    const f = getFeatures(), m = pluginManager();
    const models = [...new Set([config.ai.model, config.ai.fastModel, config.ai.solveModel].filter(Boolean))];
    return { policy: workPolicy(), modelOptions: models.map((id) => ({ id, label: id === config.ai.model ? `${id} · Main` : id === config.ai.fastModel ? `${id} · Fast` : `${id} · Solve` })), everyone: { work: !!f.work, unrestrictedChat: !!f.unrestrictedChat, pocketAi: !!f.pocketAi, analystInChat: !!f.analystInChat }, labels: { work: FEATURES.work.label, unrestrictedChat: FEATURES.unrestrictedChat.label },
      grants: people(), plugins: m.list(), sandbox: m.sandboxAvailable(), node: process.version, tools: builtinCatalogue(), usage: workSummary(30), ai: aiEnabled(),
      // v4.0 what Simrah can do in one view, and how each route has actually performed
      catalogue: buildCatalogue({ plugins: m }), routes: routeStats(30) };
  });
  router.put("/api/admin/work", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 20_000);
    if (b.policy && typeof b.policy === "object") saveWorkPolicy(b.policy);
    if (b.everyone && typeof b.everyone === "object") {
      const patch = {}; for (const k of ["work", "unrestrictedChat", "pocketAi", "analystInChat"]) if (typeof b.everyone[k] === "boolean") patch[k] = b.everyone[k];
      if (Object.keys(patch).length) { saveFeatures(patch); adminLog(admin, "work-switch", "", Object.entries(patch).map(([k, v]) => `${k}:${v ? "on" : "off"} for everyone`).join(", ")); }
    }
    const f = getFeatures();
    return { policy: workPolicy(), everyone: { work: !!f.work, unrestrictedChat: !!f.unrestrictedChat, pocketAi: !!f.pocketAi, analystInChat: !!f.analystInChat } };
  });
  /** Find people to give (or take away) Work or Unrestricted chat. The switch itself is PUT /api/admin/users/:id/access. */
  router.get("/api/admin/work/people", (ctx) => {
    requireAdmin(ctx);
    const q = clip(ctx.url.searchParams.get("q"), 80).trim().toLowerCase();
    if (q.length < 2) return { people: people() };
    const rows = db.all("SELECT id FROM users WHERE role!='admin' AND (lower(name) LIKE ? OR lower(email) LIKE ?) ORDER BY name LIMIT 20", `%${q}%`, `%${q}%`);
    return { people: rows.length ? people(rows.map((r) => r.id)) : [] };
  });

  router.post("/api/admin/work/plugins/install", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 4_000);
    if (!workPolicy().githubInstall) throw new HttpError(403, "Installing from GitHub is switched off in the Work settings.");
    try {
      const p = await pluginManager().installGithub(clip(b.source, 300), { by: admin.email || admin.id });
      adminLog(admin, "work-plugin-install", p.id, `${p.source?.repo || ""}@${p.source?.ref || ""} ${p.updated ? "(update)" : ""}`.trim());
      return { plugin: p };
    } catch (e) { throw asHttp(e); }
  });
  router.post("/api/admin/work/plugins/:id/enable", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 1_000);
    try { const p = pluginManager().setEnabled(ctx.params.id, b.enabled === true); adminLog(admin, "work-plugin-toggle", p.id, p.enabled ? "enabled" : "disabled"); return { plugin: p }; } catch (e) { throw asHttp(e); }
  });
  /* v2.63 plugins in Simrah Chat as well as Work: where each one is used, and finding plugins on GitHub */
  router.post("/api/admin/work/plugins/:id/scope", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 1_000);
    try { const p = pluginManager().setScope(ctx.params.id, { chat: typeof b.chat === "boolean" ? b.chat : undefined, work: typeof b.work === "boolean" ? b.work : undefined }); adminLog(admin, "work-plugin-scope", p.id, `chat ${p.scope.chat ? "on" : "off"}, work ${p.scope.work ? "on" : "off"}`); return { plugin: p }; } catch (e) { throw asHttp(e); }
  });
  router.get("/api/admin/work/plugins/search", async (ctx) => {
    requireAdmin(ctx);
    try { return { results: await searchGithub(ctx.url.searchParams.get("q") || "") }; } catch (e) { throw asHttp(e); }
  });
  /** v4.0 Judge a GitHub project before installing it: metadata only, nothing downloaded or run. */
  router.post("/api/admin/work/plugins/evaluate", async (ctx) => {
    requireAdmin(ctx); const b = await readJson(ctx.req, 4_000);
    try { return { report: await evaluateSource(clip(b.source, 300), { catalogue: buildCatalogue({ plugins: pluginManager() }) }) }; } catch (e) { throw asHttp(e); }
  });
  /** What this person's plugins offer in Chat (shown in the chat's plugin list). */
  router.get("/api/chat/plugins", (ctx) => {
    requireUser(ctx);
    if (!workPolicy().plugins) return { plugins: [] };
    const m = pluginManager();
    return { plugins: m.list().filter((p) => p.enabled && p.scope.chat).map((p) => ({ id: p.id, name: p.name, description: p.description, tools: p.tools.map((t) => t.label), playbooks: p.playbooks.map((b) => b.name) })) };
  });
  router.delete("/api/admin/work/plugins/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    try { pluginManager().remove(ctx.params.id); adminLog(admin, "work-plugin-remove", ctx.params.id, "removed"); return { ok: true }; } catch (e) { throw asHttp(e); }
  });
  router.post("/api/admin/work/plugins/:id/test", async (ctx) => {
    requireAdmin(ctx); const b = await readJson(ctx.req, 20_000);
    const key = `${String(ctx.params.id).slice(0, 40)}.${clip(b.tool, 40)}`;
    const started = Date.now();
    try { const r = await pluginManager().runTool(key, { task: clip(b.task, 2000) || "test", files: [] }); return { ok: true, ms: Date.now() - started, ...r }; }
    catch (e) { return { ok: false, ms: Date.now() - started, error: clip(e.message, 300) }; }
  });
}
