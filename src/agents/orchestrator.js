// v3.16 Central AI orchestrator: automatic model-directed agent selection (with honest fallback), manual selection
// enforcement, context retrieval (project brief, instructions, Project Library, conversation history), collaboration,
// and delegation to existing engines — researchChat for the existing Research Agent, Work engine/project tool for
// General Work, Coding, Data, Document and Creative. Persists runs, tasks, messages and generated deliverables.
import { getProject } from "../projects.js";
import { projectBrief, makeProjectTool } from "../projectAgent.js";
import { libraryContext, libraryContext as libCtx, storeGenerated, putFile } from "../projectLibrary.js";
import { availableAgents, agentAvailable, getAgent } from "./registry.js";
import { executeTool, manifestOf, validateToolArguments } from "./tools.js";
import { createRun, saveProjectTasks } from "./runtime.js";
import { makeAiAdapter, wrapAiWithBudget } from "./providers.js";
import { createBudget, estimateTokens } from "./budget.js";
import { assembleContext, budgetHistory, PRIORITY } from "./context.js";
import { applyOutputGuardrails, validateCitations, wrapUntrusted } from "./guardrails.js";
import { argsHash } from "./schema.js";
import { cachePlan, toolCacheKey, cacheGet, cachePut } from "./toolCache.js";
import { startSpan, classifyError } from "./traces.js";
import { getAgentControls, assertWorkAllowed, enterRun, globalBudgetLimits } from "./control.js";
import { runWork, WORK_DEFAULTS } from "../work/engine.js";
import { workPolicy, pluginManager } from "../work/policy.js";
import { workDeny } from "../envAccess.js";
import { BUILTINS } from "../work/builtins.js";
import { appendMessage, ensureConversation, validateAgentChoice } from "../projectConversations.js";
import { HttpError } from "../http.js";
import { availableWorkflows, getWorkflow, getWorkflowRun, runWorkflow } from "../workflows.js";
import { now } from "../db.js";

const clip = (v, n) => String(v ?? "").slice(0, n);

const HEURISTIC = [
  ["coding", /\b(code|coding|bug|debug|fix|refactor|implement|php|laravel|javascript|typescript|react|python|api|endpoint|project files?|build (?:an? )?(?:app|website|site)|repository)\b/i],
  ["data", /\b(spreadsheet|excel|xlsx|csv|tsv|dataset|data analysis|analyse (?:the )?data|reconcile|pivot|formula|numbers? table)\b/i],
  ["document", /\b(report|letter|memo|proposal|essay|minutes|word document|pdf|powerpoint|presentation|deck|slides|curriculum vitae|\bcv\b)\b/i],
  ["creative", /\b(logo|poster|illustration|draw|image|picture|design|brand kit|creative)\b/i],
  ["research", /\b(research|literature|papers?|study|survey|citation|thesis|academic|evidence|sources?|market analysis|policy analysis|regulatory)\b/i],
];

/** Deterministic fallback used only when model selection is unavailable or returns something unusable. */
export function fallbackPlan(message, agents) {
  const has = (id) => agents.find((a) => a.id === id);
  const picked = [];
  for (const [id, re] of HEURISTIC) {
    if (re.test(String(message || "")) && has(id)) { picked.push(id); break; }
  }
  if (!picked.length) picked.push(has("general")?.id || agents[0]?.id || "general");
  if (picked[0] === "research" && /\b(and|then|implement|build|write (?:me )?(?:a |the )?(?:report|document|spreadsheet)|with (?:code|implementation))\b/i.test(String(message || ""))) {
    const second = has("document") || has("coding") || has("general");
    if (second && second.id !== "research") picked.push(second.id);
  }
  return { mode: "auto", agents: picked.slice(0, 2), reason: "Matched the request to available specialists.", collaborative: picked.length > 1, source: "fallback" };
}

