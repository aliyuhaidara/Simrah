// v2.80 Administration → AI & agent control. Three things: what each agent tier may do (tool rounds, memory, answer length,
// thinking, model, tools), how the AI answers in each environment, and which people get a higher tier.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const EFFORT = [["auto", "Automatic"], ["low", "Light"], ["medium", "Medium"], ["high", "Deep"], ["xhigh", "Deepest"]];
const MODEL = [["auto", "Automatic (as set in Keys & services)"], ["fast", "Fast model"], ["main", "Main model"], ["smart", "Strongest model"]];
const TONE = [["inherit", "As in Chat rules"], ["warm", "Warm and natural"], ["concise", "Crisp"], ["formal", "Professional"], ["playful", "Light and playful"]];
const LENGTH = [["inherit", "As in Chat rules"], ["brief", "Short"], ["standard", "Normal"], ["detailed", "Thorough"]];
const FORMAT = [["inherit", "As the AI decides"], ["plain", "Plain paragraphs"], ["structured", "Headings, bullets, tables"]];

export async function adminAgent({ main, setTitle }) {
  setTitle("AI & agent control", "/admin");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.80.0" }));
  main.className = "main";
  let d; try { d = await api.get("/api/admin/agent"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const sel = (opts, v) => h("select", { class: "input" }, opts.map(([k, l]) => h("option", { value: k, selected: k === v }, l)));
  const num = (v, min, max) => h("input", { class: "input", type: "number", min, max, value: v });
  const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
  const switchRow = (input, t, s) => h("label", { class: "switch-row" }, h("span", null, h("b", null, t), s ? h("small", null, s) : null), h("span", { class: "switch" }, input, h("i")));
  const chk = (v) => h("input", { type: "checkbox", checked: !!v });
  const tierName = (id) => d.tiers[id]?.label || id;

  // ---- 1. tiers
  const tierBox = {};
  const tierCards = d.tierOrder.map((id) => {
    const t = d.tiers[id], b = tierBox[id] = { label: h("input", { class: "input", maxlength: 30, value: t.label }), about: h("input", { class: "input", maxlength: 160, value: t.about || "" }), rounds: num(t.rounds, 0, 14), history: num(t.history, 0, 60), maxTokens: num(t.maxTokens, 0, 32000), effort: sel(EFFORT, t.effort), model: sel(MODEL, t.model), web: chk(t.web), off: new Set(t.toolsOff) };
    const calls = h("b", null);
    const upd = () => { calls.textContent = `Research agent: up to ${Number(b.rounds.value) + 1} AI calls per message`; };
    b.rounds.addEventListener("input", upd); upd();
    const tools = h("details", null, h("summary", null, "Agent tools allowed"), h("div", { class: "ag-tools" }, d.tools.map((tool) => { const c = chk(!b.off.has(tool)); c.addEventListener("change", () => (c.checked ? b.off.delete(tool) : b.off.add(tool))); return h("label", { class: "ag-tool" }, c, h("span", null, tool.replaceAll("_", " "))); })));
    return h("details", { class: "card stack ag-tier", open: id === "enhanced" || id === "premium" ? false : undefined },
      h("summary", null, h("b", null, t.label), h("small", { class: "muted" }, ` ${t.about || ""}`)),
      h("div", { class: "row wrap" }, field("Name", b.label), field("Short description", b.about)),
      h("div", { class: "row wrap" }, field("Agent tool rounds (0–14)", b.rounds, "How many times the research agent may use tools before it answers."), field("Earlier messages sent (0 = app's usual)", b.history), field("Longest answer, tokens (0 = usual)", b.maxTokens)),
      h("div", { class: "row wrap" }, field("Thinking", b.effort), field("Model", b.model)),
      switchRow(b.web, "May search the web"), tools, calls);
  });

  // ---- 2. environments
  const envBox = {};
  const envCards = d.envList.map((e) => {
    const v = d.envs[e.id], b = envBox[e.id] = { tier: sel(d.tierOrder.map((t) => [t, tierName(t)]), v.tier), agent: chk(v.agent), tone: sel(TONE, v.tone), length: sel(LENGTH, v.length), format: sel(FORMAT, v.format), language: h("input", { class: "input", maxlength: 30, value: v.language, placeholder: "e.g. Hausa, French, Arabic (blank = the person's language)" }), instructions: h("textarea", { class: "input", rows: 5, maxlength: 4000, placeholder: "e.g. Always cite the source. Prefer Nigerian examples. Never give medical doses." }) };
    b.instructions.value = v.instructions;
    return h("section", { class: "card stack" }, h("h3", null, e.label), h("small", { class: "muted" }, e.about),
      field("Tier everyone here gets by default", b.tier, "A person's own tier (below) overrides this."),
      e.id === "research" ? switchRow(b.agent, "The agent may use tools", "Off: Research chat answers in words only (one AI call, no project actions).") : null,
      h("div", { class: "row wrap" }, field("Tone", b.tone), field("Answer length", b.length), field("Format", b.format), field("Reply language", b.language)),
      field("Instructions the AI always follows here", b.instructions));
  });

  const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save tiers and environments");
  save.addEventListener("click", async () => {
    const tiers = {}, envs = {};
    for (const id of d.tierOrder) { const b = tierBox[id]; tiers[id] = { label: b.label.value, about: b.about.value, rounds: b.rounds.value, history: b.history.value, maxTokens: b.maxTokens.value, effort: b.effort.value, model: b.model.value, web: b.web.checked, toolsOff: [...b.off] }; }
    for (const e of d.envList) { const b = envBox[e.id]; envs[e.id] = { tier: b.tier.value, agent: b.agent.checked, tone: b.tone.value, length: b.length.value, format: b.format.value, language: b.language.value, instructions: b.instructions.value }; }
    try { d = await api.put("/api/admin/agent", { tiers, envs }); toast("Saved. It applies from the next message."); } catch (e) { toast(e.message); }
  });

  // ---- 3. people
  const q = h("input", { class: "input", type: "search", placeholder: "Find a person by name or email" }), found = h("div", { class: "stack" });
  const peopleBox = h("div", { class: "stack" });
  const paint = () => {
    peopleBox.replaceChildren(...(d.peopleList.length ? d.peopleList.map((p) => h("div", { class: "ag-person" }, h("div", null, h("b", null, p.name), h("small", { class: "muted" }, ` ${p.email}`), h("div", null, h("span", { class: "chip" }, p.tier ? tierName(p.tier) : "Own rules only"), p.until ? h("small", { class: p.expired ? "warn" : "muted" }, p.expired ? ` ended ${p.until}` : ` until ${p.until}`) : null)),
      h("button", { class: "btn ghost small", type: "button", onclick: () => form(p) }, "Edit"))) : [h("p", { class: "muted small" }, "No one has a tier of their own yet. Search for a person to give them a higher agent.")]));
  };
  const form = (u) => {
    const mine = d.people[u.id] || {};
    const tier = sel([["", "Environment default"], ...d.tierOrder.map((t) => [t, tierName(t)])], mine.tier || ""), until = h("input", { class: "input", type: "date", value: mine.until || "" }), ins = h("textarea", { class: "input", rows: 3, maxlength: 1500, placeholder: "Optional: extra instructions only for this person." });
    ins.value = mine.instructions || "";
    const go = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
    go.addEventListener("click", async () => { try { d = await api.post("/api/admin/agent/assign", { userId: u.id, tier: tier.value, until: until.value, instructions: ins.value }); toast("Saved."); found.replaceChildren(); paint(); } catch (e) { toast(e.message); } });
    const clear = h("button", { class: "btn ghost", type: "button", onclick: async () => { try { d = await api.post("/api/admin/agent/assign", { userId: u.id, tier: "", until: "", instructions: "" }); toast("Removed."); found.replaceChildren(); paint(); } catch (e) { toast(e.message); } } }, "Remove");
    found.replaceChildren(h("div", { class: "card stack" }, h("b", null, u.name), h("small", { class: "muted" }, u.email), field("Agent tier", tier), field("Until (blank = no end)", until), field("Their own instructions", ins), h("div", { class: "row wrap", style: { gap: "8px" } }, go, clear)));
  };
  let timer; q.addEventListener("input", () => {
    clearTimeout(timer); const v = q.value.trim(); if (v.length < 2) { found.replaceChildren(); return; }
    timer = setTimeout(async () => { try { const r = await api.get(`/api/admin/agent/find?q=${encodeURIComponent(v)}`); found.replaceChildren(...(r.users.length ? r.users.map((u) => h("button", { class: "btn ghost", type: "button", onclick: () => form(u) }, `${u.name} · ${u.email}`)) : [h("small", { class: "muted" }, "No one found.")])); } catch (e) { toast(e.message); } }, 250);
  });
  paint();

  // ---- 4. preview
  const pEnv = sel(d.envList.map((e) => [e.id, e.label]), "research"), pWho = h("input", { class: "input", type: "search", placeholder: "Optional: a person's name or email" }), pOut = h("div", { class: "stack" });
  let pUser = "";
  const pFind = h("div", { class: "row wrap" });
  pWho.addEventListener("input", async () => { pUser = ""; const v = pWho.value.trim(); if (v.length < 2) { pFind.replaceChildren(); return; } try { const r = await api.get(`/api/admin/agent/find?q=${encodeURIComponent(v)}`); pFind.replaceChildren(...r.users.slice(0, 5).map((u) => h("button", { class: "btn ghost small", type: "button", onclick: () => { pUser = u.id; pWho.value = u.name; pFind.replaceChildren(); } }, u.name))); } catch { /* ignore */ } });
  const run = h("button", { class: "btn", type: "button" }, icon("eye"), "Show what applies");
  run.addEventListener("click", async () => {
    try {
      const r = await api.get(`/api/admin/agent/preview?env=${pEnv.value}&userId=${encodeURIComponent(pUser)}`), t = r.tier;
      pOut.replaceChildren(h("p", null, h("b", null, tierName(r.tierId)), r.source === "person" ? " (set for this person)" : " (environment default)", ` · up to ${r.maxCalls} AI call${r.maxCalls === 1 ? "" : "s"} per message`),
        h("small", { class: "muted" }, `Memory ${t.history || "usual"} · answer ${t.maxTokens || "usual"} tokens · thinking ${t.effort} · model ${t.model} · web ${t.web ? "on" : "off"}${r.env === "research" ? ` · agent ${r.agentOn ? "on" : "off"}` : ""}`),
        h("pre", { class: "ag-pre" }, r.text || "No extra lines are added to the AI's instructions."));
    } catch (e) { toast(e.message); }
  });

  main.replaceChildren(h("div", { class: "ac" },
    h("section", { class: "card stack" }, h("h3", null, "Agent tiers"), h("p", { class: "small muted", style: { margin: 0 } }, "A tier is how much the AI may do for one message. Standard is the balanced default (4 tool rounds, 12 messages of memory, only the tools a message needs); a higher tier costs more per message. Each tool round is another AI call that resends the conversation."), ...tierCards),
    ...envCards,
    h("div", { class: "row wrap" }, save),
    h("section", { class: "card stack" }, h("h3", null, "Higher agent for chosen people"), h("p", { class: "small muted", style: { margin: 0 } }, "Give one person a different tier, for ever or until a date, with their own instructions. It applies in every environment."), q, found, peopleBox),
    h("section", { class: "card stack" }, h("h3", null, "Preview"), h("div", { class: "row wrap" }, field("Environment", pEnv), field("Person", pWho)), pFind, run, pOut)));
}
