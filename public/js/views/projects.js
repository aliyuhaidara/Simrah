// v3.16 Projects workspace: project landing, multiple persistent conversations with automatic/manual agent selection,
// shared Project Library (folders, uploads, previews, versions, import/export), persistent tasks, activity and settings.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, fmtBytes, h, icon, mdEl, sheet, skeleton, toast } from "../ui.js";

const css = () => { if (!document.getElementById("projects-style")) document.head.append(h("link", { id: "projects-style", rel: "stylesheet", href: "/css/projects.css?v=3.16.0" })); };
const toastErr = (e) => toast(e?.message || "That didn't work.");
const when = (iso) => { if (!iso) return ""; const d = new Date(iso); const diff = (Date.now() - d.getTime()) / 1000; if (diff < 60) return "just now"; if (diff < 3600) return `${Math.round(diff / 60)} min ago`; if (diff < 86400) return `${Math.round(diff / 3600)} h ago`; return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined }); };
const fullTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const STATE_LABEL = { pending: "Queued", planning: "Planning", running: "Running", waiting: "Waiting", validating: "Validating", completed: "Completed", failed: "Failed", cancelled: "Cancelled" };
const STATE_CLASS = { completed: "ok", failed: "bad", cancelled: "warn", running: "info", planning: "info", waiting: "warn", validating: "info", pending: "" };
const stateChip = (s) => h("span", { class: `prj-chip ${STATE_CLASS[s] || ""}` }, STATE_LABEL[s] || s || "Unknown");
const EXT_LABEL = (ex) => ex?.status === "extracted" ? (ex.complete ? "Text extracted" : "Extracted (partial)") : ex?.status === "pending" ? "Processing…" : ex?.status === "needs_ai" ? "Needs OCR/vision" : ex?.status === "unsupported" ? "Preview not supported" : ex?.status === "failed" ? "Extraction failed" : "Not processed";
const extChip = (ex) => h("span", { class: `prj-chip ${ex?.status === "extracted" && ex.complete ? "ok" : ex?.status === "failed" ? "bad" : ex?.status === "pending" ? "info" : "warn"}`, title: ex?.reason || "" }, EXT_LABEL(ex));

const SHEET_OPTS = { cls: "ch-sheet" };

async function downloadBlob(url, fallbackName) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) { let msg = `Request failed (${res.status})`; try { msg = (await res.json())?.error || msg; } catch { /* not json */ } throw new Error(msg); }
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const name = star ? decodeURIComponent(star[1]) : fallbackName || "download";
  const a = URL.createObjectURL(blob), link = h("a", { href: a, download: name });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(a), 8000);
}

export async function projects({ main, setTitle, params, query, onCleanup }) {
  css(); main.className = "main prj-main";
  let activeAbort = null;
  onCleanup?.(() => { try { activeAbort?.abort(); } catch { /* stopped */ } });
  if (!state.user) { main.replaceChildren(h("div", { class: "prj-empty" }, h("h3", null, "Sign in to use Projects"), h("p", null, "Projects keep your conversations, files, tasks and agents together in your account."), h("a", { class: "prj-btn", href: "/login", "data-link": "" }, "Sign in"))); return; }
  if (params?.id) return workspace({ main, setTitle, id: params.id, tab: params.tab || "overview", query, setAbort: (c) => { activeAbort = c; } });
  return landing({ main, setTitle });
}

/* ============================== landing ============================== */
async function landing({ main, setTitle }) {
  setTitle("Projects");
  let showArchived = false, q = "", pinned = {};
  try { pinned = JSON.parse(localStorage.getItem(`simrah.projects.pinned.${state.user?.id || "u"}`)) || {}; } catch { pinned = {}; }
  const savePinned = () => { try { localStorage.setItem(`simrah.projects.pinned.${state.user?.id || "u"}`, JSON.stringify(pinned)); } catch { /* private */ } };
  const head = h("div", { class: "prj-head" },
    h("div", null, h("h1", null, "Projects"), h("p", { class: "prj-sub" }, "Projects are the home for substantial work: persistent conversations, a shared Library, multiple agents and a history of tasks.")),
    h("div", { class: "prj-row" }, h("button", { class: "prj-btn", type: "button", onclick: newProjectSheet }, icon("plus"), "New project")));
  const search = h("input", { class: "prj-input", type: "search", placeholder: "Search projects", "aria-label": "Search projects" });
  const archLabel = h("label", { class: "prj-row", style: { gap: "6px", fontSize: ".86rem", cursor: "pointer" } });
  const archCb = h("input", { type: "checkbox" });
  archLabel.append(archCb, " Show archived");
  const tools = h("div", { class: "prj-row", style: { marginBottom: "12px" } }, h("div", { class: "prj-grow" }, search), archLabel);
  const listBox = h("div", { class: "prj-grid" });
  const emptyBox = h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("folder")), h("h3", null, "Start your first project"), h("p", null, "Group related chats, files and tasks in one place. Upload materials to the Library and let Simrah choose the right agent for each request."), h("button", { class: "prj-btn", type: "button", onclick: newProjectSheet }, icon("plus"), "Create a project"));
  main.replaceChildren(head, tools, listBox);

  function newProjectSheet() {
    sheet("New project", (close) => {
      const name = h("input", { class: "prj-input", placeholder: "e.g. Shop website redesign", maxlength: 80, "aria-label": "Project name" });
      const desc = h("input", { class: "prj-input", placeholder: "What is this project for?", maxlength: 400, "aria-label": "Project description" });
      const ins = h("textarea", { class: "prj-textarea", placeholder: "Optional instructions Simrah should follow in every conversation in this project", maxlength: 4000, "aria-label": "Project instructions" });
      const err = h("div", { class: "prj-errors", hidden: true });
      const create = h("button", { class: "prj-btn", type: "button" }, icon("plus"), "Create project");
      create.addEventListener("click", async () => {
        if (!name.value.trim()) { err.textContent = "Give the project a name."; err.hidden = false; name.focus(); return; }
        create.disabled = true; err.hidden = true;
        try { const r = await api.post("/api/projects", { name: name.value.trim(), description: desc.value.trim(), instructions: ins.value.trim() }); close(); go(`/projects/${encodeURIComponent(r.project.id)}`); }
        catch (e) { create.disabled = false; err.textContent = e.message || "Could not create the project."; err.hidden = false; }
      });
      return h("div", { class: "prj-stack" }, err, h("div", { class: "prj-field" }, h("label", null, "Name"), name), h("div", { class: "prj-field" }, h("label", null, "Description"), desc), h("div", { class: "prj-field" }, h("label", null, "Project instructions"), ins, h("small", null, "Applied to every conversation in this project. You can change it later in Settings.")), h("div", { class: "prj-row" }, create));
    }, SHEET_OPTS);
  }

  async function load() {
    listBox.replaceChildren(skeleton("card", { rows: 2 }));
    emptyBox.remove();
    let projects = [];
    try { projects = (await api.get(`/api/projects${showArchived ? "?archived=1" : ""}`, { noOffline: true })).projects || []; }
    catch (e) { listBox.replaceChildren(h("p", { class: "prj-errors" }, e.message || "Could not load projects.")); return; }
    const needle = q.trim().toLowerCase();
    const rows = projects.filter((p) => !needle || `${p.name} ${p.description || ""}`.toLowerCase().includes(needle)).sort((a, b) => (!!pinned[b.id] - !!pinned[a.id]) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
    listBox.replaceChildren();
    if (!rows.length) {
      if (!projects.length) main.append(emptyBox);
      else listBox.append(h("div", { class: "prj-empty" }, h("h3", null, needle ? "No project matches that search" : "Nothing here"), h("p", null, needle ? "Try another word." : "Archived projects appear here when you tick Show archived.")));
      return;
    }
    for (const p of rows) {
      const pin = h("button", { class: "prj-iconbtn", type: "button", title: pinned[p.id] ? "Unpin" : "Pin", "aria-label": pinned[p.id] ? `Unpin ${p.name}` : `Pin ${p.name}`, "aria-pressed": String(!!pinned[p.id]) }, icon("star"));
      pin.addEventListener("click", () => { if (pinned[p.id]) delete pinned[p.id]; else pinned[p.id] = true; savePinned(); load(); });
      const archive = h("button", { class: "prj-iconbtn", type: "button", title: p.archivedAt ? "Unarchive" : "Archive", "aria-label": p.archivedAt ? `Unarchive ${p.name}` : `Archive ${p.name}` }, icon(p.archivedAt ? "refresh" : "bookmark"));
      archive.addEventListener("click", async () => { archive.disabled = true; try { await api.post(`/api/projects/${encodeURIComponent(p.id)}/archive`, { archived: !p.archivedAt }); toast(p.archivedAt ? "Project restored." : "Project archived."); load(); } catch (e) { archive.disabled = false; toastErr(e); } });
      listBox.append(h("article", { class: "prj-card prj-proj" },
        h("div", { class: "prj-row between" }, h("span", { class: "prj-chip info" }, icon("layers"), p.source || "manual"), h("div", { class: "prj-row", style: { gap: "4px" } }, pin, archive)),
        h("a", { class: "prj-open", href: `/projects/${encodeURIComponent(p.id)}`, "data-link": "" }, h("h2", null, p.name)),
        p.description ? h("p", { class: "prj-desc" }, p.description) : h("p", { class: "prj-desc prj-muted" }, "No description yet."),
        h("div", { class: "prj-meta" }, h("span", null, `${p.fileCount} project file${p.fileCount === 1 ? "" : "s"}`), h("span", null, "·"), h("span", null, `v${p.version}`), h("span", null, "·"), h("span", null, `Updated ${when(p.updatedAt)}`), p.archivedAt ? h("span", { class: "prj-chip warn" }, "Archived") : null),
        h("div", { class: "prj-row" }, h("a", { class: "prj-btn small soft", href: `/projects/${encodeURIComponent(p.id)}/chats`, "data-link": "" }, icon("chat"), "Open chats"), h("a", { class: "prj-btn small ghost", href: `/projects/${encodeURIComponent(p.id)}/library`, "data-link": "" }, icon("folder"), "Library"))));
    }
  }
  let timer; search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value; load(); }, 200); });
  archCb.addEventListener("change", () => { showArchived = archCb.checked; load(); });
  await load();
}

