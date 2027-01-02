// v3.16.1 Shared tool and skill registry with structured manifests as the single source of truth for discovery,
// schema delivery, permission checks, argument validation, caching, approval policy and observability. Execution
// delegates to the existing handlers (Work builtins, plugins, project tool, SIMCODE, Research Agent) — never duplicates.
import { BUILTINS, BUILTIN_BY_ID, runBuiltin } from "../work/builtins.js";
import { AGENT_TOOL_IDS } from "../agentSettings.js";
import { buildCatalogue } from "../work/catalogue.js";
import { validateSchema, argsHash } from "./schema.js";
import { requiresToolApproval, consumeToolApproval } from "./toolApprovals.js";

const PROJECT_ACTIONS = ["list", "glob", "read", "grep", "map", "search", "write", "edit", "apply", "delete", "rename", "diff", "versions", "restore", "undo", "validate", "diagnose"];
const PROJECT_DESC = "Inspect and change the person's uploaded project with versions. Actions: list, glob{pattern}, read{file}, grep{pattern}, map, search{query} (filename/symbol/exact-text/import/test search returning exact line ranges), write{file,content}, edit{file,old,new,all,version?}, apply{changes}, delete{file}, rename{file,to}, diff{from,to}, versions, restore{version}, undo, validate, diagnose. Static checks only; nothing is executed.";
const SIMCODE_DESC = "Work in the user's SIMCODE project (inspect, read, grep, edit, write, run, test, template, learn). Results are what SIMCODE actually returned.";
const RESEARCH_DESCRIPTIONS = {
  search_papers: "Search the literature for real papers.", add_papers: "Add real papers to the research library.", get_project: "Read the research project and its sections.",
  update_project: "Update research project details.", update_profile: "Update the researcher profile.", read_section: "Read a written section.", write_section: "Write or update a project section.",
  add_note: "Save a note under a section.", ask_library: "Ask the saved papers a question.", run_tool: "Run a research method/statistics tool.",
  fill_source_details: "Complete missing reference details.", offer_export: "Offer download buttons for deliverables.", critique_text: "Critique writing like an examiner.",
  natural_voice: "Rewrite in a natural academic voice.", plagiarism_check: "Check similarity/originality.", review_paper: "Review a paper for gaps.",
  find_gaps: "Compare papers and find the research gap.", save_to_library: "Save a paper into the library.", open_page: "Open a page in the research workspace.",
};

// Pure deterministic builtins (same validated input → same output). `generate` is intentionally excluded (random/UUID).
const PURE_BUILTINS = new Set(["percent", "calc", "stats", "units", "dates", "finance", "textstats", "textops", "data", "extract", "numbers", "gpa", "age", "timezone", "color", "textinsight", "lorem", "timestamp", "splitbill", "savings", "breakeven", "roi", "loansched"]);
const ARTIFACT_BUILTINS = new Set(["workbook", "todoc", "tosheet", "analyst"]);

const TASK_SCHEMA = { type: "object", properties: { task: { type: "string", description: "The job in plain words." } }, required: ["task"], additionalProperties: false };
const OUTPUT_SCHEMA = { type: "object", properties: { ok: { type: "boolean" }, text: { type: "string" } }, required: ["ok", "text"] };

/** Complete structured manifest for a tool descriptor. */
function manifest(t, extra = {}) {
  return {
    id: t.id, name: t.name || t.id, group: t.group || "general", source: t.source || "builtin", description: t.description || "", category: t.category || "general", version: String(t.version || "1"),
    schema: t.schema || TASK_SCHEMA, outputSchema: OUTPUT_SCHEMA,
    permissions: t.permissions || ["builtin"], allowedAgentTypes: t.allowedAgentTypes || [],
    sideEffect: t.sideEffect || "read-only", cachePolicy: t.cachePolicy || { reusability: "never", strategy: "never" },
    timeoutMs: t.timeoutMs || 20000, maxExecutionSize: t.maxExecutionSize || { maxInputChars: 60000, maxOutputChars: 12000 },
    approvalRequirements: t.approvalRequirements || { required: false }, cancellationSupport: t.cancellationSupport || "cooperative",
    externalAccess: t.externalAccess || "none", risk: t.risk || "low", cost: t.cost || "free", retry: t.retry || { max: 0 },
    runtimeDiscoverable: t.runtimeDiscoverable !== false, delegatesTo: t.delegatesTo || null, denied: !!t.denied, ...extra,
  };
}

