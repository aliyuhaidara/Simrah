// v2.80 The agent, in the administrator's hands.
//  - TIERS: how much the AI is allowed to do for one message (tool rounds, memory, answer length, thinking effort, which
//    model, whether it may search the web, which agent tools it may use). "Standard" is how Simrah worked before this
//    page existed, so nothing changes until an administrator changes it.
//  - ENVIRONMENTS: how it answers in each part of the app (General, Study, Research, Business): the tier people there get
//    by default, extra instructions, tone, answer length, format and a fixed reply language, and whether the Research
//    agent may use tools at all.
//  - PEOPLE: a tier (and optional extra instructions) given to one person, for ever or until a date.
// The numbers are read where the AI call is made (src/routes/chat.js, src/routes/research.js), so a change applies to the
// next message.
import { db, memberNoOf, now } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { HttpError, readJson } from "./http.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) && v !== "" && v !== null ? Math.max(lo, Math.min(hi, Math.round(n))) : d; };
const pick = (v, list, d) => (list.includes(v) ? v : d);

export const ENVS = [
  ["general", "Everyone (general chat)", "Simrah AI for people outside the other workspaces."],
  ["student", "Study (students and learners)", "Simrah AI for school, university and exam learners."],
  ["research", "Research (chat and agent)", "Simrah AI in the Research workspace, which acts on projects with tools."],
  ["business", "Business", "Simrah AI in the Business workspace."],
];
export const ENV_IDS = ENVS.map((e) => e[0]);
/** Every tool the Research agent can use (the names in AGENT_TOOLS in src/routes/research.js). */
export const AGENT_TOOL_IDS = ["search_papers", "add_papers", "get_project", "update_project", "update_profile", "read_section", "write_section", "add_note", "ask_library", "run_tool", "fill_source_details", "offer_export", "critique_text", "natural_voice", "plagiarism_check", "review_paper", "find_gaps", "save_to_library", "open_page"];

export const TIER_DEFAULTS = {
  lite: { label: "Lite", about: "Cheapest: short memory, fewer tool rounds, lighter thinking.", rounds: 3, history: 8, maxTokens: 3000, effort: "medium", model: "auto", web: true, toolsOff: [] },
  standard: { label: "Standard", about: "Balanced: up to 4 tool rounds, the last 12 messages, only the tools a message needs.", rounds: 4, history: 0, maxTokens: 0, effort: "auto", model: "auto", web: true, toolsOff: [] },
  enhanced: { label: "Enhanced", about: "More tool rounds and memory, longer answers, the stronger model.", rounds: 7, history: 26, maxTokens: 9000, effort: "high", model: "smart", web: true, toolsOff: [] },
  premium: { label: "Premium", about: "The most the agent can do: the deepest thinking, the longest memory and answers.", rounds: 12, history: 40, maxTokens: 14000, effort: "xhigh", model: "smart", web: true, toolsOff: [] },
};
export const TIER_ORDER = ["lite", "standard", "enhanced", "premium"];
export const ENV_DEFAULTS = { tier: "standard", agent: true, instructions: "", tone: "inherit", length: "inherit", format: "inherit", language: "" };

const cleanTier = (t = {}, d) => ({
  label: clip(t.label, 30) || d.label, about: clip(t.about, 160),
  rounds: num(t.rounds, 0, 14, d.rounds),            // Research agent: tool rounds before the final answer (0 = answers without tools)
  history: num(t.history, 0, 60, d.history),          // earlier messages sent with each message (0 = the app's usual number)
  maxTokens: num(t.maxTokens, 0, 32000, d.maxTokens),  // longest answer (0 = the app's usual length)
  effort: pick(t.effort, ["auto", "low", "medium", "high", "xhigh"], d.effort),
  model: pick(t.model, ["auto", "fast", "main", "smart"], d.model),
  web: t.web !== false && (t.web !== undefined ? !!t.web : d.web),
  toolsOff: (Array.isArray(t.toolsOff) ? t.toolsOff : d.toolsOff).map((x) => String(x)).filter((x) => AGENT_TOOL_IDS.includes(x)),
});
const cleanEnv = (e = {}, d = ENV_DEFAULTS) => ({
  tier: pick(e.tier, TIER_ORDER, d.tier), agent: e.agent === undefined ? d.agent : !!e.agent,
  instructions: clip(e.instructions ?? d.instructions, 4000),
  tone: pick(e.tone, ["inherit", "warm", "concise", "formal", "playful"], "inherit"),
  length: pick(e.length, ["inherit", "brief", "standard", "detailed"], "inherit"),
  format: pick(e.format, ["inherit", "plain", "structured"], "inherit"),
  language: clip(e.language ?? d.language, 30),
});