/* ============================== workspace ============================== */
async function workspace({ main, setTitle, id, tab, query, setAbort }) {
  setTitle("Project");
  main.replaceChildren(skeleton("page", { label: "Loading project" }));
  let data;
  try { data = await api.get(`/api/projects/${encodeURIComponent(id)}/overview`, { noOffline: true }); }
  catch (e) {
    main.replaceChildren(h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("folder")), h("h3", null, e.status === 404 ? "Project not found" : "Project couldn't be opened"), h("p", null, e.message || "It may have been deleted or belongs to another account."), h("a", { class: "prj-btn", href: "/projects", "data-link": "" }, "Back to Projects")));
    return;
  }
  const project = data.project;
  setTitle(project.name, "/projects");
  let agents = data.agents || [];
  try { const r = await api.get(`/api/agents?projectId=${encodeURIComponent(id)}`, { noOffline: true }); agents = r.agents || agents; } catch { /* project overview agents still work */ }
  const TABS = [["overview", "Overview", "book"], ["chats", "Chats", "chat"], ["library", "Library", "folder"], ["tasks", "Tasks", "check"], ["activity", "Activity", "history"], ["settings", "Settings", "sliders"]];
  if (!TABS.some(([t]) => t === tab)) tab = "overview";
  const tabs = h("nav", { class: "prj-tabs", "aria-label": "Project sections" }, TABS.map(([t, label, ic]) => h("a", { href: `/projects/${encodeURIComponent(id)}/${t}`, "data-link": "", "aria-current": t === tab ? "page" : null }, icon(ic), " ", label)));
  const body = h("div", { class: "prj-body" });
  const header = h("div", null,
    h("a", { class: "prj-back", href: "/projects", "data-link": "" }, icon("back"), "All projects"),
    h("div", { class: "prj-head" }, h("div", null, h("h1", null, project.name), project.description ? h("p", { class: "prj-sub" }, project.description) : null), h("div", { class: "prj-row" }, project.archivedAt ? h("span", { class: "prj-chip warn" }, "Archived") : null)));
  main.replaceChildren(header, tabs, body);
  if (tab === "overview") return overviewTab({ body, data, project, agents, id });
  if (tab === "chats") return chatsTab({ body, project, id, data, agents, query, setAbort });
  if (tab === "library") return libraryTab({ body, project, id, query });
  if (tab === "tasks") return tasksTab({ body, id });
  if (tab === "activity") return activityTab({ body, id, data });
  return settingsTab({ body, project, id, agents });
}

/* ---------- overview ---------- */
function overviewTab({ body, data, project, agents, id }) {
  const stats = h("div", { class: "prj-stats" },
    h("div", { class: "prj-stat" }, h("b", null, project.fileCount), h("small", null, "Project files")),
    h("div", { class: "prj-stat" }, h("b", null, data.library?.files || 0), h("small", null, "Library files")),
    h("div", { class: "prj-stat" }, h("b", null, (data.conversations || []).length), h("small", null, "Conversations")),
    h("div", { class: "prj-stat" }, h("b", null, (data.tasks || []).length), h("small", null, "Recorded tasks")));
  const convs = data.conversations || [], tasks = data.tasks || [], files = data.recentFiles || [];
  const agentName = (aid) => aid === "auto" ? "Automatic" : (agents.find((a) => a.id === aid)?.name || aid || "Automatic");
  const section = (title, link, href, content, empty) => h("section", { class: "prj-card" },
    h("div", { class: "prj-row between" }, h("h2", null, title), href ? h("a", { class: "prj-btn small ghost", href, "data-link": "" }, link, icon("next")) : null),
    content && content.length ? content : h("p", { class: "prj-muted" }, empty));
  body.replaceChildren(h("div", { class: "prj-stack" },
    stats,
    h("section", { class: "prj-card" }, h("div", { class: "prj-row between" }, h("h2", null, "About this project"), h("a", { class: "prj-btn small ghost", href: `/projects/${encodeURIComponent(id)}/settings`, "data-link": "" }, icon("pencil"), "Edit")),
      project.instructions ? h("p", { style: { whiteSpace: "pre-wrap", margin: "6px 0" } }, project.instructions) : h("p", { class: "prj-muted" }, "No project instructions yet. Add them in Settings so every conversation follows them."),
      h("div", { class: "prj-row" }, h("span", { class: "prj-chip" }, icon("sparkle"), `Default agent: ${agentName(project.defaultAgent)}`), h("span", { class: "prj-chip" }, `Version ${project.version}`), h("span", { class: "prj-chip" }, `Updated ${when(project.updatedAt)}`))),
    section("Recent conversations", "All chats", `/projects/${encodeURIComponent(id)}/chats`, convs.slice(0, 5).map((c) => h("div", { class: "prj-row between" }, h("a", { href: `/projects/${encodeURIComponent(id)}/chats?conversation=${encodeURIComponent(c.id)}`, "data-link": "", style: { fontWeight: 600 } }, c.title || "New chat"), h("span", { class: "prj-muted" }, `${c.messageCount || 0} messages · ${when(c.updatedAt)}`))), "No conversations yet. Start one in Chats."),
    h("div", { class: "prj-admin-grid" },
      section("Active and recent tasks", "All tasks", `/projects/${encodeURIComponent(id)}/tasks`, tasks.slice(0, 4).map((t) => h("div", { class: "prj-row between" }, h("span", { style: { minWidth: 0, overflowWrap: "anywhere" } }, t.label), stateChip(t.state))), "Tasks will appear here when you run a request."),
      section("Recent library files", "Open Library", `/projects/${encodeURIComponent(id)}/library`, files.map((f) => h("div", { class: "prj-row between" }, h("span", { style: { minWidth: 0, overflowWrap: "anywhere" } }, f.name), h("span", { class: "prj-muted" }, `${fmtBytes(f.size)} · ${when(f.updatedAt)}`))), "Upload files to the shared Library to make them available to every conversation.")),
    section("Recent activity", "Full activity", `/projects/${encodeURIComponent(id)}/activity`, (data.audit || []).slice(0, 6).map((a) => h("div", { class: "prj-tl" }, h("time", null, fullTime(a.createdAt)), h("span", null, h("b", null, a.action), a.detail ? ` — ${a.detail}` : ""))), "No activity recorded yet."),
    h("div", { class: "prj-row" },
      h("a", { class: "prj-btn", href: `/projects/${encodeURIComponent(id)}/chats`, "data-link": "" }, icon("chat"), "Start a conversation"),
      h("a", { class: "prj-btn soft", href: `/projects/${encodeURIComponent(id)}/library`, "data-link": "" }, icon("folder"), "Open Library"))));
}

