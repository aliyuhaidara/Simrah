// v3.16 Project conversations and persistent messages: one-to-many project/conversation relationship with independent
// message history, agent selection and task association. Legacy projects.conversation_id stays compatible.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getProject } from "./projects.js";
import { getAgent, agentAvailable } from "./agents/registry.js";
import { getWorkflow } from "./workflows.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, n);
const uidOf = (user) => { if (!user?.id) throw new HttpError(401, "Please sign in."); return user.id; };
const convOut = (r, extra = {}) => ({ id: r.id, projectId: r.project_id, title: r.title || "New chat", agentId: r.agent_id || "auto", createdAt: r.created_at, updatedAt: r.updated_at, ...extra });
const msgOut = (r) => ({ id: r.id, conversationId: r.conversation_id, projectId: r.project_id, role: r.role, content: r.content || "", agentId: r.agent_id || "", meta: parse(r.meta_json, {}) || {}, createdAt: r.created_at });

/** Validates a manual agent choice (only registered, enabled, authorised agents; "auto" always allowed). */
export function validateAgentChoice(user, agentId, { project = true } = {}) {
  const id = String(agentId ?? "auto").trim().toLowerCase();
  if (!id || id === "auto") return "auto";
  if (id.startsWith("workflow:")) {
    const wf = getWorkflow(id.slice(9));
    if (!wf || wf.enabled === false) throw new HttpError(400, "That workflow isn't registered or is not available for this account.");
    return id;
  }
  const agent = getAgent(id);
  if (!agent || agent.enabled === false || !agentAvailable(agent, user, { project })) throw new HttpError(400, "That agent isn't registered or is not available for this account.");
  return agent.id;
}

function ownConv(user, projectId, convId) {
  const uid = uidOf(user);
  getProject(user, projectId);
  const row = db.get("SELECT * FROM project_conversations WHERE id=? AND project_id=? AND user_id=?", String(convId || ""), projectId, uid);
  if (!row) throw new HttpError(404, "Conversation not found.");
  return row;
}

/** Ensures a conversation exists for a project (migrates legacy/conversation-less projects). */
export function ensureConversation(user, projectId, conversationId = null) {
  const uid = uidOf(user), proj = getProject(user, projectId);
  if (conversationId) return convOut(ownConv(user, projectId, conversationId));
  const lt = proj.conversationId ? db.get("SELECT * FROM project_conversations WHERE id=? AND project_id=? AND user_id=?", proj.conversationId, proj.id, uid) : null;
  if (lt) return convOut(lt);
  const latest = db.get("SELECT * FROM project_conversations WHERE project_id=? AND user_id=? ORDER BY updated_at DESC LIMIT 1", proj.id, uid);
  if (latest) {
    if (proj.conversationId !== latest.id) db.run("UPDATE projects SET conversation_id=? WHERE id=? AND user_id=?", latest.id, proj.id, uid);
    return convOut(latest);
  }
  const id = `pcn_${randomUUID()}`, at = now();
  db.run("INSERT INTO project_conversations (id,project_id,user_id,title,agent_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)", id, proj.id, uid, "Main chat", "auto", at, at);
  db.run("UPDATE projects SET conversation_id=? WHERE id=? AND user_id=?", id, proj.id, uid);
  return convOut(db.get("SELECT * FROM project_conversations WHERE id=?", id));
}

export function listConversations(user, projectId) {
  const uid = uidOf(user), proj = getProject(user, projectId);
  // link a legacy project conversation id when it has no row yet
  if (proj.conversationId && !db.get("SELECT 1 AS x FROM project_conversations WHERE id=? AND project_id=?", proj.conversationId, proj.id)) ensureConversation(user, projectId);
  return db.all("SELECT c.*, (SELECT COUNT(*) FROM project_messages m WHERE m.conversation_id=c.id) AS message_count, (SELECT MAX(created_at) FROM project_messages m WHERE m.conversation_id=c.id) AS last_message_at FROM project_conversations c WHERE c.project_id=? AND c.user_id=? ORDER BY COALESCE((SELECT MAX(created_at) FROM project_messages m WHERE m.conversation_id=c.id), c.updated_at) DESC, c.created_at DESC", proj.id, uid)
    .map((r) => convOut(r, { messageCount: Number(r.message_count) || 0, lastMessageAt: r.last_message_at || null })); 
}

