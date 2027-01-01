// v3.16 Admin-configurable executable workflows: validated graphs of existing agents, conditions, dependencies,
// parallel/sequential execution, retries, failure branches, output validation and approval pauses. Draft → publish →
// rollback with version history; dry-run/validation; persisted workflow runs and resume for approvals.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { getAgent } from "./agents/registry.js";
import { BUILTIN_BY_ID } from "./work/builtins.js";

const AREA = "workflows";
const KEY_PUBLISHED = "workflows.published";
const KEY_DRAFT = "workflows.draft";
const NODE_TYPES = new Set(["agent", "condition", "approval", "tool"]);
const OPS = new Set(["equals", "not_equals", "contains", "not_contains", "exists", "not_exists", "matches", "gt", "lt"]);
const FAILURE = new Set(["stop", "continue"]);
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, n);
const newId = (p) => `${p}_${randomUUID()}`;
const str = (v, max) => clip(v, max);
const list = (v) => Array.isArray(v) ? [...new Set(v.map((x) => str(x, 60)).filter(Boolean))] : [];
const clampInt = (v, min, max, fallback) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback; };
const bool = (v, fallback) => (typeof v === "boolean" ? v : fallback);

const publishedDoc = () => {
  const saved = getSetting(KEY_PUBLISHED, null);
  if (saved && Array.isArray(saved.workflows)) return saved;
  return { version: 1, updatedAt: now(), workflows: [] };
};
const draftDoc = () => getSetting(KEY_DRAFT, null) || { ...clone(publishedDoc()), baseVersion: publishedDoc().version, draft: false };
const clone = (v) => JSON.parse(JSON.stringify(v));

function recordVersion(version, data, note, byAdmin) {
  db.run("INSERT INTO config_versions (area, version, data_json, note, by_admin, created_at) VALUES (?,?,?,?,?,?)", AREA, version, JSON.stringify(data), str(note, 300), str(byAdmin, 120), now());
}
function nextVersion() { return (Number(db.get("SELECT COALESCE(MAX(version),0) AS v FROM config_versions WHERE area=?", AREA)?.v) || 0) + 1; }
export function ensureWorkflowsPublished() {
  const pub = publishedDoc();
  if (!getSetting(KEY_PUBLISHED, null)) putSetting(KEY_PUBLISHED, pub);
  if (!workflowHistory(1).length) recordVersion(pub.version, pub, "initial defaults", "system");
  return pub;
}