/* ---------- chats ---------- */
async function chatsTab({ body, project, id, data, agents, query, setAbort }) {
  let convs = data.conversations || [];
  let selectedId = query?.get?.("conversation") || project.conversationId || convs[0]?.id || "";
  let messages = [], loading = true, streaming = false, statusText = "", live = null, pendingFiles = [], ctrl = null;
  let dragOver = false;
  const convList = h("div", { class: "prj-convs", role: "list", "aria-label": "Conversations" });
  const messagesBox = h("div", { class: "prj-msgs", role: "log", "aria-live": "polite", "aria-label": "Messages" });
  const statusBar = h("div", { class: "prj-status", hidden: true, "aria-live": "polite" });
  const errBox = h("div", { class: "prj-errors", hidden: true, role: "alert" });
  const attachBox = h("div", { class: "prj-attach" });
  const textarea = h("textarea", { rows: 1, placeholder: "Message this project…", "aria-label": "Message", maxlength: 60000 });
  const fileInput = h("input", { type: "file", multiple: true, hidden: true });
  const attachBtn = h("button", { class: "prj-iconbtn", type: "button", title: "Attach text files to this message", "aria-label": "Attach files" }, icon("attach"));
  const sendBtn = h("button", { class: "prj-btn", type: "button", "aria-label": "Send message" }, icon("send"), "Send");
  const stopBtn = h("button", { class: "prj-btn ghost", type: "button", hidden: true }, icon("stop"), "Stop");
  const agentSelect = h("select", { class: "prj-select", "aria-label": "Agent for this conversation" });
  const agentNote = h("span", { class: "prj-chip" });

  function fillAgents() {
    agentSelect.replaceChildren(
      h("option", { value: "auto" }, `Automatic${project.defaultAgent && project.defaultAgent !== "auto" ? ` (project default: ${agents.find((a) => a.id === project.defaultAgent)?.name || project.defaultAgent})` : " — Simrah chooses"}`),
      ...agents.map((a) => h("option", { value: a.id }, a.name)));
  }
  const currentConv = () => convs.find((c) => c.id === selectedId) || null;
  function drawAgent() {
    const c = currentConv();
    const val = c?.agentId || "auto";
    agentSelect.value = [...agentSelect.options].some((o) => o.value === val) ? val : "auto";
    if (val !== "auto") { agentNote.className = "prj-chip info"; agentNote.replaceChildren(icon("sparkle"), `Manual: ${agents.find((a) => a.id === val)?.name || val} · `, h("button", { type: "button", style: { border: 0, background: "transparent", color: "inherit", cursor: "pointer", textDecoration: "underline", font: "inherit", padding: 0 }, onclick: () => setAgent("auto") }, "Use Automatic")); agentNote.hidden = false; }
    else { agentNote.className = "prj-chip"; agentNote.replaceChildren(icon("sparkle"), `Automatic${project.defaultAgent && project.defaultAgent !== "auto" ? ` · ${agents.find((a) => a.id === project.defaultAgent)?.name || project.defaultAgent}` : ""}`); agentNote.hidden = false; }
  }
  function drawConvList() {
    convList.replaceChildren();
    if (!convs.length) { convList.append(h("p", { class: "prj-muted" }, "No conversations yet.")); return; }
    for (const c of convs) {
      const del = h("button", { class: "prj-iconbtn", type: "button", title: "Delete conversation", "aria-label": `Delete ${c.title || "conversation"}`, style: { minWidth: 32, minHeight: 32 } }, icon("trash"));
      del.addEventListener("click", async (e) => { e.stopPropagation(); if (!(await confirmDialog("Delete this conversation?", `“${c.title || "New chat"}” and its messages will be deleted. The Project Library and tasks stay.`, "Delete", true))) return; try { await api.del(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(c.id)}`); convs = convs.filter((x) => x.id !== c.id); if (selectedId === c.id) selectedId = convs[0]?.id || ""; drawConvList(); await loadMessages(); } catch (err) { toastErr(err); } });
      const ren = h("button", { class: "prj-iconbtn", type: "button", title: "Rename conversation", "aria-label": `Rename ${c.title || "conversation"}`, style: { minWidth: 32, minHeight: 32 } }, icon("pencil"));
      ren.addEventListener("click", (e) => { e.stopPropagation(); sheet("Rename conversation", (close) => { const inp = h("input", { class: "prj-input", value: c.title || "", maxlength: 120, "aria-label": "Conversation title" }); const save = h("button", { class: "prj-btn", type: "button" }, "Save"); save.addEventListener("click", async () => { try { const r = await api.patch(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(c.id)}`, { title: inp.value }); Object.assign(c, r.conversation); drawConvList(); drawAgent(); close(); toast("Renamed."); } catch (err) { toastErr(err); } }); return h("div", { class: "prj-stack" }, inp, save); }, SHEET_OPTS); });
      convList.append(h("div", { class: "prj-conv" + (c.id === selectedId ? " on" : ""), role: "listitem" },
        h("button", { class: "prj-conv-open", type: "button", onclick: () => selectConversation(c.id) }, h("b", null, c.title || "New chat"), h("small", null, `${c.messageCount || 0} msg · ${when(c.updatedAt)}`)),
        ren, del));
    }
  }
  const tasksFromMeta = (meta) => meta.taskList || meta.tasks || [];
  function msgMeta(m) {
    const meta = m.meta || {};
    const planAgents = meta.plan?.agents || meta.agents || (m.agentId ? [m.agentId] : []);
    const names = planAgents.map((aid) => aid === "research" ? "Research Agent" : (agents.find((a) => a.id === aid)?.name || aid));
    const chips = [];
    if (m.role === "assistant") {
      if (meta.workflow) {
        const wf = meta.workflow, steps = wf.steps || tasksFromMeta(meta);
        const doneSteps = steps.filter((t) => (t.state || t.status) === "completed" || (t.state || t.status) === "skipped").length;
        chips.push(h("span", { class: "prj-chip info" }, icon("layers"), `Workflow: ${wf.name || wf.id}`));
        if (steps.length) chips.push(h("span", { class: "prj-chip" }, `${doneSteps}/${steps.length} steps`));
        if (wf.status === "waiting_approval") chips.push(h("span", { class: "prj-chip warn" }, "Waiting for approval"));
      } else if (meta.mode === "manual") chips.push(h("span", { class: "prj-chip info" }, icon("sparkle"), `Manual: ${names.join(" + ") || "Agent"}`));
      else if (names.length) chips.push(h("span", { class: "prj-chip" }, icon("sparkle"), names.join(" + ")));
      if (meta.plan?.collaborative) chips.push(h("span", { class: "prj-chip" }, "Collaboration"));
      if (meta.status === "failed") chips.push(h("span", { class: "prj-chip bad" }, "Failed"));
      if (meta.status === "cancelled") chips.push(h("span", { class: "prj-chip warn" }, "Stopped"));
    }
    const actions = [];
    if (m.role === "assistant" && m.content) { const copy = h("button", { class: "prj-btn small ghost", type: "button" }, icon("copy"), "Copy"); copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(m.content); toast("Copied."); } catch { toast("Your browser didn't allow copying."); } }); actions.push(copy); }
    if (m.role === "assistant" && meta.workflow?.status === "waiting_approval" && meta.workflow?.runId) {
      const approve = h("button", { class: "prj-btn small", type: "button" }, icon("check"), "Approve and continue");
      approve.addEventListener("click", async () => { approve.disabled = true; approve.replaceChildren(icon("refresh"), "Continuing…"); try { const r = await api.post(`/api/workflows/runs/${encodeURIComponent(meta.workflow.runId)}/approve`, {}); toast(r.status === "completed" ? "Workflow completed." : r.status === "failed" ? (r.error || "Workflow failed.") : r.status === "waiting_approval" ? "Waiting for another approval." : "Workflow updated."); await loadMessages(); } catch (e) { approve.disabled = false; approve.replaceChildren(icon("check"), "Approve and continue"); toastErr(e); } });
      actions.push(approve);
    }
    for (const a of meta.artifacts || []) actions.push(h("button", { class: "prj-btn small soft", type: "button", onclick: () => downloadArtifact(a) }, icon("download"), a.name || "Download"));
    const tasks = meta.taskList || meta.tasks || [];
    if (tasks.length && !meta.workflow) chips.push(h("span", { class: "prj-chip" }, `${tasks.filter((t) => (t.state || t) === "completed").length}/${tasks.length} tasks completed`));
    for (const s of (meta.sources || []).slice(0, 6)) if (s?.uri || s?.url) actions.push(h("a", { class: "prj-btn small ghost", href: s.uri || s.url, target: "_blank", rel: "noopener" }, icon("link"), s.title || "Source"));
    return { chips, actions };
  }
  function drawMessages() {
    messagesBox.replaceChildren();
    if (loading) { messagesBox.append(skeleton("list", { rows: 3 })); return; }
    if (!messages.length && !live) {
      messagesBox.append(h("div", { class: "prj-empty", style: { margin: "auto" } }, h("span", { class: "prj-ic" }, icon("chat")), h("h3", null, "Start the conversation"), h("p", null, "Ask Simrah to research, write, analyse or change files in this project. Automatic mode picks the best agent; you can choose a specific agent above."), h("div", { class: "prj-row", style: { justifyContent: "center" } }, ["Summarise the Library files", "Create a short project plan", "Draft a report from the project evidence"].map((t) => h("button", { class: "prj-btn small ghost", type: "button", onclick: () => { textarea.value = t; textarea.focus(); } }, t)))));
      return;
    }
    for (const m of messages) {
      const role = m.role === "assistant" ? "assistant" : "user";
      const bubble = h("div", { class: "prj-bubble" });
      if (role === "assistant") bubble.append(mdEl(m.content || "")); else bubble.textContent = m.content || "";
      const metaBox = role === "assistant" ? (() => { const { chips, actions } = msgMeta(m); return (chips.length || actions.length) ? h("div", { class: "prj-msgmeta" }, chips, actions.length ? h("div", { class: "prj-msgacts" }, actions) : null) : null; })() : null;
      messagesBox.append(h("div", { class: "prj-msg " + role }, bubble, metaBox, h("time", { class: "prj-muted", style: { fontSize: ".7rem" } }, fullTime(m.createdAt))));
    }
    if (live) {
      const b = h("div", { class: "prj-bubble" });
      if (live.content) b.append(mdEl(live.content)); else b.append(h("span", { class: "prj-muted" }, statusText || "Working…"));
      const liveMeta = h("div", { class: "prj-msgmeta" }, live.agents?.length ? h("span", { class: "prj-chip info" }, live.agents.map((a) => agents.find((x) => x.id === a)?.name || a).join(" + ")) : null, live.tasks?.length ? h("span", { class: "prj-chip" }, `${live.tasks.filter((t) => t.state === "completed").length}/${live.tasks.length} tasks`) : null);
      messagesBox.append(h("div", { class: "prj-msg assistant" }, b, liveMeta));
    }
    messagesBox.scrollTop = messagesBox.scrollHeight;
  }
  async function downloadArtifact(a) {
    if (!a?.id) return;
    try { await downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(a.id)}/download`, a.name || "file"); }
    catch (e) { toastErr(e); }
  }
  async function loadMessages() {
    if (!selectedId) { messages = []; loading = false; drawMessages(); drawAgent(); return; }
    loading = true; messages = []; live = null; drawMessages(); drawAgent();
    try { const r = await api.get(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(selectedId)}/messages`, { noOffline: true }); messages = r.messages || []; if (r.conversation) { const i = convs.findIndex((c) => c.id === selectedId); if (i >= 0) Object.assign(convs[i], r.conversation); } }
    catch (e) { errBox.textContent = e.message || "Could not load messages."; errBox.hidden = false; }
    loading = false; drawMessages(); drawConvList(); drawAgent();
    try { const u = new URL(location.href); u.searchParams.set("conversation", selectedId); history.replaceState(history.state, "", u.pathname + u.search); } catch { /* ignore */ }
  }
  async function selectConversation(cid) { if (streaming) return toast("Wait for Simrah to finish or tap Stop first."); selectedId = cid; drawConvList(); await loadMessages(); }
  async function newConversation() {
    if (streaming) return toast("Wait for Simrah to finish or tap Stop first.");
    try { const r = await api.post(`/api/projects/${encodeURIComponent(id)}/conversations`, { title: "New chat" }); convs.unshift({ ...r.conversation, messageCount: 0 }); selectedId = r.conversation.id; drawConvList(); await loadMessages(); textarea.focus(); }
    catch (e) { toastErr(e); }
  }
  async function setAgent(value) {
    const c = currentConv(); if (!c) return;
    try { const r = await api.patch(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(c.id)}`, { agentId: value }); Object.assign(c, r.conversation); drawAgent(); drawConvList(); toast(value === "auto" ? "Automatic agent selection is on." : `Using ${agents.find((a) => a.id === value)?.name || value} for this conversation.`); }
    catch (e) { toastErr(e); drawAgent(); }
  }
  function drawAttachments() {
    attachBox.replaceChildren(...pendingFiles.map((f, i) => { const rm = h("button", { class: "prj-iconbtn", type: "button", style: { minWidth: 28, minHeight: 28 }, "aria-label": `Remove ${f.name}` }, icon("x")); rm.addEventListener("click", () => { pendingFiles.splice(i, 1); drawAttachments(); }); return h("span", { class: "prj-chip" }, icon("file"), `${f.name} · ${fmtBytes(f.text.length)}`, rm); }));
  }
  function addFiles(list) {
    for (const f of list || []) {
      if (f.size > 300_000) { toast(`${f.name} is too large to attach here (limit 300 KB). Upload it to the Library instead.`); continue; }
      const reader = new FileReader();
      reader.onload = () => { const text = String(reader.result || ""); if (/\u0000/.test(text.slice(0, 500))) { toast(`${f.name} looks like a binary file. Upload it to the Library to extract it.`); return; } pendingFiles.push({ name: f.name, text: text.slice(0, 60000) }); drawAttachments(); };
      reader.onerror = () => toast(`Could not read ${f.name}.`);
      reader.readAsText(f);
    }
  }
  function drawStatus() {
    statusBar.hidden = !streaming;
    statusBar.replaceChildren(streaming ? h("span", { class: "prj-chip info" }, statusText || "Working…") : null);
    sendBtn.hidden = streaming; stopBtn.hidden = !streaming; sendBtn.disabled = streaming;
  }
  async function send() {
    if (streaming) return;
    const conv = currentConv();
    if (!conv) { await newConversation(); if (!currentConv()) return; }
    const text = textarea.value.trim();
    if (!text) { textarea.focus(); return; }
    if (pendingFiles.some((f) => !f.text?.trim())) { toast("One attachment is empty."); return; }
    const sentFiles = pendingFiles.map((f) => ({ ...f }));
    errBox.hidden = true;
    const c = currentConv();
    const agent = c.agentId || "auto";
    streaming = true; statusText = "Planning the task…"; live = { content: "", agents: [], tasks: [], status: "running" }; drawStatus(); drawMessages();
    const optimistic = { id: `tmp_${Date.now()}`, role: "user", content: text, createdAt: new Date().toISOString(), meta: { files: sentFiles.map((f) => f.name) } };
    messages.push(optimistic); drawMessages();
    textarea.value = ""; pendingFiles = []; drawAttachments();
    ctrl = new AbortController(); setAbort?.(ctrl);
    let failed = null, ended = false;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(c.id)}/messages/stream`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({ message: text, files: sentFiles, agent }),
      });
      if (!res.ok) { let msg = `Request failed (${res.status})`; try { const j = await res.json(); msg = j?.error || msg; } catch { /* text */ } throw new Error(msg); }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      const handle = (ev) => {
        if (!ev || !ev.t) return;
        if (ev.t === "s") { statusText = ev.v || "Working…"; if (live && !live.content) drawMessages(); drawStatus(); }
        else if (ev.t === "step") { statusText = ev.text || "Working…"; drawStatus(); }
        else if (ev.t === "agent") { if (ev.agents) live.agents = ev.agents; if (ev.phase === "executing") statusText = "Working on the request…"; drawStatus(); }
        else if (ev.t === "plan" && Array.isArray(ev.tasks)) { live.tasks = ev.tasks.map((t) => ({ ...t, state: t.state || "waiting" })); drawMessages(); }
        else if (ev.t === "task" && ev.task) { const i = live.tasks.findIndex((t) => t.id === ev.task.id); if (i >= 0) Object.assign(live.tasks[i], ev.task); else live.tasks.push(ev.task); statusText = ev.task.state === "completed" ? "Finishing…" : ev.task.state === "failed" ? "A task failed; continuing…" : ev.task.state === "validating" ? "Validating the deliverable…" : "Working on the task…"; drawStatus(); }
        else if (ev.t === "d") { live.content += ev.v || ""; drawMessages(); }
        else if (ev.t === "end") { ended = true; if (ev.agents) live.agents = ev.agents; live.content = ev.reply || live.content; live.status = ev.status || "completed"; drawMessages(); }
        else if (ev.t === "err") { failed = ev.error || "Simrah couldn't finish that."; }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1); if (!line) continue; let ev; try { ev = JSON.parse(line); } catch { continue; } handle(ev); }
      }
      if (buf.trim()) { try { handle(JSON.parse(buf.trim())); } catch { /* partial line */ } }
      if (failed) throw new Error(failed);
      if (!ended) throw new Error("The connection ended before Simrah finished.");
    } catch (e) {
      if (e?.name === "AbortError" || ctrl.signal.aborted) { toast("Stopped."); }
      else { failed = e?.message || "Simrah couldn't finish that just now."; errBox.textContent = failed; errBox.hidden = false; }
      if (!textarea.value.trim()) textarea.value = text; // never lose the person's message
      if (sentFiles.length && !pendingFiles.length) { pendingFiles = sentFiles; drawAttachments(); }
    } finally {
      streaming = false; live = null; ctrl = null; setAbort?.(null); drawStatus();
      await new Promise((r) => setTimeout(r, 120));
      try { const r = await api.get(`/api/projects/${encodeURIComponent(id)}/conversations/${encodeURIComponent(c.id)}/messages`, { noOffline: true }); messages = r.messages || []; if (r.conversation) Object.assign(c, r.conversation); }
      catch { /* keep optimistic view */ }
      loading = false; drawMessages(); drawConvList(); drawAgent();
      if (failed) { errBox.textContent = failed; errBox.hidden = false; }
    }
  }
  sendBtn.addEventListener("click", () => send());
  stopBtn.addEventListener("click", () => { try { ctrl?.abort(); } catch { /* ignore */ } });
  textarea.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  textarea.addEventListener("input", () => { textarea.style.height = "auto"; textarea.style.height = `${Math.min(180, Math.max(44, textarea.scrollHeight))}px`; });
  attachBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => { addFiles([...fileInput.files]); fileInput.value = ""; });
  agentSelect.addEventListener("change", () => setAgent(agentSelect.value));
  messagesBox.addEventListener("dragover", (e) => { e.preventDefault(); dragOver = true; });
  messagesBox.addEventListener("drop", (e) => { e.preventDefault(); dragOver = false; addFiles([...e.dataTransfer.files]); });

  fillAgents();
  const newBtn = h("button", { class: "prj-btn small soft", type: "button", onclick: newConversation }, icon("plus"), "New chat");
  const chatPanel = h("div", { class: "prj-chat" },
    h("div", { class: "prj-chat-head" },
      h("div", { class: "prj-agent" }, h("span", { class: "prj-label" }, "Agent"), agentSelect, agentNote),
      newBtn),
    messagesBox, statusBar, errBox,
    h("div", { class: "prj-composer" }, attachBox,
      h("div", { class: "prj-composer-row" }, attachBtn, textarea, sendBtn, stopBtn),
      h("p", { class: "prj-muted", style: { fontSize: ".74rem" } }, "Enter sends, Shift+Enter adds a line. Files from the Project Library are retrieved automatically when relevant.")));
  body.replaceChildren(h("div", { class: "prj-chatwrap" },
    h("aside", { "aria-label": "Conversations" }, h("div", { class: "prj-row between", style: { marginBottom: "8px" } }, h("h2", { style: { margin: 0, fontSize: ".95rem" } }, "Conversations"), newBtn), convList),
    chatPanel));
  drawConvList(); drawAgent(); drawStatus(); drawAttachments();
  if (!selectedId && !convs.length) await newConversation(); else await loadMessages();
}