/** All settings, completed with defaults. */
export function agentConfig() {
  const s = getSetting("agentConfig", null) || {};
  const tiers = {}; for (const id of TIER_ORDER) tiers[id] = cleanTier(s.tiers?.[id], TIER_DEFAULTS[id]);
  const envs = {}; for (const id of ENV_IDS) envs[id] = cleanEnv(s.envs?.[id]);
  const people = {};
  for (const [uid, p] of Object.entries(s.people && typeof s.people === "object" ? s.people : {})) {
    const tier = pick(p?.tier, TIER_ORDER, ""); const instructions = clip(p?.instructions, 1500);
    if (tier || instructions) people[uid] = { tier, instructions, until: /^\d{4}-\d{2}-\d{2}$/.test(p?.until || "") ? p.until : "", at: clip(p?.at, 40) };
  }
  return { tiers, envs, people };
}
export function saveAgentConfig(input = {}) {
  const cur = agentConfig(), next = { tiers: {}, envs: {}, people: cur.people };
  for (const id of TIER_ORDER) next.tiers[id] = cleanTier({ ...cur.tiers[id], ...(input.tiers?.[id] || {}) }, TIER_DEFAULTS[id]);
  for (const id of ENV_IDS) next.envs[id] = cleanEnv({ ...cur.envs[id], ...(input.envs?.[id] || {}) }, cur.envs[id]);
  putSetting("agentConfig", next);
  return next;
}
const today = () => new Date().toISOString().slice(0, 10);
/** The environment key for the chat's `env` value ("" and anything unknown are General). */
export const envKey = (env) => (ENV_IDS.includes(env) ? env : "general");

/**
 * What applies to this person in this environment: the tier (their own, else the environment's), the numbers, and the
 * lines added to the AI's instructions. `tier.history`, `maxTokens` and `effort` mean "the app's usual" when 0 or "auto".
 */
export function agentFor(user, env) {
  const cfg = agentConfig(), key = envKey(env), e = cfg.envs[key], mine = user?.id ? cfg.people[user.id] : null;
  const live = mine && (!mine.until || mine.until >= today());
  const tierId = live && mine.tier ? mine.tier : e.tier;
  const tier = cfg.tiers[tierId] || cfg.tiers.standard;
  const lines = [];
  if (e.tone !== "inherit") lines.push({ warm: "Be warm, natural and helpful, like a smart friend.", concise: "Be crisp and efficient.", formal: "Be polite and professional.", playful: "Be friendly with a light, playful touch." }[e.tone]);
  if (e.length !== "inherit") lines.push({ brief: "Keep answers short: a few sentences unless the person asks for more.", standard: "Give answers of a normal length: complete but without padding.", detailed: "Give thorough, detailed answers with the reasoning shown, unless the person wants it short." }[e.length]);
  if (e.format !== "inherit") lines.push({ plain: "Write in plain paragraphs. Avoid headings, tables and heavy formatting unless asked.", structured: "Use clear structure: short headings, bullet points and tables where they help." }[e.format]);
  if (e.language) lines.push(`Reply in ${e.language} unless the person writes in another language and clearly wants that one.`);
  if (e.instructions) lines.push(`Rules for this part of the app, from its administrators (always follow):\n${e.instructions}`);
  if (live && mine.instructions) lines.push(`Extra instructions for this person, from the administrators (always follow):\n${mine.instructions}`);
  return { env: key, tierId, tier, source: live && mine.tier ? "person" : "environment", agentOn: e.agent, text: lines.filter(Boolean).join("\n\n"), until: live ? mine.until : "" };
}