/** AI model-directed routing among the enabled/available agents. Falls back honestly when the model is unavailable. */
export async function planRequest({ user, message, project = null, manualAgent = "auto", ai = null, aiEnabled = true } = {}) {
  const controls = getAgentControls();
  const disabledAgents = new Set(controls.disabledAgents), disabledWorkflows = new Set(controls.disabledWorkflows);
  const agents = availableAgents(user, { project: !!project }).filter((a) => !disabledAgents.has(a.id));
  if (manualAgent && manualAgent !== "auto") {
    const id = validateAgentChoice(user, manualAgent, { project: true });
    if (id.startsWith("workflow:")) {
      const wf = getWorkflow(id.slice(9));
      if (!wf || wf.enabled === false) throw new HttpError(400, "That workflow isn't registered or is not available for this account.");
      if (disabledWorkflows.has(wf.id)) throw new HttpError(403, "That workflow is disabled by the administrator.");
      return { mode: "manual", agents: [id], workflowId: wf.id, reason: "Workflow selected by the user.", collaborative: false, source: "manual" };
    }
    if (disabledAgents.has(id)) throw new HttpError(403, "That agent is disabled by the administrator.");
    if (!agents.some((a) => a.id === id)) throw new HttpError(400, "That agent isn't available for this account.");
    return { mode: "manual", agents: [id], reason: "Selected by the user.", collaborative: false, source: "manual" };
  }
  const candidates = agents.filter((a) => aiEnabled || a.mode !== "research");
  if (!candidates.length) throw new HttpError(403, "No agents are available for this account.");
  const workflows = availableWorkflows(user).filter((w) => !disabledWorkflows.has(w.id));
  if (!ai || !aiEnabled || (candidates.length === 1 && !workflows.length)) {
    const p = fallbackPlan(message, candidates);
    if (candidates.length === 1 && p.agents.some((id) => !candidates.some((a) => a.id === id))) p.agents = [candidates[0].id];
    p.agents = p.agents.filter((id) => candidates.some((a) => a.id === id));
    if (!p.agents.length) p.agents = [candidates[0].id];
    return p;
  }
  try {
    const listText = candidates.map((a) => `- ${a.id}: ${a.name} — ${a.description}`).join("\n");
    const wfText = workflows.length ? `\nSaved workflows (admin-defined multi-step sequences; choose one only when it clearly fits better than a single agent):\n${workflows.map((w) => `- workflow:${w.id}: ${w.name} — ${w.description}`).join("\n")}` : "";
    const data = await ai.json({
      system: `You route requests inside Simrah. Choose the best agent(s) from this list; choose two only when collaboration genuinely helps (for example research plus writing/implementation). You may instead choose one saved workflow by its id when it fits better. Never choose an agent or workflow not in the list. Reply with ONLY JSON: {"agents":["id"],"workflow":null,"reason":"short reason"}\n${listText}${wfText}`,
      messages: [{ role: "user", content: `${project ? `Project: ${clip(project.name, 80)}\nProject instructions: ${clip(project.instructions, 400)}\n` : ""}Request: ${clip(message, 1500)}` }],
      maxTokens: 180, fast: true, task: "orchestrate", reasoningEffort: "minimal",
    });
    const wfId = String(data?.workflow || "").replace(/^workflow:/i, "").toLowerCase().trim();
    if (wfId && workflows.some((w) => w.id === wfId)) return { mode: "auto", agents: [`workflow:${wfId}`], workflowId: wfId, reason: clip(data.reason || "Chosen workflow.", 200), collaborative: false, source: "model" };
    const raw = Array.isArray(data?.agents) ? data.agents : typeof data?.agent === "string" ? [data.agent] : [];
    const ids = [...new Set(raw.map((x) => String(x || "").toLowerCase().trim()))].filter((id) => candidates.some((a) => a.id === id)).slice(0, 2);
    if (!ids.length) throw new Error("No valid agent chosen");
    return { mode: "auto", agents: ids, reason: clip(data.reason || "Chosen by Simrah.", 200), collaborative: ids.length > 1, source: "model" };
  } catch {
    const p = fallbackPlan(message, candidates);
    p.agents = p.agents.filter((id) => candidates.some((a) => a.id === id));
    if (!p.agents.length) p.agents = [candidates.find((a) => a.id === "general")?.id || candidates[0].id];
    return p;
  }
}

function workDenyForAgent(agent, user) {
  const base = workDeny(user);
  const tools = new Set(base?.tools || []), templates = new Set(base?.templates || []);
  const groups = Array.isArray(agent.tools) ? agent.tools : [];
  if (!groups.includes("builtin")) for (const b of BUILTINS) tools.add(b.id);
  return { env: base?.env || "", tools, templates };
}

function buildContext(user, project, message, { maxTokens = 11000 } = {}) {
  const sections = [];
  if (project) {
    if (project.instructions) sections.push({ source: "project.instructions", text: `Project instructions (follow within policy):\n${clip(project.instructions, 4000)}`, priority: PRIORITY.projectInstructions, preserve: true });
    try { const brief = projectBrief(user, project.id, { query: message, maxBytes: 18000, maxFiles: 8 }); if (brief?.text) sections.push({ source: "project.brief", text: wrapUntrusted(brief.text, "project_brief"), priority: PRIORITY.projectBrief }); } catch { /* project may be large; library context still works */ }
    try { const lib = libraryContext(user, project.id, message, { maxBytes: 10000, maxItems: 4 }); if (lib?.text) sections.push({ source: "project.library", text: wrapUntrusted(lib.text, "library_excerpts"), priority: PRIORITY.library }); } catch { /* library optional */ }
  }
  const assembled = assembleContext({ sections, maxTokens });
  return { text: assembled.text, tokens: assembled.tokens, maxTokens: assembled.maxTokens, sections: assembled.sections };
}

