// v3.16 Unified agent registry: built-in general/coding/existing Research/Data/Document/Creative agents,
// admin-registered agents, draft/published configuration, validation, version history and rollback.
// Existing engines (researchChat, Work engine, project tool) are reused through agent.mode — nothing is duplicated here.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "../db.js";
import { HttpError } from "../http.js";
import { getSetting, putSetting } from "../settings.js";
import { featureOn } from "../control.js";

const AREA = "agents";
const KEY_PUBLISHED = "agents.published";
const KEY_DRAFT = "agents.draft";
const TOOL_GROUPS = new Set(["builtin", "plugins", "project", "simcode", "research"]);
export const AGENT_FIELDS = ["id", "name", "description", "instructions", "mode", "model", "capabilities", "tools", "skills", "limits", "enabled", "priority", "version", "builtin"];
const MODES = new Set(["work", "coding", "research"]);

export const DEFAULT_AGENTS = [
  {
    id: "general", name: "General Work", description: "Complex workflows, planning, business operations and general multi-step tasks.",
    instructions: "Complete the person's request with clear structure, correct arithmetic and practical steps. Use tools when they can do exact work.",
    mode: "work", model: "auto", capabilities: ["planning", "workflows", "documents", "tools"], tools: ["builtin", "plugins", "project"], skills: [],
    limits: { maxRounds: 3, maxTokens: 6000, timeoutMs: 180000 }, enabled: true, priority: 50, version: 1, builtin: true,
  },
  {
    id: "coding", name: "Coding Agent", description: "Repository inspection, code changes, debugging, refactoring, review and project export.",
    instructions: "Inspect the project, make verified changes with the project tools, then report which files changed and what was not checked.",
    mode: "coding", model: "auto", capabilities: ["coding", "debugging", "review", "project-files"], tools: ["project", "simcode", "plugins"], skills: [],
    limits: { maxRounds: 8, maxTokens: 6000, timeoutMs: 300000 }, enabled: true, priority: 60, version: 1, builtin: true,
  },
  {
    id: "research", name: "Research Agent", description: "Academic and evidence-led research with real sources, citations, library materials and deliverables.",
    instructions: "Plan the research, retrieve real sources, verify claims, distinguish evidence from interpretation and cite only verified sources.",
    mode: "research", model: "auto", capabilities: ["research", "citations", "literature", "reporting"], tools: ["research"], skills: [],
    limits: { maxRounds: 6, maxTokens: 6000, timeoutMs: 300000 }, enabled: true, priority: 55, version: 1, builtin: true, existing: "researchChat",
  },
  {
    id: "data", name: "Data Agent", description: "Spreadsheets, CSV, extraction, reconciliation, cleaning, analysis, validation and charts.",
    instructions: "Analyse the data carefully, show the method and figures, validate totals and state any limits of the data given.",
    mode: "work", model: "auto", capabilities: ["data-analysis", "spreadsheets", "validation"], tools: ["builtin", "project"], skills: [],
    limits: { maxRounds: 4, maxTokens: 6000, timeoutMs: 240000 }, enabled: true, priority: 40, version: 1, builtin: true,
  },
  {
    id: "document", name: "Document Agent", description: "Reports, letters, Word/PDF/Excel/PowerPoint deliverables, editing, formatting and templates.",
    instructions: "Produce complete, well-formatted deliverables and validate their structure before claiming completion.",
    mode: "work", model: "auto", capabilities: ["documents", "templates", "formatting"], tools: ["builtin", "project"], skills: [],
    limits: { maxRounds: 3, maxTokens: 6000, timeoutMs: 240000 }, enabled: true, priority: 41, version: 1, builtin: true,
  },
  {
    id: "creative", name: "Creative Agent", description: "Images, design concepts, visual assets and supported media generation.",
    instructions: "Follow the person's creative brief, use available media tools honestly and never claim an asset was generated unless a tool returned it.",
    mode: "work", model: "auto", capabilities: ["creative", "images", "design"], tools: ["builtin", "plugins"], skills: [],
    limits: { maxRounds: 3, maxTokens: 4000, timeoutMs: 180000 }, enabled: true, priority: 30, version: 1, builtin: true,
  },
];

const clone = (v) => JSON.parse(JSON.stringify(v));
const str = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, max);
const clampInt = (v, min, max, fallback) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback; };
const list = (v, maxItems, maxLen) => Array.isArray(v) ? [...new Set(v.map((x) => str(x, maxLen)).filter(Boolean))].slice(0, maxItems) : [];

