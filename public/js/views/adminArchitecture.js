// v3.16 Super Admin Architecture & Workflow Control Centre: providers/models, agent registry (draft → publish →
// rollback with version history), structured executable workflow view, tools & skills registry and policy links.
import { api } from "../api.js";
import { confirmDialog, h, icon, sheet, skeleton, toast } from "../ui.js";

const css = () => { if (!document.getElementById("projects-style")) document.head.append(h("link", { id: "projects-style", rel: "stylesheet", href: "/css/projects.css?v=3.16.0" })); };
const SHEET_OPTS = { cls: "ch-sheet" };
const TOOL_GROUPS = [["builtin", "Built-in exact tools"], ["plugins", "Installed plugin tools"], ["project", "Project files tool"], ["simcode", "SIMCODE control"], ["research", "Research Agent tools"]];
const MODELS = [["auto", "Auto (routing decides)"], ["fast", "Fast model"], ["main", "Main model"], ["smart", "Strong reasoning model"]];

export async function adminArchitecture({ main, setTitle }) {
  css(); setTitle("Architecture & workflows", "/admin"); main.className = "main prj-main";
  let data, wfData = null, obs = null;
  try { data = await api.get("/api/admin/architecture", { noOffline: true }); }
  catch (e) { main.replaceChildren(h("div", { class: "prj-empty" }, h("span", { class: "prj-ic" }, icon("shield")), h("h3", null, e.status === 403 ? "Administrators only" : "Control centre couldn't load"), h("p", null, e.message || "Try again in a moment."), h("a", { class: "prj-btn", href: "/admin", "data-link": "" }, "Back to Administration"))); return; }
  try { wfData = await api.get("/api/admin/workflows", { noOffline: true }); } catch { wfData = { workflows: [], draft: { dirty: false, workflows: [] }, history: [], runs: [], agents: [] }; }
  try { obs = await api.get("/api/admin/architecture/observability", { noOffline: true }); } catch { obs = null; }
  const reload = async () => { try { data = await api.get("/api/admin/architecture", { noOffline: true }); try { wfData = await api.get("/api/admin/workflows", { noOffline: true }); } catch { /* keep previous */ } try { obs = await api.get("/api/admin/architecture/observability", { noOffline: true }); } catch { /* keep previous */ } draw(); } catch (e) { toast(e.message || "Could not refresh."); } };

  const head = h("div", { class: "prj-head" },
    h("div", null, h("a", { class: "prj-back", href: "/admin", "data-link": "" }, icon("back"), "Administration"), h("h1", null, "Architecture & workflow control centre"), h("p", { class: "prj-sub" }, "Providers, agents, tools, routing and configuration versions. Draft changes are validated, audited and only take effect when published; any version can be rolled back.")),
    h("div", { class: "prj-row" }, h("button", { class: "prj-btn ghost small", type: "button", onclick: reload }, icon("refresh"), "Refresh"), h("a", { class: "prj-btn ghost small", href: "/admin/reports", "data-link": "" }, icon("chart"), "Usage & cost")));
  const body = h("div", { class: "prj-stack" });
  main.replaceChildren(head, body);

  function providerCard() {
    const p = data.providers || {};
    const row = (k, v) => h("div", { class: "prj-row between", style: { padding: "6px 0", borderBottom: "1px solid var(--border)" } }, h("span", { class: "prj-muted" }, k), h("b", null, v || "—"));
    return h("section", { class: "prj-card prj-stack" },
      h("div", { class: "prj-row between" }, h("h2", null, "Providers and models"), h("a", { class: "prj-btn small ghost", href: "/admin/services", "data-link": "" }, icon("key"), "Configure keys")),
      h("div", { class: "prj-row" }, h("span", { class: "prj-chip " + (p.enabled ? "ok" : "warn") }, p.enabled ? "AI engine enabled" : "AI engine off"), h("span", { class: "prj-chip" }, `Primary: ${p.primary || "none"}`), h("span", { class: "prj-chip " + (p.hasKey ? "ok" : "bad") }, p.hasKey ? "API key stored (hidden)" : "No API key configured"), p.features?.webSearch != null ? h("span", { class: "prj-chip" }, `Web search: ${p.features.webSearch ? "on" : "off"}`) : null),
      h("div", { class: "prj-admin-grid" },
        h("div", null, row("Main model", p.assignments?.main), row("Fast model", p.assignments?.fast), row("Strong reasoning", p.assignments?.solve), row("Research model", p.assignments?.research)),
        h("div", null, row("Supported adapters", (p.supported || []).join(", ")), row("Configured models", (p.models || []).join(", ")), row("Timeout", p.features?.timeoutMs ? `${p.features.timeoutMs} ms` : "default"), h("p", { class: "prj-muted", style: { marginTop: "8px" } }, "Provider resilience (retries, circuit breaker and fallback routing) stays in the existing AI engine. Keys are never returned to the browser."))));
  }

  function draftBar() {
    const draft = data.draft || {};
    if (!draft.dirty) return h("p", { class: "prj-muted", style: { margin: 0 } }, `Published configuration v${data.agents?.[0]?.configVersion || draft.publishedVersion || 1} is live. Edit an agent to create a draft.`);
    const note = h("input", { class: "prj-input", placeholder: "Describe this change (saved in the version history)", maxlength: 300, "aria-label": "Publish note" });
    const publish = h("button", { class: "prj-btn", type: "button" }, icon("upload"), "Publish draft");
    publish.addEventListener("click", async () => { publish.disabled = true; try { const r = await api.post("/api/admin/architecture/agents/publish", { note: note.value.trim() }); toast(`Published configuration v${r.published.version}.`); await reload(); } catch (e) { publish.disabled = false; toast(e.message || "Could not publish."); } });
    const discard = h("button", { class: "prj-btn ghost", type: "button" }, "Discard draft");
    discard.addEventListener("click", async () => { if (!(await confirmDialog("Discard unpublished changes?", "The published configuration stays live and your draft edits are removed.", "Discard draft", true))) return; try { await api.post("/api/admin/architecture/agents/discard", {}); toast("Draft discarded."); await reload(); } catch (e) { toast(e.message || "Could not discard."); } });
    return h("div", { class: "prj-stack", style: { padding: "10px", background: "var(--accent-soft)", borderRadius: "10px" } },
      h("div", { class: "prj-row" }, h("span", { class: "prj-chip warn" }, icon("pencil"), "Unpublished draft changes"), h("span", { class: "prj-muted" }, `Based on published v${draft.publishedVersion}`)),
      h("div", { class: "prj-row" }, h("div", { class: "prj-grow" }, note), publish, discard));
  }

  function agentSheet(agent = null) {
    sheet(agent ? `Edit agent: ${agent.name}` : "Register a new agent", (close) => {
      const isNew = !agent;
      const id = h("input", { class: "prj-input", value: agent?.id || "", placeholder: "e.g. legal_reviewer", maxlength: 40, disabled: !isNew, "aria-label": "Agent id" });
      const name = h("input", { class: "prj-input", value: agent?.name || "", maxlength: 80, "aria-label": "Agent name" });
      const desc = h("input", { class: "prj-input", value: agent?.description || "", maxlength: 400, "aria-label": "Description" });
      const ins = h("textarea", { class: "prj-textarea", maxlength: 4000, "aria-label": "Instructions" }); ins.value = agent?.instructions || "";
      const mode = h("select", { class: "prj-select", "aria-label": "Execution mode" }, [["work", "Work engine (built-in tools + AI)"], ["coding", "Coding mode (project tools/SIMCODE)"], ["research", "Existing Research Agent"]].map(([v, l]) => h("option", { value: v, selected: (agent?.mode || "work") === v }, l)));
      const modelOpts = [...MODELS, ...(data.providers?.models || []).filter((m) => !MODELS.some(([v]) => v === m)).map((m) => [m, `Model: ${m}`])];
      const model = h("select", { class: "prj-select", "aria-label": "Model assignment" }, modelOpts.map(([v, l]) => h("option", { value: v, selected: (agent?.model || "auto") === v }, l)));
      const caps = h("input", { class: "prj-input", value: (agent?.capabilities || []).join(", "), placeholder: "planning, reports, analysis", "aria-label": "Capabilities" });
      const tools = new Set(agent?.tools || ["builtin"]);
      const toolBoxes = TOOL_GROUPS.map(([g, label]) => { const cb = h("input", { type: "checkbox", checked: tools.has(g) }); cb.addEventListener("change", () => { if (cb.checked) tools.add(g); else tools.delete(g); }); return h("label", { class: "prj-row", style: { gap: "6px", cursor: "pointer", fontSize: ".86rem" } }, cb, label); });
      const maxRounds = h("input", { class: "prj-input", type: "number", min: 1, max: 12, value: agent?.limits?.maxRounds ?? 3, "aria-label": "Maximum tool rounds" });
      const maxTokens = h("input", { class: "prj-input", type: "number", min: 256, max: 32000, step: 256, value: agent?.limits?.maxTokens ?? 6000, "aria-label": "Maximum output tokens" });
      const timeout = h("input", { class: "prj-input", type: "number", min: 5, max: 600, value: Math.round((agent?.limits?.timeoutMs ?? 180000) / 1000), "aria-label": "Timeout in seconds" });
      const priority = h("input", { class: "prj-input", type: "number", min: 0, max: 100, value: agent?.priority ?? 50, "aria-label": "Routing priority" });
      const enabled = h("input", { type: "checkbox", checked: agent ? agent.enabled !== false : true }); const enabledLabel = h("label", { class: "prj-row", style: { gap: "6px", cursor: "pointer" } }, enabled, "Enabled for selection");
      const err = h("div", { class: "prj-errors", hidden: true });
      const save = h("button", { class: "prj-btn", type: "button" }, "Save to draft");
      save.addEventListener("click", async () => {
        err.hidden = true;
        const payload = { id: (id.value || "").trim().toLowerCase(), name: name.value.trim(), description: desc.value.trim(), instructions: ins.value.trim(), mode: mode.value, model: model.value, capabilities: caps.value.split(",").map((s) => s.trim()).filter(Boolean), tools: [...tools], enabled: enabled.checked, priority: Number(priority.value) || 0, limits: { maxRounds: Number(maxRounds.value) || 3, maxTokens: Number(maxTokens.value) || 6000, timeoutMs: (Number(timeout.value) || 180) * 1000 } };
        if (!payload.name) { err.textContent = "Give the agent a name."; err.hidden = false; return; }
        save.disabled = true;
        try { await api.put("/api/admin/architecture/agents", { agents: [payload] }); close(); toast("Saved to draft. Publish to make it live."); await reload(); }
        catch (e) { save.disabled = false; err.textContent = e.message || "Could not save."; err.hidden = false; }
      });
      const remove = agent && !agent.builtin ? h("button", { class: "prj-btn danger", type: "button" }, icon("trash"), "Delete from draft") : null;
      remove?.addEventListener("click", async () => { if (!(await confirmDialog("Remove this agent from the draft?", `“${agent.name}” will be removed when the draft is published. Conversations using it will need another agent.`, "Remove", true))) return; try { await api.put("/api/admin/architecture/agents", { remove: [agent.id] }); close(); toast("Removed in draft."); await reload(); } catch (e) { toast(e.message || "Could not remove."); } });
      return h("div", { class: "prj-stack" }, err,
        h("div", { class: "prj-admin-grid" },
          h("div", { class: "prj-field" }, h("label", null, "Agent id"), id, h("small", null, isNew ? "Lowercase letters, numbers, dashes or underscores." : "Built-in ids cannot be changed.")),
          h("div", { class: "prj-field" }, h("label", null, "Name"), name)),
        h("div", { class: "prj-field" }, h("label", null, "Description (shown in project agent selector)"), desc),
        h("div", { class: "prj-field" }, h("label", null, "Instructions"), ins),
        h("div", { class: "prj-admin-grid" },
          h("div", { class: "prj-field" }, h("label", null, "Execution mode"), mode, h("small", null, "Delegates to the existing Work engine or existing Research Agent; nothing is duplicated.")),
          h("div", { class: "prj-field" }, h("label", null, "Model assignment"), model)),
        h("div", { class: "prj-field" }, h("label", null, "Capabilities (comma separated)"), caps),
        h("div", { class: "prj-field" }, h("label", null, "Tool permissions"), h("div", { class: "prj-stack", style: { gap: "4px" } }, toolBoxes)),
        h("div", { class: "prj-field" }, h("label", null, "Execution limits and routing"),
          h("div", { class: "prj-admin-grid" },
            h("div", { class: "prj-field" }, h("label", null, "Max rounds"), maxRounds),
            h("div", { class: "prj-field" }, h("label", null, "Max tokens"), maxTokens),
            h("div", { class: "prj-field" }, h("label", null, "Timeout (seconds)"), timeout),
            h("div", { class: "prj-field" }, h("label", null, "Priority (0–100)"), priority))),
        enabledLabel,
        h("div", { class: "prj-row" }, save, remove));
    }, SHEET_OPTS);
  }

  function agentsCard() {
    const draft = data.draft || {}, live = data.agents || [];
    const list = draft.dirty ? draft.agents : live;
    const rowFor = (a, draftMode) => {
      const edit = h("button", { class: "prj-btn small ghost", type: "button", onclick: () => agentSheet(a) }, icon("pencil"), "Edit");
      return h("tr", null,
        h("td", null, h("b", null, a.name), h("div", { class: "prj-muted" }, a.id, a.builtin ? h("span", { class: "prj-chip", style: { marginLeft: "6px" } }, "Built-in") : h("span", { class: "prj-chip info", style: { marginLeft: "6px" } }, "Custom"), a.existing ? h("span", { class: "prj-chip", style: { marginLeft: "6px" } }, "Existing Research Agent") : null)),
        h("td", null, h("span", { class: "prj-chip" }, a.mode)),
        h("td", null, a.model || "auto"),
        h("td", null, (a.tools || []).join(", ")),
        h("td", null, `${a.limits?.maxRounds ?? 3} rounds · ${a.limits?.maxTokens ?? 6000} tokens · ${Math.round((a.limits?.timeoutMs ?? 180000) / 1000)}s`),
        h("td", null, h("span", { class: "prj-chip " + (a.enabled !== false ? "ok" : "warn") }, a.enabled !== false ? "Enabled" : "Disabled"), h("span", { class: "prj-chip", style: { marginLeft: "4px" } }, `Priority ${a.priority ?? 50}`), h("span", { class: "prj-chip", style: { marginLeft: "4px" } }, `v${a.version || 1}`)),
        h("td", null, edit));
    };
    return h("section", { class: "prj-card prj-stack" },
      h("div", { class: "prj-row between" }, h("h2", null, "Agents"), h("button", { class: "prj-btn small soft", type: "button", onclick: () => agentSheet(null) }, icon("plus"), "Register agent")),
      draftBar(),
      h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Agent", "Mode", "Model", "Tools", "Limits", "Status", ""].map((x) => h("th", null, x)))),
        h("tbody", null, list.map((a) => rowFor(a, draft.dirty))))),
      h("p", { class: "prj-muted" }, "Built-in agents can be disabled or edited but not deleted. Custom agents can be registered here without code changes. Changes are versioned, audited and applied only after publishing."));
  }

  function workflowSheet(workflow = null) {
    const isNew = !workflow;
    const blankNode = (i = 1) => {
      let id = `step${i}`; let n = i;
      while ((workflow?.nodes || []).some((x) => x.id === id) || nodes.some((x) => x.id === id)) id = `step${++n}`;
      const firstAgent = (data.agents || []).find((a) => a.enabled !== false) || (data.agents || [])[0] || { id: "general" };
      return { id, name: `Step ${i}`, type: "agent", agent: firstAgent.id, instruction: "", input: "{{input}}", dependsOn: [], when: null, retries: 0, approval: false, onFailure: "stop", validate: null };
    };
    let nodes = workflow ? JSON.parse(JSON.stringify(workflow.nodes || [])) : [];
    if (!nodes.length) nodes = [blankNode(1)];
    const sampleInput = h("input", { class: "prj-input", placeholder: "Sample request for dry-run", "aria-label": "Dry-run sample input" });
    const dry = h("div", { class: "prj-stack" });
    sheet(workflow ? `Edit workflow: ${workflow.name}` : "New workflow", (close) => {
      const id = h("input", { class: "prj-input", value: workflow?.id || "", placeholder: "e.g. research_report", maxlength: 40, disabled: !isNew, "aria-label": "Workflow id" });
      const name = h("input", { class: "prj-input", value: workflow?.name || "", maxlength: 80, placeholder: "Name", "aria-label": "Workflow name" });
      const desc = h("input", { class: "prj-input", value: workflow?.description || "", maxlength: 400, placeholder: "What this workflow is for", "aria-label": "Workflow description" });
      const enabled = h("input", { type: "checkbox", checked: workflow ? workflow.enabled !== false : true });
      const maxParallel = h("input", { class: "prj-input", type: "number", min: 1, max: 6, value: workflow?.maxParallel || 3, "aria-label": "Maximum parallel nodes" });
      const outputFrom = h("select", { class: "prj-select", "aria-label": "Final output from node" });
      const nodeBox = h("div", { class: "prj-stack" });
      const err = h("div", { class: "prj-errors", hidden: true });
      const fillOutput = () => {
        const cur = outputFrom.value || workflow?.outputFrom || "";
        outputFrom.replaceChildren(h("option", { value: "" }, "Last completed agent step"), ...nodes.map((n) => h("option", { value: n.id }, `${n.name || n.id} (${n.id})`)));
        outputFrom.value = [...outputFrom.options].some((o) => o.value === cur) ? cur : "";
      };
      const whenSource = (n) => { if (!n.when) n.when = { source: "", op: "equals", value: "" }; return n.when; };
      const syncWhen = (n) => { if (n.when && !n.when.source && !n.when.value) n.when = null; };
      const renderNodes = () => {
        const cards = nodes.map((n, idx) => {
          const setLabel = (text, el) => h("div", { class: "prj-field" }, h("label", null, text), el);
          const nid = h("input", { class: "prj-input", value: n.id || "", maxlength: 40, "aria-label": `Node ${idx + 1} id` });
          nid.addEventListener("input", () => { n.id = nid.value; fillOutput(); });
          const nname = h("input", { class: "prj-input", value: n.name || "", maxlength: 80, "aria-label": `Node ${idx + 1} name` });
          nname.addEventListener("input", () => { n.name = nname.value; fillOutput(); });
          const ntype = h("select", { class: "prj-select", "aria-label": `Node ${idx + 1} type` }, [["agent", "Agent"], ["tool", "Built-in tool"], ["condition", "Condition"], ["approval", "Approval pause"]].map(([v, l]) => h("option", { value: v, selected: (n.type || "agent") === v }, l)));
          ntype.addEventListener("change", () => { n.type = ntype.value; if (n.type === "approval") n.approval = true; if (n.type === "tool" && !n.tool) n.tool = (wfData?.tools || [])[0]?.id || "calc"; renderNodes(); });
          const agentSel = h("select", { class: "prj-select", "aria-label": `Node ${idx + 1} agent` }, ...(data.agents || []).map((a) => h("option", { value: a.id, selected: (n.agent || "") === a.id }, `${a.name}${a.enabled === false ? " (disabled)" : ""}`)));
          if (n.type === "agent" && n.agent && ![...agentSel.options].some((o) => o.value === n.agent)) agentSel.append(h("option", { value: n.agent, selected: true }, n.agent));
          agentSel.addEventListener("change", () => { n.agent = agentSel.value; });
          const toolOptions = wfData?.tools?.length ? wfData.tools : [{ id: "calc", name: "Calculator" }];
          const toolSel = h("select", { class: "prj-select", "aria-label": `Node ${idx + 1} tool` }, ...toolOptions.map((t) => h("option", { value: t.id, selected: (n.tool || "") === t.id }, `${t.name} (${t.id})`)));
          if (n.type === "tool" && n.tool && ![...toolSel.options].some((o) => o.value === n.tool)) toolSel.append(h("option", { value: n.tool, selected: true }, n.tool));
          toolSel.addEventListener("change", () => { n.tool = toolSel.value; });
          const depsInput = h("input", { class: "prj-input", value: (n.dependsOn || []).join(", "), placeholder: "comma-separated node ids", "aria-label": `Node ${idx + 1} depends on` });
          depsInput.addEventListener("input", () => { n.dependsOn = depsInput.value.split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean); });
          const inputTpl = h("textarea", { class: "prj-textarea", maxlength: 4000, "aria-label": `Node ${idx + 1} input template` }); inputTpl.value = n.input || "{{input}}";
          inputTpl.addEventListener("input", () => { n.input = inputTpl.value; });
          const instruction = h("textarea", { class: "prj-textarea", maxlength: 2000, "aria-label": `Node ${idx + 1} instruction` }); instruction.value = n.instruction || "";
          instruction.addEventListener("input", () => { n.instruction = instruction.value; });
          const w = whenSource(n);
          const wSource = h("input", { class: "prj-input", value: w.source || "", placeholder: "input, context or nodes.<id>.output|status|artifacts", "aria-label": `Node ${idx + 1} condition source` });
          const wOp = h("select", { class: "prj-select", "aria-label": `Node ${idx + 1} condition operator` }, ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists", "matches", "gt", "lt"].map((op) => h("option", { value: op, selected: w.op === op }, op)));
          const wVal = h("input", { class: "prj-input", value: w.value || "", placeholder: "value", "aria-label": `Node ${idx + 1} condition value` });
          const syncW = () => { if (!n.when) n.when = { source: "", op: "equals", value: "" }; n.when.source = wSource.value.trim(); n.when.op = wOp.value; n.when.value = wVal.value; syncWhen(n); };
          wSource.addEventListener("input", syncW); wOp.addEventListener("change", syncW); wVal.addEventListener("input", syncW);
          const retries = h("input", { class: "prj-input", type: "number", min: 0, max: 3, value: n.retries ?? 0, "aria-label": `Node ${idx + 1} retries` });
          retries.addEventListener("input", () => { n.retries = Number(retries.value) || 0; });
          const approval = h("input", { type: "checkbox", checked: !!n.approval || n.type === "approval" });
          approval.addEventListener("change", () => { n.approval = approval.checked; });
          const onFailure = h("select", { class: "prj-select", "aria-label": `Node ${idx + 1} on failure` }, [["stop", "Stop workflow"], ["continue", "Continue (allow failure branch)"]].map(([v, l]) => h("option", { value: v, selected: (n.onFailure || "stop") === v }, l)));
          onFailure.addEventListener("change", () => { n.onFailure = onFailure.value; });
          const minLen = h("input", { class: "prj-input", type: "number", min: 0, value: n.validate?.minLength ?? 0, "aria-label": `Node ${idx + 1} minimum output length` });
          const matches = h("input", { class: "prj-input", value: n.validate?.matches || "", placeholder: "regex (optional)", "aria-label": `Node ${idx + 1} output pattern` });
          const needArtifact = h("input", { type: "checkbox", checked: !!n.validate?.artifactRequired });
          const syncValidate = () => { const v = { minLength: Number(minLen.value) || 0, matches: matches.value.trim(), artifactRequired: needArtifact.checked }; if (v.minLength || v.matches || v.artifactRequired) n.validate = v; else delete n.validate; };
          minLen.addEventListener("input", syncValidate); matches.addEventListener("input", syncValidate); needArtifact.addEventListener("change", syncValidate);
          const removeBtn = h("button", { class: "prj-btn small danger", type: "button", disabled: nodes.length <= 1 }, icon("trash"), "Remove node");
          removeBtn.addEventListener("click", () => { if (nodes.length <= 1) return; nodes.splice(idx, 1); renderNodes(); });
          return h("div", { class: "prj-card", style: { padding: "12px" } },
            h("div", { class: "prj-row between" }, h("b", null, `Node ${idx + 1}${n.name ? `: ${n.name}` : ""}`), removeBtn),
            h("div", { class: "prj-admin-grid" }, setLabel("Id", nid), setLabel("Name", nname), setLabel("Type", ntype), n.type === "agent" ? setLabel("Agent", agentSel) : null, n.type === "tool" ? setLabel("Tool", toolSel) : null, n.type === "agent" || n.type === "tool" ? setLabel("Input template", inputTpl) : null, setLabel("Depends on", depsInput)),
            n.type === "agent" ? setLabel("Extra instruction", instruction) : null,
            h("div", { class: "prj-field" }, h("label", null, n.type === "condition" ? "Condition rule (required)" : "Run only when (optional)"), h("div", { class: "prj-admin-grid" }, wSource, wOp, wVal), h("small", null, "Use {{input}}, {{context}} or {{nodes.<id>.output}} in templates. Failure branches use source nodes.<id>.status equals failed and depend on that node.")),
            h("div", { class: "prj-admin-grid" },
              setLabel("Retries (0–3)", retries), setLabel("On failure", onFailure), setLabel("Minimum output length", minLen), setLabel("Output must match regex", matches)),
            h("div", { class: "prj-row" }, h("label", { class: "prj-row", style: { gap: "6px", cursor: "pointer" } }, approval, "Requires user approval before running"), h("label", { class: "prj-row", style: { gap: "6px", cursor: "pointer" } }, needArtifact, "Requires a deliverable artifact")));
        });
        nodeBox.replaceChildren(...cards, h("button", { class: "prj-btn small soft", type: "button", onclick: () => { nodes.push(blankNode(nodes.length + 1)); renderNodes(); } }, icon("plus"), "Add node"));
        fillOutput();
      };
      const collect = () => ({
        id: (id.value || "").trim().toLowerCase(), name: name.value.trim(), description: desc.value.trim(), enabled: enabled.checked,
        maxParallel: Number(maxParallel.value) || 3, outputFrom: outputFrom.value || "",
        nodes: nodes.map((n) => ({
          id: String(n.id || "").trim().toLowerCase(), name: n.name || n.id, type: n.type || "agent", agent: n.type === "agent" ? (n.agent || "") : "", tool: n.type === "tool" ? (n.tool || "") : "",
          instruction: n.type === "agent" ? (n.instruction || "") : "", input: n.type === "agent" || n.type === "tool" ? (n.input || "{{input}}") : "", dependsOn: Array.isArray(n.dependsOn) ? n.dependsOn : [],
          when: n.when && (n.when.source || n.when.value) ? { source: n.when.source, op: n.when.op || "equals", value: n.when.value || "" } : null,
          retries: Number(n.retries) || 0, approval: n.type === "approval" ? true : !!n.approval, onFailure: n.onFailure || "stop", validate: n.validate || undefined,
        })),
      });
      const dryBtn = h("button", { class: "prj-btn ghost", type: "button" }, icon("check"), "Validate & dry-run");
      dryBtn.addEventListener("click", async () => {
        err.hidden = true; dry.replaceChildren(h("p", { class: "prj-muted" }, "Checking workflow…")); dryBtn.disabled = true;
        try {
          const r = await api.post("/api/admin/workflows/dry-run", { workflow: collect(), input: sampleInput.value.trim() }, { noOffline: true });
          const rep = r.report;
          const dryTable = h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
            h("thead", null, h("tr", null, ["Node", "Type", "Agent", "Depends on", "Estimate"].map((x) => h("th", null, x)))),
            h("tbody", null, rep.nodes.map((n) => h("tr", null,
              h("td", null, h("b", null, n.name), h("div", { class: "prj-muted" }, n.id)),
              h("td", null, n.type), h("td", null, n.agent || n.tool || "—"), h("td", null, n.dependsOn.join(", ") || "—"), h("td", null, n.estimate))))));
          dry.replaceChildren(
            h("p", { class: "prj-chip ok" }, rep.message),
            h("div", { class: "prj-stack" }, rep.layers.map((layer, li) => h("div", { class: "prj-row" }, h("span", { class: "prj-chip" }, `Layer ${li + 1}`), layer.map((id) => h("span", { class: "prj-chip info" }, id))))),
            rep.warnings?.length ? h("div", { class: "prj-errors" }, rep.warnings.map((wn) => h("div", null, `Warning: ${wn}`))) : null,
            dryTable);
        } catch (e) { dry.replaceChildren(); err.textContent = e.message || "Workflow isn't valid."; err.hidden = false; }
        dryBtn.disabled = false;
      });
      const save = h("button", { class: "prj-btn", type: "button" }, "Save to draft");
      save.addEventListener("click", async () => {
        err.hidden = true; save.disabled = true;
        try { await api.put("/api/admin/workflows", { workflows: [collect()] }); close(); toast("Workflow saved to draft. Publish to make it live."); await reload(); }
        catch (e) { save.disabled = false; err.textContent = e.message || "Could not save workflow."; err.hidden = false; }
      });
      const remove = workflow ? h("button", { class: "prj-btn danger", type: "button" }, icon("trash"), "Remove from draft") : null;
      remove?.addEventListener("click", async () => { if (!(await confirmDialog("Remove this workflow from the draft?", `“${workflow.name}” will be removed when the draft is published. Existing conversations using it fall back to needing another agent.`, "Remove", true))) return; try { await api.put("/api/admin/workflows", { remove: [workflow.id] }); close(); toast("Removed in draft."); await reload(); } catch (e) { toast(e.message || "Could not remove."); } });
      renderNodes();
      return h("div", { class: "prj-stack" }, err,
        h("div", { class: "prj-admin-grid" },
          h("div", { class: "prj-field" }, h("label", null, "Workflow id"), id, h("small", null, isNew ? "Lowercase letters, numbers, dashes or underscores." : "Workflow ids cannot be changed.")),
          h("div", { class: "prj-field" }, h("label", null, "Name"), name),
          h("div", { class: "prj-field" }, h("label", null, "Description (shown in the agent selector and routing)"), desc)),
        h("div", { class: "prj-admin-grid" },
          h("div", { class: "prj-field" }, h("label", null, "Max parallel nodes"), maxParallel),
          h("div", { class: "prj-field" }, h("label", null, "Final output"), outputFrom)),
        h("label", { class: "prj-row", style: { gap: "6px", cursor: "pointer" } }, enabled, "Enabled (available to users and automatic routing when published)"),
        h("h3", { style: { margin: "4px 0 0" } }, "Nodes & connections"), nodeBox,
        h("div", { class: "prj-field" }, h("label", null, "Dry-run sample input (no AI calls)"), sampleInput), dry,
        h("div", { class: "prj-row" }, save, dryBtn, remove));
    }, SHEET_OPTS);
  }

  function workflowsCard() {
    const d = wfData || { workflows: [], draft: { dirty: false, workflows: [] }, history: [], runs: [] };
    const draft = d.draft || {}, list = draft.dirty ? draft.workflows || [] : d.workflows || [];
    let bar = h("p", { class: "prj-muted", style: { margin: 0 } }, "No published workflows yet. Create one to chain agents with dependencies, conditions, validation and approvals.");
    if (draft.dirty) {
      const note = h("input", { class: "prj-input", placeholder: "Describe this workflow change", maxlength: 300, "aria-label": "Workflow publish note" });
      const pub = h("button", { class: "prj-btn", type: "button" }, icon("upload"), "Publish workflows");
      pub.addEventListener("click", async () => { pub.disabled = true; try { const r = await api.post("/api/admin/workflows/publish", { note: note.value.trim() }); toast(`Published workflow configuration v${r.published.version}.`); await reload(); } catch (e) { pub.disabled = false; toast(e.message || "Could not publish."); } });
      const disc = h("button", { class: "prj-btn ghost", type: "button" }, "Discard");
      disc.addEventListener("click", async () => { if (!(await confirmDialog("Discard unpublished workflow changes?", "Published workflows stay live.", "Discard", true))) return; try { await api.post("/api/admin/workflows/discard", {}); toast("Workflow draft discarded."); await reload(); } catch (e) { toast(e.message || "Could not discard."); } });
      bar = h("div", { class: "prj-stack", style: { padding: "10px", background: "var(--accent-soft)", borderRadius: "10px" } },
        h("div", { class: "prj-row" }, h("span", { class: "prj-chip warn" }, icon("pencil"), "Unpublished workflow draft"), h("span", { class: "prj-muted" }, `Based on published v${draft.publishedVersion}`)),
        h("div", { class: "prj-row" }, h("div", { class: "prj-grow" }, note), pub, disc));
    }
    const table = h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
      h("thead", null, h("tr", null, ["Workflow", "Nodes", "Status", "Version", ""].map((x) => h("th", null, x)))),
      h("tbody", null, list.length ? list.map((w) => h("tr", null,
        h("td", null, h("b", null, w.name), h("div", { class: "prj-muted" }, w.id, w.description ? ` · ${w.description}` : "")),
        h("td", null, `${(w.nodes || []).length} node${(w.nodes || []).length === 1 ? "" : "s"} · max ${w.maxParallel || 3} parallel`),
        h("td", null, h("span", { class: "prj-chip " + (w.enabled !== false ? "ok" : "warn") }, w.enabled !== false ? "Enabled" : "Disabled")),
        h("td", null, `v${w.version || 1}`),
        h("td", null, h("button", { class: "prj-btn small ghost", type: "button", onclick: () => workflowSheet(w) }, icon("pencil"), "Edit")))) : h("tr", null, h("td", { colspan: 5 }, h("span", { class: "prj-muted" }, "No workflows yet."))))));
    const hist = d.history || [];
    const histTable = hist.length ? h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
      h("thead", null, h("tr", null, ["Version", "Note", "By", "When", ""].map((x) => h("th", null, x)))),
      h("tbody", null, hist.map((v, i) => {
        const rb = h("button", { class: "prj-btn small ghost", type: "button", disabled: i === 0 }, icon("undo"), "Roll back");
        rb.addEventListener("click", async () => { if (!(await confirmDialog("Roll back workflow configuration?", `Version v${v.version} will become the live workflow configuration as a new version.`, "Roll back", true))) return; rb.disabled = true; try { const r = await api.post("/api/admin/workflows/rollback", { version: v.version }); toast(`Workflows now at v${r.published.version} (rolled back to v${v.version}).`); await reload(); } catch (e) { rb.disabled = false; toast(e.message || "Could not roll back."); } });
        return h("tr", null, h("td", null, h("b", null, `v${v.version}`), i === 0 ? h("span", { class: "prj-chip ok", style: { marginLeft: "6px" } }, "Live") : null), h("td", null, v.note || "—"), h("td", null, v.by || "system"), h("td", null, new Date(v.createdAt).toLocaleString()), h("td", null, i === 0 ? null : rb));
      })))) : null;
    const runs = d.runs || [];
    const runsTable = runs.length ? h("div", null, h("h4", null, "Recent workflow runs"), h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
      h("thead", null, h("tr", null, ["Run", "Workflow", "Status", "Started", "Error"].map((x) => h("th", null, x)))),
      h("tbody", null, runs.slice(0, 10).map((r) => h("tr", null,
        h("td", null, r.id.slice(0, 12)), h("td", null, r.workflowId),
        h("td", null, h("span", { class: "prj-chip " + (r.status === "completed" ? "ok" : r.status === "failed" ? "bad" : "warn") }, r.status)),
        h("td", null, new Date(r.createdAt).toLocaleString()), h("td", null, r.error || "—"))))))) : null;
    return h("section", { class: "prj-card prj-stack" },
      h("div", { class: "prj-row between" }, h("h2", null, "Workflows"), h("button", { class: "prj-btn small soft", type: "button", onclick: () => workflowSheet(null) }, icon("plus"), "New workflow")),
      h("p", { class: "prj-muted" }, "Workflows chain registered agents with dependencies (sequential or bounded parallel), condition branches, retries, failure branches, output validation and user approvals. They execute through the same existing agents and are selected in a project conversation's agent selector (or by automatic routing) once published."),
      bar, table,
      hist ? h("div", null, h("h4", null, "Workflow configuration versions"), histTable) : null,
      runsTable);
  }

  function routingCard() {
    const wf = data.workflow || {};
    const nodes = wf.nodes || [];
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Orchestration, routing and workflow"),
      h("p", { class: "prj-muted" }, "Every project request enters the central orchestrator: it retrieves relevant project context and Library excerpts, plans the task, selects one agent (Automatic, model-directed) or respects the conversation's manual agent, executes through the existing engine, validates deliverables and records the truthful result. Keyword matching is only a fallback when the model is unavailable."),
      h("div", { class: "prj-admin-grid" },
        h("div", { class: "prj-card" }, h("h4", null, "Pipeline"), h("ol", { style: { margin: "6px 0", paddingLeft: "20px", fontSize: ".88rem", lineHeight: 1.7 } }, h("li", null, "Context retrieval (project brief, instructions, Library, conversation history)"), h("li", null, "Orchestrator planning and agent selection"), h("li", null, "Agent execution (Work engine / Coding / existing Research Agent) with deferred tool discovery"), h("li", null, "Deliverable validation and storage in the Project Library"), h("li", null, "Persistent message, task and run records"))),
        h("div", { class: "prj-card" }, h("h4", null, "Executable workflow nodes"), nodes.length ? h("div", { class: "prj-list" }, nodes.map((n) => h("div", { class: "prj-row between" }, h("span", null, h("b", null, n.name), h("small", { class: "prj-muted", style: { display: "block" } }, `${n.kind} · ${n.mode} · priority ${n.priority} · tools: ${(n.tools || []).join(", ") || "none"}`)), h("span", { class: "prj-chip " + (n.enabled ? "ok" : "warn") }, n.enabled ? "Active" : "Disabled")))) : h("p", { class: "prj-muted" }, "No agents configured.")),
      ),
      h("p", { class: "prj-muted" }, "Routing: " + (wf.routing || "model-directed with deterministic fallback") + ". Workflow edits use the same draft → publish → rollback controls as agents."));
  }

  function toolsCard() {
    const all = data.tools || [], skills = data.skills || [];
    let q = "", group = "", page = 0;
    const perPage = 25;
    const table = h("div", { class: "prj-tablewrap" });
    const pager = h("div", { class: "prj-row between", style: { marginTop: "8px" } });
    const search = h("input", { class: "prj-input", type: "search", placeholder: "Search tools", "aria-label": "Search tools", style: { flex: "1 1 180px", width: "auto" } });
    const groupSel = h("select", { class: "prj-select", "aria-label": "Tool group", style: { width: "auto" } }, h("option", { value: "" }, "All groups"), ...[...new Set(all.map((t) => t.group))].map((g) => h("option", { value: g }, g)));
    function render() {
      const filtered = all.filter((t) => (!group || t.group === group) && (!q || `${t.id} ${t.name} ${t.description} ${t.group}`.toLowerCase().includes(q)));
      const pages = Math.max(1, Math.ceil(filtered.length / perPage));
      if (page >= pages) page = pages - 1;
      const slice = filtered.slice(page * perPage, page * perPage + perPage);
      table.replaceChildren(h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Tool", "Group", "Source", "Risk / cost", "Allowed agents"].map((x) => h("th", null, x)))),
        h("tbody", null, slice.length ? slice.map((t) => h("tr", null, h("td", null, h("b", null, t.id), h("div", { class: "prj-muted" }, t.description)), h("td", null, h("span", { class: "prj-chip" }, t.group)), h("td", null, t.source), h("td", null, `${t.risk} · ${t.cost}`), h("td", null, (t.agents || []).join(", ") || "—"))) : h("tr", null, h("td", { colspan: 5 }, h("span", { class: "prj-muted" }, "No tool matches."))))));
      pager.replaceChildren(h("span", { class: "prj-muted" }, `${filtered.length} tool${filtered.length === 1 ? "" : "s"} · page ${page + 1} of ${pages}`),
        h("div", { class: "prj-row" },
          h("button", { class: "prj-btn small ghost", type: "button", disabled: page <= 0, onclick: () => { page--; render(); } }, icon("back"), "Previous"),
          h("button", { class: "prj-btn small ghost", type: "button", disabled: page >= pages - 1, onclick: () => { page++; render(); } }, "Next", icon("next"))));
    }
    search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); page = 0; render(); });
    groupSel.addEventListener("change", () => { group = groupSel.value; page = 0; render(); });
    render();
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Tools and skills registry"),
      h("p", { class: "prj-muted" }, "One registry over the existing built-in tools, plugin tools, project tool, SIMCODE control and Research Agent tools. Orchestration discovers tools on demand (compact list; schemas loaded only for chosen tools) and enforces each agent's tool permissions."),
      h("div", { class: "prj-row" }, search, groupSel), table, pager,
      skills.length ? h("div", null, h("h4", null, "Skills, document generators and starters"), h("div", { class: "prj-row" }, skills.slice(0, 60).map((s) => h("span", { class: "prj-chip", title: s.description }, s.name)))) : null);
  }

  function historyCard() {
    const hist = data.history || [];
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Configuration versions"),
      hist.length ? h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Version", "Note", "By", "When", ""].map((x) => h("th", null, x)))),
        h("tbody", null, hist.map((v, i) => {
          const current = i === 0;
          const rb = h("button", { class: "prj-btn small ghost", type: "button", disabled: current }, icon("undo"), "Roll back");
          rb.addEventListener("click", async () => {
            if (!(await confirmDialog("Roll back agent configuration?", `Version v${v.version} will become the live configuration as a new version. Conversations and projects keep their data.`, "Roll back", true))) return;
            rb.disabled = true;
            try { const r = await api.post("/api/admin/architecture/agents/rollback", { version: v.version }); toast(`Now running configuration v${r.published.version} (rolled back to v${v.version}).`); await reload(); }
            catch (e) { rb.disabled = false; toast(e.message || "Could not roll back."); }
          });
          return h("tr", null, h("td", null, h("b", null, `v${v.version}`), current ? h("span", { class: "prj-chip ok", style: { marginLeft: "6px" } }, "Live") : null), h("td", null, v.note || "—"), h("td", null, v.by || "system"), h("td", null, new Date(v.createdAt).toLocaleString()), h("td", null, current ? null : rb));
        })))) : h("p", { class: "prj-muted" }, "No versions recorded yet."));
  }

  function policyCard() {
    const f = data.features || {};
    const flag = (k, label) => h("span", { class: `prj-chip ${f[k] ? "ok" : "warn"}` }, `${label}: ${f[k] ? "on" : "off"}`);
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Policies, budgets and observability"),
      h("div", { class: "prj-row" }, flag("projects", "Projects"), flag("chat", "Chat"), flag("work", "Work"), flag("codingAgent", "Coding Agent"), flag("research", "Research")),
      h("p", { class: "prj-muted" }, "Feature availability is enforced by the existing feature switches. Token budgets, daily limits, provider errors, project storage and cost reports live in the existing administration screens:"),
      h("div", { class: "prj-row" },
        h("a", { class: "prj-btn small soft", href: "/admin/reports", "data-link": "" }, icon("chart"), "Usage, cost & operations"),
        h("a", { class: "prj-btn small ghost", href: "/admin/features", "data-link": "" }, icon("grid"), "Apps and features"),
        h("a", { class: "prj-btn small ghost", href: "/admin/work", "data-link": "" }, icon("layers"), "Work limits & plugins"),
        h("a", { class: "prj-btn small ghost", href: "/admin/wallet", "data-link": "" }, icon("wallet"), "Wallet & budgets"),
        h("a", { class: "prj-btn small ghost", href: "/admin/access", "data-link": "" }, icon("shield"), "Admin permissions")));
  }

  // ---------- v3.16.1 global controls, skill approval and operations observability ----------
  function controlsCard() {
    const c = data.controls || {};
    const stop = h("button", { class: `prj-btn small ${c.emergencyStop ? "" : "ghost"}`, type: "button" }, c.emergencyStop ? "Lift emergency stop" : "Emergency stop");
    stop.addEventListener("click", async () => {
      stop.disabled = true;
      try { await api.put("/api/admin/architecture/controls", { emergencyStop: !c.emergencyStop }); toast(c.emergencyStop ? "Emergency stop lifted." : "Emergency stop active: no new agent work will start."); await reload(); }
      catch (e) { stop.disabled = false; toast(e.message || "Could not update controls."); }
    });
    const concurrency = h("input", { class: "prj-input", type: "number", min: 1, max: 100, value: c.maxConcurrency ?? 6, "aria-label": "Maximum concurrency", style: { width: "90px" } });
    const b = c.budget || {};
    const num = (v, ph, label) => h("input", { class: "prj-input", type: "number", min: 0, placeholder: ph, value: v ?? "", "aria-label": label, style: { width: "120px" } });
    const mCalls = num(b.maxModelCalls, "model calls", "Max model calls per run"), tCalls = num(b.maxToolCalls, "tool calls", "Max tool calls per run"), tokens = num(b.maxTotalTokens, "total tokens", "Max total tokens per run"), cost = num(b.maxCostUsd, "USD cost", "Max estimated cost per run");
    const save = h("button", { class: "prj-btn small soft", type: "button" }, icon("save"), "Save limits");
    save.addEventListener("click", async () => {
      save.disabled = true;
      const n = (x) => (x.value === "" ? null : Number(x.value));
      try {
        await api.put("/api/admin/architecture/controls", { maxConcurrency: Number(concurrency.value) || 6, budget: { maxModelCalls: n(mCalls), maxToolCalls: n(tCalls), maxTotalTokens: n(tokens), maxCostUsd: n(cost) } });
        toast("Global controls saved."); await reload();
      } catch (e) { save.disabled = false; toast(e.message || "Could not save limits."); }
    });
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Global controls and emergency stop"),
      h("p", { class: "prj-muted" }, "The emergency stop blocks new agent runs and workflows from starting; work already in progress finishes safely so irreversible steps are never silently cut off. Budget limits below are applied to every new agent run and workflow."),
      h("div", { class: "prj-row" }, h("span", { class: `prj-chip ${c.emergencyStop ? "bad" : "ok"}` }, c.emergencyStop ? "Emergency stop ACTIVE" : "Agents running normally"), h("span", { class: "prj-chip" }, `Active runs now: ${data.activeRuns ?? 0}`), stop),
      h("div", { class: "prj-row" }, h("label", { class: "prj-muted" }, "Max concurrent runs"), concurrency, mCalls, tCalls, tokens, cost, save));
  }

  async function skillAction(url, body, okMsg) {
    try { await api.post(url, body); toast(okMsg); await reload(); } catch (e) { toast(e.message || "Could not update skill."); }
  }
  function skillsCard() {
    const list = data.skillManifests || [];
    return h("section", { class: "prj-card prj-stack" },
      h("h2", null, "Skill governance"),
      h("p", { class: "prj-muted" }, "Skills are versioned manifests. A skill is executable only after explicit administrative approval and installation; external skill content is treated as untrusted instructions and downloaded scripts are never executed automatically."),
      list.length ? h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Skill", "Source / trust", "Approval", "Installation", ""].map((x) => h("th", null, x)))),
        h("tbody", null, list.slice(0, 40).map((s) => {
          const id = encodeURIComponent(s.skillId);
          const actions = h("div", { class: "prj-row" },
            s.approvalStatus !== "approved" ? h("button", { class: "prj-btn small soft", type: "button", onclick: () => skillAction(`/api/admin/architecture/skills/${id}/review`, { decision: "approved" }, "Skill approved.") }, "Approve") : null,
            s.approvalStatus !== "rejected" ? h("button", { class: "prj-btn small ghost", type: "button", onclick: () => skillAction(`/api/admin/architecture/skills/${id}/review`, { decision: "rejected" }, "Skill rejected.") }, "Reject") : null,
            s.approvalStatus === "approved" ? h("button", { class: "prj-btn small ghost", type: "button", onclick: () => skillAction(`/api/admin/architecture/skills/${id}/install`, { installed: s.installationStatus !== "installed" }, s.installationStatus === "installed" ? "Skill disabled." : "Skill installed.") }, s.installationStatus === "installed" ? "Disable" : "Install") : null);
          return h("tr", null, h("td", null, h("b", null, s.name || s.skillId), h("div", { class: "prj-muted" }, `${s.skillId} v${s.version}`)), h("td", null, `${s.source} · ${s.trustLevel}`), h("td", null, h("span", { class: `prj-chip ${s.approvalStatus === "approved" ? "ok" : s.approvalStatus === "rejected" ? "bad" : "warn"}` }, s.approvalStatus)), h("td", null, s.installationStatus), h("td", null, actions));
        })))) : h("p", { class: "prj-muted" }, "No skills found."));
  }

  function observabilityCard() {
    const o = obs || {};
    const spans = o.spans || {};
    const cache = o.toolCache || {};
    const byTool = spans.byTool || [];
    const flow = o.observability?.workflows || {};
    return h("section", { class: "prj-card prj-stack" },
      h("div", { class: "prj-row between" }, h("h2", null, "Execution trace and operations"), h("button", { class: "prj-btn small ghost", type: "button", onclick: reload }, icon("refresh"), "Refresh")),
      h("p", { class: "prj-muted" }, "Aggregate spans only: counts, latency, tokens, estimated cost and cache status. Prompts, file contents and credentials are never stored in traces."),
      h("div", { class: "prj-row" }, h("span", { class: "prj-chip" }, `Spans: ${spans.total ?? 0}`), h("span", { class: "prj-chip ok" }, `Completed: ${spans.completed ?? 0}`), h("span", { class: "prj-chip" + (spans.failed ? " bad" : "") }, `Failed: ${spans.failed ?? 0}`), h("span", { class: "prj-chip" }, `Cancelled: ${spans.cancelled ?? 0}`), h("span", { class: "prj-chip" }, `Avg latency: ${spans.avgMs ?? 0} ms`), h("span", { class: "prj-chip" }, `Tokens: ${(spans.inputTokens ?? 0) + (spans.outputTokens ?? 0)}`), h("span", { class: "prj-chip" }, `Tool cache: ${cache.entries ?? 0} entries · ${cache.hits ?? 0} hits`), h("span", { class: "prj-chip" }, `Workflows: ${flow.total ?? 0} · waiting approval: ${flow.waitingApproval ?? 0}`)),
      byTool.length ? h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Tool / node", "Runs", "Failed", "Timeouts", "Permission denials", "Cache hits/misses", "Tokens", "Avg ms"].map((x) => h("th", null, x)))),
        h("tbody", null, byTool.slice(0, 12).map((r) => h("tr", null, h("td", null, h("b", null, r.id)), h("td", null, r.count), h("td", null, r.failed), h("td", null, r.timeouts), h("td", null, r.permissionDenials), h("td", null, `${r.cacheHits} / ${r.cacheMisses}`), h("td", null, (r.inputTokens || 0) + (r.outputTokens || 0)), h("td", null, r.avgMs)))))) : h("p", { class: "prj-muted" }, "No execution spans recorded yet."),
      (o.recentSpans || []).length ? h("details", null, h("summary", { class: "prj-muted" }, `Recent spans (${o.recentSpans.length})`), h("div", { class: "prj-tablewrap" }, h("table", { class: "prj-table" },
        h("thead", null, h("tr", null, ["Kind", "Name", "Status", "Duration", "Error", "Cache"].map((x) => h("th", null, x)))),
        h("tbody", null, o.recentSpans.slice(0, 25).map((s) => h("tr", null, h("td", null, s.kind), h("td", null, s.name || s.toolId || s.agentId || "—"), h("td", null, s.status), h("td", null, `${s.durationMs} ms`), h("td", null, s.errorClass || "—"), h("td", null, s.cacheStatus || "—"))))))) : null);
  }

  function draw() { body.replaceChildren(providerCard(), agentsCard(), workflowsCard(), routingCard(), toolsCard(), skillsCard(), controlsCard(), observabilityCard(), historyCard(), policyCard()); }
  draw();
}