/* ---------- library ---------- */
function libraryTab({ body, project, id, query }) {
  let folder = query?.has?.("folder") ? query.get("folder") : null;
  let q = "", type = "", sort = "updated", dir = "desc", items = [], folders = [], counts = {}, total = 0, stats = null, loading = true;
  const selected = new Set();
  const uploads = [];
  const folderBox = h("div", { class: "prj-folders", role: "navigation", "aria-label": "Library folders" });
  const crumbs = h("div", { class: "prj-crumbs", "aria-label": "Current folder" });
  const uploadBox = h("div", { class: "prj-uploads", "aria-live": "polite" });
  const listBox = h("div", { class: "prj-files" });
  const selBar = h("div", { class: "prj-row", hidden: true, style: { marginBottom: "8px" } });
  const search = h("input", { class: "prj-input", type: "search", placeholder: "Search the Library", "aria-label": "Search library" });
  const typeSel = h("select", { class: "prj-select", "aria-label": "File type" }, [["", "All types"], ["text", "Text"], ["doc", "Documents"], ["sheet", "Spreadsheets"], ["image", "Images"], ["pdf", "PDF"], ["other", "Other"]].map(([v, l]) => h("option", { value: v }, l)));
  const sortSel = h("select", { class: "prj-select", "aria-label": "Sort library" }, [["updated:desc", "Newest first"], ["updated:asc", "Oldest first"], ["name:asc", "Name A–Z"], ["name:desc", "Name Z–A"], ["size:desc", "Largest first"], ["size:asc", "Smallest first"]].map(([v, l]) => h("option", { value: v }, l)));
  const fileInput = h("input", { type: "file", multiple: true, hidden: true });
  search.placeholder = "Search the Library"; search.setAttribute("aria-label", "Search the Library"); search.style.flex = "1 1 180px"; search.style.width = "auto"; search.style.minHeight = "38px";
  const statusBox = h("div", { class: "prj-muted", style: { fontSize: ".78rem", marginBottom: "6px" } });
  const canExport = () => items.length > 0;

  async function load() {
    loading = true; drawList();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    else if (folder != null) params.set("folder", folder);
    if (type) params.set("type", type);
    const [s, d] = sort.split(":"); params.set("sort", s || "updated"); params.set("dir", d || "desc"); params.set("limit", "200");
    try { const r = await api.get(`/api/projects/${encodeURIComponent(id)}/library?${params}`, { noOffline: true }); items = r.items || []; folders = r.folders || []; counts = r.counts || {}; total = r.total || 0; stats = r.stats || null; loading = false; drawFolders(); drawCrumbs(); drawList(); drawSelection(); }
    catch (e) { loading = false; listBox.replaceChildren(h("p", { class: "prj-errors" }, e.message || "Could not load the Library.")); }
  }
  function setFolder(f) { folder = f; q = ""; search.value = ""; selected.clear(); try { const u = new URL(location.href); if (f == null) u.searchParams.delete("folder"); else u.searchParams.set("folder", f); history.replaceState(history.state, "", u.pathname + u.search); } catch { /* ignore */ } load(); }
  function drawFolders() {
    const all = h("button", { class: "prj-folder" + (folder == null && !q ? " on" : ""), type: "button", onclick: () => setFolder(null) }, h("span", null, icon("grid"), " All files"), h("small", null, String(counts[""] ?? "")));
    folderBox.replaceChildren(all, ...folders.map((f) => {
      const btn = h("button", { class: "prj-folder" + (folder === f && !q ? " on" : ""), type: "button", onclick: () => setFolder(f), title: f }, h("span", { style: { display: "inline-flex", gap: "5px", alignItems: "center", minWidth: 0 } }, icon(f.includes("/") ? "folder" : "folder"), h("span", { style: { overflow: "hidden", textOverflow: "ellipsis" } }, f.split("/").pop())), h("small", null, String(counts[f] ?? "")));
      return btn;
    }));
  }
  function drawCrumbs() {
    crumbs.replaceChildren();
    if (q) { crumbs.append(h("span", null, `Search results for “${q}”`), h("button", { type: "button", onclick: () => { q = ""; search.value = ""; load(); } }, "Clear search")); return; }
    const parts = [];
    crumbs.append(h("button", { type: "button", onclick: () => setFolder(null) }, "All files"));
    if (folder) {
      const segs = folder.split("/");
      let acc = "";
      for (const seg of segs) { acc = acc ? `${acc}/${seg}` : seg; const path = acc; crumbs.append(h("span", null, "/"), h("button", { type: "button", onclick: () => setFolder(path) }, seg)); }
      parts.push(folder);
    }
    crumbs.append(h("span", { class: "prj-muted", style: { marginLeft: "6px" } }, ` · ${total} file${total === 1 ? "" : "s"}${stats ? ` · ${fmtBytes(stats.bytes)}` : ""}`));
  }
  function drawSelection() {
    selBar.hidden = selected.size === 0;
    selBar.replaceChildren(h("span", { class: "prj-chip info" }, `${selected.size} selected`),
      h("button", { class: "prj-btn small soft", type: "button", onclick: exportSelected }, icon("download"), "Download selected ZIP"),
      h("button", { class: "prj-btn small ghost", type: "button", onclick: () => { selected.clear(); drawList(); drawSelection(); } }, "Clear selection"));
  }
  async function exportSelected() {
    if (!selected.size) return;
    try { await downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/export?ids=${encodeURIComponent([...selected].join(","))}`, `${project.name}-library.zip`); }
    catch (e) { toastErr(e); }
  }
  async function exportFolder() {
    try { const qs = q ? "" : folder ? `?folder=${encodeURIComponent(folder)}` : ""; if (q) { if (!items.length) return toast("Nothing to export."); await downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/export?ids=${encodeURIComponent(items.map((i) => i.id).join(","))}`, `${project.name}-library.zip`); } else await downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/export${qs}`, `${project.name}-library.zip`); }
    catch (e) { toastErr(e); }
  }
  function drawUploads() {
    uploadBox.replaceChildren(...uploads.map((u, i) => h("div", { class: "prj-row between", style: { background: "var(--surface-2)", padding: "6px 10px", borderRadius: "8px" } }, h("span", { style: { minWidth: 0, overflowWrap: "anywhere" } }, icon("file"), ` ${u.name} · ${fmtBytes(u.size)}`), h("span", { class: `prj-chip ${u.state === "done" ? "ok" : u.state === "error" ? "bad" : "info"}` }, u.state === "done" ? "Stored" : u.state === "error" ? (u.error || "Failed") : "Uploading…"))));
  }
  async function uploadFiles(files) {
    const list = [...files];
    if (!list.length) return;
    for (const f of list) uploads.push({ name: f.name, size: f.size, state: "uploading" });
    drawUploads();
    for (let i = 0; i < list.length; i++) {
      const f = list[i], row = uploads[uploads.length - list.length + i];
      try {
        const params = new URLSearchParams({ name: f.name });
        if (folder != null) params.set("folder", folder);
        if (f.type) params.set("mime", f.type);
        const res = await fetch(`/api/projects/${encodeURIComponent(id)}/library/upload?${params}`, { method: "POST", credentials: "same-origin", headers: { "content-type": f.type || "application/octet-stream" }, body: f });
        if (!res.ok) { let msg = `Upload failed (${res.status})`; try { msg = (await res.json())?.error || msg; } catch { /* ignore */ } throw new Error(msg); }
        row.state = "done";
      } catch (e) { row.state = "error"; row.error = e.message || "Upload failed"; }
      drawUploads();
    }
    const ok = uploads.filter((u) => u.state === "done").length;
    if (ok) { toast(`${ok} file${ok === 1 ? "" : "s"} uploaded to the Library.`); }
    await load();
    setTimeout(() => { for (let i = uploads.length - 1; i >= 0; i--) if (uploads[i].state !== "uploading") uploads.splice(i, 1); drawUploads(); }, 5000);
  }
  const importInput = h("input", { type: "file", accept: ".zip,.tar,.gz,.tgz,.tar.gz", hidden: true });
  importInput.addEventListener("change", async () => {
    const f = importInput.files?.[0]; importInput.value = ""; if (!f) return;
    if (f.size > 60 * 1024 * 1024) return toast("That archive is too large (limit 60 MB).");
    try {
      toast("Importing archive…");
      const params = new URLSearchParams({ filename: f.name, folder: folder && folder !== "All files" ? folder : "Archives" });
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}/library/import?${params}`, { method: "POST", credentials: "same-origin", headers: { "content-type": f.type || "application/octet-stream" }, body: f });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Import failed (${res.status})`);
      toast(`Imported ${data.imported} file${data.imported === 1 ? "" : "s"}${data.skipped?.length ? `, skipped ${data.skipped.length}` : ""}.`);
      await load();
    } catch (e) { toastErr(e); }
  });
  async function newFolder() {
    sheet("New folder", (close) => {
      const name = h("input", { class: "prj-input", placeholder: "Folder name", maxlength: 60, "aria-label": "Folder name" });
      const pathNote = h("p", { class: "prj-muted" }, folder ? `Inside ${folder}` : "At the top level of the Library.");
      const create = h("button", { class: "prj-btn", type: "button" }, icon("plus"), "Create folder");
      create.addEventListener("click", async () => { const nm = name.value.trim().replace(/[\\/]+/g, " "); if (!nm) return name.focus(); const path = folder ? `${folder}/${nm}` : nm; create.disabled = true; try { await api.post(`/api/projects/${encodeURIComponent(id)}/library/folder`, { folder: path }); close(); toast("Folder created."); setFolder(path); } catch (e) { create.disabled = false; toastErr(e); } });
      return h("div", { class: "prj-stack" }, h("div", { class: "prj-field" }, h("label", null, "Folder name"), name, pathNote), create);
    }, SHEET_OPTS);
  }
  async function previewItem(it) {
    let data;
    try { data = await api.get(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}?preview=1`, { noOffline: true }); }
    catch (e) { return toastErr(e); }
    const p = data.preview, item = data.item;
    sheet(item.name, (close) => {
      const box = h("div", { class: "prj-stack" });
      box.append(h("div", { class: "prj-row" }, h("span", { class: "prj-chip" }, item.mime || "file"), h("span", { class: "prj-chip" }, fmtBytes(item.size)), h("span", { class: "prj-chip" }, `v${item.version}`), extChip(item.extraction)));
      if (p === "text") box.append(h("pre", { class: "prj-pre" }, data.text));
      else if (p === "image") {
        box.append(h("img", { class: "prj-preview-img", src: `/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(item.id)}/download?inline=1`, alt: item.name, loading: "lazy" }));
        if (data.text) box.append(h("div", null, h("p", { class: "prj-muted" }, "Extracted text:"), h("pre", { class: "prj-pre" }, data.text)));
      } else if (p === "pdf") {
        box.append(h("iframe", { class: "prj-frame", src: `/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(item.id)}/download?inline=1`, title: item.name }));
        if (data.text) box.append(h("details", null, h("summary", null, "Extracted text"), h("pre", { class: "prj-pre" }, data.text)));
      } else if (p === "extraction") { box.append(h("p", { class: "prj-muted" }, item.extraction?.complete ? "Extracted text:" : "Partial extraction (see note below):")); box.append(h("pre", { class: "prj-pre" }, data.text || "")); }
      else box.append(h("p", { class: "prj-muted" }, "Preview isn't available for this file type. Download it to open it in the right app."));
      if (item.extraction?.reason) box.append(h("p", { class: "prj-muted" }, `Note: ${item.extraction.reason}`));
      if (item.extraction?.warning) box.append(h("p", { class: "prj-muted" }, `Note: ${item.extraction.warning}`));
      if (data.truncated) box.append(h("p", { class: "prj-chip warn" }, "Preview truncated; download the file for the full content"));
      const extractBtn = (ai) => { const b = h("button", { class: "prj-btn soft", type: "button" }, icon(ai ? "sparkle" : "refresh"), ai ? "Read with AI" : "Extract text"); b.addEventListener("click", async () => { b.disabled = true; b.replaceChildren(icon("refresh"), ai ? "Reading with AI…" : "Extracting…"); try { const r = await api.post(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(item.id)}/extract`, ai ? { ai: true } : {}); const ex = r.item.extraction; toast(ex.status === "extracted" ? (ai ? "Text read with AI." : "Text extracted.") : (ex.reason || ex.warning || EXT_LABEL(ex))); close(); await load(); } catch (e) { b.disabled = false; b.replaceChildren(icon(ai ? "sparkle" : "refresh"), ai ? "Read with AI" : "Extract text"); toastErr(e); } }); return b; };
      const row = h("div", { class: "prj-row" },
        h("button", { class: "prj-btn", type: "button", onclick: () => { downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(item.id)}/download`, item.name).catch(toastErr); } }, icon("download"), "Download"),
        item.extraction?.status === "pending" || item.extraction?.status === "failed" ? extractBtn(false) : null,
        item.extraction?.status === "needs_ai" || (item.extraction?.kind === "pdf" && !item.extraction?.complete) ? extractBtn(true) : null,
        h("button", { class: "prj-btn ghost", type: "button", onclick: async () => { close(); await itemVersions(it); } }, icon("history"), "Versions"));
      box.append(row);
      return box;
    }, SHEET_OPTS);
  }
  async function itemVersions(it) {
    let data;
    try { data = await api.get(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}/versions`, { noOffline: true }); } catch (e) { return toastErr(e); }
    sheet(`Versions of ${data.item.name}`, (close) => h("div", { class: "prj-stack" }, h("p", { class: "prj-muted" }, "Restoring an earlier version saves a new version so nothing is lost."), ...data.versions.map((v) => h("div", { class: "prj-row between", style: { padding: "8px 0", borderBottom: "1px solid var(--border)" } }, h("span", null, h("b", null, `v${v.version}`), v.current ? h("span", { class: "prj-chip ok", style: { marginLeft: "6px" } }, "Current") : null, h("small", { class: "prj-muted", style: { display: "block" } }, `${fmtBytes(v.size)} · ${fullTime(v.createdAt)}`)), v.current ? null : (() => { const b = h("button", { class: "prj-btn small soft", type: "button" }, "Restore"); b.addEventListener("click", async () => { b.disabled = true; try { await api.post(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}/restore`, { version: v.version }); toast(`Restored v${v.version} as a new version.`); close(); await load(); } catch (e) { b.disabled = false; toastErr(e); } }); return b; })()))), SHEET_OPTS);
  }
  function renameSheet(it) {
    sheet("Rename file", (close) => { const inp = h("input", { class: "prj-input", value: it.name, maxlength: 180, "aria-label": "File name" }); const save = h("button", { class: "prj-btn", type: "button" }, "Save"); save.addEventListener("click", async () => { if (!inp.value.trim()) return inp.focus(); save.disabled = true; try { await api.patch(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}`, { name: inp.value.trim() }); close(); toast("Renamed."); await load(); } catch (e) { save.disabled = false; toastErr(e); } }); return h("div", { class: "prj-stack" }, inp, save); }, SHEET_OPTS);
  }
  function moveOrCopySheet(it, mode) {
    sheet(mode === "move" ? "Move file" : "Copy file", (close) => {
      const sel = h("select", { class: "prj-select", "aria-label": "Destination folder" }, folders.map((f) => h("option", { value: f, selected: f === (it.folder || "") }, f)));
      const custom = h("input", { class: "prj-input", placeholder: "Or type a new folder path", "aria-label": "New folder path" });
      const name = mode === "copy" ? h("input", { class: "prj-input", value: it.name, "aria-label": "New file name" }) : null;
      const goBtn = h("button", { class: "prj-btn", type: "button" }, mode === "move" ? "Move" : "Copy");
      goBtn.addEventListener("click", async () => {
        const dest = custom.value.trim() || sel.value; goBtn.disabled = true;
        try { if (mode === "move") await api.patch(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}`, { folder: dest }); else await api.post(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}/copy`, { folder: dest, name: name.value.trim() || it.name }); close(); toast(mode === "move" ? "Moved." : "Copied."); await load(); }
        catch (e) { goBtn.disabled = false; toastErr(e); }
      });
      return h("div", { class: "prj-stack" }, h("div", { class: "prj-field" }, h("label", null, "Destination folder"), sel), h("div", { class: "prj-field" }, h("label", null, "New folder (optional)"), custom), name ? h("div", { class: "prj-field" }, h("label", null, "File name"), name) : null, goBtn);
    }, SHEET_OPTS);
  }
  async function deleteItem(it) {
    if (!(await confirmDialog("Delete this file?", `“${it.name}” and its version history will be deleted from the Library. This cannot be undone.`, "Delete", true))) return;
    try { await api.del(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}`); selected.delete(it.id); toast("File deleted."); await load(); } catch (e) { toastErr(e); }
  }
  function drawList() {
    if (loading) { listBox.replaceChildren(skeleton("list", { rows: 4 })); return; }
    if (!items.length) {
      listBox.replaceChildren(h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("folder")), h("h3", null, q ? "No library file matches that search" : "This folder is empty"), h("p", null, q ? "Try another word, or clear the search to see every file." : "Upload files or import a ZIP/TAR.GZ archive. Everything here is shared by every conversation and agent in this project."), !q ? h("button", { class: "prj-btn", type: "button", onclick: () => fileInput.click() }, icon("upload"), "Upload files") : null));
      return;
    }
    listBox.replaceChildren(...items.map((it) => {
      const cb = h("input", { type: "checkbox", "aria-label": `Select ${it.name}`, checked: selected.has(it.id) });
      cb.addEventListener("change", () => { if (cb.checked) selected.add(it.id); else selected.delete(it.id); drawSelection(); });
      const nameBtn = h("button", { class: "prj-fname", type: "button", onclick: () => previewItem(it) }, it.name);
      const acts = h("div", { class: "prj-facts" },
        h("button", { class: "prj-iconbtn", type: "button", title: "Preview", "aria-label": `Preview ${it.name}`, onclick: () => previewItem(it) }, icon("eye")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Download", "aria-label": `Download ${it.name}`, onclick: () => downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/${encodeURIComponent(it.id)}/download`, it.name).catch(toastErr) }, icon("download")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Rename", "aria-label": `Rename ${it.name}`, onclick: () => renameSheet(it) }, icon("pencil")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Versions", "aria-label": `Versions of ${it.name}`, onclick: () => itemVersions(it) }, icon("history")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Move", "aria-label": `Move ${it.name}`, onclick: () => moveOrCopySheet(it, "move") }, icon("folder")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Copy", "aria-label": `Copy ${it.name}`, onclick: () => moveOrCopySheet(it, "copy") }, icon("copy")),
        h("button", { class: "prj-iconbtn", type: "button", title: "Delete", "aria-label": `Delete ${it.name}`, onclick: () => deleteItem(it) }, icon("trash")));
      return h("div", { class: "prj-file" }, cb, h("div", { style: { minWidth: 0 } }, nameBtn, h("div", { class: "prj-fmeta" }, h("span", null, it.folder || "Root"), h("span", null, "·"), h("span", null, fmtBytes(it.size)), h("span", null, "·"), h("span", null, `v${it.version}`), h("span", null, "·"), h("span", null, when(it.updatedAt)), extChip(it.extraction), it.source === "generated" ? h("span", { class: "prj-chip info" }, "Generated") : it.source === "import" ? h("span", { class: "prj-chip" }, "Imported") : null)), acts);
    }));
  }
  search.addEventListener("input", () => { clearTimeout(search._t); search._t = setTimeout(() => { q = search.value; load(); }, 240); });
  typeSel.addEventListener("change", () => { type = typeSel.value; load(); });
  sortSel.addEventListener("change", () => { [sort, dir] = sortSel.value.split(":"); load(); });
  fileInput.addEventListener("change", () => { uploadFiles([...fileInput.files]); fileInput.value = ""; });
  const newFolderBtn = h("button", { class: "prj-btn ghost small", type: "button", onclick: newFolder }, icon("folder"), "New folder");
  const uploadBtn = h("button", { class: "prj-btn small", type: "button", onclick: () => fileInput.click() }, icon("upload"), "Upload files");
  const importBtn = h("button", { class: "prj-btn ghost small", type: "button", onclick: () => importInput.click() }, icon("attach"), "Import ZIP/TAR.GZ");
  const exportBtn = h("button", { class: "prj-btn ghost small", type: "button", onclick: exportFolder }, icon("download"), "Export ZIP");
  const mainCol = h("div", null, crumbs, h("div", { class: "prj-toolbar" }, search, typeSel, sortSel), h("div", { class: "prj-toolbar", style: { marginBottom: "6px" } }, uploadBtn, newFolderBtn, importBtn, exportBtn), uploadBox, selBar, statusBox, listBox, fileInput, importInput);
  body.replaceChildren(h("div", { class: "prj-lib" }, h("aside", { "aria-label": "Folders" }, folderBox), mainCol));
  load();
}