/* ---------- validation ---------- */
function checkTemplate(text, nodeIds, where) {
  for (const m of String(text || "").matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)) {
    const token = m[1];
    if (token === "input" || token === "context") continue;
    const ref = /^nodes\.([a-z][a-z0-9_-]*)\.(output|status|artifacts)$/.exec(token);
    if (!ref || !nodeIds.has(ref[1])) throw new HttpError(400, `Unknown template reference {{${token}}} in ${where}.`);
  }
}
function normalizeWhen(input, nodeIds, where) {
  if (!input || typeof input !== "object") throw new HttpError(400, `${where}: a condition needs a when object.`);
  const source = str(input.source, 80);
  if (source !== "input" && source !== "context") {
    const m = /^nodes\.([a-z][a-z0-9_-]*)\.(output|status|artifacts)$/.exec(source);
    if (!m || !nodeIds.has(m[1])) throw new HttpError(400, `${where}: unknown condition source "${source}".`);
  }
  const op = str(input.op, 20) || "equals";
  if (!OPS.has(op)) throw new HttpError(400, `${where}: unknown condition operator "${op}".`);
  const value = str(input.value, 4000);
  if (op === "matches") { try { new RegExp(value); } catch { throw new HttpError(400, `${where}: condition pattern isn't a valid regular expression.`); } }
  checkTemplate(value, nodeIds, `${where} condition value`);
  return { source, op, value };
}
function normalizeNode(raw, nodeIds, workflowId, idx) {
  if (!raw || typeof raw !== "object") throw new HttpError(400, `Node ${idx + 1} isn't valid.`);
  const id = str(raw.id, 40).toLowerCase();
  if (!/^[a-z][a-z0-9_-]{0,40}$/.test(id)) throw new HttpError(400, `Node ${idx + 1}: id must be lowercase letters, numbers, dashes or underscores.`);
  const type = str(raw.type, 20).toLowerCase() || "agent";
  if (!NODE_TYPES.has(type)) throw new HttpError(400, `Node "${id}": type must be agent, tool, condition or approval.`);
  const name = str(raw.name, 80) || id;
  const agent = type === "agent" ? str(raw.agent, 40).toLowerCase() : "";
  if (type === "agent") {
    if (!agent) throw new HttpError(400, `Node "${id}" needs an agent.`);
    if (!getAgent(agent)) throw new HttpError(400, `Node "${id}": agent "${agent}" isn't registered.`);
  }
  const tool = type === "tool" ? str(raw.tool, 40).toLowerCase() : "";
  if (type === "tool") {
    if (!tool) throw new HttpError(400, `Node "${id}" needs a tool.`);
    if (!BUILTIN_BY_ID[tool]) throw new HttpError(400, `Node "${id}": "${tool}" isn't a registered built-in tool.`);
  }
  const dependsOn = list(raw.dependsOn);
  for (const d of dependsOn) {
    if (d === id || !nodeIds.has(d)) throw new HttpError(400, `Node "${id}": dependency "${d}" doesn't exist.`);
  }
  const when = raw.when && typeof raw.when === "object" && (raw.when.source || raw.when.op) ? normalizeWhen(raw.when, nodeIds, `Node "${id}"`) : null;
  if (type === "condition" && !when) throw new HttpError(400, `Node "${id}": condition nodes need a when rule.`);
  const input = type === "agent" || type === "tool" ? (str(raw.input, 4000) || "{{input}}") : "";
  const instruction = type === "agent" ? str(raw.instruction, 2000) : "";
  if (type === "agent" || type === "tool") checkTemplate(input, nodeIds, `Node "${id}" input`);
  if (type === "agent") checkTemplate(instruction, nodeIds, `Node "${id}" instruction`);
  const retries = clampInt(raw.retries, 0, 3, 0);
  const onFailure = FAILURE.has(raw.onFailure) ? raw.onFailure : "stop";
  const approval = bool(raw.approval, false) || type === "approval";
  const validationRaw = raw.validate && typeof raw.validate === "object" ? raw.validate : null;
  let validation = null;
  if (validationRaw) {
    const minLength = validationRaw.minLength != null ? clampInt(validationRaw.minLength, 0, 200000, 0) : 0;
    const maxLength = validationRaw.maxLength != null ? clampInt(validationRaw.maxLength, 1, 500000, 100000) : 0;
    const matches = str(validationRaw.matches, 500);
    if (matches) { try { new RegExp(matches); } catch { throw new HttpError(400, `Node "${id}": validation pattern isn't a valid regular expression.`); } }
    const artifactRequired = bool(validationRaw.artifactRequired, false);
    if (minLength || maxLength || matches || artifactRequired) validation = { minLength: minLength || 0, maxLength, matches, artifactRequired };
  }
  return { id, name, type, agent, tool, instruction, input, dependsOn, when, retries, timeoutMs: raw.timeoutMs != null ? clampInt(raw.timeoutMs, 5000, 600000, 180000) : undefined, approval, onFailure, validate: validation || undefined };
}
function topoLayers(nodes) {
  const ids = new Set(nodes.map((n) => n.id));
  const done = new Set(), layers = [], remaining = new Map(nodes.map((n) => [n.id, n]));
  while (remaining.size) {
    const ready = [...remaining.values()].filter((n) => n.dependsOn.every((d) => done.has(d) || !ids.has(d))).map((n) => n.id);
    if (!ready.length) throw new HttpError(400, "Workflow dependencies contain a cycle.");
    layers.push(ready);
    for (const id of ready) { done.add(id); remaining.delete(id); }
  }
  return layers;
}

/** Validates and normalizes one workflow definition. */
export function normalizeWorkflow(input, existing = null) {
  if (!input || typeof input !== "object") throw new HttpError(400, "Workflow details are required.");
  const base = existing || {};
  const id = str(input.id ?? base.id, 40).toLowerCase();
  if (!/^[a-z][a-z0-9_-]{1,40}$/.test(id)) throw new HttpError(400, "Workflow id must be 2-41 characters: lowercase letters, numbers, dashes or underscores.");
  const name = str(input.name ?? base.name, 80);
  if (!name) throw new HttpError(400, "Give the workflow a name.");
  const rawNodes = Array.isArray(input.nodes) ? input.nodes : Array.isArray(base.nodes) ? base.nodes : [];
  if (!rawNodes.length) throw new HttpError(400, "A workflow needs at least one node.");
  if (rawNodes.length > 30) throw new HttpError(400, "A workflow can have at most 30 nodes.");
  const ids = new Set();
  for (const n of rawNodes) { const nid = str(n?.id, 40).toLowerCase(); if (!nid) throw new HttpError(400, "Every node needs an id."); if (ids.has(nid)) throw new HttpError(400, `Duplicate node id: ${nid}`); ids.add(nid); }
  const nodes = rawNodes.map((n, i) => normalizeNode(n, ids, id, i));
  topoLayers(nodes);
  const outputFrom = str(input.outputFrom ?? base.outputFrom, 40).toLowerCase();
  if (outputFrom && !ids.has(outputFrom)) throw new HttpError(400, "Output node doesn't exist in this workflow.");
  return {
    id, name, description: str(input.description ?? base.description, 400),
    enabled: bool(input.enabled, base.enabled ?? true),
    maxParallel: clampInt(input.maxParallel ?? base.maxParallel, 1, 6, 3),
    outputFrom: outputFrom || "",
    version: clampInt(input.version ?? base.version, 1, 1_000_000, 1),
    nodes,
  };
}

