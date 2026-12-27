// v2.80 Administration → AI & agent control. Three things: what each agent tier may do (tool rounds, memory, answer length,
// thinking, model, tools), how the AI answers in each environment, and which people get a higher tier.
// v2.80.3 easier to use: a "what applies where" card, folded tier and environment cards that each show their settings
// in one line, "usual" spelled out from Chat rules, warnings when a setting can't take effect, reset a tier to its
// default, one tier for every environment in one step, and a save bar that stays in view while there are changes.
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const EFFORT = [["auto", "Automatic"], ["low", "Light"], ["medium", "Medium"], ["high", "Deep"], ["xhigh", "Deepest"]];
const MODEL = [["auto", "Automatic (as set in Chat rules)"], ["fast", "Fast model"], ["main", "Main model"], ["smart", "Strongest model"]];
const TONE = [["inherit", "As in Chat rules"], ["warm", "Warm and natural"], ["concise", "Crisp"], ["formal", "Professional"], ["playful", "Light and playful"]];
const LENGTH = [["inherit", "As in Chat rules"], ["brief", "Short"], ["standard", "Normal"], ["detailed", "Thorough"]];
const FORMAT = [["inherit", "As the AI decides"], ["plain", "Plain paragraphs"], ["structured", "Headings, bullets, tables"]];
const label = (list, v) => (list.find(([k]) => k === v) || [, v])[1];