/* ---------- tasks ---------- */
async function tasksTab({ body, id }) {
  body.replaceChildren(skeleton("list", { rows: 4 }));
  let data;
  try { data = await api.get(`/api/projects/${encodeURIComponent(id)}/tasks`, { noOffline: true }); } catch (e) { body.replaceChildren(h("p", { class: "prj-errors" }, e.message || "Could not load tasks.")); return; }
  const tasks = data.tasks || [], runs = data.runs || [];
  const taskEl = (t) => {
    const meta = t.meta || {};
    const details = h("details", { class: "prj-item" },
      h("summary", null, h("span", { class: "prj-row", style: { display: "inline-flex", gap: "8px", alignItems: "center" } }, stateChip(t.state), h("span", null, t.label || "Task"))),
      h("div", { class: "prj-stack", style: { marginTop: "8px" } },
        t.summary ? h("p", { style: { margin: 0 } }, t.summary) : null,
        t.error ? h("p", { class: "prj-errors", style: { margin: 0 } }, t.error) : null,
        meta.via ? h("div", { class: "prj-row" }, h("span", { class: "prj-chip" }, `Route: ${meta.via}`), meta.tool ? h("span", { class: "prj-chip" }, `Tool: ${meta.tool}`) : null, meta.retries ? h("span", { class: "prj-chip" }, `${meta.retries} retries`) : null, t.agentId ? h("span", { class: "prj-chip" }, `Agent: ${t.agentId}`) : null) : null,
        t.output ? h("pre", { class: "prj-pre" }, t.output) : null,
        h("p", { class: "prj-muted" }, `Started ${fullTime(t.createdAt)}${t.updatedAt && t.updatedAt !== t.createdAt ? ` · updated ${fullTime(t.updatedAt)}` : ""}`)));
    return details;
  };
  const runEl = (r) => h("details", { class: "prj-item" },
    h("summary", null, h("span", { class: "prj-row", style: { display: "inline-flex", gap: "8px", alignItems: "center" } }, stateChip(r.status), h("span", null, `${(r.agents || []).join(" + ") || r.agentId || "Agent"} · ${r.mode === "manual" ? "Manual" : "Automatic"}`))),
    h("div", { class: "prj-stack", style: { marginTop: "8px" } },
      r.plan?.reason ? h("p", { class: "prj-muted", style: { margin: 0 } }, `Routing: ${r.plan.reason}${r.plan.source ? ` (${r.plan.source})` : ""}`) : null,
      r.result?.summary ? h("p", { style: { margin: 0 } }, r.result.summary) : null,
      r.error ? h("p", { class: "prj-errors", style: { margin: 0 } }, r.error) : null,
      h("p", { class: "prj-muted" }, `${fullTime(r.createdAt)} · ${r.durationMs ? `${Math.round(r.durationMs / 100) / 10}s` : "in progress"}`)));
  body.replaceChildren(h("div", { class: "prj-stack" },
    h("div", { class: "prj-row between" }, h("h2", { style: { margin: 0, fontSize: "1.05rem" } }, "Task history"), h("button", { class: "prj-btn small ghost", type: "button", onclick: () => tasksTab({ body, id }) }, icon("refresh"), "Refresh")),
    h("p", { class: "prj-muted" }, "Tasks are saved as they run. Pause, resume and cancel are available while a request is streaming (tap Stop in Chats); finished tasks keep their results even if another task failed."),
    tasks.length ? h("div", { class: "prj-list" }, tasks.map(taskEl)) : h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("check")), h("h3", null, "No tasks recorded yet"), h("p", null, "Tasks created by Work or Coding Agent runs in this project appear here with their status, agent and output.")),
    h("h3", { style: { margin: "10px 0 0", fontSize: ".95rem" } }, "Agent runs"),
    runs.length ? h("div", { class: "prj-list" }, runs.map(runEl)) : h("p", { class: "prj-muted" }, "No agent runs recorded yet.")));
}