/** Admin endpoints: GET/PUT /api/admin/agent, GET /find, POST /assign, GET /preview. */
export function registerAgentAdmin(router, { requireAdmin, adminLog }) {
  const names = (ids) => { const out = {}; for (const r of ids.length ? db.all(`SELECT id, name, email FROM users WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids) : []) out[r.id] = r; return out; };
  const view = () => {
    const cfg = agentConfig(), who = names(Object.keys(cfg.people));
    return { ...cfg, envList: ENVS.map(([id, label, about]) => ({ id, label, about })), tierOrder: TIER_ORDER, tools: AGENT_TOOL_IDS, defaults: { tiers: TIER_DEFAULTS, env: ENV_DEFAULTS },
      peopleList: Object.entries(cfg.people).map(([id, p]) => ({ id, name: who[id]?.name || "(removed account)", email: who[id]?.email || "", ...p, expired: !!p.until && p.until < today() })).sort((a, b) => a.name.localeCompare(b.name)) };
  };
  // v2.80.3 what the tiers fall back to and must agree with: Chat rules (memory, web, model, tone) and whether a fast
  // model is set, so the page can say "usual (8 messages)" and warn when a tier asks for something Chat rules switch off.
  const withChat = async (v) => {
    const { chatPolicy } = await import("./routes/chat.js"), { config } = await import("./config.js"), p = chatPolicy();
    return { ...v, chat: { web: !!p.web, maxHistory: p.maxHistory, model: p.model, tone: p.tone, brief: !!p.brief, enabled: p.enabled !== false, instructions: !!String(p.instructions || "").trim() }, fastModel: !!config.ai.fastModel };
  };
  router.get("/api/admin/agent", async (ctx) => { requireAdmin(ctx); return withChat(view()); });
  router.put("/api/admin/agent", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 200_000);
    saveAgentConfig(b); adminLog(admin, "agent-settings", "", JSON.stringify({ tiers: Object.keys(b.tiers || {}), envs: Object.keys(b.envs || {}) }));
    return withChat(view());
  });
  router.get("/api/admin/agent/find", (ctx) => {
    requireAdmin(ctx); const q = String(new URL(ctx.req.url, "http://x").searchParams.get("q") || "").trim().slice(0, 80);
    if (q.length < 2) return { users: [] };
    const like = `%${q.replace(/[%_]/g, "")}%`;
    return { users: db.all("SELECT id, name, email FROM users WHERE name LIKE ? OR email LIKE ? OR member_no=? ORDER BY name LIMIT 12", like, like, memberNoOf(q)) };
  });
  router.post("/api/admin/agent/assign", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 10_000);
    const id = String(b.userId || ""); const u = db.get("SELECT id, name, email FROM users WHERE id=?", id);
    if (!u) throw new HttpError(404, "That person was not found.");
    const s = getSetting("agentConfig", null) || {}; const people = s.people && typeof s.people === "object" ? { ...s.people } : {};
    const tier = pick(b.tier, TIER_ORDER, ""), instructions = clip(b.instructions, 1500), until = /^\d{4}-\d{2}-\d{2}$/.test(b.until || "") ? b.until : "";
    if (!tier && !instructions) delete people[id]; else people[id] = { tier, instructions, until, at: now() };
    putSetting("agentConfig", { ...s, people });
    adminLog(admin, "agent-assign", id, `${tier || "none"}${until ? ` until ${until}` : ""}`);
    return withChat(view());
  });
  // What the AI would be told and allowed for a person in an environment: the admin sees the result before trusting it.
  router.get("/api/admin/agent/preview", (ctx) => {
    requireAdmin(ctx); const q = new URL(ctx.req.url, "http://x").searchParams;
    const u = db.get("SELECT id, name, email FROM users WHERE id=?", String(q.get("userId") || "")) || { id: "" };
    const a = agentFor(u, String(q.get("env") || "general"));
    return { person: u.id ? { name: u.name, email: u.email } : null, env: a.env, tierId: a.tierId, source: a.source, tier: a.tier, agentOn: a.agentOn, text: a.text, maxCalls: a.agentOn && a.env === "research" ? a.tier.rounds + 1 : 1 };
  });
}