export async function adminAgent({ main, setTitle, onCleanup }) {
  setTitle("AI & agent control", "/admin");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=3.2.0" }));
  main.className = "main";
  let d; try { d = await api.get("/api/admin/agent"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }

  /* ---------- unsaved changes: a bar that stays in view, and a warning before leaving ---------- */
  let dirty = false;
  const bar = h("div", { class: "ag-savebar", hidden: true, role: "status" });
  const markDirty = () => { if (dirty) return; dirty = true; bar.hidden = false; };
  const leaving = (e) => {
    if (!dirty) return;
    const a = e.target.closest?.("a[href]");
    if (!a || a.target === "_blank" || a.closest(".ac") && a.getAttribute("href").startsWith("#")) return;
    if (!confirm("You have changes on AI & agent control that aren't saved. Leave without saving?")) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const unload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  document.addEventListener("click", leaving, true);
  window.addEventListener("beforeunload", unload);
  onCleanup?.(() => { document.removeEventListener("click", leaving, true); window.removeEventListener("beforeunload", unload); });

  const draw = () => {
    dirty = false;
    main.replaceChildren(view());
  };

  function view() {
    const c = d.chat || {};
    const sel = (opts, v) => { const s = h("select", { class: "input" }, opts.map(([k, l]) => h("option", { value: k, selected: k === v }, l))); s.addEventListener("change", markDirty); return s; };
    const num = (v, min, max) => { const i = h("input", { class: "input", type: "number", min, max, value: v }); i.addEventListener("input", markDirty); return i; };
    const text = (attrs, v = "") => { const i = h(attrs.rows ? "textarea" : "input", { class: "input", ...attrs }); i.value = v; i.addEventListener("input", markDirty); return i; };
    const chk = (v) => { const i = h("input", { type: "checkbox", checked: !!v }); i.addEventListener("change", markDirty); return i; };
    const field = (lab, el, hint) => h("label", { class: "field" }, h("span", null, lab), el, hint ? h("small", { class: "muted" }, hint) : null);
    const switchRow = (input, t, s) => h("label", { class: "switch-row" }, h("span", null, h("b", null, t), s ? h("small", null, s) : null), h("span", { class: "switch" }, input, h("i")));
    const tierName = (id) => d.tiers[id]?.label || id;
    const usualMemory = `usual (${c.maxHistory ?? 8} messages, from Chat rules)`;

    /* ---- what applies where ---- */
    const where = h("details", { class: "card stack ag-where", id: "ag-where" },
      h("summary", null, h("b", null, "What applies where"), h("small", { class: "muted" }, " · how this page, Chat rules and Voice & rules fit together")),
      h("ul", { class: "small ag-where-list" },
        h("li", null, h("b", null, "Who gets which tier: "), "a person's own tier (below) if they have one and it hasn't ended, otherwise their environment's tier."),
        h("li", null, h("b", null, "Memory and answer length: "), "the tier's number; 0 uses Chat rules (", `${c.maxHistory ?? 8} messages`, ")."),
        h("li", null, h("b", null, "Web search: "), "needs ", h("i", null, "both"), " the tier's switch and the web switch in ", h("a", { href: "/admin/chat", "data-link": "" }, "Chat rules"), ` (now ${c.web ? "on" : "off"}), and the person's plan.`),
        h("li", null, h("b", null, "Model: "), "a tier set to Main or Strongest always uses that model. Automatic follows ", h("a", { href: "/admin/chat", "data-link": "" }, "Chat rules"), ". The model names themselves are set in ", h("a", { href: "/admin/simrah", "data-link": "" }, "Voice & rules → AI engine"), "."),
        h("li", null, h("b", null, "Tone, length, format and rules: "), "an environment's choices here are added after Chat rules and Voice & rules, so they win where they differ. \"As in Chat rules\" adds nothing."),
        h("li", null, h("b", null, "Tool rounds: "), "only the Research agent uses them. Several jobs at once has its own limits on the ", h("a", { href: "/admin/work", "data-link": "" }, "Jobs and data"), " tab.")));

    /* ---- 1. tiers ---- */
    const tierBox = {};
    const tierCards = d.tierOrder.map((id) => {
      const t = d.tiers[id], def = d.defaults.tiers[id];
      const b = tierBox[id] = { label: text({ maxlength: 30 }, t.label), about: text({ maxlength: 160 }, t.about || ""), rounds: num(t.rounds, 0, 14), history: num(t.history, 0, 60), maxTokens: num(t.maxTokens, 0, 32000), effort: sel(EFFORT, t.effort), model: sel(MODEL, t.model), web: chk(t.web), off: new Set(t.toolsOff) };
      const sum = h("small", { class: "muted ag-sum" }), warn = h("div");
      const upd = () => {
        const r = Number(b.rounds.value) || 0, hist = Number(b.history.value) || 0, tok = Number(b.maxTokens.value) || 0;
        sum.textContent = [`${r} tool round${r === 1 ? "" : "s"} (up to ${r + 1} AI calls a message in Research)`, hist ? `${hist} messages of memory` : "usual memory", tok ? `answers up to ${tok.toLocaleString()} tokens` : "usual answer length", `thinking: ${label(EFFORT, b.effort.value).toLowerCase()}`, `model: ${label(MODEL, b.model.value).replace(/ \(.*\)/, "").toLowerCase()}`, b.web.checked ? (c.web ? "web on" : "web on here, but off in Chat rules") : "web off", b.off.size ? `${b.off.size} tool${b.off.size === 1 ? "" : "s"} off` : ""].filter(Boolean).join(" · ");
        const notes = [];
        if (b.web.checked && !c.web) notes.push("Web search is switched off in Chat rules, so this tier can't search the web until it is on there.");
        if (b.model.value === "fast" && !d.fastModel) notes.push("No fast model is set, so the main model is used.");
        warn.replaceChildren(...notes.map((n) => h("p", { class: "notice small" }, icon("info"), " ", n)));
      };
      for (const el of [b.rounds, b.history, b.maxTokens, b.effort, b.model, b.web]) el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", upd);
      const tools = h("details", null, h("summary", null, "Agent tools allowed"), h("div", { class: "ag-tools" }, d.tools.map((tool) => { const x = chk(!b.off.has(tool)); x.addEventListener("change", () => { (x.checked ? b.off.delete(tool) : b.off.add(tool)); upd(); }); return h("label", { class: "ag-tool" }, x, h("span", null, tool.replaceAll("_", " "))); })));
      const same = ["rounds", "history", "maxTokens", "effort", "model", "web"].every((k) => t[k] === def[k]) && !t.toolsOff.length;
      const reset = h("button", { class: "btn ghost small", type: "button", disabled: same }, icon("refresh"), "Reset to default");
      reset.addEventListener("click", () => {
        b.rounds.value = def.rounds; b.history.value = def.history; b.maxTokens.value = def.maxTokens; b.effort.value = def.effort; b.model.value = def.model; b.web.checked = def.web;
        b.off.clear(); tools.querySelectorAll("input").forEach((x) => { x.checked = true; });
        markDirty(); upd(); toast(`${t.label}: back to its default. Save to keep it.`);
      });
      upd();
      return h("details", { class: "card stack ag-tier" },
        h("summary", null, h("b", null, t.label, id === "standard" ? h("span", { class: "pill" }, "Default") : null), h("small", { class: "muted" }, t.about || ""), sum),
        warn,
        h("div", { class: "row wrap" }, field("Name", b.label), field("Short description", b.about)),
        h("div", { class: "row wrap" }, field("Agent tool rounds (0–14)", b.rounds, "Times the Research agent may use tools before it answers. Each round is another AI call."), field("Earlier messages sent", b.history, `0 = ${usualMemory}`), field("Longest answer, tokens", b.maxTokens, "0 = the app's usual length")),
        h("div", { class: "row wrap" }, field("Thinking", b.effort), field("Model", b.model)),
        switchRow(b.web, "May search the web", c.web ? null : "Off in Chat rules for everyone just now."), tools,
        h("div", { class: "row wrap" }, reset));
    });

    /* ---- 2. environments ---- */
    const envBox = {};
    const allTier = h("select", { class: "input", style: { width: "auto", flex: "0 1 260px" }, "aria-label": "Tier for every environment" }, h("option", { value: "" }, "Choose a tier…"), d.tierOrder.map((t) => h("option", { value: t }, tierName(t))));
    allTier.addEventListener("change", () => {
      if (!allTier.value) return;
      for (const e of d.envList) { envBox[e.id].tier.value = allTier.value; envBox[e.id].upd(); }
      markDirty(); toast(`${tierName(allTier.value)} for every environment. Save to keep it.`); allTier.value = "";
    });
    const envCards = d.envList.map((e) => {
      const v = d.envs[e.id];
      const b = envBox[e.id] = { tier: sel(d.tierOrder.map((t) => [t, tierName(t)]), v.tier), agent: chk(v.agent), tone: sel(TONE, v.tone), length: sel(LENGTH, v.length), format: sel(FORMAT, v.format), language: text({ maxlength: 30, placeholder: "e.g. Hausa, French, Arabic (blank = the person's language)" }, v.language), instructions: text({ rows: 5, maxlength: 4000, placeholder: "e.g. Always cite the source. Prefer Nigerian examples. Never give medical doses." }, v.instructions) };
      const sum = h("small", { class: "muted ag-sum" });
      b.upd = () => {
        const own = [b.tone.value !== "inherit" && label(TONE, b.tone.value).toLowerCase(), b.length.value !== "inherit" && `${label(LENGTH, b.length.value).toLowerCase()} answers`, b.format.value !== "inherit" && label(FORMAT, b.format.value).toLowerCase(), b.language.value.trim() && `replies in ${b.language.value.trim()}`, b.instructions.value.trim() && "own rules"].filter(Boolean);
        sum.textContent = [`${tierName(b.tier.value)} tier`, e.id === "research" && !b.agent.checked ? "agent tools off" : "", own.length ? own.join(", ") : "everything else as in Chat rules"].filter(Boolean).join(" · ");
      };
      for (const el of [b.tier, b.agent, b.tone, b.length, b.format]) el.addEventListener("change", b.upd);
      for (const el of [b.language, b.instructions]) el.addEventListener("input", b.upd);
      b.upd();
      return h("details", { class: "card stack ag-tier" }, h("summary", null, h("b", null, e.label), h("small", { class: "muted" }, e.about), sum),
        field("Tier everyone here gets by default", b.tier, "A person's own tier (below) overrides this."),
        e.id === "research" ? switchRow(b.agent, "The agent may use tools", "Off: Research chat answers in words only (one AI call, no project actions).") : null,
        h("div", { class: "row wrap" }, field("Tone", b.tone), field("Answer length", b.length), field("Format", b.format), field("Reply language", b.language)),
        field("Instructions the AI always follows here", b.instructions, "Added after Chat rules' extra instructions and the house rules in Voice & rules."));
    });

    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save changes");
    const discard = h("button", { class: "btn ghost", type: "button" }, "Discard");
    save.addEventListener("click", async () => {
      const tiers = {}, envs = {};
      for (const id of d.tierOrder) { const b = tierBox[id]; tiers[id] = { label: b.label.value, about: b.about.value, rounds: b.rounds.value, history: b.history.value, maxTokens: b.maxTokens.value, effort: b.effort.value, model: b.model.value, web: b.web.checked, toolsOff: [...b.off] }; }
      for (const e of d.envList) { const b = envBox[e.id]; envs[e.id] = { tier: b.tier.value, agent: b.agent.checked, tone: b.tone.value, length: b.length.value, format: b.format.value, language: b.language.value, instructions: b.instructions.value }; }
      save.disabled = true;
      try { d = await api.put("/api/admin/agent", { tiers, envs }); toast("Saved. It applies from the next message."); draw(); } catch (e) { toast(e.message); save.disabled = false; }
    });
    discard.addEventListener("click", async () => { if (await confirmDialog("Discard your changes?", "Tiers and environments go back to what is saved.", "Discard", true)) draw(); });
    bar.replaceChildren(h("span", null, icon("info"), " Unsaved changes to tiers or environments"), h("span", { class: "row", style: { gap: "8px" } }, discard, save));
    bar.hidden = true;

    /* ---- 3. people ---- */
    const q = h("input", { class: "input", type: "search", placeholder: "Find a person by name or email" }), found = h("div", { class: "stack" });
    const peopleBox = h("div", { class: "stack" });
    const paint = () => {
      peopleBox.replaceChildren(...(d.peopleList.length ? d.peopleList.map((p) => h("div", { class: "ag-person" }, h("div", null, h("b", null, p.name), h("small", { class: "muted" }, ` ${p.email}`), h("div", null, h("span", { class: "chip" }, p.tier ? tierName(p.tier) : "Own rules only"), p.until ? h("small", { class: p.expired ? "warn" : "muted" }, p.expired ? ` ended ${p.until}` : ` until ${p.until}`) : null)),
        h("button", { class: "btn ghost small", type: "button", onclick: () => form(p) }, "Edit"))) : [h("p", { class: "muted small" }, "No one has a tier of their own yet. Search for a person to give them a higher agent.")]));
    };
    // Saving a person reloads the page's data; unsaved tier or environment edits are kept on screen.
    const keepEdits = (next) => { d = { ...next, tiers: d.tiers, envs: d.envs }; };
    const form = (u) => {
      const mine = d.people[u.id] || {};
      const tier = h("select", { class: "input" }, [["", "Environment default"], ...d.tierOrder.map((t) => [t, tierName(t)])].map(([k, l]) => h("option", { value: k, selected: k === (mine.tier || "") }, l)));
      const until = h("input", { class: "input", type: "date", value: mine.until || "" }), ins = h("textarea", { class: "input", rows: 3, maxlength: 1500, placeholder: "Optional: extra instructions only for this person." });
      ins.value = mine.instructions || "";
      const quick = h("div", { class: "row wrap", style: { gap: "6px" } }, h("small", { class: "muted" }, "Until:"), [[7, "1 week"], [30, "1 month"], [90, "3 months"], [0, "No end"]].map(([n, l]) =>
        h("button", { class: "btn ghost small", type: "button", onclick: () => { until.value = n ? new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10) : ""; } }, l)));
      const go = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
      go.addEventListener("click", async () => { try { keepEdits(await api.post("/api/admin/agent/assign", { userId: u.id, tier: tier.value, until: until.value, instructions: ins.value })); toast("Saved."); found.replaceChildren(); paint(); } catch (e) { toast(e.message); } });
      const clear = h("button", { class: "btn ghost", type: "button", onclick: async () => { try { keepEdits(await api.post("/api/admin/agent/assign", { userId: u.id, tier: "", until: "", instructions: "" })); toast("Removed."); found.replaceChildren(); paint(); } catch (e) { toast(e.message); } } }, "Remove");
      found.replaceChildren(h("div", { class: "card stack" }, h("b", null, u.name), h("small", { class: "muted" }, u.email), field("Agent tier", tier), field("Until (blank = no end)", until), quick, field("Their own instructions", ins), h("div", { class: "row wrap", style: { gap: "8px" } }, go, clear)));
    };
    let timer; q.addEventListener("input", () => {
      clearTimeout(timer); const v = q.value.trim(); if (v.length < 2) { found.replaceChildren(); return; }
      timer = setTimeout(async () => { try { const r = await api.get(`/api/admin/agent/find?q=${encodeURIComponent(v)}`); found.replaceChildren(...(r.users.length ? r.users.map((u) => h("button", { class: "btn ghost", type: "button", onclick: () => form(u) }, `${u.name} · ${u.email}`)) : [h("small", { class: "muted" }, "No one found.")])); } catch (e) { toast(e.message); } }, 250);
    });
    paint();

    /* ---- 4. preview ---- */
    const pEnv = h("select", { class: "input" }, d.envList.map((e) => h("option", { value: e.id, selected: e.id === "research" }, e.label))), pWho = h("input", { class: "input", type: "search", placeholder: "Optional: a person's name or email" }), pOut = h("div", { class: "stack" });
    let pUser = "";
    const pFind = h("div", { class: "row wrap" });
    pWho.addEventListener("input", async () => { pUser = ""; const v = pWho.value.trim(); if (v.length < 2) { pFind.replaceChildren(); return; } try { const r = await api.get(`/api/admin/agent/find?q=${encodeURIComponent(v)}`); pFind.replaceChildren(...r.users.slice(0, 5).map((u) => h("button", { class: "btn ghost small", type: "button", onclick: () => { pUser = u.id; pWho.value = u.name; pFind.replaceChildren(); } }, u.name))); } catch { /* ignore */ } });
    const run = h("button", { class: "btn", type: "button" }, icon("eye"), "Show what applies");
    run.addEventListener("click", async () => {
      try {
        const r = await api.get(`/api/admin/agent/preview?env=${pEnv.value}&userId=${encodeURIComponent(pUser)}`), t = r.tier;
        pOut.replaceChildren(
          dirty ? h("p", { class: "notice small" }, icon("info"), " This shows what is saved. Save your changes to preview them.") : null,
          h("p", null, h("b", null, tierName(r.tierId)), r.source === "person" ? " (set for this person)" : " (environment default)", ` · up to ${r.maxCalls} AI call${r.maxCalls === 1 ? "" : "s"} per message`),
          h("small", { class: "muted" }, `Memory ${t.history || `${c.maxHistory ?? "usual"} (Chat rules)`} · answer ${t.maxTokens || "usual"} tokens · thinking ${t.effort} · model ${t.model} · web ${t.web && c.web ? "on" : t.web ? "off (off in Chat rules)" : "off"}${r.env === "research" ? ` · agent ${r.agentOn ? "on" : "off"}` : ""}`),
          h("pre", { class: "ag-pre" }, r.text || "No extra lines are added to the AI's instructions."));
      } catch (e) { toast(e.message); }
    });

    const jump = (id, l) => h("a", { href: `#${id}`, onclick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, l);
    return h("div", { class: "ac" },
      h("nav", { class: "ag-jump", "aria-label": "Sections" }, jump("ag-tiers", "Tiers"), jump("ag-envs", "Environments"), jump("ag-people", "People"), jump("ag-preview", "Preview"), jump("ag-where", "What applies where")),
      where,
      h("section", { class: "card stack", id: "ag-tiers" }, h("h3", null, "Agent tiers"), h("p", { class: "small muted", style: { margin: 0 } }, "A tier is how much the AI may do for one message. Standard is the balanced default; a higher tier costs more per message. Open a tier to change it."), ...tierCards),
      h("section", { class: "card stack", id: "ag-envs" }, h("h3", null, "Environments"), h("p", { class: "small muted", style: { margin: 0 } }, "How Simrah answers in each part of the app. Open one to change it."),
        h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } }, h("small", null, "Use one tier everywhere:"), allTier), ...envCards),
      bar,
      h("section", { class: "card stack", id: "ag-people" }, h("h3", null, "Higher agent for chosen people"), h("p", { class: "small muted", style: { margin: 0 } }, "Give one person a different tier, for ever or until a date, with their own instructions. It applies in every environment and is saved straight away."), q, found, peopleBox),
      h("section", { class: "card stack", id: "ag-preview" }, h("h3", null, "Preview"), h("div", { class: "row wrap" }, field("Environment", pEnv), field("Person", pWho)), pFind, run, pOut));
  }

  draw();
}