/* ---------- activity ---------- */
async function activityTab({ body, id }) {
  body.replaceChildren(skeleton("list", { rows: 4 }));
  let data;
  try { data = await api.get(`/api/projects/${encodeURIComponent(id)}/activity`, { noOffline: true }); } catch (e) { body.replaceChildren(h("p", { class: "prj-errors" }, e.message || "Could not load activity.")); return; }
  const events = [
    ...(data.audit || []).map((a) => ({ at: a.createdAt, kind: "audit", title: a.action, detail: a.detail || "" })),
    ...(data.runs || []).map((r) => ({ at: r.createdAt, kind: "run", title: `Agent run · ${(r.agents || []).join(" + ") || r.agentId || "agent"}`, detail: `${r.mode === "manual" ? "Manual" : "Automatic"} · ${STATE_LABEL[r.status] || r.status}${r.error ? ` — ${r.error}` : ""}` })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 200);
  body.replaceChildren(h("div", { class: "prj-stack" },
    h("div", { class: "prj-row between" }, h("h2", { style: { margin: 0, fontSize: "1.05rem" } }, "Activity"), h("button", { class: "prj-btn small ghost", type: "button", onclick: () => activityTab({ body, id }) }, icon("refresh"), "Refresh")),
    events.length ? h("section", { class: "prj-card prj-timeline" }, events.map((e) => h("div", { class: "prj-tl" }, h("time", null, fullTime(e.at)), h("span", null, h("b", null, e.title), e.detail ? ` — ${e.detail}` : "")))) : h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("history")), h("h3", null, "No activity yet"), h("p", null, "Uploads, edits, agent runs and settings changes are recorded here."))));
}