async function executeResearch({ user, projectId, conversationId, project, agent, plan, message, history, files, web, context, deps, emit, run, signal }) {
  const researchChat = deps.researchChat;
  if (!researchChat) throw new HttpError(503, "Research is starting. Try again in a moment.");
  emit({ t: "agent", agent: agent.id, name: agent.name, phase: "researching", agents: plan.agents, mode: plan.mode, reason: plan.reason });
  emit({ t: "step", text: "Researching sources…" });
  const out = await researchChat({
    user, projectId: "", history, message, files: files.filter((f) => f?.text).map((f) => ({ name: clip(f.name, 120), text: String(f.text) })),
    web: web === true, onAction: (v) => emit({ t: "step", text: clip(v, 200) }),
    extra: [agent.instructions, context].filter(Boolean).join("\n\n"),
  });
  const sources = (out?.sources || []).slice(0, 20);
  // Output guardrails: redact secrets, verify inline citations against collected sources; never claim verification
  // when only URLs were collected.
  const guard = applyOutputGuardrails({ text: String(out?.text || ""), sources });
  const text = guard.text;
  const citation = guard.citation || validateCitations(text, sources);
  const evidence = sources.map((s, i) => ({
    id: `S${i + 1}`, sourceClaim: clip(s.title || s.uri || "Source", 300), url: s.uri || "", fileReference: s.title || "",
    publicationDate: s.publishedAt || s.year || null, retrievedAt: now(), supportingExcerpt: clip(s.snippet || s.text || "", 500),
    confidence: "unassessed", verificationStatus: s.uri ? "url-collected" : "reference-only", contradictoryEvidence: [],
  }));
  if (deps.budget) {
    const c = deps.budget.check("model", { inputTokens: estimateTokens(message + context), outputTokens: 0 });
    if (c.ok) deps.budget.record("model", { inputTokens: estimateTokens(`${message}\n${context}`), outputTokens: estimateTokens(text), ms: 0, usageSource: "estimated" });
  } else if (deps.parentBudget) { /* budget supplied as deps.budget by orchestrator */ }
  const artifacts = [];
  if (projectId && text.trim()) {
    const md = [`# ${clip(message.replace(/\s+/g, " "), 80) || "Research note"}`, "", text, "", ...(sources.length ? ["## Sources", ...sources.map((s, i) => `${i + 1}. ${s.title || s.uri || "Source"}${s.uri ? ` — ${s.uri}` : ""}`)] : [])].join("\n");
    try {
      const name = `Research note ${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.md`;
      const it = putFile(user, projectId, { folder: "Research Materials", name, data: Buffer.from(md, "utf8"), mime: "text/markdown", category: "research", source: "generated", conversationId, agentId: agent.id, overwrite: false, summary: `Research output: ${clip(message, 120)}` });
      artifacts.push({ id: it.id, path: it.path, name: it.name, kind: "research" });
    } catch { /* storing a mirror must not hide the answer */ }
  }
  return {
    reply: text || "Done.", sources: out?.sources || [], agents: [agent.id], artifacts,
    meta: {
      agent: agent.id, sources: (out?.sources || []).slice(0, 12), actions: (out?.actions || []).map((a) => a.summary).slice(0, 20), exports: out?.exports || [], links: (out?.links || []).slice(0, 6),
      evidence: evidence.slice(0, 20), citationVerification: { ok: citation.ok, cited: citation.cited, invalid: citation.invalid, status: citation.ok ? (sources.length ? "cited-sources-collected" : "no-sources") : "citation-mismatch", verified: false, note: "Sources are collected references only; credibility is not independently verified." },
      guardrails: guard.violations,
    },
  };
}