export function createConversation(user, projectId, { title = "", agentId = "auto" } = {}) {
  const uid = uidOf(user), proj = getProject(user, projectId);
  const agent = validateAgentChoice(user, agentId, { project: true });
  const id = `pcn_${randomUUID()}`, at = now(), nm = clip(title, 120) || "New chat";
  db.run("INSERT INTO project_conversations (id,project_id,user_id,title,agent_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)", id, proj.id, uid, nm, agent, at, at);
  if (!proj.conversationId) db.run("UPDATE projects SET conversation_id=? WHERE id=? AND user_id=?", id, proj.id, uid);
  return convOut(db.get("SELECT * FROM project_conversations WHERE id=?", id));
}

export function getConversation(user, projectId, convId) { return convOut(ownConv(user, projectId, convId)); }

export function updateConversation(user, projectId, convId, patch = {}) {
  const uid = uidOf(user), row = ownConv(user, projectId, convId);
  const title = patch.title != null ? (clip(patch.title, 120) || "New chat") : row.title;
  const agentId = patch.agentId != null ? validateAgentChoice(user, patch.agentId, { project: true }) : row.agent_id;
  db.run("UPDATE project_conversations SET title=?, agent_id=?, updated_at=? WHERE id=? AND user_id=?", title, agentId, now(), row.id, uid);
  return convOut(db.get("SELECT * FROM project_conversations WHERE id=?", row.id));
}

export function deleteConversation(user, projectId, convId) {
  const uid = uidOf(user), row = ownConv(user, projectId, convId);
  db.tx(() => {
    db.run("DELETE FROM project_messages WHERE conversation_id=? AND user_id=?", row.id, uid);
    db.run("DELETE FROM project_conversations WHERE id=? AND user_id=?", row.id, uid);
    const proj = db.get("SELECT conversation_id FROM projects WHERE id=? AND user_id=?", projectId, uid);
    if (proj?.conversation_id === row.id) {
      const next = db.get("SELECT id FROM project_conversations WHERE project_id=? AND user_id=? ORDER BY updated_at DESC LIMIT 1", projectId, uid);
      db.run("UPDATE projects SET conversation_id=? WHERE id=? AND user_id=?", next?.id || null, projectId, uid);
    }
  });
  return { ok: true, id: row.id };
}

export function appendMessage(user, projectId, convId, { role, content = "", agentId = "", meta = {}, title = "" } = {}) {
  const uid = uidOf(user), conv = ownConv(user, projectId, convId), r = role === "assistant" ? "assistant" : "user";
  const id = `pmsg_${randomUUID()}`, at = now();
  db.run("INSERT INTO project_messages (id,conversation_id,project_id,user_id,role,content,agent_id,meta_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, conv.id, projectId, uid, r, clip(content, 120000), clip(agentId, 60), JSON.stringify(meta && typeof meta === "object" ? meta : {}).slice(0, 30000), at);
  const newTitle = title ? clip(title, 120) : "";
  if (newTitle && (conv.title === "New chat" || conv.title === "Main chat" || !conv.title)) db.run("UPDATE project_conversations SET title=?, updated_at=? WHERE id=?", newTitle, at, conv.id);
  else db.run("UPDATE project_conversations SET updated_at=? WHERE id=?", at, conv.id);
  db.run("UPDATE projects SET updated_at=? WHERE id=? AND user_id=?", at, projectId, uid);
  return msgOut(db.get("SELECT * FROM project_messages WHERE id=?", id));
}

export function listMessages(user, projectId, convId, { limit = 200 } = {}) {
  const uid = uidOf(user), conv = ownConv(user, projectId, convId);
  const lim = Math.max(1, Math.min(500, Number(limit) || 200));
  const rows = db.all("SELECT * FROM project_messages WHERE conversation_id=? AND project_id=? AND user_id=? ORDER BY created_at DESC, rowid DESC LIMIT ?", conv.id, projectId, uid, lim);
  return { conversation: convOut(conv), messages: rows.reverse().map(msgOut) };
}

export function conversationSummary(user, projectId, convId) {
  const uid = uidOf(user), conv = ownConv(user, projectId, convId);
  const msgs = db.all("SELECT role, content FROM project_messages WHERE conversation_id=? AND user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 8", conv.id, uid).reverse();
  const tasks = db.all("SELECT id,label,state,summary,error FROM project_tasks WHERE conversation_id=? AND user_id=? ORDER BY created_at DESC LIMIT 10", conv.id, uid);
  return { conversation: convOut(conv), history: msgs.map((m) => ({ role: m.role, content: m.content })), tasks };
}