/** Validates and normalizes one agent definition. Throws 400 on missing/invalid required fields. */
export function normalizeAgent(input, existing = null) {
  if (!input || typeof input !== "object") throw new HttpError(400, "Agent details are required.");
  const id = str(input.id ?? existing?.id, 40).toLowerCase();
  if (!/^[a-z][a-z0-9_-]{1,40}$/.test(id)) throw new HttpError(400, "Agent id must be 2-41 characters: lowercase letters, numbers, dashes or underscores.");
  const name = str(input.name ?? existing?.name, 80);
  if (!name) throw new HttpError(400, "Give the agent a name.");
  const mode = MODES.has(input.mode ?? existing?.mode) ? (input.mode ?? existing?.mode) : "work";
  const tools = list(input.tools ?? existing?.tools, 12, 40);
  for (const t of tools) if (!TOOL_GROUPS.has(t) && !t.startsWith("plugin:")) throw new HttpError(400, `Unknown tool permission: ${t}`);
  const limitsIn = { ...(existing?.limits || {}), ...(input.limits && typeof input.limits === "object" ? input.limits : {}) };
  const limits = {
    maxRounds: clampInt(limitsIn.maxRounds, 1, 12, 3),
    maxTokens: clampInt(limitsIn.maxTokens, 256, 32000, 6000),
    timeoutMs: clampInt(limitsIn.timeoutMs, 5000, 600000, 180000),
  };
  const builtin = existing?.builtin === true || input.builtin === true;
  return {
    id, name, description: str(input.description ?? existing?.description, 400),
    instructions: str(input.instructions ?? existing?.instructions, 4000),
    mode, model: str(input.model ?? existing?.model, 100) || "auto",
    capabilities: list(input.capabilities ?? existing?.capabilities, 20, 40),
    tools, skills: list(input.skills ?? existing?.skills, 30, 60), limits,
    enabled: typeof input.enabled === "boolean" ? input.enabled : (existing?.enabled ?? true),
    priority: clampInt(input.priority ?? existing?.priority, 0, 100, 50),
    version: clampInt(input.version ?? existing?.version, 1, 1_000_000, 1),
    ...(builtin ? { builtin: true } : {}),
    ...(existing?.existing ? { existing: existing.existing } : {}),
  };
}

const publishedDoc = () => {
  const saved = getSetting(KEY_PUBLISHED, null);
  if (saved && Array.isArray(saved.agents) && saved.agents.length) return saved;
  return { version: 1, updatedAt: now(), agents: clone(DEFAULT_AGENTS) };
};
const draftDoc = () => getSetting(KEY_DRAFT, null) || { ...clone(publishedDoc()), baseVersion: publishedDoc().version, draft: false };

function recordVersion(area, version, data, note, byAdmin) {
  db.run("INSERT INTO config_versions (area, version, data_json, note, by_admin, created_at) VALUES (?,?,?,?,?,?)", area, version, JSON.stringify(data), str(note, 300), str(byAdmin, 120), now());
}
function nextVersion(area) {
  const row = db.get("SELECT COALESCE(MAX(version), 0) AS v FROM config_versions WHERE area=?", area);
  return (Number(row?.v) || 0) + 1;
}

/** Published agents (optionally including disabled ones, for administrators). */
export function listAgents({ includeDisabled = true } = {}) {
  const doc = publishedDoc();
  const all = doc.agents.map((a) => ({ ...a, configVersion: doc.version }));
  return includeDisabled ? all : all.filter((a) => a.enabled !== false);
}
export function getAgent(id) {
  const key = str(id, 40).toLowerCase();
  return listAgents().find((a) => a.id === key) || null;
}
export function requireAgent(id) {
  const agent = getAgent(id);
  if (!agent) throw new HttpError(404, "That agent isn't registered.");
  return agent;
}

/** Availability rules: enabled + permitted for this user/project. Uses existing feature switches; never exposes unauthorised agents. */
export function agentAvailable(agent, user, { project = false } = {}) {
  if (!agent || agent.enabled === false) return false;
  if (user?.role === "admin") return true;
  if (agent.mode === "coding") return !!(featureOn("codingAgent", user) || featureOn("work", user) || project);
  const profile = parse(user?.profile || "{}", {}) || {};
  if (agent.mode === "research") return profile.role === "researcher" && featureOn("research", user);
  return featureOn("chat", user) !== false;
}
export function availableAgents(user, opts = {}) {
  return listAgents({ includeDisabled: false }).filter((a) => agentAvailable(a, user, opts)).sort((a, b) => (b.priority || 0) - (a.priority || 0) || a.name.localeCompare(b.name));
}

