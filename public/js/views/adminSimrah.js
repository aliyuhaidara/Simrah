// Administration → Simrah AI & agents (v1.21, made into one tabbed hub in v2.65). Overview: is the AI working, and a
// setup checklist that goes straight to each step. Personality: how she sounds and her house rules. Engine: the
// models, picked from what the key can use and tried before they are saved. Agent: Simrah Work with ready-made
// settings. Features: features you add yourself and which parts of the app are on. Voice: who reads aloud.
import { api } from "../api.js";
import { refreshUser, state } from "../main.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { voiceSection } from "./adminSimrahVoice.js";

const TONE = { warm: "Warm and encouraging (her usual self)", friendly: "Friendly and relaxed", formal: "Polite and professional", playful: "Upbeat and playful", calm: "Calm and reassuring" };
const LENGTH = { short: "Short and to the point", balanced: "Balanced (usual)", detailed: "Full and detailed" };
const GROUP = { school: "Secondary school", campus: "University and college", work: "Working professionals" };
const EFFORT = { "": "Server setting", minimal: "Minimal (fastest, cheapest)", low: "Low", medium: "Medium", high: "High (slowest, dearest)" };
const EXAMPLE = "Help the learner prepare for a job interview at a Nigerian bank. Ask what role it is, then give the 10 questions they are most likely to be asked, a strong sample answer for each in their own situation, and what to wear and bring.";