/* ---------- registry: published / draft / versions ---------- */
export function listWorkflows({ includeDisabled = true } = {}) {
  const doc = publishedDoc();
  const all = doc.workflows.map((w) => ({ ...w, configVersion: doc.version }));
  return includeDisabled ? all : all.filter((w) => w.enabled !== false);
}
export function getWorkflow(id) { return listWorkflows().find((w) => w.id === str(id, 40).toLowerCase()) || null; }
export function requireWorkflow(id) { const w = getWorkflow(id); if (!w) throw new HttpError(404, "That workflow isn't registered."); return w; }
export function availableWorkflows(user) { if (!user) return []; return listWorkflows({ includeDisabled: false }); }

export function getWorkflowDraft() {
  const d = draftDoc();
  return { ...d, publishedVersion: publishedDoc().version, dirty: !!d.draft };
}
export function saveWorkflowDraft(patch = {}, byAdmin = "") {
  const pub = publishedDoc(), current = draftDoc();
  const workflows = clone(current.workflows || []);
  const upserts = Array.isArray(patch.workflows) ? patch.workflows : Array.isArray(patch) ? patch : null;
  if (upserts) {
    for (const input of upserts) {
      const i = workflows.findIndex((w) => w.id === str(input?.id, 40).toLowerCase());
      const existing = i >= 0 ? workflows[i] : null;
      const next = normalizeWorkflow(input, existing);
      if (input.version == null) next.version = (existing?.version || 0) + 1;
      if (i >= 0) workflows[i] = next; else workflows.push(next);
    }
  }
  if (patch.remove && Array.isArray(patch.remove)) {
    for (const id of patch.remove) { const i = workflows.findIndex((w) => w.id === str(id, 40).toLowerCase()); if (i >= 0) workflows.splice(i, 1); }
  }
  const seen = new Set(); for (const w of workflows) { if (seen.has(w.id)) throw new HttpError(400, `Duplicate workflow id: ${w.id}`); seen.add(w.id); }
  const draft = { version: pub.version, updatedAt: now(), draft: true, updatedBy: str(byAdmin, 120), workflows };
  putSetting(KEY_DRAFT, draft);
  return getWorkflowDraft();
}
export function discardWorkflowDraft() { const pub = publishedDoc(); putSetting(KEY_DRAFT, { ...pub, draft: false }); return getWorkflowDraft(); }
export function publishWorkflowDraft(byAdmin = "", note = "") {
  const draft = draftDoc(), pub = publishedDoc(), version = nextVersion();
  const data = { version, updatedAt: now(), updatedBy: str(byAdmin, 120), workflows: draft.workflows || [] };
  putSetting(KEY_PUBLISHED, data); recordVersion(version, data, note || "publish", byAdmin);
  putSetting(KEY_DRAFT, { ...data, draft: false });
  return { ...data, previousVersion: pub.version };
}
export function workflowHistory(limit = 30) {
  return db.all("SELECT id, version, note, by_admin, created_at FROM config_versions WHERE area=? ORDER BY version DESC LIMIT ?", AREA, Math.max(1, Math.min(100, Number(limit) || 30))).map((r) => ({ id: r.id, version: r.version, note: r.note || "", by: r.by_admin || "", createdAt: r.created_at }));
}
export function rollbackWorkflowConfig(version, byAdmin = "") {
  const row = db.get("SELECT * FROM config_versions WHERE area=? AND version=?", AREA, Number(version));
  if (!row) throw new HttpError(404, "That configuration version wasn't found.");
  const prev = parse(row.data_json, null);
  if (!prev || !Array.isArray(prev.workflows)) throw new HttpError(500, "That saved configuration is damaged.");
  const next = nextVersion(), data = { version: next, updatedAt: now(), updatedBy: str(byAdmin, 120), workflows: prev.workflows };
  putSetting(KEY_PUBLISHED, data); recordVersion(next, data, `rollback to v${version}`, byAdmin);
  putSetting(KEY_DRAFT, { ...data, draft: false });
  return data;
}