/* ---------- draft / publish / history / rollback ---------- */
export function getDraft() {
  const d = draftDoc();
  return { ...d, publishedVersion: publishedDoc().version, dirty: !!d.draft };
}

export function saveDraft(patch = {}, byAdmin = "") {
  const pub = publishedDoc();
  const current = draftDoc();
  const agents = clone(current.agents);
  const upserts = Array.isArray(patch.agents) ? patch.agents : Array.isArray(patch) ? patch : null;
  if (upserts) {
    for (const input of upserts) {
      const i = agents.findIndex((a) => a.id === str(input?.id, 40).toLowerCase());
      const existing = i >= 0 ? agents[i] : (DEFAULT_AGENTS.find((d) => d.id === input?.id) || null);
      const next = normalizeAgent(input, existing);
      if (!existing || input.version == null) next.version = (existing?.version || 0) + 1;
      if (i >= 0) agents[i] = next; else agents.push(next);
    }
  }
  if (patch.remove && Array.isArray(patch.remove)) {
    for (const id of patch.remove) {
      const i = agents.findIndex((a) => a.id === str(id, 40).toLowerCase());
      if (i < 0) continue;
      if (agents[i].builtin) throw new HttpError(400, "Built-in agents can be disabled but not deleted.");
      agents.splice(i, 1);
    }
  }
  const seen = new Set();
  for (const a of agents) { if (seen.has(a.id)) throw new HttpError(400, `Duplicate agent id: ${a.id}`); seen.add(a.id); }
  const draft = { version: pub.version, updatedAt: now(), draft: true, updatedBy: str(byAdmin, 120), agents };
  putSetting(KEY_DRAFT, draft);
  return getDraft();
}

export function discardDraft() {
  const pub = publishedDoc();
  putSetting(KEY_DRAFT, { ...pub, draft: false });
  return getDraft();
}

export function publishDraft(byAdmin = "", note = "") {
  const draft = draftDoc();
  const pub = publishedDoc();
  const version = nextVersion(AREA);
  const data = { version, updatedAt: now(), updatedBy: str(byAdmin, 120), agents: draft.agents };
  putSetting(KEY_PUBLISHED, data);
  recordVersion(AREA, version, data, note || "publish", byAdmin);
  putSetting(KEY_DRAFT, { ...data, draft: false });
  return { ...data, previousVersion: pub.version };
}

export function configHistory(limit = 30) {
  return db.all("SELECT id, area, version, note, by_admin, created_at FROM config_versions WHERE area=? ORDER BY version DESC LIMIT ?", AREA, Math.max(1, Math.min(100, Number(limit) || 30))).map((r) => ({ id: r.id, version: r.version, note: r.note || "", by: r.by_admin || "", createdAt: r.created_at }));
}

export function rollbackConfig(version, byAdmin = "") {
  const row = db.get("SELECT * FROM config_versions WHERE area=? AND version=?", AREA, Number(version));
  if (!row) throw new HttpError(404, "That configuration version wasn't found.");
  const prev = parse(row.data_json, null);
  if (!prev || !Array.isArray(prev.agents)) throw new HttpError(500, "That saved configuration is damaged.");
  const nextVersionNo = nextVersion(AREA);
  const data = { version: nextVersionNo, updatedAt: now(), updatedBy: str(byAdmin, 120), agents: prev.agents };
  putSetting(KEY_PUBLISHED, data);
  recordVersion(AREA, nextVersionNo, data, `rollback to v${version}`, byAdmin);
  putSetting(KEY_DRAFT, { ...data, draft: false });
  return data;
}

/** Ensure the initial baseline exists in history (idempotent). */
export function ensurePublished() {
  const pub = publishedDoc();
  if (!getSetting(KEY_PUBLISHED, null)) putSetting(KEY_PUBLISHED, pub);
  if (!configHistory(1).length) recordVersion(AREA, pub.version, pub, "initial defaults", "system");
  return pub;
}

export const newRunId = () => `run_${randomUUID()}`;