/** All tool manifests known to Simrah from existing systems. */
export function listTools({ plugins = null, project = false, simcode = false, research = false, deny = null } = {}) {
  const out = [];
  for (const t of BUILTINS) {
    const pure = PURE_BUILTINS.has(t.id), artifact = ARTIFACT_BUILTINS.has(t.id);
    out.push(manifest({
      id: t.id, name: t.label, group: "builtin", source: "builtin", description: t.desc, category: artifact ? "document" : "calculation",
      schema: TASK_SCHEMA, permissions: ["builtin"], timeoutMs: 20000, retry: { max: 0 }, risk: "low", cost: "free",
      sideEffect: artifact ? "reversible-mutation" : "read-only",
      cachePolicy: pure ? { reusability: "reusable", strategy: "pure-deterministic" } : { reusability: "never", strategy: "non-deterministic-or-artifact" },
      approvalRequirements: { required: false }, externalAccess: "none", maxExecutionSize: { maxInputChars: 120000, maxOutputChars: 20000 },
      denied: !!deny?.tools?.has(t.id),
    }));
  }
  try {
    for (const t of plugins?.tools?.() || []) out.push(manifest({
      id: `plugin:${t.key}`, name: t.label || t.key, group: "plugins", source: "plugin", description: `${t.description || t.label || t.key} (plugin: ${t.pluginName || "installed"})`,
      category: "plugin", schema: { type: "object", properties: { task: { type: "string" }, args: { type: "object" } }, required: ["task"] },
      permissions: ["plugins"], timeoutMs: 60000, retry: { max: 0 }, risk: "medium", cost: "free",
      sideEffect: "reversible-mutation", cachePolicy: { reusability: "never", strategy: "plugin-side-effects-unknown" },
      approvalRequirements: { required: false }, externalAccess: "plugin", cancellationSupport: "cooperative",
      denied: !!deny?.tools?.has(`plugin:${t.key}`),
    }));
  } catch { /* no plugins installed */ }
  if (project) out.push(manifest({
    id: "project", name: "Project files", group: "project", source: "project", description: PROJECT_DESC, category: "project",
    schema: { type: "object", properties: { action: { type: "string", enum: PROJECT_ACTIONS }, file: { type: "string" }, pattern: { type: "string" }, content: { type: "string" }, old: { type: "string" }, new: { type: "string" } }, required: ["action"] },
    permissions: ["project"], timeoutMs: 30000, retry: { max: 0 }, risk: "medium", cost: "free",
    sideEffect: "reversible-mutation", cachePolicy: { reusability: "never", strategy: "project-state" },
    approvalRequirements: { required: false, when: ["delete", "restore", "undo"] }, externalAccess: "none",
    denied: !!deny?.tools?.has("project"),
  }));
  if (simcode) out.push(manifest({
    id: "simcode", name: "SIMCODE", group: "simcode", source: "simcode", description: SIMCODE_DESC, category: "coding",
    schema: { type: "object", properties: { action: { type: "string" }, file: { type: "string" }, code: { type: "string" } }, required: ["action"] },
    permissions: ["simcode"], timeoutMs: 120000, retry: { max: 0 }, risk: "medium", cost: "free",
    sideEffect: "reversible-mutation", cachePolicy: { reusability: "never", strategy: "project-state" },
    approvalRequirements: { required: false, when: ["delete"] }, externalAccess: "none",
    denied: !!deny?.tools?.has("simcode"),
  }));
  for (const id of AGENT_TOOL_IDS) out.push(manifest({
    id, name: id.replace(/_/g, " "), group: "research", source: "existing-research", description: RESEARCH_DESCRIPTIONS[id] || "Research Agent tool.",
    category: "research", schema: { type: "object", properties: {}, additionalProperties: true }, permissions: ["research"], timeoutMs: 120000, retry: { max: 0 }, risk: "medium", cost: "free",
    sideEffect: ["write_section", "add_note", "add_papers", "save_to_library", "update_project", "update_profile"].includes(id) ? "reversible-mutation" : "read-only",
    cachePolicy: { reusability: "never", strategy: "research-session" }, approvalRequirements: { required: false }, externalAccess: "research",
    cancellationSupport: "none", runtimeDiscoverable: false, delegatesTo: "research",
    denied: !!deny?.tools?.has(id),
  }));
  if (research) out.push(manifest({
    id: "research", name: "Research Agent", group: "research", source: "existing-research",
    description: "Delegate a research request to the existing Research Agent (literature search, project sections, notes, library papers, research tools). Results are what the Research Agent actually did.",
    category: "research", schema: { type: "object", properties: { request: { type: "string", minLength: 1, maxLength: 4000, description: "What to research or do in the research workspace." } }, required: ["request"], additionalProperties: false },
    permissions: ["research"], timeoutMs: 300000, retry: { max: 0 }, risk: "medium", cost: "ai",
    sideEffect: "reversible-mutation", cachePolicy: { reusability: "never", strategy: "research-session" },
    approvalRequirements: { required: false }, externalAccess: "research", cancellationSupport: "cooperative",
  }));
  return out;
}