async function executeWork({ user, projectId, conversationId, project, agent, plan, message, history, files, context, deps, emit, run, signal, extraManner = "" }) {
  emit({ t: "agent", agent: agent.id, name: agent.name, phase: "executing", agents: plan.agents, mode: plan.mode, reason: plan.reason });
  const pol = { ...WORK_DEFAULTS, ...(deps.policy || workPolicy()) };
  const groups = Array.isArray(agent.tools) ? agent.tools : [];
  const projectTool = projectId && groups.includes("project") ? makeProjectTool(user, projectId) : null;
  const codingMode = !!(projectId && (agent.mode === "coding" || groups.includes("project")));
  const plugins = pol.plugins && groups.includes("plugins") && deps.plugins !== null ? (deps.plugins ?? pluginManager()) : null;
  const budget = deps.budget || null;
  const ai = deps.ai ? (budget ? wrapAiWithBudget(deps.ai, budget) : deps.ai) : (deps.aiEnabled === false ? null : makeAiAdapter({ user, coding: codingMode, signal, assertBudget: deps.assertBudget, fastPref: true, budget }));
  const manner = [agent.instructions, extraManner, context].filter(Boolean).join("\n\n");
  const deny = workDenyForAgent(agent, user);
  const workDeps = {
    ai, deny, plugins, unrestricted: !!deps.unrestricted,
    project: projectTool,
    who: { name: user.name, email: user.email, phone: user.profile?.phone || user.phone || "", org: user.profile?.businessName || "" },
    codingAgent: false,
    free: null,
    aiLeft: typeof deps.aiLeft === "function" ? deps.aiLeft : () => Infinity,
    spend: typeof deps.spend === "function" ? deps.spend : () => {},
    manner,
  };
  const out = await (deps.runWork || runWork)({ message, files, history, deps: workDeps, policy: pol, emit, signal });
  const artifacts = [];
  if (projectId && out.files?.length) {
    try { artifacts.push(...storeGenerated(user, projectId, out.files, { conversationId, agentId: agent.id })); } catch { /* artifact stored only when quota allows */ }
  }
  const taskId = run?.id || null;
  if (projectId && out.tasks?.length) {
    try { saveProjectTasks({ user, projectId, conversationId, runId: taskId, tasks: out.tasks, agentId: agent.id }); } catch { /* task history best effort */ }
  }
  const status = signal?.aborted ? "cancelled" : (out.tasks?.length && out.tasks.every((t) => t.state === "failed") ? "failed" : "completed");
  return {
    reply: String(out.reply || ""), sources: out.sources || [], tasks: out.tasks || [], agents: [agent.id], stats: out.stats || {},
    artifacts: artifacts.map((a) => ({ id: a.id, path: a.path, name: a.name, kind: a.artifact?.kind || "file" })), status,
    meta: { agent: agent.id, tasks: (out.tasks || []).map((t) => ({ id: t.id, label: t.label, state: t.state, summary: t.summary, error: t.error })), artifacts: artifacts.map((a) => ({ id: a.id, name: a.name, kind: a.artifact?.kind || "file" })), sources: (out.sources || []).slice(0, 12) },
  };
}

/** Executes one built-in tool node for a workflow through the shared tool registry (exact, no AI), saving artifacts.
 * Uses the durable safe tool-result cache for manifests that declare a reusable policy. */
export async function runToolStep({ user, toolId, task, projectId = null, conversationId = null, deps = {}, signal } = {}) {
  const projectTool = projectId ? makeProjectTool(user, projectId) : null;
  const plugins = deps.plugins !== null ? (deps.plugins ?? pluginManager()) : null;
  const manifest = manifestOf(toolId, { project: !!projectId });
  if (!manifest) return { status: "failed", error: "No such tool.", reply: "", artifacts: [], sources: [] };
  const args = { task: String(task || "") };
  const validation = validateToolArguments(manifest, args, { strict: manifest.schema?.additionalProperties === false });
  if (!validation.ok) return { status: "failed", error: `Invalid arguments: ${validation.errors.join("; ")}`, reply: "", artifacts: [], sources: [] };
  const plan = cachePlan(manifest);
  const ckey = plan.reusable ? toolCacheKey({ toolId: manifest.id, toolVersion: manifest.version, argsHash: argsHash(args), userId: user?.id, projectId, fileVersion: deps.fileVersion ?? null, configVersion: deps.configVersion ?? null }) : "";
  const span = startSpan({ runId: deps.runId || "", workflowId: deps.workflowId || null, nodeId: deps.nodeId || null, toolId, userId: user?.id, kind: "tool", name: manifest.name || toolId });
  let r = null, cacheStatus = "";
  if (plan.reusable) {
    const hit = cacheGet({ key: ckey });
    if (hit.hit) { r = { ...hit.entry.result, cached: true }; cacheStatus = "hit"; }
  }
  if (!r) {
    if (plan.reusable) cacheStatus = "miss";
    r = await executeTool(toolId, args, { project: projectTool, plugins, deny: deps.deny || null, toolCtx: { now: new Date(), files: [], user, projectId, runId: deps.runId || "", configVersion: deps.configVersion ?? null }, signal });
    if (r.ok && plan.reusable) cachePut({ key: ckey, manifest, argsHash: argsHash(args), userId: user?.id, projectId, fileVersion: deps.fileVersion ?? null, configVersion: deps.configVersion ?? null, result: r, plan });
  }
  span.end({ status: r.ok ? "completed" : "failed", cacheStatus, errorClass: r.ok ? "" : classifyError(new Error(r.error || "")), summary: { chars: String(r.text || "").length, cached: !!r.cached } });
  if (!r.ok) return { status: "failed", error: r.error || "Tool failed.", reply: "", artifacts: [], sources: [] };
  const artifacts = [];
  const files = Array.isArray(r.data?.files) ? r.data.files : [];
  if (projectId && files.length && !r.cached) {
    try { for (const a of storeGenerated(user, projectId, files, { conversationId, agentId: `tool:${toolId}` })) artifacts.push({ id: a.id, path: a.path, name: a.name, kind: a.artifact?.kind || "file" }); }
    catch { /* artifact storage best effort */ }
  }
  return { status: "completed", reply: String(r.text || ""), artifacts, sources: [], data: r.data || {}, cached: !!r.cached };
}