/* ---------- templates, conditions, output validation ---------- */
function buildVars(input, context, steps) {
  const nodes = {};
  for (const [id, s] of Object.entries(steps || {})) nodes[id] = { output: s.output || "", status: s.status || "pending", artifacts: (s.artifacts || []).map((a) => a.name || a.title || a.kind || "file").join(", ") };
  return { input: String(input ?? ""), context: String(context ?? ""), nodes };
}
function tokenValue(token, vars) {
  if (token === "input") return vars.input;
  if (token === "context") return vars.context;
  const m = /^nodes\.([a-z][a-z0-9_-]*)\.(output|status|artifacts)$/.exec(token);
  if (!m) return undefined;
  const n = vars.nodes?.[m[1]];
  return n ? n[m[2]] : undefined;
}
export function renderTemplate(text, vars) {
  return String(text ?? "").replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, token) => { const v = tokenValue(token, vars); return v == null ? "" : String(v); });
}
export function evaluateWhen(when, vars) {
  if (!when) return true;
  const raw = tokenValue(when.source, vars);
  const value = renderTemplate(when.value ?? "", vars);
  const has = raw !== undefined && raw !== null && String(raw).trim() !== "";
  switch (when.op) {
    case "exists": return has;
    case "not_exists": return !has;
    case "equals": return String(raw ?? "") === value;
    case "not_equals": return String(raw ?? "") !== value;
    case "contains": return String(raw ?? "").includes(value);
    case "not_contains": return !String(raw ?? "").includes(value);
    case "matches": try { return new RegExp(value).test(String(raw ?? "")); } catch { return false; }
    case "gt": return Number(raw) > Number(value);
    case "lt": return Number(raw) < Number(value);
    default: return false;
  }
}
export function validateNodeOutput(rule, text, artifacts = []) {
  if (!rule) return [];
  const issues = [], s = String(text ?? "");
  if (rule.minLength && s.trim().length < rule.minLength) issues.push(`output is shorter than ${rule.minLength} characters`);
  if (rule.maxLength && s.length > rule.maxLength) issues.push(`output is longer than ${rule.maxLength} characters`);
  if (rule.matches) { try { if (!new RegExp(rule.matches).test(s)) issues.push("output does not match the required pattern"); } catch { issues.push("validation pattern is invalid"); } }
  if (rule.artifactRequired && !(artifacts || []).length) issues.push("a deliverable/artifact is required");
  return issues;
}

/* ---------- dry-run ---------- */
export function dryRunWorkflow(input, sampleInput = "") {
  const workflow = normalizeWorkflow(input);
  const layers = topoLayers(workflow.nodes);
  const steps = Object.fromEntries(workflow.nodes.map((n) => [n.id, { output: "", status: "pending", artifacts: [] }]));
  const warnings = [];
  const nodes = workflow.nodes.map((n) => {
    const vars = buildVars(sampleInput, "", steps);
    const agent = n.type === "agent" ? getAgent(n.agent) : null;
    if (n.type === "agent" && agent && agent.enabled === false) warnings.push(`Node "${n.id}" uses disabled agent "${n.agent}".`);
    if (n.type === "tool" && !BUILTIN_BY_ID[n.tool]) warnings.push(`Node "${n.id}" uses unknown tool "${n.tool}".`);
    let estimate = "runs";
    if (n.type !== "condition" && n.when) {
      const refsOutput = /^nodes\..*\.output$/.test(n.when.source);
      if (!refsOutput) estimate = evaluateWhen(n.when, vars) ? "runs" : "skipped by input condition";
      else estimate = "depends on earlier node output";
    }
    if (n.when && /^nodes\.([a-z][a-z0-9_-]*)\./.test(n.when.source)) {
      const ref = /^nodes\.([a-z][a-z0-9_-]*)\./.exec(n.when.source)[1];
      if (!n.dependsOn.includes(ref)) warnings.push(`Node "${n.id}" reads node "${ref}" but does not depend on it.`);
    }
    if (n.when && n.when.source === "input" || n.when?.source === "context") estimate = evaluateWhen(n.when, vars) ? "runs" : "skipped by input condition";
    return { id: n.id, name: n.name, type: n.type, agent: n.agent || "", tool: n.tool || "", dependsOn: n.dependsOn, approval: n.approval, estimate };
  });
  return { ok: true, workflow: { id: workflow.id, name: workflow.name, enabled: workflow.enabled, nodes: workflow.nodes.length }, layers, nodes, warnings, message: `Valid workflow: ${workflow.nodes.length} node${workflow.nodes.length === 1 ? "" : "s"} in ${layers.length} layer${layers.length === 1 ? "" : "s"}.` };
}