export async function adminSimrah({ main, setTitle, query }) {
  setTitle(`${state.config.assistantName} AI & agents`, "/admin");
  main.className = "main wide";
  let d = await api.get("/api/admin/simrah");
  const who = state.config.assistantName;

  const section = (id, ic, title, sub, ...body) => h("section", { class: "card ctl-card", id }, h("div", { class: "ctl-head" }, h("span", { class: "tt-ico" }, icon(ic)), h("div", null, h("h3", null, title), sub ? h("p", { class: "small muted" }, sub) : null)), ...body);
  const switchRow = (on, title, sub, onChange) => {
    const input = h("input", { type: "checkbox", checked: on });
    input.addEventListener("change", () => onChange(input.checked, input));
    return h("label", { class: "switch-row" }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), h("span", { class: "switch" }, input, h("i")));
  };
  const select = (value, options) => h("select", { class: "input" }, Object.entries(options).map(([v, l]) => h("option", { value: v, selected: v === value }, l)));
  const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
  const saving = async (btn, fn, msg) => {
    btn.disabled = true;
    try { d = await fn(); toast(msg); draw(); } catch (e) { toast(e.message, "error"); }
    btn.disabled = false;
  };

  function character() {
    const c = d.character;
    const tone = select(c.tone, TONE), length = select(c.length, LENGTH);
    const emojis = h("input", { type: "checkbox", checked: c.emojis }), mirror = h("input", { type: "checkbox", checked: c.mirrorLanguage });
    const greeting = h("input", { class: "input", maxlength: 300, value: c.greeting, placeholder: `Hi {name}! I'm ${who}. What shall we learn today?` });
    const rules = h("textarea", { class: "input", rows: 6, maxlength: 2000, placeholder: "One rule a line, e.g.\nAlways end with one short practice question.\nRecommend our Saturday revision class at the Kano centre when it helps.\nNever recommend other learning apps." }, c.rules);
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save her character");
    save.addEventListener("click", () => saving(save, () => api.put("/api/admin/simrah/character", { tone: tone.value, length: length.value, emojis: emojis.checked, mirrorLanguage: mirror.checked, greeting: greeting.value, rules: rules.value }), `${who}'s character saved. Her next answers follow it.`));
    return section("personality", "sparkle", `How ${who} sounds`, "These apply to every answer she gives: lessons, Quick Solve, chat, marking, helpers, Simrah Law and the rest.",
      h("div", { class: "grid2" }, field("Tone", tone), field("Answer length", length)),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Friendly emojis"), h("small", null, "A few, where they fit.")), h("span", { class: "switch" }, emojis, h("i"))),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Answer in the learner's language"), h("small", null, "When a learner writes in Hausa, Yoruba, Igbo or Pidgin, she answers the same way.")), h("span", { class: "switch" }, mirror, h("i"))),
      field("Her greeting in chat", greeting, "{name} becomes the learner's first name. Leave empty for her usual greeting."),
      field("House rules", rules, "Anything she must always or never do. She follows them unless they would be unsafe."),
      save);
  }

  const editFeature = (x = null) => sheet(x ? `Change “${x.name}”` : "Add a feature", (close) => {
    const name = h("input", { class: "input", maxlength: 60, value: x?.name || "", placeholder: "e.g. Job interview coach" });
    const blurb = h("input", { class: "input", maxlength: 240, value: x?.blurb || "", placeholder: "One line learners see under the name" });
    const area = select(x?.area || "more", Object.fromEntries(d.areas.map((a) => [a.id, a.name])));
    const ic = select(x?.icon || "sparkle", Object.fromEntries(d.icons.map((i) => [i, i])));
    const groups = d.groups.map((g) => { const c = h("input", { type: "checkbox", checked: !x || x.for.includes(g) }); return [g, c, h("label", { class: "row", style: { gap: "6px" } }, c, GROUP[g])]; });
    const fieldLabel = h("input", { class: "input", maxlength: 120, value: x?.field || "", placeholder: "e.g. Which job and which company?" });
    const ph = h("input", { class: "input", maxlength: 200, value: x?.placeholder || "", placeholder: "An example answer shown greyed in the box (optional)" });
    const extra = h("input", { class: "input", maxlength: 80, value: x?.extra || "", placeholder: "e.g. Interview date (optional second box)" });
    const brief = h("textarea", { class: "input", rows: 7, maxlength: 3000, placeholder: EXAMPLE }, x?.instructions || "");
    const on = h("input", { type: "checkbox", checked: x ? x.on !== false : true });
    const go = h("button", { class: "btn block", type: "button" }, icon("check"), x ? "Save changes" : "Add it");
    go.addEventListener("click", async () => {
      go.disabled = true;
      const body = { name: name.value, blurb: blurb.value, area: area.value, icon: ic.value, for: groups.filter(([, c]) => c.checked).map(([g]) => g), field: fieldLabel.value, placeholder: ph.value, extra: extra.value, instructions: brief.value, on: on.checked };
      try {
        d = x ? await api.put(`/api/admin/simrah/features/${x.id}`, body) : await api.post("/api/admin/simrah/features", body);
        toast(x ? "Saved" : `Added. Learners find it in ${who} Helpers.`);
        close(true); draw();
      } catch (e) { toast(e.message, "error"); go.disabled = false; }
    });
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, `Describe what ${who} should do, as you would brief a clever assistant. She already knows each learner's profile and answers with a ready-to-use answer, steps, tips and warnings. It counts towards the same daily allowance as the other helpers.`),
      field("Name", name), field("Short description", blurb),
      h("div", { class: "grid2" }, field("Section", area), field("Icon", ic)),
      h("div", { class: "field" }, h("span", null, "Who can use it"), h("div", { class: "row wrap", style: { gap: "12px" } }, groups.map(([, , l]) => l))),
      field("What the learner is asked", fieldLabel), field("Example in the box", ph), field("Second box (optional)", extra),
      field(`What ${who} should do`, brief, "Be specific: what to ask for, what to give back, what to avoid."),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Switched on"), h("small", null, "Off hides it from learners; you can still try it.")), h("span", { class: "switch" }, on, h("i"))),
      go);
  });

  function features() {
    const list = d.custom;
    const add = h("button", { class: "btn", type: "button", onclick: () => editFeature() }, icon("plus"), "Add a feature");
    return section("add", "wand", `Add to ${who}`, `Make a new ${who} feature without any code: a coach, a planner, a checker, a writer, anything you can describe. It appears in ${who} Helpers for the learners you choose.`,
      list.length ? h("ul", { class: "adm-users" }, list.map((x) => h("li", { class: "row between", style: { gap: "8px", padding: "10px 0", alignItems: "center" } },
        h("span", { class: "tt-ico" }, icon(x.icon || "sparkle")),
        h("span", { class: "grow" }, h("b", null, x.name, x.on === false ? h("span", { class: "pill" }, "Off") : null), h("small", { class: "muted", style: { display: "block" } }, `${x.blurb || x.field} · ${x.for.map((g) => GROUP[g]).join(", ")}`)),
        h("a", { class: "btn ghost small", href: `/helpers?h=${x.id}`, "data-link": "" }, "Try"),
        h("button", { class: "icon-btn soft", type: "button", "aria-label": `Change ${x.name}`, onclick: () => editFeature(x) }, icon("pencil")),
        h("button", { class: "icon-btn soft", type: "button", "aria-label": `Remove ${x.name}`, onclick: async () => {
          if (!(await confirmDialog(`Remove “${x.name}”?`, "Learners stop seeing it straight away.", "Remove", true))) return;
          try { d = await api.del(`/api/admin/simrah/features/${x.id}`); toast("Removed"); draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("trash"))))) : h("p", { class: "muted small" }, "Nothing added yet. For example: an interview coach, a sermon or khutbah note-taker, a farm planner, a hospital shift planner, a church or mosque programme writer."),
      add);
  }

  /* ---------- Features: the parts of the app that use her, and features you add yourself ---------- */
  // Work, Unrestricted chat and Pocket Simrah are set on the Agent tab, so they aren't repeated here.
  const AGENT_KEYS = new Set(["work", "unrestrictedChat", "pocketAi"]);
  function switches() {
    const rows = Object.entries(d.featureInfo).filter(([k]) => !AGENT_KEYS.has(k)).map(([k, f]) => {
      const row = switchRow(d.features[k], f.label, f.note, async (on, input) => {
        try { await api.put("/api/admin/control", { features: { [k]: on } }); d.features[k] = on; toast(`${f.label}: ${on ? "on" : "off"}`); refreshUser().catch(() => {}); count(); } catch (e) { toast(e.message, "error"); input.checked = !on; }
      });
      row.dataset.k = `${f.label} ${f.note || ""}`.toLowerCase();
      row.dataset.on = d.features[k] ? "1" : "0";
      row.querySelector("input").addEventListener("change", (e) => { row.dataset.on = e.target.checked ? "1" : "0"; });
      return row;
    });
    const list = h("div", { class: "rows-tight" }, rows);
    const q = h("input", { class: "input", type: "search", placeholder: "Find a part, e.g. Quick Solve or WhatsApp", "aria-label": "Find a part" });
    const show = select("all", { all: "All parts", on: "Switched on", off: "Switched off" });
    const note = h("small", { class: "muted" });
    const count = () => { const on = rows.filter((r) => r.dataset.on === "1").length; note.textContent = `${on} of ${rows.length} switched on`; };
    const filter = () => { const t = q.value.trim().toLowerCase(); for (const r of rows) r.hidden = (!!t && !r.dataset.k.includes(t)) || (show.value === "on" && r.dataset.on !== "1") || (show.value === "off" && r.dataset.on === "1"); };
    q.addEventListener("input", filter); show.addEventListener("change", filter); count();
    return section("switches", "sliders", `Parts of the app that use ${who}`, "Switch any part on or off for everyone. Administrators keep everything, so you can try things out.",
      h("div", { class: "row wrap sa-filter" }, q, show), note, list);
  }

  /* ---------- Engine: models picked from what the key can use, and tried before they are saved ---------- */
  function engine() {
    const e = d.engine, def = d.defaults;
    const models = h("datalist", { id: "sa-models" });
    const box = (k, label, hint) => { const i = h("input", { class: "input", maxlength: 120, value: e[k] || "", placeholder: def[k] || (k === "model" ? "not set" : "same as the main model"), list: "sa-models", autocomplete: "off", spellcheck: false }); return [i, field(label, i, hint)]; };
    const [model, mF] = box("model", "Main model", "Writes lessons and answers. Tap the box to pick from the models your key can use.");
    const [fast, fF] = box("fastModel", "Quick model", "Short jobs: helpers, names, quick replies. Empty uses the main model.");
    const [solve, sF] = box("solveModel", "Quick Solve model", "Hard questions from a photo. Empty uses the main model.");
    const [research, rF] = box("researchModel", "Research model", "Simrah Research. Use your strongest model. Empty uses the Quick Solve model, then the main model.");
    const effort = select(e.reasoningEffort || "", EFFORT);
    const conc = h("input", { class: "input", type: "number", min: 0, max: 6, value: e.concurrency || "", placeholder: String(def.concurrency) });
    const web = select(e.webSearch === null ? "" : e.webSearch ? "on" : "off", { "": `Server setting (${def.webSearch ? "on" : "off"})`, on: "On", off: "Off" });
    const out = h("div", { class: "sa-check-out" });
    const values = () => ({ model: model.value.trim(), fastModel: fast.value.trim(), solveModel: solve.value.trim(), researchModel: research.value.trim() });
    const ROLE = { main: "Main", fast: "Quick", solve: "Quick Solve", research: "Research" };
    const showCheck = (r) => {
      if (r.available?.length) models.replaceChildren(...r.available.map((m) => h("option", { value: m })));
      out.replaceChildren(
        !r.enabled ? h("p", { class: "notice info small" }, "The AI isn't switched on yet. Add the provider and key in Keys & services first.") : null,
        ...r.tests.map((t) => h("p", { class: "small sa-test " + (t.ok ? "ok" : "bad") }, h("b", null, t.ok ? "✓ " : "✗ "), h("b", null, t.model), ` (${t.roles.map((x) => ROLE[x] || x).join(", ")}): `, t.ok ? `answered in ${(t.ms / 1000).toFixed(1)}s` : t.error)),
        r.available ? h("p", { class: "tiny muted" }, `${r.available.length} models on this key: tap a box to pick one.`) : r.listError ? h("p", { class: "tiny muted" }, `Couldn't list the key's models: ${r.listError}`) : null);
    };
    const check = async (btn) => {
      btn.disabled = true;
      out.replaceChildren(h("p", { class: "small muted" }, "Trying each model with the provider… up to a minute."));
      try { const r = await api.post("/api/admin/simrah/engine/check", values()); showCheck(r); return r; }
      catch (err) { out.replaceChildren(h("p", { class: "small notice" }, err.message)); return null; }
      finally { btn.disabled = false; }
    };
    const tryBtn = h("button", { class: "btn soft", type: "button" }, icon("refresh"), "Try these models");
    tryBtn.addEventListener("click", () => check(tryBtn));
    const body = () => ({ ...values(), reasoningEffort: effort.value, concurrency: Number(conc.value) || 0, webSearch: web.value === "" ? null : web.value === "on" });
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Check and save");
    save.addEventListener("click", async () => {
      // Every model is tried first, so a typo can't stop lessons for everyone. If one fails, the administrator decides.
      const r = d.ai ? await check(save) : { ok: true };
      if (!r) return;
      if (!r.ok && !(await confirmDialog("Save anyway?", "At least one model didn't answer (see the results). Saving it may stop lessons and answers that use it until it is fixed.", "Save anyway", true))) return;
      saving(save, () => api.put("/api/admin/simrah/engine", body()), "Engine settings saved and in use now.");
    });
    const changed = Object.entries(e).some(([, v]) => v !== "" && v !== 0 && v !== null);
    const reset = changed ? h("button", { class: "btn ghost", type: "button" }, icon("refresh"), "Back to the server's settings") : null;
    reset?.addEventListener("click", async () => {
      if (!(await confirmDialog("Use the server's settings?", "Every engine box is emptied, so the models and options set in the server's settings are used again.", "Reset"))) return;
      saving(reset, () => api.put("/api/admin/simrah/engine", { model: "", fastModel: "", solveModel: "", researchModel: "", reasoningEffort: "", concurrency: 0, webSearch: null }), "Back to the server's settings.");
    });
    return section("engine", "bolt", "The AI engine", `Provider: ${def.provider || "none (built-in engine only)"}. An empty box keeps the server's setting (shown greyed). The API key is in Keys & services.`,
      !d.ai ? h("p", { class: "notice info small" }, "The AI isn't switched on. ", h("a", { href: "/admin/services", "data-link": "" }, "Add the provider and key in Keys & services"), " first.") : null,
      models, mF,
      h("details", { class: "sa-adv" }, h("summary", null, h("b", null, "More models and options"), h("small", { class: "muted" }, " · quick, Quick Solve and research models, thinking, web search")),
        fF, sF, rF, h("div", { class: "grid2" }, field("How hard she thinks", effort, "Meta Muse Spark and BytePlus only."), field("Lessons written at once", conc, "1 to 6.")),
        field("Searching the web", web, "For past questions, Simrah Law and recent facts.")),
      h("div", { class: "row wrap", style: { gap: "8px" } }, save, tryBtn, reset), out);
  }

  /* ---------- Agent: Simrah Work, with ready-made settings ---------- */
  function agent() {
    const a = d.agent, p = a.policy;
    const put = async (body, msg) => {
      const r = await api.put("/api/admin/work", body);
      d.agent = { ...a, ...r, preset: presetOf(r.policy) };
      toast(msg); draw();
    };
    const presetOf = (pol) => Object.entries(a.presets).find(([, x]) => Object.entries(x.policy).every(([k, v]) => pol[k] === v))?.[0] || "custom";
    const everyone = (k, title, sub, warn) => switchRow(a.everyone[k], title, sub, async (on, input) => {
      if (on && warn && !(await confirmDialog(`Switch ${title.toLowerCase()} on?`, warn, "Switch on", false))) { input.checked = false; return; }
      try { await put({ everyone: { [k]: on } }, `${title}: ${on ? "on for everyone" : "off for everyone (people you gave it to keep it)"}.`); } catch (e) { toast(e.message, "error"); input.checked = !on; }
    });
    const presets = h("div", { class: "sa-presets", role: "radiogroup", "aria-label": "Work settings" }, Object.entries(a.presets).map(([id, x]) => {
      const on = a.preset === id;
      const b = h("button", { class: "sa-preset" + (on ? " on" : ""), type: "button", role: "radio", "aria-checked": String(on) },
        h("b", null, x.label, id === "balanced" ? h("span", { class: "pill" }, "Recommended") : null), h("small", null, x.note),
        h("small", { class: "muted" }, `${x.policy.maxTasks} jobs a message · ${x.policy.maxParallel} at once · ${x.policy.dailyAiCalls} AI requests a day each`));
      b.addEventListener("click", async () => { if (on) return; b.disabled = true; try { await put({ policy: x.policy }, `${x.label} settings in use.`); } catch (e) { toast(e.message, "error"); b.disabled = false; } });
      return b;
    }));
    const num = (v, min, max) => h("input", { class: "input", type: "number", min, max, value: v });
    const chk = (v) => h("input", { type: "checkbox", checked: !!v });
    const maxTasks = num(p.maxTasks, 1, 20), maxParallel = num(p.maxParallel, 1, 8), rounds = num(p.agentRounds, 0, 6), daily = num(p.dailyAiCalls, 0, 5000);
    const batch = chk(p.batchAi), free = chk(p.freeFirst), plug = chk(p.plugins), gh = chk(p.githubInstall);
    const tog = (input, t, s) => h("label", { class: "switch-row" }, h("span", null, h("b", null, t), h("small", null, s)), h("span", { class: "switch" }, input, h("i")));
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save my own settings");
    save.addEventListener("click", async () => {
      save.disabled = true;
      try { await put({ policy: { maxTasks: +maxTasks.value, maxParallel: +maxParallel.value, agentRounds: +rounds.value, dailyAiCalls: +daily.value, batchAi: batch.checked, freeFirst: free.checked, plugins: plug.checked, githubInstall: gh.checked } }, "Work settings saved."); }
      catch (e) { toast(e.message, "error"); save.disabled = false; }
    });
    return h("div", { class: "stack" },
      section("agent", "layers", `${who} Work, the agent`, `In Work mode ${who} takes several jobs at once and does them side by side: her built-in tools and your plugins first, the AI only for what is left. Administrators always have it.`,
        !d.ai ? h("p", { class: "notice info small" }, "The AI isn't switched on yet. Work still runs its built-in tools and plugins without it.") : null,
        everyone("work", "Work for everyone", "Off: only administrators and people you give it to.", "Every signed-in person will see the Work switch in Simrah Chat. Each AI request still counts against your monthly AI budget."),
        everyone("unrestrictedChat", "Unrestricted chat for everyone", "Not recommended: no daily cap, plan limits or short-answer rule. Give it to chosen people instead.", "Everyone loses the daily message cap, plan limits, blocked topics and the short-answer rule in chat, and gets the main model with much more context. That can cost a lot. Your monthly AI budget cap still applies."),
        everyone("pocketAi", "Pocket Simrah for everyone", "A small model learners download to their phone: short answers offline, no AI cost.")),
      section("agent-size", "target", "How much the agent may do", `Pick one. It applies straight away. ${a.preset === "custom" ? "You are using your own numbers (below)." : ""}`,
        presets,
        h("details", { class: "sa-adv", open: a.preset === "custom" }, h("summary", null, h("b", null, "Set the numbers yourself")),
          h("div", { class: "grid2" }, field("Most jobs in one message", maxTasks), field("Jobs running at once", maxParallel), field("AI requests per person a day", daily, "0 = no cap"), field("Tool rounds for one job", rounds, "0 to 6")),
          tog(batch, "Put several AI jobs in one request", "The instructions are paid for once. Cheaper."), tog(free, "Free sources first", "The encyclopedia, the dollar rate, news and saved answers before the AI."),
          tog(plug, "Use plugins", "Off: only the built-in tools."), tog(gh, "Allow installing plugins from GitHub", "Off: no new plugin can be installed."), save)),
      h("a", { class: "card tt-link", href: "/admin/work", "data-link": "" }, h("span", { class: "tt-ico" }, icon("group")), h("span", { class: "grow" }, h("b", null, "People, plugins and Pocket Simrah models"), h("small", { class: "muted", style: { display: "block" } }, "Give Work to chosen people, install and review plugins, download the offline models, and see 30 days of use.")), icon("next")));
  }

  /* ---------- Overview: is she working, and what is left to set up ---------- */
  function overview() {
    const s = d.status, v = d.voice;
    const ok = s.enabled && !s.paused && !s.missing.length;
    const health = !s.enabled ? ["bad", "The AI is off", "Lessons, answers and helpers use the built-in engine only."]
      : s.paused ? ["bad", "The AI is paused", s.paused]
        : s.missing.length ? ["warn", "A model isn't answering", `The provider doesn't know ${s.missing.join(", ")}. Fix it on the Engine tab.`]
          : s.today.failures > Math.max(3, s.today.calls * 0.2) ? ["warn", "Working, with failures", `${s.today.failures} of ${s.today.calls} AI requests failed today.`]
            : ["ok", "Working", `${s.today.calls.toLocaleString()} AI request${s.today.calls === 1 ? "" : "s"} today${s.today.failures ? `, ${s.today.failures} failed` : ""}.`];
    const m = s.models;
    const card = h("div", { class: `sa-health ${health[0]}` }, h("span", { class: "sa-dot" }), h("div", { class: "grow" }, h("b", null, health[1]), h("small", null, health[2]),
      s.enabled ? h("small", { class: "muted" }, `${s.provider} · main ${m.model || "not set"}${m.fastModel && m.fastModel !== m.model ? ` · quick ${m.fastModel}` : ""}${m.researchModel ? ` · research ${m.researchModel}` : ""}`) : null,
      s.lastError && !ok ? h("small", { class: "muted" }, `Last problem: ${s.lastError.error}`) : null));
    const out = h("div", { class: "sa-check-out" });
    const test = h("button", { class: "btn soft", type: "button" }, icon("refresh"), "Test the AI now");
    test.addEventListener("click", async () => {
      test.disabled = true;
      out.replaceChildren(h("p", { class: "small muted" }, "Asking the provider… up to a minute."));
      try {
        const r = await api.post("/api/admin/ai/test", {});
        out.replaceChildren(...r.tests.map((t) => h("p", { class: "small sa-test " + (t.ok ? "ok" : "bad") }, h("b", null, t.ok ? "✓ " : "✗ "), h("b", null, t.model), ": ", t.ok ? `answered in ${(t.ms / 1000).toFixed(1)}s` : t.error)),
          ...r.advice.map((a) => h("p", { class: "small notice" }, a)));
        d = await api.get("/api/admin/simrah");
      } catch (e) { out.replaceChildren(h("p", { class: "small notice" }, e.message)); }
      test.disabled = false;
    });
    // The setup checklist: each step says whether it is done, and goes straight to where it is done.
    const c = d.character, custom = d.custom.filter((x) => x.on !== false).length;
    const steps = [
      [s.enabled, "Connect an AI provider", s.enabled ? `${s.provider}, key saved.` : "Add the provider and API key.", "/admin/services"],
      [s.enabled && !s.missing.length && !s.paused, "Choose the models", m.model ? `Main model ${m.model}.` : "Pick the main model and try it.", "engine"],
      [!!(c.rules || c.greeting || c.tone !== "warm" || c.length !== "balanced"), `Give ${who} your house style`, c.rules ? `${c.rules.split("\n").filter(Boolean).length} house rule(s).` : "Tone, answer length and house rules. Optional.", "personality", true],
      [v.active.provider !== "device" && !v.problem, `Give ${who} a voice`, v.active.provider === "device" ? "Phones read aloud for now. Optional." : v.problem || `${v.active.provider}, ${v.active.voice}.`, "voice", true],
      [d.agent.everyone.work, "Decide who gets the Work agent", d.agent.everyone.work ? `On for everyone, ${d.agent.presets[d.agent.preset]?.label || "custom"} settings.` : "Off for everyone. Optional.", "agent", true],
      [custom > 0, "Add a feature of your own", custom ? `${custom} feature${custom === 1 ? "" : "s"} on.` : "An interview coach, a planner, anything you describe. Optional.", "features", true],
    ];
    const done = steps.filter(([x]) => x).length;
    const checklist = h("ol", { class: "sa-steps" }, steps.map(([isDone, t, sub, to, optional]) => h("li", { class: isDone ? "done" : optional ? "opt" : "todo" },
      h("span", { class: "sa-tick", "aria-hidden": "true" }, isDone ? "✓" : ""), h("span", { class: "grow" }, h("b", null, t), h("small", null, sub)),
      to.startsWith("/") ? h("a", { class: "btn ghost small", href: to, "data-link": "" }, isDone ? "Change" : "Set up") : h("button", { class: "btn ghost small", type: "button", onclick: () => open(to) }, isDone ? "Change" : "Set up"))));
    const links = h("div", { class: "admin-links" },
      [["/admin/ai-live", "activity", "Live AI usage", "Who is using the AI right now, for what, and what it costs."],
        ["/admin/builds", "refresh", "What the AI is building", "See, pause, resume and cancel background builds."],
        ["/admin/companion", "chat", `${who}'s knowledge`, "Contact details she gives out, your questions and answers."],
        ["/admin/chat", "chat", "Chat rules", "Daily limit, blocked topics, memory and the chat portrait."],
        ["/admin/allowances", "target", "Allowances", "How much each learner can ask for."],
        ["/admin/services", "key", "Keys & services", "AI provider and key, voice key, email and WhatsApp."]].map(([href, ic, t, sub]) =>
        h("a", { class: "card tt-link", href, "data-link": "" }, h("span", { class: "tt-ico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, t), h("small", { class: "muted", style: { display: "block" } }, sub)), icon("next"))));
    return h("div", { class: "stack" },
      section("status", "activity", "Right now", null, card, h("div", { class: "row wrap", style: { gap: "8px" } }, test), out),
      section("setup", "check", "Setup", `${done} of ${steps.length} done. The first two are all ${who} needs; the rest make her yours.`, checklist),
      section("more", "layers", "Related", null, links));
  }

  /* ---------- the tabs ---------- */
  const TABS = [["overview", "Overview", overview], ["personality", "Personality", character], ["engine", "Engine", engine], ["agent", "Agent", agent],
    ["features", "Features", () => h("div", { class: "stack" }, features(), switches())],
    ["voice", "Voice", () => voiceSection({ d, who, select, field, section, saving, redraw: (nd) => { d = nd; draw(); } })]];
  const OLD = { character: "personality", add: "features", switches: "features", more: "overview" }; // the old page's #anchors
  const want = (query?.get("tab") || OLD[location.hash.slice(1)] || location.hash.slice(1) || "overview");
  let tab = TABS.some(([id]) => id === want) ? want : "overview";
  function open(id) {
    tab = id;
    const url = new URL(location.href); url.searchParams.set("tab", id); url.hash = "";
    history.replaceState(history.state, "", url);
    draw();
    window.scrollTo({ top: 0 });
  }
  const draw = () => {
    const nav = h("nav", { class: "ctl-nav sa-tabs", role: "tablist", "aria-label": `${who} settings` }, TABS.map(([id, label]) =>
      h("a", { href: `?tab=${id}`, role: "tab", "aria-selected": String(id === tab), class: id === tab ? "on" : "", onclick: (e) => { e.preventDefault(); open(id); } }, label)));
    main.replaceChildren(h("h2", { class: "page-title" }, `${who} AI & agents`),
      h("p", { class: "small muted" }, `Everything about ${who} in one place. Changes apply straight away, no restart.`),
      nav, h("div", { role: "tabpanel" }, TABS.find(([id]) => id === tab)[2]()));
  };
  draw();
}