/** Executes one fixed agent step for a workflow node through the existing agent engines (no message persistence). */
export async function runAgentStep({ user, agentId, message, projectId = null, conversationId = null, context = "", deps = {}, signal, emit = () => {} } = {}) {
  const agent = getAgent(agentId);
  if (!agent || agent.enabled === false || !agentAvailable(agent, user, { project: !!projectId })) throw new Error(`Agent "${agentId}" isn't available for this workflow.`);
  const project = projectId ? getProject(user, projectId) : null;
  const plan = { mode: "manual", agents: [agent.id], reason: "Workflow step", collaborative: false, source: "workflow" };
  if (agent.mode === "research") {
    const r = await executeResearch({ user, projectId: project?.id || null, conversationId, project, agent, plan, message, history: [], files: [], web: false, context, deps, emit, run: null, signal });
    return { reply: String(r.reply || ""), sources: r.sources || [], artifacts: r.artifacts || [], status: "completed", stats: {}, meta: r.meta || {} };
  }
  const r = await executeWork({ user, projectId: project?.id || null, conversationId, project, agent, plan, message, history: [], files: [], context, deps, emit, run: null, signal });
  return { reply: String(r.reply || ""), sources: r.sources || [], artifacts: r.artifacts || [], tasks: r.tasks || [], status: r.status === "failed" ? "failed" : r.status === "cancelled" ? "cancelled" : "completed", stats: r.stats || {}, meta: r.meta || {} };
}

/**
 * Runs one user request through the central orchestrator.
 * deps (optional injection for tests/routes): ai, aiEnabled, assertBudget, researchChat, runWork, plugins, policy, aiLeft, spend, unrestricted.
 */
export async function orchestrate(opts = {}) {
  const { user } = opts;
  if (!user?.id) throw new HttpError(401, "Please sign in.");
  assertWorkAllowed();
  const release = enterRun();
  try { return await orchestrateInner(opts); } finally { release(); }
}

