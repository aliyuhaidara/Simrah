// v3.16 Shared tool and skill registry: one view over existing built-in tools, plugin tools/playbooks, the project
// tool, SIMCODE control and the existing Research Agent tools. Supports deferred discovery (compact list / load schema
// on demand) and permission enforcement per agent. Execution delegates to the existing handlers, never duplicates them.
import { BUILTINS, BUILTIN_BY_ID, runBuiltin } from "../work/builtins.js";
import { AGENT_TOOL_IDS } from "../agentSettings.js";
import { buildCatalogue } from "../work/catalogue.js";

const PROJECT_ACTIONS = ["list", "glob", "read", "grep", "write", "edit", "apply", "delete", "rename", "diff", "versions", "restore", "undo", "validate", "diagnose"];
const PROJECT_DESC = "Inspect and change the person's uploaded project with versions. Actions: list, glob{pattern}, read{file}, grep{pattern}, write{file,content}, edit{file,old,new,all}, apply{changes}, delete{file}, rename{file,to}, diff{from,to}, versions, restore{version}, undo, validate, diagnose. Static checks only; nothing is executed.";
const SIMCODE_DESC = "Work in the user's SIMCODE project (inspect, read, grep, edit, write, run, test, template, learn). Results are what SIMCODE actually returned.";
const RESEARCH_DESCRIPTIONS = {
  search_papers: "Search the literature for real papers.", add_papers: "Add real papers to the research library.", get_project: "Read the research project and its sections.",
  update_project: "Update research project details.", update_profile: "Update the researcher profile.", read_section: "Read a written section.", write_section: "Write or update a project section.",
  add_note: "Save a note under a section.", ask_library: "Ask the saved papers a question.", run_tool: "Run a research method/statistics tool.",
  fill_source_details: "Complete missing reference details.", offer_export: "Offer download buttons for deliverables.", critique_text: "Critique writing like an examiner.",
  natural_voice: "Rewrite in a natural academic voice.", plagiarism_check: "Check similarity/originality.", review_paper: "Review a paper for gaps.",
  find_gaps: "Compare papers and find the research gap.", save_to_library: "Save a paper into the library.", open_page: "Open a page in the research workspace.",
};

/** All tool descriptors known to Simrah from existing systems. */
export function listTools({ plugins = null, project = false, simcode = false, deny = null } = {}) {
  const out = [];
  for (const t of BUILTINS) out.push({
    id: t.id, name: t.label, group: "builtin", source: "builtin", description: t.desc,
    schema: { type: "object", properties: { task: { type: "string", description: "The job in plain words." } }, required: ["task"] },
    permissions: ["builtin"], timeoutMs: 20000, retry: { max: 0 }, risk: "low", cost: "free",
    denied: !!deny?.tools?.has(t.id),
  });
  try {
    for (const t of plugins?.tools?.() || []) out.push({
      id: `plugin:${t.key}`, name: t.label || t.key, group: "plugins", source: "plugin", description: `${t.description || t.label || t.key} (plugin: ${t.pluginName || "installed"})`,
      schema: { type: "object", properties: { task: { type: "string" }, args: { type: "object" } }, required: ["task"] },
      permissions: ["plugins"], timeoutMs: 60000, retry: { max: 0 }, risk: "medium", cost: "free",
    });
  } catch { /* no plugins installed */ }
  if (project) out.push({
    id: "project", name: "Project files", group: "project", source: "project", description: PROJECT_DESC,
    schema: { type: "object", properties: { action: { type: "string", enum: PROJECT_ACTIONS }, file: { type: "string" }, pattern: { type: "string" }, content: { type: "string" }, old: { type: "string" }, new: { type: "string" } }, required: ["action"] },
    permissions: ["project"], timeoutMs: 30000, retry: { max: 0 }, risk: "medium", cost: "free",
  });
  if (simcode) out.push({
    id: "simcode", name: "SIMCODE", group: "simcode", source: "simcode", description: SIMCODE_DESC,
    schema: { type: "object", properties: { action: { type: "string" }, file: { type: "string" }, code: { type: "string" } }, required: ["action"] },
    permissions: ["simcode"], timeoutMs: 120000, retry: { max: 0 }, risk: "medium", cost: "free",
  });
  for (const id of AGENT_TOOL_IDS) out.push({
    id, name: id.replace(/_/g, " "), group: "research", source: "existing-research", description: RESEARCH_DESCRIPTIONS[id] || "Research Agent tool.",
    schema: { type: "object", properties: {}, additionalProperties: true }, permissions: ["research"], timeoutMs: 120000, retry: { max: 0 }, risk: "medium", cost: "free",
  });
  return out;
}

/** True when the agent's declared tool permissions allow this tool descriptor. */
export function toolAllowed(agent, tool, deny = null) {
  if (!tool || tool.denied) return false;
  if (deny?.tools?.has(tool.id)) return false;
  const perms = Array.isArray(agent?.tools) ? agent.tools : [];
  if (!perms.length) return false;
  if (perms.includes(tool.id)) return true;
  if (perms.includes(tool.group)) return true;
  if (tool.group === "plugins" && perms.some((p) => p.startsWith("plugin:") && tool.id === `plugin:${p.slice(7)}`)) return true;
  return false;
}

/** Agents a tool is available to (derived from permissions), for the admin registry view. */
export function agentsForTool(tool, agents = []) {
  return agents.filter((a) => toolAllowed(a, tool)).map((a) => a.id);
}

/** Compact descriptors only — used for deferred discovery and the admin tool list. */
export function compactTool(t, agents = []) {
  return { id: t.id, name: t.name, group: t.group, source: t.source, description: t.description, risk: t.risk, cost: t.cost, denied: !!t.denied, agents: agentsForTool(t, agents) };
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

/** Deferred discovery: compact, permission-filtered, bounded results for a query. */
export function searchTools(query, { agent = null, plugins = null, project = false, simcode = false, deny = null, limit = 8 } = {}) {
  const all = listTools({ plugins, project, simcode, deny }).filter((t) => !agent || toolAllowed(agent, t, deny));
  const lim = Math.max(1, Math.min(50, limit));
  const ranked = all.map((t) => ({ t, s: score(t, query) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, lim);
  return (ranked.length ? ranked.map((x) => x.t) : all.slice(0, Math.min(4, lim))).map((t) => compactTool(t));
}

/** Loads full descriptions/schemas for the chosen tool ids only (permission checked). */
export function loadToolSchemas(ids, { agent = null, plugins = null, project = false, simcode = false, deny = null } = {}) {
  const wanted = new Set((Array.isArray(ids) ? ids : [ids]).map(String));
  return listTools({ plugins, project, simcode, deny }).filter((t) => wanted.has(t.id) && (!agent || toolAllowed(agent, t, deny)));
}

/** Executes a tool through its owning existing handler. Never fabricates a result. */
export async function executeTool(id, args = {}, ctx = {}) {
  const { project, plugins, simcode, deny, toolCtx = {}, signal } = ctx;
  try {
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
    const tool = BUILTIN_BY_ID[id];
    if (!tool) return { ok: false, error: "No such tool." };
    if (deny?.tools?.has(id)) return { ok: false, error: "That tool isn't allowed for this account." };
    const task = String(args?.task ?? args?.input ?? "");
    const matched = tool.match(task, toolCtx);
    if (!matched) return { ok: false, error: `That tool couldn't read the task "${task.slice(0, 80)}".` };
    const r = runBuiltin(id, matched, toolCtx);
    return { ok: true, text: String(r.text || r.md || ""), data: r };
  } catch (e) {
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