/* ---------- settings ---------- */
function settingsTab({ body, project, id, agents }) {
  const name = h("input", { class: "prj-input", value: project.name || "", maxlength: 80, "aria-label": "Project name" });
  const desc = h("input", { class: "prj-input", value: project.description || "", maxlength: 400, "aria-label": "Description" });
  const ins = h("textarea", { class: "prj-textarea", maxlength: 4000, "aria-label": "Project instructions" }); ins.value = project.instructions || "";
  const agentSel = h("select", { class: "prj-select", "aria-label": "Default agent" }, h("option", { value: "auto" }, "Automatic — Simrah chooses the best agent(s)"), ...agents.map((a) => h("option", { value: a.id, selected: project.defaultAgent === a.id }, a.name)));
  if ([...agentSel.options].some((o) => o.value === project.defaultAgent)) agentSel.value = project.defaultAgent;
  const err = h("div", { class: "prj-errors", hidden: true }); const ok = h("span", { class: "prj-chip ok", hidden: true }, "Saved");
  const save = h("button", { class: "prj-btn", type: "button" }, "Save settings");
  save.addEventListener("click", async () => {
    err.hidden = true; ok.hidden = true; save.disabled = true;
    try { const r = await api.patch(`/api/projects/${encodeURIComponent(id)}`, { name: name.value.trim(), description: desc.value.trim(), instructions: ins.value.trim(), defaultAgent: agentSel.value }); Object.assign(project, r.project); ok.hidden = false; toast("Project settings saved."); }
    catch (e) { err.textContent = e.message || "Could not save."; err.hidden = false; }
    save.disabled = false;
  });
  const archive = h("button", { class: "prj-btn ghost", type: "button" }, icon(project.archivedAt ? "refresh" : "bookmark"), project.archivedAt ? "Unarchive project" : "Archive project");
  archive.addEventListener("click", async () => { archive.disabled = true; try { await api.post(`/api/projects/${encodeURIComponent(id)}/archive`, { archived: !project.archivedAt }); toast(project.archivedAt ? "Project restored." : "Project archived."); go(`/projects/${encodeURIComponent(id)}/settings`); } catch (e) { archive.disabled = false; toastErr(e); } });
  const del = h("button", { class: "prj-btn danger", type: "button" }, icon("trash"), "Delete project");
  del.addEventListener("click", async () => { if (!(await confirmDialog("Delete this project permanently?", `“${project.name}”, its project files, conversations, Library files, tasks and history will be deleted. This cannot be undone.`, "Delete permanently", true))) return; del.disabled = true; try { await api.del(`/api/projects/${encodeURIComponent(id)}`); toast("Project deleted."); go("/projects"); } catch (e) { del.disabled = false; toastErr(e); } });
  body.replaceChildren(h("div", { class: "prj-stack" },
    h("section", { class: "prj-card prj-stack" }, h("h2", null, "Project details"), err,
      h("div", { class: "prj-field" }, h("label", null, "Name"), name),
      h("div", { class: "prj-field" }, h("label", null, "Description"), desc),
      h("div", { class: "prj-field" }, h("label", null, "Project instructions"), ins, h("small", null, "Followed by agents in every conversation in this project. Kept within application policy.")),
      h("div", { class: "prj-field" }, h("label", null, "Default agent for new conversations"), agentSel, h("small", null, "Each conversation can still override this with Automatic or a specific agent.")),
      h("div", { class: "prj-row" }, save, ok)),
    h("section", { class: "prj-card prj-stack" }, h("h2", null, "Export and storage"),
      h("p", { class: "prj-muted" }, `${project.fileCount} project file${project.fileCount === 1 ? "" : "s"} · version ${project.version} · ${fmtBytes(project.bytes)} of project files. The Library and its history are included in Library export.`),
      h("div", { class: "prj-row" },
        h("button", { class: "prj-btn soft", type: "button", onclick: () => downloadBlob(`/api/projects/${encodeURIComponent(id)}/archive`, `${project.name.replace(/\s+/g, "-")}.zip`).catch(toastErr) }, icon("download"), "Download project ZIP"),
        h("button", { class: "prj-btn ghost", type: "button", onclick: () => downloadBlob(`/api/projects/${encodeURIComponent(id)}/library/export`, `${project.name.replace(/\s+/g, "-")}-library.zip`).catch(toastErr) }, icon("folder"), "Download Library ZIP"))),
    h("section", { class: "prj-card prj-stack" }, h("h2", null, "Archive and deletion"), archive,
      h("p", { class: "prj-muted" }, "Archiving hides the project from the main list without deleting anything."),
      h("div", { class: "prj-row" }, del))));
}
