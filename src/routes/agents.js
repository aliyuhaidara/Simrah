// v3.16 Transformation APIs: agent selection, project conversations/messages, Project Library, tasks/activity,
// central orchestrator streaming route and Super Admin architecture controls (agents, providers, tools, config versions).
import { config, aiEnabled } from "../config.js";
import { HttpError, readBody, readJson, securityHeaders } from "../http.js";
import { db } from "../db.js";
import { billingOn, featureOn } from "../control.js";
import { completeFull, completeJsonFull } from "../engine/ai.js";
import { planOf } from "../plans.js";
import { unlimited } from "../access.js";
import { workPolicy, noteWorkRun } from "../work/policy.js";
import { chatPolicy } from "./chat.js";
import { researchChat } from "./research.js";
import { LIMITS, archiveProject, createProject, getProject, listFiles, listProjects, projectAudit, projectUsage, updateProject } from "../projects.js";
import {
  appendMessage, createConversation, deleteConversation, ensureConversation, getConversation, listConversations, listMessages, updateConversation, validateAgentChoice,
} from "../projectConversations.js";
import {
  DEFAULT_FOLDERS, cleanFolder, cleanName, copyItem, createFolder, deleteItem, exportArchive, extractLibraryItem, getItem, importArchive, libraryStats, listFolders, listItemVersions, listItems, moveItem, previewItem, putFile, readItemRaw, renameItem, restoreItemVersion,
} from "../projectLibrary.js";
import { projectRuns, projectTasks, recoverStaleRuns } from "../agents/runtime.js";
import { availableAgents, configHistory, discardDraft, getAgent, getDraft, listAgents, publishDraft, rollbackConfig, saveDraft, ensurePublished } from "../agents/registry.js";
import { agentsForTool, compactTool, listSkills, listTools } from "../agents/tools.js";
import { describeProviders, makeAiAdapter } from "../agents/providers.js";
import { availableWorkflows, cancelWorkflowRun, discardWorkflowDraft, dryRunWorkflow, ensureWorkflowsPublished, getWorkflow, getWorkflowDraft, getWorkflowRun, listWorkflowRuns, listWorkflows, publishWorkflowDraft, rollbackWorkflowConfig, runWorkflow, saveWorkflowDraft, workflowHistory } from "../workflows.js";
import { approveWorkflowRun, orchestrate, runAgentStep, runToolStep } from "../agents/orchestrator.js";
import { getAgentControls, saveAgentControls, activeRunCount } from "../agents/control.js";
import { spanStats, recentSpans, listRunSpans } from "../agents/traces.js";
import { cacheStats as toolCacheStats } from "../agents/toolCache.js";
import { analyticsReport } from "../analytics.js";
import { listSkillManifests, reviewSkill, registerSkillManifest, setSkillInstallation, rollbackSkill } from "../skills/governance.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, n);
const MB = 1048576;
const disposition = (kind, name) => {
  const ascii = String(name || "file").replace(/[^\x20-\x7e]/g, "_").replace(/[\\"/\r\n]/g, "_").slice(0, 120) || "file";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(String(name || ascii))}`;
};
const today = () => new Date().toISOString().slice(0, 10);
const bump = (userId, field) => db.run(`INSERT INTO chat_daily (day, user_id, ${field}) VALUES (?,?,1) ON CONFLICT(day, user_id) DO UPDATE SET ${field}=${field}+1`, today(), userId);

export function registerAgents(router, { requireUser, requireAdmin, adminLog, assertBudget, noteAsk }) {
  ensurePublished();
  ensureWorkflowsPublished();
  try { recoverStaleRuns({ olderThanMs: 30 * 60_000 }); } catch { /* recovery is best effort */ }

  /* ---------- agents available to this user / project ---------- */
  router.get("/api/agents", (ctx) => {
    const user = requireUser(ctx);
    const pid = String(ctx.url.searchParams.get("projectId") || "").trim();
    const project = pid ? getProject(user, pid) : null;
    const agents = availableAgents(user, { project: !!project }).map((a) => ({ id: a.id, name: a.name, description: a.description, capabilities: a.capabilities, mode: a.mode, priority: a.priority }));
    for (const w of availableWorkflows(user)) agents.push({ id: `workflow:${w.id}`, name: `Workflow: ${w.name}`, description: w.description || `Admin-defined workflow (${w.nodes.length} step${w.nodes.length === 1 ? "" : "s"}).`, capabilities: ["workflow"], mode: "workflow", priority: 10, kind: "workflow" });
    return { agents, defaultAgent: project?.defaultAgent || "auto", automatic: { id: "auto", name: "Automatic", description: "Simrah chooses the best available agent or agents for each request." } };
  });

  /* ---------- project settings, overview, activity, tasks ---------- */
  router.patch("/api/projects/:id", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, b = await readJson(ctx.req, 16_000);
    const patch = {};
    for (const k of ["name", "description", "instructions"]) if (b[k] != null) patch[k] = clip(b[k], k === "instructions" ? 4000 : k === "name" ? 80 : 400);
    if (b.defaultAgent != null) patch.defaultAgent = validateAgentChoice(user, b.defaultAgent, { project: true });
    return { project: updateProject(user, id, patch), usage: projectUsage(user) };
  });
  router.post("/api/projects/:id/archive", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 2_000).catch(() => ({}));
    return { project: archiveProject(user, ctx.params.id, b.archived !== false) };
  });
  router.get("/api/projects/:id/overview", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, withArchived = ctx.url.searchParams.get("archived") === "1";
    const project = getProject(user, id);
    const conversations = listConversations(user, id);
    const tasks = projectTasks(user, id, 25);
    const runs = projectRuns(user, id, 10);
    const stats = libraryStats(user, id);
    const recentFiles = listItems(user, id, { limit: 6, sort: "updated", dir: "desc" }).items;
    return {
      project, conversations, tasks, runs, library: stats, recentFiles,
      files: listFiles(user, id).slice(0, 50), versions: project.version,
      audit: projectAudit(user, id).slice(0, 20), usage: projectUsage(user),
      agents: availableAgents(user, { project: true }).map((a) => ({ id: a.id, name: a.name, description: a.description })),
      ...(withArchived ? { archived: listProjects(user, { includeArchived: true }).filter((p) => p.archivedAt) } : {}),
    };
  });
  router.get("/api/projects/:id/activity", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    getProject(user, id);
    return { audit: projectAudit(user, id), runs: projectRuns(user, id, 40), tasks: projectTasks(user, id, 50), conversations: listConversations(user, id) };
  });
  router.get("/api/projects/:id/tasks", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    getProject(user, id);
    return { tasks: projectTasks(user, id, Number(ctx.url.searchParams.get("limit")) || 100), runs: projectRuns(user, id, 20) };
  });

  /* ---------- move an ordinary chat into a Project with its recent messages preserved ---------- */
  router.post("/api/projects/from-chat", async (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("projects", user)) throw new HttpError(403, "Projects aren't switched on for your account.");
    const b = await readJson(ctx.req, 2_000_000);
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-60).map((m) => ({ role: m?.role === "assistant" ? "assistant" : "user", content: clip(m?.content, 20000), id: clip(m?.id, 80) })).filter((m) => m.content);
    if (!msgs.length) throw new HttpError(400, "There are no messages to move into a project.");
    const firstUser = msgs.find((m) => m.role === "user")?.content.replace(/\s+/g, " ") || "";
    const name = clip(b.name, 80) || clip(firstUser, 60) || "Project from chat";
    const description = clip(b.description, 400) || clip(firstUser, 200);
    const instructions = clip(b.instructions, 4000);
    const project = createProject(user, { name, description, instructions, source: "chat", conversationId: clip(b.chatId, 120) || null });
    const conv = ensureConversation(user, project.id, null);
    let imported = 0;
    const title = clip(b.title, 120);
    for (const m of msgs) {
      if (!m.content.trim()) continue;
      appendMessage(user, project.id, conv.id, { role: m.role, content: m.content, meta: { importedFromChat: true, ...(m.id ? { originalId: m.id } : {}) }, title: imported ? "" : (title && title !== "New chat" ? title : "") });
      imported++;
    }
    return { project: getProject(user, project.id), conversation: getConversation(user, project.id, conv.id), importedMessages: imported };
  });

  /* ---------- project conversations ---------- */
  router.get("/api/projects/:id/conversations", (ctx) => {
    const user = requireUser(ctx), projectId = ctx.params.id;
    const project = getProject(user, projectId);
    return { conversations: listConversations(user, projectId), defaultAgent: project.defaultAgent || "auto" };
  });
  router.post("/api/projects/:id/conversations", async (ctx) => {
    const user = requireUser(ctx), projectId = ctx.params.id, b = await readJson(ctx.req, 8_000).catch(() => ({}));
    const conversation = createConversation(user, projectId, { title: clip(b.title, 120), agentId: b.agentId ?? "auto" });
    return { conversation };
  });
  router.get("/api/projects/:id/conversations/:cid", (ctx) => {
    const user = requireUser(ctx);
    return { conversation: getConversation(user, ctx.params.id, ctx.params.cid) };
  });
  router.patch("/api/projects/:id/conversations/:cid", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 8_000);
    return { conversation: updateConversation(user, ctx.params.id, ctx.params.cid, { title: b.title, agentId: b.agentId }) };
  });
  router.delete("/api/projects/:id/conversations/:cid", (ctx) => {
    const user = requireUser(ctx);
    return deleteConversation(user, ctx.params.id, ctx.params.cid);
  });
  router.get("/api/projects/:id/conversations/:cid/messages", (ctx) => {
    const user = requireUser(ctx);
    return listMessages(user, ctx.params.id, ctx.params.cid, { limit: Number(ctx.url.searchParams.get("limit")) || 200 });
  });

  /* ---------- central orchestrator streaming route for project conversations ---------- */
  router.post("/api/projects/:id/conversations/:cid/messages/stream", async (ctx) => {
    const user = requireUser(ctx), projectId = ctx.params.id, cid = ctx.params.cid;
    if (!featureOn("chat", user) || !chatPolicy().enabled) throw new HttpError(404, "Simrah AI is switched off by an administrator.");
    if (!featureOn("projects", user)) throw new HttpError(403, "Projects aren't switched on for your account.");
    const b = await readJson(ctx.req, 9_000_000);
    const message = clip(b.message ?? b.content ?? "", 60_000);
    if (!message) throw new HttpError(400, "Type a message.");
    const project = getProject(user, projectId); // ownership
    const conv = ensureConversation(user, projectId, cid);
    let requestedAgent = clip(b.agent ?? b.agentId ?? "auto", 40) || "auto";
    if (requestedAgent === "auto" && b.workflowId) requestedAgent = `workflow:${clip(b.workflowId, 40)}`;
    if (requestedAgent !== "auto") {
      const chosen = validateAgentChoice(user, requestedAgent, { project: true });
      if (!chosen.startsWith("workflow:") && !availableAgents(user, { project: true }).some((a) => a.id === chosen)) throw new HttpError(400, "That agent isn't registered or is not available for this account.");
      requestedAgent = chosen;
    }
    const rules = chatPolicy(), lower = message.toLowerCase();
    if ((rules.blocked || []).some((w) => w && lower.includes(w))) throw new HttpError(400, "I can't help with that here. Is there something else I can do for you?");
    const pol = workPolicy();
    const plan = planOf(user), unl = unlimited(user) || user.role === "admin" || !!(plan.unlimited || plan.organizationWallet), allow = plan.allow || {};
    const asks = db.get("SELECT asks FROM chat_daily WHERE day=? AND user_id=?", today(), user.id)?.asks || 0;
    if (!unl && asks >= (allow.chatDay ?? 15)) throw new HttpError(402, `That's your ${allow.chatDay ?? 15} Simrah AI messages for today on ${plan.name}. Chat resets tomorrow.${billingOn() ? " A Simrah pass lets you carry on now." : ""}`, { upgrade: billingOn() });
    if (!unl && rules.dailyLimit > 0 && asks >= rules.dailyLimit) throw new HttpError(429, `You've reached today's ${rules.dailyLimit} chat messages. Chat resets tomorrow.`);
    const rawFiles = Array.isArray(b.files) ? b.files : Array.isArray(b.attachments) ? b.attachments : [];
    const files = rawFiles.filter((f) => f && typeof f === "object").slice(0, 10).map((f) => ({ name: clip(f.name, 120), ...(f.text != null ? { text: String(f.text).slice(0, unl ? 300_000 : 60_000) } : {}), ...(f.image ? { image: f.image } : {}) }));
    if (!unl && !allow.chatFiles && aiEnabled() && files.some((f) => f.text)) throw new HttpError(402, "Simrah reading your files and photos comes with a Simrah pass. Library files and project tools still work without one.", { upgrade: billingOn() });
    const res = ctx.res;
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", "X-Content-Type-Options": "nosniff" });
    const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + "\n"); };
    const beat = setInterval(() => line({ t: "k" }), 15_000); res.once("close", () => clearInterval(beat)); res.once("finish", () => clearInterval(beat));
    const stop = new AbortController(); res.once("close", () => { if (!res.writableFinished) stop.abort(); });
    line({ t: "s", v: "Planning the task…" });
    const left = Math.min(unl || !pol.dailyAiCalls ? Infinity : pol.dailyAiCalls - (db.get("SELECT ai_calls n FROM work_daily WHERE day=? AND user_id=?", today(), user.id)?.n || 0), unl ? Infinity : (allow.chatDay ?? 15) - asks);
    let spentNow = 0;
    const ai = aiEnabled() ? {
      text: async (o) => {
        assertBudget();
        if (left - spentNow <= 0) throw new HttpError(429, "You have used today's AI messages. Jobs Simrah does with her own tools still work, and the AI is back tomorrow.");
        spentNow++;
        const r = await completeFull({ purpose: "chat", task: `coding-agent-${o.task || "work"}`, userId: user.id, maxTokens: o.maxTokens, model: pol.codingModel || "", fast: false, system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? "minimal", signal: stop.signal });
        return { text: String(r.text || ""), sources: r.sources || [] };
      },
      json: async (o) => {
        assertBudget();
        if (left - spentNow <= 0) throw new HttpError(429, "You have used today's AI messages.");
        spentNow++;
        const r = await completeJsonFull({ purpose: "chat", task: `coding-agent-${o.task || "work"}`, userId: user.id, maxTokens: o.maxTokens, fast: !!o.fast, system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? "minimal", timeoutMs: o.timeoutMs || 60_000, signal: stop.signal }, 1);
        return r.data || {};
      },
    } : null;
    try {
      const out = await orchestrate({
        user, projectId, conversationId: conv.id, message, files, manualAgent: requestedAgent, web: b.web === true,
        signal: stop.signal, emit: (e) => { if (!e || !e.t) return; if (e.t === "agent" && e.phase) line({ t: "s", v: agentSay(e) }); else line(e); },
        deps: { ai, aiEnabled: aiEnabled(), assertBudget, researchChat, planAi: aiEnabled() ? ai : null },
      });
      if (out.tasks?.length) { try { noteWorkRun(user.id, { ...(out.stats || {}), tasks: out.tasks.length, aiCalls: out.stats?.aiCalls ?? spentNow }, { unrestricted: false, tasks: out.tasks }); } catch { /* counts optional */ } }
      else if (out.agents?.some((id) => id === "research")) { bump(user.id, "asks"); if (noteAsk) noteAsk(user.id); }
      for (let i = 0; i < out.reply.length; i += 500) line({ t: "d", v: out.reply.slice(i, i + 500) });
      const end = { reply: out.reply, agents: out.agents, mode: out.mode, plan: out.plan, status: out.status, runId: out.runId, tasks: out.tasks, artifacts: out.artifacts, sources: out.sources, conversation: out.conversation, workflow: out.workflow || undefined, research: out.agents.includes("research") || undefined, userMessage: out.userMessage, assistantMessage: out.assistantMessage };
      line({ t: "end", ...end });
    } catch (e) {
      const friendly = stop.signal.aborted || e?.cancelled ? "Stopped." : e instanceof HttpError ? e.message : /cooling down|took too long|budget has been used|out of credit|paused|isn't configured|provider is unavailable/i.test(String(e?.message || "")) ? e.message : "Simrah couldn't finish that just now. Try again in a moment.";
      line({ t: "err", error: clip(friendly, 300) });
    }
    res.end();
  });

  /* ---------- Project Library ---------- */
  router.get("/api/projects/:id/library", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, sp = ctx.url.searchParams;
    const folderParam = sp.has("folder") ? sp.get("folder") : undefined;
    const q = clip(sp.get("q") || "", 80);
    const res = listItems(user, id, {
      folder: q && !sp.has("folder") ? undefined : folderParam,
      q, category: clip(sp.get("category") || "", 30), type: clip(sp.get("type") || "", 20),
      sort: clip(sp.get("sort") || "updated", 20), dir: sp.get("dir") === "asc" ? "asc" : "desc",
      limit: Number(sp.get("limit")) || 100, offset: Number(sp.get("offset")) || 0,
    });
    const fl = listFolders(user, id);
    return { ...res, counts: fl.counts, defaultFolders: DEFAULT_FOLDERS, stats: libraryStats(user, id) };
  });
  router.post("/api/projects/:id/library/folder", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 4_000);
    return createFolder(user, ctx.params.id, b.folder ?? b.name);
  });
  router.post("/api/projects/:id/library/upload", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, sp = ctx.url.searchParams;
    const buf = await readBody(ctx.req, LIMITS.fileBytes + 1);
    const name = clip(sp.get("name") || ctx.req.headers["x-file-name"] || "file", 180);
    const folder = sp.has("folder") ? sp.get("folder") : null;
    const item = putFile(user, id, { folder, name, data: buf, mime: clip(sp.get("mime") || ctx.req.headers["content-type"] || "", 100), category: clip(sp.get("category") || "", 20), source: "upload", conversationId: clip(sp.get("conversation") || "", 120) || null, agentId: "" });
    if (item.extraction.status === "pending") extractLibraryItem(user, id, item.id).catch(() => {});
    return { item, usage: projectUsage(user) };
  });
  router.post("/api/projects/:id/library/:itemId/extract", async (ctx) => {
    const user = requireUser(ctx);
    let b = {}; try { b = await readJson(ctx.req, 4_000); } catch { b = {}; }
    const allowAi = b.ai === true;
    if (allowAi) {
      if (!aiEnabled()) throw new HttpError(409, "Simrah's AI isn't switched on yet, so AI reading is unavailable.");
      assertBudget();
    }
    const item = await extractLibraryItem(user, ctx.params.id, ctx.params.itemId, { allowAi });
    return { item };
  });
  router.get("/api/projects/:id/library/export", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, sp = ctx.url.searchParams;
    const ids = (sp.get("ids") || "").split(",").map((s) => s.trim()).filter(Boolean);
    const folder = sp.has("folder") ? sp.get("folder") : null;
    const a = exportArchive(user, id, { folder, ids });
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "application/zip", "Content-Length": a.buffer.length, "Content-Disposition": disposition("attachment", a.filename), "Cache-Control": "no-store" });
    ctx.res.end(a.buffer);
  });
  router.post("/api/projects/:id/library/import", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, sp = ctx.url.searchParams;
    const buf = await readBody(ctx.req, Math.min(LIMITS.archiveBytes, Math.max(1, config.maxUploadMb || 60) * MB));
    const filename = clip(sp.get("filename") || ctx.req.headers["x-file-name"] || "import.zip", 200);
    const folder = sp.get("folder") || "Archives";
    const res = importArchive(user, id, { data: buf, filename, folder });
    return { ...res, usage: projectUsage(user) };
  });
  router.get("/api/projects/:id/library/:itemId", (ctx) => {
    const user = requireUser(ctx), sp = ctx.url.searchParams;
    if (sp.get("preview") === "1") return previewItem(user, ctx.params.id, ctx.params.itemId);
    return { item: getItem(user, ctx.params.id, ctx.params.itemId, { includeText: sp.get("text") === "1" }) };
  });
  router.get("/api/projects/:id/library/:itemId/download", (ctx) => {
    const user = requireUser(ctx), sp = ctx.url.searchParams;
    const r = readItemRaw(user, ctx.params.id, ctx.params.itemId);
    const inline = sp.get("inline") === "1" && /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/.*)$/.test(r.mime);
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": inline ? r.mime : "application/octet-stream", "Content-Length": r.data.length, "Content-Disposition": disposition(inline ? "inline" : "attachment", r.name), "Cache-Control": "no-store" });
    ctx.res.end(r.data);
  });
  router.patch("/api/projects/:id/library/:itemId", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, iid = ctx.params.itemId, b = await readJson(ctx.req, 8_000);
    let item = getItem(user, id, iid);
    if (b.name != null && cleanName(b.name) !== item.name) item = renameItem(user, id, iid, b.name);
    if (b.folder != null && cleanFolder(b.folder) !== item.folder) item = moveItem(user, id, iid, b.folder);
    return { item };
  });
  router.post("/api/projects/:id/library/:itemId/copy", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 8_000).catch(() => ({}));
    return { item: copyItem(user, ctx.params.id, ctx.params.itemId, { folder: b.folder, name: b.name || "" }) };
  });
  router.delete("/api/projects/:id/library/:itemId", (ctx) => {
    const user = requireUser(ctx);
    return { ...deleteItem(user, ctx.params.id, ctx.params.itemId), usage: projectUsage(user) };
  });
  router.get("/api/projects/:id/library/:itemId/versions", (ctx) => {
    const user = requireUser(ctx);
    return { item: getItem(user, ctx.params.id, ctx.params.itemId), versions: listItemVersions(user, ctx.params.id, ctx.params.itemId) };
  });
  router.post("/api/projects/:id/library/:itemId/restore", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 4_000);
    return { item: restoreItemVersion(user, ctx.params.id, ctx.params.itemId, Number(b.version)) };
  });

  /* ---------- executable workflows: available list, run status, approval resume, cancel ---------- */
  router.get("/api/workflows", (ctx) => {
    const user = requireUser(ctx);
    return { workflows: availableWorkflows(user).map((w) => ({ id: w.id, name: w.name, description: w.description || "", version: w.version, nodes: w.nodes.length })) };
  });
  router.get("/api/workflows/runs/:id", (ctx) => {
    const user = requireUser(ctx);
    return { run: getWorkflowRun(user, ctx.params.id) };
  });
  router.post("/api/workflows/runs/:id/approve", async (ctx) => {
    const user = requireUser(ctx);
    let b = {}; try { b = await readJson(ctx.req, 8_000); } catch { b = {}; }
    const baseAi = aiEnabled() ? makeAiAdapter({ user, assertBudget, fastPref: true }) : null;
    let spent = 0;
    const ai = baseAi ? { text: async (o) => { spent++; return baseAi.text(o); }, json: async (o) => { spent++; return baseAi.json(o); } } : null;
    const out = await approveWorkflowRun({ user, runId: ctx.params.id, approveNodes: Array.isArray(b.approveNodes) ? b.approveNodes : null, decisions: Array.isArray(b.decisions) ? b.decisions : null, comment: typeof b.comment === "string" ? b.comment : "", deps: { ai, aiEnabled: aiEnabled(), assertBudget, researchChat }, emit: () => {} });
    if (out.tasks?.length) { try { noteWorkRun(user.id, { tasks: out.tasks.length, aiCalls: spent, ai: spent }, { tasks: out.tasks }); } catch { /* counts optional */ } }
    return out;
  });
  router.post("/api/workflows/runs/:id/resume", async (ctx) => {
    const user = requireUser(ctx);
    let b = {}; try { b = await readJson(ctx.req, 4_000); } catch { b = {}; }
    const run = getWorkflowRun(user, ctx.params.id);
    if (!["interrupted", "paused", "running"].includes(run.status)) throw new HttpError(409, run.status === "waiting_approval" ? "That workflow run is waiting for approval." : "That workflow run can't be resumed.");
    const baseAi = aiEnabled() ? makeAiAdapter({ user, assertBudget, fastPref: true }) : null;
    let spent = 0;
    const ai = baseAi ? { text: async (o) => { spent++; return baseAi.text(o); }, json: async (o) => { spent++; return baseAi.json(o); } } : null;
    const wfDeps = { ai, aiEnabled: aiEnabled(), assertBudget, researchChat, ...(b.retryUnknown === true ? { safeRecovery: { retryUnknown: true } } : {}) };
    wfDeps.runAgentStep = (args) => runAgentStep({ ...args, deps: wfDeps });
    wfDeps.runToolStep = (args) => runToolStep({ ...args, deps: wfDeps });
    const res = await runWorkflow({ user, workflow: run.workflow, runId: run.id, approveNodes: [], deps: wfDeps });
    if (res.tasks?.length) { try { noteWorkRun(user.id, { tasks: res.tasks.length, aiCalls: spent, ai: spent }, { tasks: res.tasks }); } catch { /* counts optional */ } }
    if (run.projectId && run.conversationId && ["completed", "failed", "cancelled"].includes(res.status)) {
      try { appendMessage(user, run.projectId, run.conversationId, { role: "assistant", content: String(res.reply || (res.status === "failed" ? res.error || "Workflow failed." : "Done.")), agentId: `workflow:${run.workflowId}`, meta: { agent: `workflow:${run.workflowId}`, agents: [`workflow:${run.workflowId}`], workflow: { id: res.workflowId, name: res.workflowName || run.workflow?.name || res.workflowId, runId: res.runId, status: res.status, pending: res.pending || [], steps: res.tasks || [] }, tasks: res.tasks || [], taskList: res.tasks || [], artifacts: (res.artifacts || []).map((a) => ({ id: a.id, name: a.name, kind: a.kind })), sources: (res.sources || []).slice(0, 12), status: res.status, mode: "manual" } }); } catch { /* best effort */ }
    }
    return res;
  });
  router.post("/api/workflows/runs/:id/cancel", (ctx) => {
    const user = requireUser(ctx);
    return { run: cancelWorkflowRun(user, ctx.params.id) };
  });

  /* ---------- Super Admin Architecture & Workflow Control Centre (agents/providers/tools/config versions) ---------- */
  const adminGate = (ctx) => requireAdmin(ctx);
  router.get("/api/admin/architecture", (ctx) => {
    adminGate(ctx);
    const agents = listAgents({ includeDisabled: true });
    const tools = listTools({ project: true, simcode: true, research: true }).map((t) => compactTool(t, agents));
    return {
      providers: describeProviders(), agents, draft: getDraft(), history: configHistory(30),
      tools, skills: listSkills(), skillManifests: listSkillManifests(), controls: getAgentControls(), activeRuns: activeRunCount(),
      features: { projects: featureOn("projects", null), chat: featureOn("chat", null), work: featureOn("work", null), codingAgent: featureOn("codingAgent", null), research: featureOn("research", null) },
      workflow: { nodes: agents.map((a) => ({ id: a.id, kind: "agent", name: a.name, enabled: a.enabled, priority: a.priority, mode: a.mode, tools: a.tools })), routing: "automatic model-directed with deterministic fallback; manual selection respected" },
    };
  });
  /* ---------- global controls, execution traces and operations observability (no prompts, files or secrets) ---------- */
  router.get("/api/admin/architecture/controls", (ctx) => {
    adminGate(ctx);
    return { controls: getAgentControls(), activeRuns: activeRunCount() };
  });
  router.put("/api/admin/architecture/controls", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 20_000);
    const controls = saveAgentControls(b && typeof b === "object" ? b : {}, admin.email || admin.id);
    adminLog(admin, "architecture-controls", controls.emergencyStop ? "emergency-stop:on" : "controls", `updated: ${Object.keys(b || {}).slice(0, 8).join(",")}`);
    return { controls, activeRuns: activeRunCount() };
  });
  router.get("/api/admin/architecture/observability", (ctx) => {
    adminGate(ctx);
    let report = null;
    try { report = analyticsReport(); } catch { report = null; }
    return {
      spans: spanStats(), recentSpans: recentSpans({ limit: 50 }), toolCache: toolCacheStats(), activeRuns: activeRunCount(),
      controls: getAgentControls(), providers: describeProviders(),
      observability: report?.observability || null, projects: report?.projects ? { library: report.projects.library } : null,
    };
  });
  router.get("/api/admin/architecture/runs/:id/trace", (ctx) => {
    adminGate(ctx);
    return { runId: String(ctx.params.id || "").slice(0, 80), spans: listRunSpans(ctx.params.id) };
  });
  router.get("/api/admin/architecture/skills", (ctx) => {
    adminGate(ctx);
    return { skills: listSkillManifests() };
  });
  router.post("/api/admin/architecture/skills", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 20_000);
    const skill = registerSkillManifest(b && typeof b === "object" ? b : {}, admin.email || admin.id);
    adminLog(admin, "architecture-skill-register", skill.skillId, `v${skill.version} pending review`);
    return { skill, skills: listSkillManifests() };
  });
  router.post("/api/admin/architecture/skills/:id/review", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000);
    const skill = reviewSkill(ctx.params.id, { decision: String(b.decision || ""), byAdmin: admin.email || admin.id, note: b.note || "" });
    adminLog(admin, "architecture-skill-review", skill.skillId, `${skill.approvalStatus}`);
    return { skill, skills: listSkillManifests() };
  });
  router.post("/api/admin/architecture/skills/:id/install", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000);
    const skill = setSkillInstallation(ctx.params.id, b.installed !== false, admin.email || admin.id);
    adminLog(admin, "architecture-skill-install", skill.skillId, skill.installationStatus);
    return { skill, skills: listSkillManifests() };
  });
  router.post("/api/admin/architecture/skills/:id/rollback", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000);
    const skill = rollbackSkill(ctx.params.id, Number(b.version), admin.email || admin.id);
    adminLog(admin, "architecture-skill-rollback", skill.skillId, `rolled back to v${b.version}`);
    return { skill, skills: listSkillManifests() };
  });
  router.put("/api/admin/architecture/agents", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 100_000);
    const draft = saveDraft({ agents: Array.isArray(b.agents) ? b.agents : undefined, remove: Array.isArray(b.remove) ? b.remove : undefined }, admin.email || admin.id);
    adminLog(admin, "architecture-agents-draft", "", `${draft.agents.length} agents in draft`);
    return { draft, history: configHistory(30) };
  });
  router.post("/api/admin/architecture/agents/discard", (ctx) => {
    const admin = adminGate(ctx);
    const draft = discardDraft();
    adminLog(admin, "architecture-agents-discard", "", "draft discarded");
    return { draft };
  });
  router.post("/api/admin/architecture/agents/publish", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000).catch(() => ({}));
    const draft = getDraft();
    if (!draft.dirty) throw new HttpError(409, "There are no unpublished agent changes.");
    const published = publishDraft(admin.email || admin.id, clip(b.note || "publish", 300));
    adminLog(admin, "architecture-agents-publish", `v${published.version}`, clip(b.note || "", 200));
    return { published, history: configHistory(30) };
  });
  router.post("/api/admin/architecture/agents/rollback", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000);
    const version = Number(b.version);
    if (!Number.isInteger(version) || version < 1) throw new HttpError(400, "Give a configuration version to roll back to.");
    const published = rollbackConfig(version, admin.email || admin.id);
    adminLog(admin, "architecture-agents-rollback", `v${published.version}`, `rolled back to v${version}`);
    return { published, history: configHistory(30) };
  });
  router.get("/api/admin/architecture/agents/:id", (ctx) => {
    adminGate(ctx);
    const agent = getAgent(ctx.params.id);
    if (!agent) throw new HttpError(404, "That agent isn't registered.");
    return { agent, tools: listTools({ project: true, simcode: true }).filter((t) => t.id === agent.id || (agent.tools || []).includes(t.group) || (t.group === "plugins" && agent.tools?.includes("plugins"))).map((t) => compactTool(t, [agent])) };
  });

  /* ---------- admin workflows: list, draft, publish, discard, rollback, dry-run, runs ---------- */
  router.get("/api/admin/workflows", (ctx) => {
    adminGate(ctx);
    return { workflows: listWorkflows({ includeDisabled: true }), draft: getWorkflowDraft(), history: workflowHistory(30), runs: listWorkflowRuns({ limit: 25 }), agents: listAgents({ includeDisabled: true }).map((a) => ({ id: a.id, name: a.name, enabled: a.enabled !== false, mode: a.mode })), tools: listTools({}).filter((t) => t.group === "builtin").map((t) => ({ id: t.id, name: t.name, description: t.description })) };
  });
  router.put("/api/admin/workflows", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 200_000);
    const draft = saveWorkflowDraft({ workflows: Array.isArray(b.workflows) ? b.workflows : undefined, remove: Array.isArray(b.remove) ? b.remove : undefined }, admin.email || admin.id);
    adminLog(admin, "architecture-workflow-draft", "", `${(draft.workflows || []).length} workflows in draft`);
    return { draft, history: workflowHistory(30) };
  });
  router.post("/api/admin/workflows/publish", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000).catch(() => ({}));
    const draft = getWorkflowDraft();
    if (!draft.dirty) throw new HttpError(409, "There are no unpublished workflow changes.");
    const published = publishWorkflowDraft(admin.email || admin.id, clip(b.note || "publish", 300));
    adminLog(admin, "architecture-workflow-publish", `v${published.version}`, clip(b.note || "", 200));
    return { published, history: workflowHistory(30) };
  });
  router.post("/api/admin/workflows/discard", (ctx) => {
    const admin = adminGate(ctx);
    const draft = discardWorkflowDraft();
    adminLog(admin, "architecture-workflow-discard", "", "draft discarded");
    return { draft };
  });
  router.post("/api/admin/workflows/rollback", async (ctx) => {
    const admin = adminGate(ctx), b = await readJson(ctx.req, 4_000);
    const version = Number(b.version);
    if (!Number.isInteger(version) || version < 1) throw new HttpError(400, "Give a configuration version to roll back to.");
    const published = rollbackWorkflowConfig(version, admin.email || admin.id);
    adminLog(admin, "architecture-workflow-rollback", `v${published.version}`, `rolled back to v${version}`);
    return { published, history: workflowHistory(30) };
  });
  router.post("/api/admin/workflows/dry-run", async (ctx) => {
    adminGate(ctx);
    const b = await readJson(ctx.req, 60_000);
    const wf = b.workflow && typeof b.workflow === "object" ? b.workflow : b.id ? getWorkflow(b.id) : null;
    if (!wf) throw new HttpError(400, "Give a workflow definition or id.");
    return { report: dryRunWorkflow(wf, clip(b.input || "", 2000)) };
  });
}

function agentSay(e) {
  const who = Array.isArray(e.agents) && e.agents.length > 1 ? e.agents.join(" + ") : (e.agents?.[0] || e.agent || "");
  if (e.phase === "planning") return e.mode === "manual" ? "Using your selected agent…" : e.source === "model" ? "Choosing the best agent…" : "Choosing an agent…";
  if (e.phase === "researching") return "Researching sources…";
  if (e.phase === "executing") return who === "coding" ? "Implementing changes…" : "Working on the request…";
  if (e.phase === "thinking") return "Thinking…";
  if (e.phase === "evaluating") return "Checking results…";
  if (e.phase === "failed") return "That didn't work.";
  return "Done.";
}