/* ---------- execution ---------- */
function initSteps(workflow, existing = null) {
  const steps = existing ? { ...existing } : {};
  for (const n of workflow.nodes) if (!steps[n.id]) steps[n.id] = { id: n.id, name: n.name, type: n.type, status: "pending", attempts: 0, output: "", error: "", summary: "", artifacts: [], sources: [], approved: false, startedAt: "", completedAt: "" };
  return steps;
}
function publicSteps(workflow, steps) { return workflow.nodes.map((n) => { const s = steps[n.id] || {}; return { id: n.id, name: n.name, type: n.type, agent: n.agent || "", tool: n.tool || "", status: s.status || "pending", attempts: s.attempts || 0, output: s.output || "", error: s.error || "", summary: s.summary || "", artifacts: s.artifacts || [], sources: s.sources || [], approved: !!s.approved, startedAt: s.startedAt || "", completedAt: s.completedAt || "" }; }); }
const TASK_STATE = { pending: "pending", running: "running", waiting_approval: "waiting", completed: "completed", failed: "failed", skipped: "completed", cancelled: "cancelled" };

function persistRun(runId, { status, output, error, steps, workflow, at = now() }) {
  db.run("UPDATE workflow_runs SET status=?, output=?, error=?, steps_json=?, updated_at=? WHERE id=?", status, output ?? "", str(error || "", 500), JSON.stringify(steps || {}), at, runId);
  void workflow;
}
const loadRunRow = (user, runId) => {
  if (!user?.id) throw new HttpError(401, "Please sign in.");
  const row = db.get("SELECT * FROM workflow_runs WHERE id=? AND user_id=?", String(runId || ""), user.id);
  if (!row) throw new HttpError(404, "That workflow run was not found.");
  return row;
};
export function getWorkflowRun(user, runId) {
  const row = loadRunRow(user, runId);
  const workflow = parse(row.graph_json, { nodes: [] }) || { nodes: [] };
  const steps = parse(row.steps_json, {}) || {};
  return { id: row.id, projectId: row.project_id || null, conversationId: row.conversation_id || null, workflowId: row.workflow_id, workflowVersion: row.workflow_version, status: row.status, input: row.input || "", output: row.output || "", error: row.error || "", workflow, steps: publicSteps(workflow, steps), createdAt: row.created_at, updatedAt: row.updated_at };
}
export function listWorkflowRuns({ user = null, projectId = null, limit = 30 } = {}) {
  const n = Math.max(1, Math.min(100, Number(limit) || 30));
  const rows = user ? (projectId ? db.all("SELECT * FROM workflow_runs WHERE user_id=? AND project_id=? ORDER BY created_at DESC LIMIT ?", user.id, projectId, n) : db.all("SELECT * FROM workflow_runs WHERE user_id=? ORDER BY created_at DESC LIMIT ?", user.id, n))
    : (projectId ? db.all("SELECT * FROM workflow_runs WHERE project_id=? ORDER BY created_at DESC LIMIT ?", projectId, n) : db.all("SELECT * FROM workflow_runs ORDER BY created_at DESC LIMIT ?", n));
  return rows.map((r) => ({ id: r.id, userId: r.user_id, projectId: r.project_id || null, conversationId: r.conversation_id || null, workflowId: r.workflow_id, workflowVersion: r.workflow_version, status: r.status, error: r.error || "", outputPreview: String(r.output || "").slice(0, 200), createdAt: r.created_at, updatedAt: r.updated_at }));
}

/**
 * Executes or resumes a workflow run. deps.runAgentStep is required for agent nodes (orchestrator supplies it,
 * delegating to the existing Research Agent / Work engine). Persists steps after every node for recovery/audit.
 */