/** Structured manifest for one tool id (admin display / policy checks). */
export function manifestOf(id, opts = {}) {
  return listTools(opts).find((t) => t.id === id) || null;
}

/** True when the agent's declared tool permissions allow this tool manifest. */
export function toolAllowed(agent, tool, deny = null) {
  if (!tool || tool.denied) return false;
  if (deny?.tools?.has(tool.id)) return false;
  const perms = Array.isArray(agent?.tools) ? agent.tools : [];
  if (!perms.length) return false;
  if (perms.includes(tool.id)) return true;
  if (perms.includes(tool.group)) return true;
  if (tool.group === "research" && perms.includes("research")) return true;
  if (tool.group === "plugins" && perms.some((p) => p.startsWith("plugin:") && tool.id === `plugin:${p.slice(7)}`)) return true;
  return false;
}

/** Agents a tool is available to (derived from permissions), for the admin registry view. */
export function agentsForTool(tool, agents = []) {
  return agents.filter((a) => toolAllowed(a, tool)).map((a) => a.id);
}

/** Compact descriptors only — used for deferred discovery and the admin tool list. Never carries full schemas. */
export function compactTool(t, agents = []) {
  return {
    id: t.id, name: t.name, group: t.group, source: t.source, description: t.description, category: t.category,
    risk: t.risk, cost: t.cost, denied: !!t.denied, version: t.version, sideEffect: t.sideEffect,
    cache: t.cachePolicy?.reusability || "never", approvalRequired: !!t.approvalRequirements?.required,
    externalAccess: t.externalAccess, cancellationSupport: t.cancellationSupport, agents: agentsForTool(t, agents),
  };
}

const STOP = new Set("what is are the a an of for to in on and or with this that please can you me my it do how i we".split(" "));
function score(t, q) {
  const words = [...new Set(String(q || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)))];
  if (!words.length) return 1;
  const hay = `${t.id} ${t.name} ${t.description}`.toLowerCase();
  let n = 0;
  for (const w of words) if (w.length >= 2 && hay.includes(w)) n += t.id.toLowerCase() === w ? 5 : 2;
  return n;
}

/** Deferred discovery: compact, permission-filtered, bounded results for a query. Research tool IDs are not
 * auto-discovered by the generic runtime (single delegation tool `research` is offered when available). */