async function orchestrateInner({ user, projectId = null, conversationId = null, message, history = null, files = [], manualAgent = "auto", web = false, signal, emit = () => {}, deps = {}, persist = true } = {}) {
  if (!user?.id) throw new HttpError(401, "Please sign in.");
  const text = String(message ?? "").trim();
  if (!text) throw new HttpError(400, "Type a message.");
  const project = projectId ? getProject(user, projectId) : null;
  let conv = null, historyMsgs = Array.isArray(history) ? history : [];
  if (project) {
    conv = ensureConversation(user, projectId, conversationId || null);
    if (!Array.isArray(history)) {
      const rows = (await import("../projectConversations.js")).listMessages(user, projectId, conv.id, { limit: 40 }).messages;
      historyMsgs = rows.map((m) => ({ role: m.role, content: m.content }));
    }
  }
  const aiEnabled = deps.aiEnabled !== false;
  // One shared budget for the complete run (planning, research, work, workflow children). Generous defaults keep
  // existing Work workloads unclamped while global controls or caller limits can tighten any dimension.
  const runBudget = deps.budget || createBudget({ limits: { maxInputTokens: null, maxOutputTokens: null, maxTotalTokens: 500000, maxModelCalls: 100, maxToolCalls: 100, maxDiscoveryCalls: 20, maxElapsedMs: 30 * 60_000, maxCostUsd: null, ...globalBudgetLimits(), ...(deps.budgetLimits || {}) } });
  const runDeps = { ...deps, budget: runBudget };
  let plan;
  const rawPlanAi = deps.planAi || deps.ai;
  const planningAi = rawPlanAi ? wrapAiWithBudget(rawPlanAi, runBudget) : (aiEnabled ? makeAiAdapter({ user, coding: !!project, signal, assertBudget: deps.assertBudget, fastPref: true, budget: runBudget }) : null);
  const explicit = manualAgent && manualAgent !== "auto" ? manualAgent : (conv?.agentId && conv.agentId !== "auto" ? conv.agentId : (project?.defaultAgent && project.defaultAgent !== "auto" ? project.defaultAgent : "auto"));
  plan = await planRequest({ user, message: text, project, manualAgent: explicit, ai: planningAi, aiEnabled });
  const run = createRun({ user, projectId: project?.id || null, conversationId: conv?.id || null, agentId: plan.agents[0], mode: plan.mode, plan });
  let userMessage = null;
  if (persist && project && conv) {
    const isFirst = !historyMsgs.length;
    userMessage = appendMessage(user, project.id, conv.id, { role: "user", content: text, meta: { manualAgent: manualAgent || "auto", web: !!web, files: files.map((f) => clip(f?.name || "", 120)).filter(Boolean) }, title: isFirst ? clip(text.replace(/\s+/g, " "), 60) : "" });
    if (isFirst) conv.title = conv.title === "New chat" ? clip(text.replace(/\s+/g, " "), 60) : conv.title;
  }
  const ctx = buildContext(user, project, text);
  const context = ctx.text;
  const contextAccounting = ctx.sections;
  emit({ t: "agent", phase: "planning", agents: plan.agents, mode: plan.mode, reason: plan.reason, source: plan.source });
  if (plan.workflowId) {
    try {
      const wf = getWorkflow(plan.workflowId);
      if (!wf || wf.enabled === false) throw new HttpError(404, "That workflow isn't available.");
      if (getAgentControls().disabledWorkflows.includes(wf.id)) throw new HttpError(403, "That workflow is disabled by the administrator.");
      if (getAgentControls().emergencyStop) throw new HttpError(503, "Simrah's agents are paused by the administrator (emergency stop). New work can't start until it is lifted.");
      emit({ t: "agent", phase: "executing", agents: plan.agents, mode: plan.mode, reason: plan.reason });
      const wfDeps = { ...runDeps, runAgentStep: (args) => runAgentStep({ ...args, deps: wfDeps }), runToolStep: (args) => runToolStep({ ...args, deps: wfDeps }) };
      const res = await runWorkflow({ user, workflow: wf, input: text, context, projectId: project?.id || null, conversationId: conv?.id || null, deps: wfDeps, signal, emit });
      const status = res.status === "waiting_approval" ? "waiting_approval" : res.status === "cancelled" ? "cancelled" : res.status === "failed" || res.status === "interrupted" ? "failed" : "completed";
      const reply = String(res.reply || (status === "failed" ? res.error || "Workflow failed." : "Done."));
      if (status === "failed") run.fail(new Error(res.error || "Workflow failed"));
      else run.finish({ status, result: { summary: clip(reply.replace(/\s+/g, " "), 300), workflowId: wf.id, workflowRunId: res.runId, steps: res.tasks?.length || 0 } });
      const wfInfo = { id: wf.id, name: wf.name, runId: res.runId, status: res.status, pending: res.pending || [], steps: res.tasks || [] };
      const meta = { agent: `workflow:${wf.id}`, agents: plan.agents, mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, source: plan.source }, runId: run.id, status, workflow: wfInfo, tasks: res.tasks || [], taskList: res.tasks || [], artifacts: (res.artifacts || []).map((a) => ({ id: a.id, name: a.name, kind: a.kind })), sources: (res.sources || []).slice(0, 12), usage: runBudget.snapshot(), context: contextAccounting };
      let assistantMessage = null;
      if (persist && project && conv) assistantMessage = appendMessage(user, project.id, conv.id, { role: "assistant", content: reply, agentId: plan.agents[0], meta });
      emit({ t: "agent", phase: status === "failed" ? "failed" : "done", agents: plan.agents, mode: plan.mode });
      return { reply, sources: res.sources || [], tasks: res.tasks || [], artifacts: res.artifacts || [], stats: {}, agents: plan.agents, mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, collaborative: false, source: plan.source }, status, runId: run.id, workflow: wfInfo, conversation: conv, userMessage, assistantMessage, meta };
    } catch (e) {
      const cancelled = signal?.aborted || e?.cancelled;
      if (cancelled) run.finish({ status: "cancelled", error: "Stopped." }); else run.fail(e);
      if (persist && project && conv) { try { appendMessage(user, project.id, conv.id, { role: "assistant", content: cancelled ? "Stopped." : "Simrah couldn't finish that just now. Please try again.", agentId: plan.agents[0] || "", meta: { mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, source: plan.source }, runId: run.id, status: cancelled ? "cancelled" : "failed", error: cancelled ? "Stopped." : clip(e?.message || String(e), 300) } }); } catch { /* best effort */ } }
      throw e;
    }
  }
  const agents = plan.agents.map((id) => getAgent(id)).filter(Boolean);
  if (!agents.length) { run.fail(new Error("No agents available")); throw new HttpError(400, "No agents are available."); }
  let result = null;
  try {
    let researchResult = null;
    const researchAgent = agents.find((a) => a.mode === "research");
    const workAgents = agents.filter((a) => a.mode !== "research");
    if (researchAgent) {
      researchResult = await executeResearch({ user, projectId: project?.id || null, conversationId: conv?.id || null, project, agent: researchAgent, plan, message: text, history: historyMsgs, files, web, context, deps: runDeps, emit, run, signal });
      if (signal?.aborted) throw Object.assign(new Error("Stopped."), { cancelled: true });
    }
    if (workAgents.length) {
      const extraManner = researchResult?.reply ? `Findings from the Research Agent (use them; do not invent citations beyond these):\n${clip(researchResult.reply, 12000)}${researchResult.sources?.length ? `\nSources: ${researchResult.sources.slice(0, 10).map((s) => s.title || s.uri || "").filter(Boolean).join("; ")}` : ""}` : "";
      // Several work-style agents collaborate in one Work execution: their instructions and tool permissions are combined.
      const primary = workAgents.find((a) => a.mode === "coding") || workAgents[0];
      const combined = workAgents.length > 1 ? {
        ...primary, id: workAgents.map((a) => a.id).join("+"), name: workAgents.map((a) => a.name).join(" + "),
        instructions: workAgents.map((a) => a.instructions).filter(Boolean).join("\n\n"),
        tools: [...new Set(workAgents.flatMap((a) => a.tools || []))],
        limits: { maxRounds: Math.max(...workAgents.map((a) => a.limits?.maxRounds || 3)), maxTokens: Math.max(...workAgents.map((a) => a.limits?.maxTokens || 6000)), timeoutMs: Math.max(...workAgents.map((a) => a.limits?.timeoutMs || 180000)) },
      } : primary;
      const workOut = await executeWork({ user, projectId: project?.id || null, conversationId: conv?.id || null, project, agent: combined, plan: { ...plan, agents: agents.map((a) => a.id) }, message: text, history: historyMsgs, files, context, deps: runDeps, emit, run, signal, extraManner });
      if (workAgents.length > 1) workOut.agents = workAgents.map((a) => a.id);
      const artifacts = [...(researchResult?.artifacts || []), ...(workOut?.artifacts || [])];
      const researchMeta = researchResult?.meta ? { research: researchResult.meta } : {};
      result = {
        reply: [researchResult?.reply && !workOut ? researchResult.reply : workOut?.reply || researchResult?.reply || ""].filter(Boolean).join("\n\n"),
        sources: [...(researchResult?.sources || []), ...(workOut?.sources || [])].slice(0, 20),
        tasks: workOut?.tasks || [], artifacts, agents: agents.map((a) => a.id), stats: workOut?.stats || {}, status: signal?.aborted ? "cancelled" : (workOut?.status || "completed"),
        meta: { ...(workOut?.meta || { agent: researchAgent?.id }), ...researchMeta, agents: agents.map((a) => a.id), artifacts: artifacts.map((a) => ({ id: a.id, name: a.name, kind: a.kind })), ...(researchResult?.meta?.sources ? { sources: researchResult.meta.sources } : {}) },
      };
    } else if (researchResult) {
      result = { ...researchResult, tasks: [], status: signal?.aborted ? "cancelled" : "completed", meta: { ...researchResult.meta, agents: agents.map((a) => a.id) } };
    }
    if (!result) throw new Error("No execution path available.");
    if (!result.reply.trim()) result.reply = "Done.";
    result.meta = { ...(result.meta || {}), usage: runBudget.snapshot(), context: contextAccounting };
    const status = result.status || "completed";
    const finished = status === "failed" ? run.fail(new Error("Agent execution failed")) : run.finish({ status, result: { summary: clip(result.reply.replace(/\s+/g, " "), 300), agents: result.agents, tasks: (result.tasks || []).map((t) => ({ label: t.label, state: t.state })), artifacts: (result.meta?.artifacts || []).length } });
    let assistantMessage = null;
    if (persist && project && conv) {
      assistantMessage = appendMessage(user, project.id, conv.id, { role: "assistant", content: result.reply, agentId: result.agents?.[0] || "", meta: { ...result.meta, mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, source: plan.source }, runId: run.id, status, taskList: (result.tasks || []).map((t) => ({ id: t.id, label: t.label, state: t.state, summary: t.summary, error: t.error })) } });
    }
    emit({ t: "agent", phase: status === "failed" ? "failed" : "done", agents: result.agents, mode: plan.mode });
    return { reply: result.reply, sources: result.sources || [], tasks: result.tasks || [], artifacts: result.artifacts || [], stats: result.stats || {}, agents: result.agents || agents.map((a) => a.id), mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, collaborative: plan.collaborative, source: plan.source }, status, runId: run.id, conversation: conv, userMessage, assistantMessage, meta: result.meta || {}, ...(researchResult?.meta ? { research: researchResult.meta } : {}) };
  } catch (e) {
    const cancelled = signal?.aborted || e?.cancelled;
    if (cancelled) run.finish({ status: "cancelled", error: "Stopped." }); else run.fail(e);
    if (persist && project && conv) {
      try { appendMessage(user, project.id, conv.id, { role: "assistant", content: cancelled ? "Stopped." : "Simrah couldn't finish that just now. Please try again.", agentId: plan.agents[0] || "", meta: { mode: plan.mode, plan: { agents: plan.agents, reason: plan.reason, source: plan.source }, runId: run.id, status: cancelled ? "cancelled" : "failed", error: cancelled ? "Stopped." : clip(e?.message || String(e), 300) } }); } catch { /* message persistence best effort */ }
    }
    throw e;
  }
}

