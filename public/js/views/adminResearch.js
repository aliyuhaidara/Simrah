// v2.18 Administration → Research: provider (OpenRouter), model, access limits, usage and every research project.
import { envLinksCard } from "../envLinks.js";
import { api } from "../api.js";
import { h, icon, toast, sheet, confirmDialog, mdEl, skeleton } from "../ui.js";

const n = (v) => Number(v || 0).toLocaleString("en-NG");
const day = (at) => { const d = new Date(at); return isNaN(d) ? "" : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }); };

export async function adminResearch({ main, setTitle, only = "" }) {
  setTitle("Research", "/admin");
  main.className = "main ar-main";
  let d, svc;
  try { [d, svc] = await Promise.all([api.get("/api/admin/research"), api.get("/api/admin/services")]); }
  catch (e) { main.replaceChildren(h("div", { class: "rs-empty" }, icon("lock"), h("b", null, "Research admin unavailable"), h("span", null, e.message))); return; }
  const group = svc.groups.find((g) => g.id === "research-ai");
  const root = h("div", { class: "ar-wrap" });
  main.replaceChildren(root);

  const stat = (label, value, sub) => h("div", { class: "ar-stat" }, h("b", null, value), h("span", null, label), sub ? h("small", null, sub) : null);

  const providerCard = () => {
    const p = d.provider;
    const live = p.routed;
    const test = h("button", { class: "btn soft", type: "button" }, icon("bolt"), "Test research AI");
    const out = h("div", { class: "ar-test", "aria-live": "polite" });
    test.addEventListener("click", async () => {
      test.disabled = true; out.className = "ar-test"; out.textContent = "Asking the research model…";
      try {
        const r = await api.post("/api/admin/research/test", {});
        out.className = "ar-test " + (r.ok ? "ok" : "bad");
        out.replaceChildren(r.ok ? h("span", null, h("b", null, `Working · ${r.ms} ms`), ` · ${r.provider} · ${r.model}`, h("br"), `“${r.answer}”`) : h("span", null, r.message));
      } catch (e) { out.className = "ar-test bad"; out.textContent = e.message; } finally { test.disabled = false; }
    });
    return h("section", { class: "ar-card" },
      h("div", { class: "ar-head" }, h("span", { class: "ar-ic" }, icon("flask")), h("div", null, h("h2", null, "Research AI provider"),
        h("p", { class: "small muted" }, live ? `OpenRouter · ${p.model}${p.fastModel ? ` (fast: ${p.fastModel})` : ""}` : p.usingMain ? `Using the app's main AI${p.mainModel ? ` · ${p.mainModel}` : ""}. Set OpenRouter below to give research its own AI.` : "OpenRouter is chosen but the key or model is missing."))),
      h("span", { class: "ar-pill " + (live ? "good" : "warn") }, live ? "Own provider on" : "Using main AI"),
      h("div", { class: "ar-acts" }, test, h("button", { class: "btn ghost", type: "button", onclick: editProvider }, icon("edit"), "Provider settings")), out);
  };

  function editProvider() {
    if (!group) return toast("Settings are unavailable.");
    sheet("Research AI provider", (close) => {
      const inputs = {};
      const fields = group.fields.map((f) => {
        const el = f.type === "select"
          ? h("select", { class: "input" }, f.options.map(([v, l]) => h("option", { value: v, selected: (f.value || "") === v }, l)))
          : h("input", { class: "input", type: f.secret ? "password" : "text", autocomplete: "off", placeholder: f.secret && f.value ? `${f.value} (leave blank to keep)` : f.placeholder, value: f.secret ? "" : f.value || "" });
        inputs[f.key] = [el, f];
        return h("label", { class: "field" }, h("span", null, f.label), el, f.secret && f.value ? h("small", { class: "muted" }, "A key is saved.") : null);
      });
      const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "Your administrator password" });
      const save = h("button", { class: "btn big", type: "button" }, icon("check"), "Save");
      save.addEventListener("click", async () => {
        const values = {};
        for (const [k, [el, f]] of Object.entries(inputs)) { const v = el.value.trim(); if (f.secret && !v) continue; values[k] = v === "" ? null : v; }
        save.disabled = true;
        try { const r = await api.put("/api/admin/services", { password: pw.value, values }); svc.groups = r.groups; d = await api.get("/api/admin/research"); close(); draw(); toast("Research AI saved."); }
        catch (e) { toast(e.message); save.disabled = false; }
      });
      return h("div", { class: "stack" },
        h("p", { class: "small muted" }, "Get a key at openrouter.ai/keys and copy a model name from openrouter.ai/models (for example anthropic/claude-opus-4.5). The key is stored encrypted and never shown again."),
        ...fields, h("label", { class: "field" }, h("span", null, "Confirm with your password"), pw), save);
    });
  }

  const accessCard = () => {
    const s = d.settings;
    const sw = (key, label, note) => {
      const b = h("button", { class: "ar-sw" + (s[key] ? " on" : ""), type: "button", role: "switch", "aria-checked": String(!!s[key]), "aria-label": label });
      b.addEventListener("click", async () => {
        try { const r = await api.put("/api/admin/research/settings", { [key]: !s[key] }); d.settings = r.settings; draw(); } catch (e) { toast(e.message); }
      });
      return h("div", { class: "ar-row" }, h("div", null, h("b", null, label), h("small", null, note)), b);
    };
    const limit = h("input", { class: "input ar-limit", type: "number", min: "0", max: "5000", value: String(s.dailyCalls), "aria-label": "Daily AI calls per researcher" });
    const saveLimit = h("button", { class: "btn soft small", type: "button" }, "Save");
    saveLimit.addEventListener("click", async () => { try { const r = await api.put("/api/admin/research/settings", { dailyCalls: Number(limit.value) }); d.settings = r.settings; toast("Limit saved."); } catch (e) { toast(e.message); } });
    return h("section", { class: "ar-card" },
      h("h2", null, "Access and limits"),
      sw("on", "Academic research is on", "Researchers can open the environment and use the AI. Administrators always can."),
      sw("autopilot", "Autopilot (whole pipeline)", "Lets Simrah run the full research pipeline in one go."),
      sw("chatUnlimited", "Research chat is unlimited", "Chatting with Simrah in Research (and every tool she runs from the chat) doesn't count towards the daily allowances. The AI spending cap still applies."),
      sw("web", "Web search for literature tasks", "Deep search, claim checks, the Gap Finder and journal suggestions look at the web."),
      sw("subscriptions", "Plans after the free trial", "New researchers get a free trial (set below); after that a plan is needed for the research tools. Off: research stays free for everyone."),
      h("div", { class: "ar-row" }, h("div", null, h("b", null, "AI calls per researcher per day"), h("small", null, "0 means no limit. Counts every research AI call.")), h("div", { class: "ar-inline" }, limit, saveLimit)));
  };

  const statsCard = () => {
    const s = d.stats;
    return h("section", { class: "ar-card" }, h("h2", null, "Usage, last 30 days"),
      h("div", { class: "ar-stats" }, stat("Researchers", n(s.researchers), `${n(s.activeWeek)} active this week`), stat("Projects", n(s.projects), `${n(s.items)} items`),
        stat("AI calls", n(s.calls30), s.failed30 ? `${n(s.failed30)} failed` : "none failed"), stat("Tokens", `${Math.round((s.input30 + s.output30) / 1000).toLocaleString("en-NG")}k`, `${Math.round(s.input30 / 1000)}k in · ${Math.round(s.output30 / 1000)}k out`)),
      d.top.length ? h("div", { class: "ar-list" }, h("h3", null, "Heaviest users"), ...d.top.map((u) => h("div", { class: "ar-li" }, h("span", null, u.name || u.email), h("b", null, `${n(u.calls)} calls`)))) : null,
      d.recentErrors.length ? h("div", { class: "ar-list" }, h("h3", null, "Recent failures"), ...d.recentErrors.map((e) => h("div", { class: "ar-li bad" }, h("span", null, `${day(e.created_at)} · ${e.model || ""}`), h("small", null, e.error)))) : null);
  };

  const projectsCard = () => {
    const list = h("div", { class: "ar-projects" });
    const q = h("input", { class: "input", type: "search", placeholder: "Search by title, researcher or field", "aria-label": "Search research projects" });
    const load = async () => {
      list.replaceChildren(skeleton());
      try {
        const r = await api.get(`/api/admin/research/projects?q=${encodeURIComponent(q.value.trim())}`);
        list.replaceChildren(...(r.projects.length ? r.projects.map((p) => h("button", { class: "ar-proj", type: "button", onclick: () => view(p.id) },
          h("b", null, p.title), h("small", null, `${p.name || p.email || "Unknown"} · ${p.field || "No field"} · ${p.stage}`), h("small", null, `${p.items} items · Simrah did ${p.simrah} steps · ${day(p.updated_at)}`))) : [h("p", { class: "small muted" }, "No research projects yet.")]));
      } catch (e) { list.replaceChildren(h("p", { class: "small bad" }, e.message)); }
    };
    let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(load, 250); });
    const gate = h("input", { type: "checkbox", onchange: async () => { try { await api.put("/api/admin/research/simgrab-gateway", { on: gate.checked }); } catch (e) { gate.checked = !gate.checked; box.replaceChildren(h("p", { class: "small bad" }, e.message)); } } });
    load();
    return h("section", { class: "ar-card" }, h("h2", null, "All research projects"), q, list);
  };

  function view(id) {
    sheet("Research project", async (close) => {
      const box = h("div", { class: "stack" }, skeleton());
      api.get(`/api/admin/research/projects/${id}`).then((p) => {
        const del = h("button", { class: "btn ghost small bad", type: "button" }, icon("trash"), "Delete project");
        del.addEventListener("click", async () => { if (!(await confirmDialog("Delete this project?", "The project and everything in it are deleted. This cannot be undone.", "Delete project", "hold"))) return; try { await api.delete(`/api/admin/research/projects/${id}`); close(); draw(); toast("Project deleted."); } catch (e) { toast(e.message); } });
        box.replaceChildren(h("h3", null, p.title), h("p", { class: "small muted" }, `${p.name || ""} ${p.email ? `<${p.email}>` : ""} · ${p.field || ""} · ${p.level || ""} · ${p.mode} · ${p.stage}`),
          p.question ? h("blockquote", { class: "rs-question" }, p.question) : null,
          h("h4", null, `Items (${p.items.length})`), ...p.items.map((i) => h("details", { class: "ar-item" }, h("summary", null, `${i.title || i.kind} · ${i.kind}${i.author === "simrah" ? " · Simrah" : ""}`), mdEl(i.body || ""))),
          h("h4", null, "Contribution log"), ...p.log.slice(0, 20).map((l) => h("div", { class: "ar-li" }, h("span", null, `${l.actor === "simrah" ? "Simrah" : "Researcher"} · ${l.action}`), h("small", null, day(l.at)))), del);
      }).catch((e) => box.replaceChildren(h("p", null, e.message)));
      return box;
    });
  }

  /* v2.30 research plans: names, prices, daily requests and benefits. Give a plan to someone from Users. */
  const plansCard = () => {
    const box = h("div", { class: "stack" }, skeleton());
    api.get("/api/admin/research/plans").then((r) => {
      const ed = {};
      const rows = Object.values(r.plans).map((p) => {
        const f = ed[p.id] = { name: h("input", { class: "input", value: p.name, maxlength: 40 }), tagline: h("input", { class: "input", value: p.tagline, maxlength: 160 }),
          price: h("input", { class: "input", type: "number", min: "100", value: String(p.price) }), yearly: h("input", { class: "input", type: "number", min: "100", value: String(p.yearly) }),
          dailyCalls: h("input", { class: "input", type: "number", min: "1", max: "5000", value: String(p.dailyCalls) }), benefits: h("textarea", { class: "input", rows: 5 }, p.benefits.join("\n")),
          visible: h("input", { type: "checkbox", checked: p.visible }), highlight: h("input", { type: "checkbox", checked: p.highlight }) };
        const lab = (t, el) => h("label", { class: "field" }, h("span", null, t), el);
        return h("details", { class: "ar-plan" }, h("summary", null, h("span", { class: "rpl-badge", style: { "--rp": p.color } }, icon(p.icon)), h("b", null, p.name), h("small", null, ` ₦${n(p.price)} a month · ₦${n(p.yearly)} a year · ${n(p.dailyCalls)} requests a day`)),
          h("div", { class: "ar-plan-grid" }, lab("Name", f.name), lab("Tagline", f.tagline), lab("Monthly price (₦)", f.price), lab("Yearly price (₦)", f.yearly), lab("Research requests a day", f.dailyCalls)),
          lab("Benefits (one per line; shown on the plan and in the welcome email)", f.benefits),
          h("label", { class: "rs-check" }, f.visible, h("span", null, "Offer this plan")), h("label", { class: "rs-check" }, f.highlight, h("span", null, "Mark as most chosen")));
      });
      const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save plans");
      save.addEventListener("click", async () => { save.disabled = true; try { const plans = Object.fromEntries(Object.entries(ed).map(([id, f]) => [id, { name: f.name.value, tagline: f.tagline.value, price: Number(f.price.value), yearly: Number(f.yearly.value), dailyCalls: Number(f.dailyCalls.value), benefits: f.benefits.value, visible: f.visible.checked, highlight: f.highlight.checked }])); await api.put("/api/admin/research/plans", { plans }); toast("Research plans saved."); } catch (e) { toast(e.message); } finally { save.disabled = false; } });
      box.replaceChildren(h("p", { class: "small muted" }, `Every new researcher gets ${r.trialDays} day${r.trialDays === 1 ? "" : "s"} free. Plans are prepaid through Paystack. To give someone a plan, open them in Users.`), ...rows, h("div", { class: "row wrap", style: { gap: "8px" } }, save, h("a", { class: "btn ghost", href: "/admin/learners?type=researcher", "data-link": "" }, icon("users"), "Researchers and their plans")));
    }).catch((e) => box.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)));
    return h("section", { class: "ar-card" }, h("h2", null, "Research plans"), box);
  };

  /* v2.33 free trials: how long each category of user gets free. Applies to trials that start from now on. */
  const trialsCard = () => {
    const box = h("div", { class: "stack" }, skeleton());
    api.get("/api/admin/trials").then((r) => {
      const inputs = {};
      const rows = r.trials.map((t) => {
        inputs[t.id] = h("input", { class: "input ar-limit", type: "number", min: "0", max: String(t.max), value: String(t.days), "aria-label": `${t.label} free trial in days` });
        return h("div", { class: "ar-row" }, h("div", null, h("b", null, t.label), h("small", null, t.note)), h("div", { class: "ar-inline" }, inputs[t.id], h("small", null, "days")));
      });
      const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save free trials");
      save.addEventListener("click", async () => {
        save.disabled = true;
        try { await api.put("/api/admin/trials", { trials: Object.fromEntries(Object.entries(inputs).map(([id, el]) => [id, Number(el.value)])) }); toast("Free trials saved."); } catch (e) { toast(e.message); } finally { save.disabled = false; }
      });
      box.replaceChildren(h("p", { class: "small muted" }, "How long each kind of user gets free. A new length applies to trials that start from now on; to change one person's trial, open them in Users and use \"Set trial\". 0 means no free trial."), ...rows, save);
    }).catch((e) => box.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)));
    return h("section", { class: "ar-card" }, h("h2", null, "Free trials"), box);
  };

  // v2.67 Quality test: fixed research tasks scored automatically, so the model is judged on evidence, not impressions.
  const benchCard = () => {
    const box = h("div", { class: "rb-box" });
    const model = h("input", { class: "input", placeholder: "Model to test (empty: the current research model)", "aria-label": "Model to test", maxlength: 160 });
    const go = h("button", { class: "btn", type: "button" }, icon("bolt"), "Run quality test");
    let timer = null;
    const tone = (v) => (v == null ? "" : v >= 85 ? "ok" : v >= 70 ? "mid" : "bad");
    const pct = (v) => (v == null ? "–" : `${v}`);
    const showRun = (r) => sheet(`Quality test · ${r.model}`, () => h("div", { class: "rb-detail" },
      h("p", { class: "small muted" }, `${day(r.startedAt)} · ${r.done} of ${r.total} tasks · ${r.verdict}`),
      ...r.results.map((x) => h("details", { class: "rb-task" },
        h("summary", null, h("span", { class: `rb-dot ${tone(x.score == null ? null : Math.round(x.score * 100))}` }), h("b", null, x.title), h("small", null, `${x.area} · ${x.score == null ? "not scored" : Math.round(x.score * 100)} · ${(x.ms / 1000).toFixed(1)} s`)),
        h("ul", { class: "small" }, ...x.notes.map((t) => h("li", null, t))),
        x.answer ? h("pre", { class: "rb-answer", dir: "auto" }, x.answer) : null))));
    const draw = (b) => {
      const runs = b.runs;
      const last = runs[0];
      box.replaceChildren(
        last ? h("div", { class: "rb-latest" },
          h("div", { class: `rb-score ${tone(last.score)}` }, h("b", null, pct(last.score)), h("small", null, "of 100")),
          h("div", null, h("b", null, last.status === "running" ? `Running… ${last.done} of ${last.total}` : last.verdict), h("small", { class: "muted" }, `${last.model} · ${day(last.startedAt)}`),
            h("div", { class: "rb-areas" }, ...last.byArea.map((a) => h("span", { class: `rb-chip ${tone(a.score)}` }, `${a.area} ${a.score}`))),
            h("button", { class: "btn soft small", type: "button", onclick: () => showRun(last) }, "See every answer"))) : h("p", { class: "small muted" }, `No test yet. ${b.tasks.length} tasks: sample size and statistics with exact answers, methods and thesis structure, spotting flaws, real references checked on Crossref, refusing to invent a paper, and academic Arabic.`),
        runs.length > 1 ? h("div", { class: "ar-list" }, h("h3", null, "Earlier tests"), ...runs.slice(1).map((r) => h("button", { class: "ar-li rb-row", type: "button", onclick: () => showRun(r) },
          h("span", null, `${r.model} · ${day(r.startedAt)}`), h("b", { class: tone(r.score) }, r.status === "done" ? pct(r.score) : r.status)))) : null);
      go.disabled = b.running;
      clearTimeout(timer);
      if (b.running) timer = setTimeout(load, 5000);
    };
    const load = async () => { if (timer && !box.isConnected) return; // stop polling once the page is left
      try { draw(await api.get("/api/admin/research/bench")); } catch (e) { box.replaceChildren(h("p", { class: "small bad" }, e.message)); } };
    go.addEventListener("click", async () => {
      if (!(await confirmDialog("Run the quality test?", "Simrah asks the research model every test task, one by one. It takes a few minutes and uses AI credit like a short research session.", "Run test"))) return;
      go.disabled = true;
      try { await api.post("/api/admin/research/bench", { model: model.value.trim() }); toast("Quality test started"); load(); }
      catch (e) { toast(e.message); go.disabled = false; }
    });
    load();
    return h("section", { class: "ar-card" }, h("h2", null, "Quality test"),
      h("p", { class: "small muted" }, "Does the research model meet research standard? Fixed tasks with known answers, scored automatically. Run it again after changing the model to compare."),
      box, h("div", { class: "rb-run" }, model, go));
  };

  // v2.69 every research tool can be switched off (administrators still see and use them all)
  /* v2.77 who may use "Write my whole thesis / article": everyone, only people you grant, or no one */
  const writerCard = () => {
    const box = h("section", { class: "card stack" }, h("h3", null, "Write my whole thesis or article"), h("p", { class: "muted small" }, "The whole-paper writer plans the study, finds real papers and writes a full thesis or article. It uses many research AI requests, so you can limit it."));
    let w = null;
    const paint = () => {
      const seg = h("div", { class: "wr-seg", role: "group", "aria-label": "Who can use it" }, [["all", "Everyone with research access"], ["granted", "Only people I grant"], ["off", "Off"]].map(([v, l]) => h("button", { type: "button", class: w.mode === v ? "on" : "", "aria-pressed": String(w.mode === v), onclick: async () => { try { w = (await api.put("/api/admin/research/writer", { mode: v })).writer; paint(); } catch (e) { toast(e.message); } } }, l)));
      const num = h("input", { class: "input", type: "number", min: 0, max: 300, value: w.maxNewSources, "aria-label": "Most new papers a run may add" });
      const depth = h("select", { class: "input", "aria-label": "Deepest setting people may choose" }, [["concise", "Concise"], ["standard", "Standard"], ["thorough", "Thorough"], ["exhaustive", "Exhaustive"]].map(([v, l]) => h("option", { value: v, selected: v === w.maxDepth }, l)));
      const save = h("button", { class: "btn soft small", type: "button", onclick: async () => { try { w = (await api.put("/api/admin/research/writer", { maxNewSources: Number(num.value), maxDepth: depth.value })).writer; paint(); toast("Saved."); } catch (e) { toast(e.message); } } }, "Save limits");
      const tog = (k, t) => h("label", { class: "wr-chk" }, h("input", { type: "checkbox", checked: w[k] || null, onchange: async (e) => { try { w = (await api.put("/api/admin/research/writer", { [k]: e.target.checked })).writer; paint(); } catch (x) { toast(x.message); } } }), h("span", null, h("b", null, t)));
      const q = h("input", { class: "input", placeholder: "Find a person by name or email to grant access", "aria-label": "Find a person" }), found = h("div", { class: "stack" });
      let tm; q.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(async () => { try { const r = await api.get(`/api/admin/research/writer/find?q=${encodeURIComponent(q.value.trim())}`); found.replaceChildren(...r.users.map((u) => h("div", { class: "wr-person" }, h("span", null, h("b", null, u.name), h("small", { class: "muted" }, ` ${u.email}`)), h("button", { class: "btn soft small", type: "button", onclick: async () => { try { w = (await api.post("/api/admin/research/writer/grant", { userId: u.id, on: true })).writer; q.value = ""; found.replaceChildren(); paint(); } catch (e) { toast(e.message); } } }, "Grant")))); } catch { /* ignore */ } }, 300); });
      box.replaceChildren(box.children[0], box.children[1], seg,
        h("div", { class: "wr-adm-row" }, h("label", { class: "wr-f" }, h("small", null, "Most new papers one run may add"), num), h("label", { class: "wr-f" }, h("small", null, "Deepest setting people may choose"), depth), save),
        tog("allowWeb", "Allow the web-search source option"), tog("allowExperiment", "Allow running a machine-learning experiment"),
        h("h4", { class: "wr-adm-h" }, `People with access granted (${w.grants.length})`),
        ...(w.grants.length ? w.grants.map((g) => h("div", { class: "wr-person" }, h("span", null, h("b", null, g.name), h("small", { class: "muted" }, ` ${g.email}`)), h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { w = (await api.post("/api/admin/research/writer/grant", { userId: g.id, on: false })).writer; paint(); } catch (e) { toast(e.message); } } }, "Remove"))) : [h("p", { class: "muted small" }, "No one yet. Granted people can use it even when it is off for everyone else.")]),
        q, found);
    };
    api.get("/api/admin/research/writer").then((r) => { w = r.writer; paint(); }).catch((e) => box.append(h("p", { class: "small bad" }, e.message)));
    return box;
  };
  const toolsCard = () => {
    const box = h("div", { class: "ar-tools" }, skeleton()), q = h("input", { class: "input", type: "search", placeholder: "Find a tool", "aria-label": "Find a research tool" });
    let tools = [];
    const paint = () => {
      const t = q.value.trim().toLowerCase(), groups = new Map();
      for (const x of tools.filter((x) => !t || x.label.toLowerCase().includes(t))) { if (!groups.has(x.group)) groups.set(x.group, []); groups.get(x.group).push(x); }
      box.replaceChildren(...[...groups].flatMap(([g, list]) => [h("h3", null, g), ...list.map((x) => {
        const b = h("button", { class: "ar-sw" + (x.on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(x.on), "aria-label": x.label });
        b.addEventListener("click", async () => { try { tools = (await api.put("/api/admin/research/tools", { tools: { [x.id]: !x.on } })).tools; paint(); toast(`${x.label}: ${x.on ? "off" : "on"}.`); } catch (e) { toast(e.message); } });
        return h("div", { class: "ar-row" }, h("div", null, h("b", null, x.label)), b);
      })]));
    };
    q.addEventListener("input", paint);
    api.get("/api/admin/research/tools").then((r) => { tools = r.tools; paint(); }).catch((e) => box.replaceChildren(h("p", { class: "small bad" }, e.message)));
    const all = (on) => async () => { try { tools = (await api.put("/api/admin/research/tools", { tools: Object.fromEntries(tools.map((x) => [x.id, on])) })).tools; paint(); } catch (e) { toast(e.message); } };
    return h("section", { class: "ar-card" }, h("h2", null, "Research tools"),
      h("p", { class: "small muted" }, "Switch any tool off and researchers no longer see it; Simrah won't run it from the chat either. Administrators keep every tool."),
      h("div", { class: "row wrap", style: { gap: "8px" } }, q, h("button", { class: "btn ghost small", type: "button", onclick: all(true) }, "All on"), h("button", { class: "btn ghost small", type: "button", onclick: all(false) }, "All off")),
      h("details", { class: "ar-tools-d" }, h("summary", null, "Show every tool"), box));
  };

  const simgrabAuditCard = () => {
    const box = h("div", { class: "ar-list" }, h("p", { class: "small muted" }, "Loading SIMGRAB gateway activity…"));
    const load = async () => {
      box.replaceChildren(h("p", { class: "small muted" }, "Loading…"));
      try {
        const r = await api.get("/api/admin/research/simgrab-audit");
        gate.checked = !!r.gatewayOn;
        box.replaceChildren(...(r.events || []).map((e) => h("div", { class: "ar-li" },
          h("span", null, h("b", null, e.target_host), h("small", null, `${e.name || e.email || "Researcher"} · ${e.method} · HTTP ${e.status} · ${(Number(e.bytes || 0) / 1048576).toFixed(2)} MB · ${e.elapsed_ms} ms · ${e.outcome}`)),
          h("small", null, new Date(e.created_at).toLocaleString("en-NG")))));
        if (!(r.events || []).length) box.replaceChildren(h("p", { class: "small muted" }, "No gateway activity recorded yet."));
      } catch (e) { box.replaceChildren(h("p", { class: "small bad" }, e.message)); }
    };
    const refresh = h("button", { class: "btn ghost small", type: "button", onclick: load }, icon("refresh-cw"), "Refresh");
    load();
    return h("section", { class: "ar-card" }, h("div", { class: "ar-head" }, h("div", null, h("h2", null, "SIMGRAB gateway audit"), h("p", { class: "small muted" }, "Latest 100 researcher gateway requests. Credentials and full URL query strings are not recorded.")), refresh), h("label", { class: "small" }, gate, " Let researchers use the server gateway (administrators always can)"), box);
  };

  function draw() {
    root.replaceChildren(
      h("header", { class: "ar-top" }, h("h1", null, only === "plans" ? "Research plans" : "Research"), h("p", { class: "small muted" }, only === "plans" ? "Free trials and what each Research plan costs and gives." : "Provider, access and every project in the Academic research environment.")),
      ...(only === "plans" ? [trialsCard(), plansCard()] : [providerCard(), benchCard(), accessCard(), simgrabAuditCard(), writerCard(), toolsCard(), envLinksCard("research"), h("a", { class: "btn soft", href: "/admin/plans/research", "data-link": "" }, icon("crown"), "Research trial and plans (Plans & prices)"), statsCard(), projectsCard()]));
  }
  draw();
}