export function searchTools(query, { agent = null, plugins = null, project = false, simcode = false, research = false, deny = null, limit = 8 } = {}) {
  const all = listTools({ plugins, project, simcode, research, deny }).filter((t) => t.runtimeDiscoverable !== false && (!agent || toolAllowed(agent, t, deny)));
  const lim = Math.max(1, Math.min(50, limit));
  const ranked = all.map((t) => ({ t, s: score(t, query) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, lim);
  return (ranked.length ? ranked.map((x) => x.t) : all.slice(0, Math.min(4, lim))).map((t) => compactTool(t));
}

/** Loads full descriptions/schemas for the chosen tool ids only (permission checked). */
export function loadToolSchemas(ids, { agent = null, plugins = null, project = false, simcode = false, research = false, deny = null } = {}) {
  const wanted = new Set((Array.isArray(ids) ? ids : [ids]).map(String));
  return listTools({ plugins, project, simcode, research, deny }).filter((t) => wanted.has(t.id) && (!agent || toolAllowed(agent, t, deny)));
}

/** Schema-aware validation of tool arguments before execution. */
export function validateToolArguments(tool, args, { strict = false } = {}) {
  if (!tool) return { ok: false, errors: ["unknown tool"] };
  if (args != null && (typeof args !== "object" || Array.isArray(args))) return { ok: false, errors: ["arguments must be a JSON object"] };
  const obj = args && typeof args === "object" ? args : {};
  const errors = validateSchema(tool.schema || TASK_SCHEMA, obj, { strict: strict || tool.schema?.additionalProperties === false });
  const maxLen = tool.maxExecutionSize?.maxInputChars || 60000;
  if (JSON.stringify(obj).length > maxLen) errors.push(`arguments exceed the ${maxLen} character limit`);
  return errors.length ? { ok: false, errors: errors.slice(0, 8) } : { ok: true, errors: [] };
}

/** Executes a tool through its owning existing handler. Never fabricates a result. */
export async function executeTool(id, args = {}, ctx = {}) {
  const { project, plugins, simcode, deny, toolCtx = {}, signal, research = false, researchDelegate = null, pluginContext } = ctx;
  const tool = listTools({ plugins, project: !!project, simcode: !!simcode, research, deny }).find((t) => t.id === String(id || ""));
  if (!tool) return { ok: false, error: "No such tool." };
  if (tool.denied) return { ok: false, error: "That tool isn't allowed for this account." };
  const validation = validateToolArguments(tool, args ?? {}, { strict: tool.schema?.additionalProperties === false });
  if (!validation.ok) return { ok: false, error: `Invalid arguments: ${validation.errors.join("; ")}`, validation: { ok: false, errors: validation.errors } };
  if (requiresToolApproval(tool, args || {})) {
    const approval = consumeToolApproval({ approvalId: toolCtx.approvalId, user: toolCtx.user, projectId: toolCtx.projectId ?? null, runId: toolCtx.runId || "", toolId: tool.id, args: args || {} });
    if (!approval.ok) return { ok: false, error: approval.reason, needsApproval: true, toolId: tool.id, argsHash: argsHash(args || {}) };
  }
  try {
    if (id === "research") {
      if (!researchDelegate) return { ok: false, error: "Research delegation is unavailable for this request." };
      const r = await researchDelegate({ request: String(args?.request || ""), args, signal });
      const ok = r?.ok !== false && !r?.error;
      return { ok, text: typeof r === "string" ? r : String(r?.text || r?.reply || ""), data: r, error: ok ? "" : String(r?.error || "Research Agent failed.") };
    }
    if (tool.delegatesTo === "research") {
      if (!researchDelegate) return { ok: false, error: "Research tools run through the existing Research Agent (delegation), not the generic runtime." };
      const r = await researchDelegate({ tool: tool.id, args: args || {}, signal });
      return { ok: r?.ok !== false && !r?.error, text: String(r?.text || r?.reply || ""), data: r, error: r?.error || "" };
    }
    if (id === "project") {
      if (!project) return { ok: false, error: "The project is unavailable for this request." };
      const data = await project(args, { signal });
      return { ok: data?.ok !== false && !data?.error, text: typeof data === "string" ? data : JSON.stringify(data), data };
    }
    if (id === "simcode") {
      if (!simcode) return { ok: false, error: "SIMCODE control is unavailable for this request." };
      const data = await simcode(args, { signal });
      return { ok: data?.ok !== false && !data?.error, text: typeof data === "string" ? data : JSON.stringify(data), data };
    }
    if (id.startsWith("plugin:")) {
      if (!plugins) return { ok: false, error: "Plugins are unavailable." };
      const r = await plugins.runTool(id.slice(7), { task: String(args?.task || ""), args, files: toolCtx.files || [] }, { signal });
      return { ok: true, text: String(r.text || r.md || ""), data: r };
    }
    const builtin = BUILTIN_BY_ID[id];
    if (!builtin) return { ok: false, error: "No such tool." };
    if (deny?.tools?.has(id)) return { ok: false, error: "That tool isn't allowed for this account." };
    const task = String(args?.task ?? args?.input ?? "");
    const matched = builtin.match(task, toolCtx);
    if (!matched) return { ok: false, error: `That tool couldn't read the task "${task.slice(0, 80)}".` };
    const r = runBuiltin(id, matched, toolCtx);
    return { ok: true, text: String(r.text || r.md || ""), data: r };
  } catch (e) {
    if (e?.cancelled || signal?.aborted) return { ok: false, error: "Cancelled.", cancelled: true };
    return { ok: false, error: String(e?.message || e).slice(0, 300) };
  }
}

/** Skills and capability catalogue from existing systems (plugins playbooks + catalogue), for admin/UI discovery. */
export function listSkills({ plugins = null } = {}) {
  const cat = buildCatalogue({ plugins });
  return cat.filter((c) => c.kind === "skill" || c.kind === "document" || c.kind === "starter").map((c) => ({
    id: c.id, name: c.label, description: c.description, kind: c.kind, status: c.status, cost: c.cost, offline: c.offline, network: c.network,
  }));
}