/** Approves waiting workflow nodes for the owner and resumes execution; persists the final assistant message. */
export async function approveWorkflowRun({ user, runId, approveNodes = null, decisions = null, comment = "", deps = {}, signal, emit = () => {} } = {}) {
  if (!user?.id) throw new HttpError(401, "Please sign in.");
  const run = getWorkflowRun(user, runId);
  if (run.status !== "waiting_approval") throw new HttpError(409, run.status === "completed" ? "That workflow run is already completed." : "That workflow run isn't waiting for approval.");
  const waiting = run.steps.filter((x) => x.status === "waiting_approval").map((x) => x.id);
  // Explicit per-node decisions keep unapproved gates waiting; only explicitly approved nodes resume.
  let approved = null, passedDecisions = null;
  if (Array.isArray(decisions) && decisions.length) {
    passedDecisions = decisions.map((d) => ({ nodeId: String(d?.nodeId ?? d?.id ?? "").toLowerCase(), decision: d?.decision === "rejected" || d?.rejected === true ? "rejected" : "approved", comment: clip(d?.comment ?? comment ?? "", 500) }));
    if (!passedDecisions.some((d) => waiting.includes(d.nodeId))) throw new HttpError(400, "No waiting workflow step was approved or rejected.");
  } else {
    approved = Array.isArray(approveNodes) && approveNodes.length ? approveNodes.filter((id) => waiting.includes(id)) : waiting;
    if (!approved.length) throw new HttpError(400, "No waiting workflow step was approved.");
  }
  const runBudget = deps.budget || createBudget({ limits: globalBudgetLimits() });
  const runDeps = { ...deps, budget: runBudget };
  const wfDeps = { ...runDeps, runAgentStep: (args) => runAgentStep({ ...args, deps: wfDeps }), runToolStep: (args) => runToolStep({ ...args, deps: wfDeps }) };
  const res = await runWorkflow({ user, workflow: run.workflow, runId: run.id, approveNodes: approved, decisions: passedDecisions, comment: clip(comment || "", 500), deps: wfDeps, signal, emit });
  const status = res.status === "waiting_approval" ? "waiting_approval" : res.status === "cancelled" ? "cancelled" : res.status === "failed" || res.status === "interrupted" ? "failed" : "completed";
  const reply = String(res.reply || (status === "failed" ? res.error || "Workflow failed." : "Done."));
  let assistantMessage = null;
  if (run.projectId && run.conversationId) {
    const wfInfo = { id: res.workflowId, name: res.workflowName || run.workflow?.name || res.workflowId, runId: res.runId, status: res.status, pending: res.pending || [], steps: res.tasks || [] };
    assistantMessage = appendMessage(user, run.projectId, run.conversationId, { role: "assistant", content: reply, agentId: `workflow:${res.workflowId}`, meta: { agent: `workflow:${res.workflowId}`, agents: [`workflow:${res.workflowId}`], workflow: wfInfo, tasks: res.tasks || [], taskList: res.tasks || [], artifacts: (res.artifacts || []).map((a) => ({ id: a.id, name: a.name, kind: a.kind })), sources: (res.sources || []).slice(0, 12), status, mode: "manual" } });
  }
  return { ...res, status, reply, assistantMessage };
}

export { libCtx as libraryContextForProject, now };