export async function runWorkflow({ user, workflow = null, input = "", context = "", projectId = null, conversationId = null, runId = null, approveNodes = null, deps = {}, signal, emit = () => {} } = {}) {
  if (!user?.id) throw new HttpError(401, "Please sign in.");
  let row = null, wf, steps, id;
  if (runId) {
    row = loadRunRow(user, runId);
    if (!["waiting_approval", "running", "paused", "interrupted"].includes(row.status)) return { status: row.status, reply: row.output || "", runId: row.id, workflowId: row.workflow_id, steps: publicSteps(parse(row.graph_json, { nodes: [] }), parse(row.steps_json, {})), error: row.error || "" };
    wf = workflow || parse(row.graph_json, null);
    steps = initSteps(wf, parse(row.steps_json, {}) || {});
    id = row.id;
    input = row.input || "";
    const approved = Array.isArray(approveNodes) ? approveNodes : [];
    for (const nid of approved) if (steps[nid] && (steps[nid].status === "waiting_approval" || steps[nid].status === "pending")) { steps[nid].approved = true; steps[nid].status = "pending"; steps[nid].error = ""; }
    for (const s of Object.values(steps)) {
      if (s.status === "waiting_approval") s.status = "pending";
      if (s.status === "running") { s.status = "pending"; s.error = "Resumed after interruption."; }
    }
    projectId = row.project_id || null; conversationId = row.conversation_id || null;
    row.status = "running"; persistRun(id, { status: "running", output: row.output || "", error: "", steps, workflow: wf });
  } else {
    if (!workflow) throw new HttpError(400, "A workflow is required.");
    wf = workflow;
    steps = initSteps(wf);
    id = newId("wfr"); const at = now();
    db.run("INSERT INTO workflow_runs (id,user_id,project_id,conversation_id,workflow_id,workflow_version,status,input,output,graph_json,steps_json,error,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id, user.id, projectId || null, conversationId || null, wf.id, wf.version || 1, "running", clip(input, 60000), "", JSON.stringify(wf), JSON.stringify(steps), "", at, at);
  }
  const emitStep = (node, state, extra = {}) => emit({ t: "task", task: { id: `wf_${node.id}`, label: node.name || node.id, via: "workflow", state, status: state === "completed" ? "done" : state === "failed" ? "error" : state === "cancelled" ? "error" : state, agentId: node.agent || node.tool || "workflow", summary: extra.summary || "", error: extra.error || "", workflowId: wf.id } });
  const finishPayloadDone = () => wf.nodes.filter((n) => ["agent", "tool"].includes(n.type) && steps[n.id].status === "completed");
  const finishOutput = () => {
    const doneNodes = finishPayloadDone();
    const chosen = wf.outputFrom && steps[wf.outputFrom]?.status === "completed" ? steps[wf.outputFrom] : doneNodes[doneNodes.length - 1];
    return chosen ? chosen.output || "" : "";
  };
  const finishPayload = (status, extra = {}) => {
    const arts = [], srcs = [], used = new Set(), tasks = [];
    for (const n of wf.nodes) {
      const s = steps[n.id];
      if (s?.artifacts?.length) arts.push(...s.artifacts);
      if (s?.sources?.length) srcs.push(...s.sources);
      if (n.type === "agent" && s?.status === "completed") used.add(n.agent);
      tasks.push({ id: `wf_${n.id}`, label: n.name || n.id, state: TASK_STATE[s?.status] || s?.status || "pending", via: "workflow", summary: s?.summary || "", error: s?.error || "", agentId: n.agent || n.tool || "workflow" });
    }
    return { status, reply: extra.reply ?? finishOutput(), runId: id, workflowId: wf.id, workflowName: wf.name, steps: publicSteps(wf, steps), tasks, artifacts: arts, sources: srcs, agents: [...used], error: extra.error || "", ...(extra.pending ? { pending: extra.pending } : {}) };
  };
  const aborted = () => !!signal?.aborted;
  const nodeTimeout = (ms, ext) => {
    const c = new AbortController(); const t = setTimeout(() => c.abort(Object.assign(new Error("Workflow node timed out."), { name: "TimeoutError" })), Math.max(5000, ms || 180000)); t.unref?.();
    const sig = ext && typeof AbortSignal.any === "function" ? AbortSignal.any([c.signal, ext]) : (ext || c.signal);
    return { signal: sig, clear: () => clearTimeout(t) };
  };
  const executeNode = async (node) => {
    const s = steps[node.id]; s.status = "running"; s.startedAt = s.startedAt || now(); s.error = "";
    emitStep(node, "running");
    if (node.type === "approval") { s.status = "completed"; s.output = "approved"; s.summary = "Approved"; s.completedAt = now(); persistRun(id, { status: "running", steps, workflow: wf }); emitStep(node, "completed", { summary: s.summary }); return; }
    if (node.type === "condition") {
      const vars = buildVars(input, context, steps);
      const yes = evaluateWhen(node.when, vars);
      s.status = "completed"; s.output = yes ? "true" : "false"; s.summary = `Condition: ${s.output}`; s.completedAt = now();
      persistRun(id, { status: "running", steps, workflow: wf }); emitStep(node, "completed", { summary: s.summary }); return;
    }
    const vars = buildVars(input, context, steps), rendered = renderTemplate(node.input || "{{input}}", vars) + (node.instruction ? `\n\n${renderTemplate(node.instruction, vars)}` : "");
    if (node.type === "agent" && typeof deps.runAgentStep !== "function") throw new HttpError(500, "Workflow execution isn't configured.");
    if (node.type === "tool" && typeof deps.runToolStep !== "function") throw new HttpError(500, "Workflow tool execution isn't configured.");
    const retries = Math.max(0, Math.min(3, Number(node.retries) || 0));
    let finalErr = "";
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (aborted()) { s.status = "cancelled"; s.error = "Stopped."; emitStep(node, "cancelled", { error: s.error }); return; }
      s.attempts = attempt + 1; s.status = "running"; s.error = "";
      emit({ t: "step", text: `${node.name || node.id}${attempt ? ` (retry ${attempt}/${retries})` : ""}…` });
      const timeout = nodeTimeout(node.timeoutMs, signal);
      try {
        const r = node.type === "tool"
          ? await deps.runToolStep({ user, toolId: node.tool, task: rendered, projectId, conversationId, deps: deps.agentDeps || deps, signal: timeout.signal, emit })
          : await deps.runAgentStep({ user, agentId: node.agent, message: rendered, projectId, conversationId, deps: deps.agentDeps || deps, signal: timeout.signal, emit });
        const nodeTimedOut = timeout.signal.aborted && !aborted() && r?.status !== "failed";
        timeout.clear();
        if (aborted()) throw Object.assign(new Error("Stopped."), { cancelled: true });
        if (nodeTimedOut) throw new Error("Workflow node timed out.");
        if (r?.status === "cancelled") throw Object.assign(new Error("Stopped."), { cancelled: true });
        if (r?.status === "failed") throw new Error(r.error || "Agent failed.");
        const text = String(r?.reply || "").trim();
        const issues = validateNodeOutput(node.validate, text, r?.artifacts || []);
        if (issues.length) throw new Error(`Output validation failed: ${issues.join("; ")}`);
        s.status = "completed"; s.output = text; s.artifacts = r?.artifacts || []; s.sources = r?.sources || []; s.error = ""; s.summary = clip(text.replace(/[#*_`>\-]/g, "").trim().split("\n").find((l) => l.trim()) || "Done", 120); s.completedAt = now();
        persistRun(id, { status: "running", steps, workflow: wf }); emitStep(node, "completed", { summary: s.summary });
        return;
      } catch (e) {
        timeout.clear();
        finalErr = String(e?.message || e || "failed");
        if (aborted() || e?.cancelled) { s.status = "cancelled"; s.error = "Stopped."; persistRun(id, { status: "running", steps, workflow: wf }); emitStep(node, "cancelled", { error: s.error }); return; }
        s.error = clip(finalErr, 300);
        if (attempt < retries) { emit({ t: "step", text: `${node.name || node.id} failed, retrying…` }); continue; }
        s.status = "failed"; s.completedAt = now(); persistRun(id, { status: "running", steps, workflow: wf }); emitStep(node, "failed", { error: s.error });
      }
    }
    void finalErr;
  };
  const maxLoops = (wf.nodes.length + 1) * 4 + 10;
  for (let loop = 0; loop < maxLoops; loop++) {
    if (aborted()) { persistRun(id, { status: "cancelled", output: finishOutput(), error: "Stopped.", steps, workflow: wf }); return finishPayload("cancelled", { error: "Stopped." }); }
    // 1. skip propagation
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of wf.nodes) {
        const s = steps[n.id];
        if (s.status !== "pending") continue;
        const depsStatus = n.dependsOn.map((d) => steps[d]?.status || "pending");
        if (!depsStatus.every((x) => ["completed", "failed", "skipped", "cancelled"].includes(x))) continue;
        const vars = buildVars(input, context, steps);
        if (n.type !== "condition" && n.when) {
          if (!evaluateWhen(n.when, vars)) { s.status = "skipped"; s.summary = "Skipped (condition false)"; changed = true; continue; }
        }
        const badDeps = n.dependsOn.filter((d) => steps[d].status !== "completed");
        if (badDeps.length) {
          const explicit = n.when && /^nodes\./.test(n.when.source) && n.when.source.endsWith(".status") && evaluateWhen(n.when, vars);
          if (!explicit) { s.status = "skipped"; s.summary = "Skipped (dependency not completed)"; changed = true; }
        }
      }
    }
    // 2. ready nodes
    const pending = wf.nodes.filter((n) => steps[n.id].status === "pending");
    if (!pending.length) break;
    const ready = pending.filter((n) => n.dependsOn.every((d) => ["completed", "failed", "skipped", "cancelled"].includes(steps[d]?.status || "pending")));
    if (!ready.length) { persistRun(id, { status: "failed", error: "Workflow stalled: dependencies could not be satisfied.", steps, workflow: wf }); return finishPayload("failed", { error: "Workflow stalled: dependencies could not be satisfied.", reply: finishOutput() || "The workflow couldn't continue." }); }
    // 3. approvals
    const needApproval = ready.filter((n) => (n.type === "approval" || n.approval === true) && !steps[n.id].approved);
    if (needApproval.length) {
      for (const n of needApproval) steps[n.id].status = "waiting_approval";
      const lastOut = finishOutput();
      const pendingNames = needApproval.map((n) => n.name || n.id);
      const reply = `${lastOut ? `${lastOut}\n\n` : ""}Waiting for your approval to continue: ${pendingNames.join(", ")}.`;
      persistRun(id, { status: "waiting_approval", output: lastOut, steps, workflow: wf });
      for (const n of needApproval) emitStep(n, "waiting");
      return finishPayload("waiting_approval", { reply, pending: needApproval.map((n) => ({ id: n.id, name: n.name || n.id })) });
    }
    // 4. execute ready batch bounded by maxParallel
    const limit = Math.max(1, Math.min(6, Number(wf.maxParallel) || 3));
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, ready.length) }, async () => {
      for (;;) { const i = next++; if (i >= ready.length) return; if (aborted()) return; await executeNode(ready[i]); }
    });
    await Promise.all(workers);
    // 5. stop on unhandled failure
    const stopFail = wf.nodes.find((n) => steps[n.id].status === "failed" && n.onFailure !== "continue");
    if (stopFail) {
      const err = `Workflow stopped at "${stopFail.name || stopFail.id}": ${steps[stopFail.id].error || "failed"}`;
      const lastOut = finishOutput();
      persistRun(id, { status: "failed", output: lastOut, error: err, steps, workflow: wf });
      return finishPayload("failed", { error: err, reply: lastOut || err });
    }
  }
  const failedUnhandled = wf.nodes.find((n) => steps[n.id].status === "failed" && n.onFailure !== "continue");
  if (failedUnhandled) {
    const err = `Workflow stopped at "${failedUnhandled.name || failedUnhandled.id}": ${steps[failedUnhandled.id].error || "failed"}`;
    persistRun(id, { status: "failed", output: finishOutput(), error: err, steps, workflow: wf });
    return finishPayload("failed", { error: err, reply: finishOutput() || err });
  }
  const output = finishOutput();
  const agentSteps = wf.nodes.filter((n) => n.type === "agent" || n.type === "tool");
  const failedCount = agentSteps.filter((n) => steps[n.id].status === "failed").length;
  const completedCount = agentSteps.filter((n) => steps[n.id].status === "completed").length;
  const status = completedCount === 0 && failedCount > 0 ? "failed" : "completed";
  const error = status === "failed" ? "No workflow agent step completed." : "";
  persistRun(id, { status, output, error, steps, workflow: wf });
  return finishPayload(status, { reply: output || (status === "failed" ? error : "Done."), error });
}

/** Marks a waiting run cancelled (owner only). */
export function cancelWorkflowRun(user, runId) {
  const row = loadRunRow(user, runId);
  if (!["waiting_approval", "running", "paused"].includes(row.status)) return getWorkflowRun(user, runId);
  const steps = parse(row.steps_json, {}) || {};
  for (const s of Object.values(steps)) if (["waiting_approval", "pending"].includes(s.status)) { s.status = "cancelled"; s.error = "Cancelled."; }
  persistRun(row.id, { status: "cancelled", output: row.output || "", error: "Cancelled.", steps, workflow: null });
  return getWorkflowRun(user, row.id);
}
