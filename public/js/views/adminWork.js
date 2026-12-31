// Administration → Jobs and data in Simrah AI (v2.59, one chat since v3.6): who has several jobs at once, data analysis and
// Unrestricted chat, how jobs are done, plugins installed from GitHub, the built-in tools, and what it saved.
import { api } from "../api.js";
import { h, icon, toast, confirmDialog } from "../ui.js";

const stat = (n, label) => h("div", { class: "aw-stat" }, h("b", null, Number(n || 0).toLocaleString()), h("small", null, label));
const ROUTE_NAMES = { tool: "Built-in tool", plugin: "Plugin tool", free: "Free source", own: "Written by Simrah herself", starter: "Ready-made starter", ai: "The AI" };
const KIND_NAMES = { builtin: "Built-in tools — exact, on the server, no AI", "free-source": "Free sources — tried before the AI", document: "Documents Simrah writes herself from your facts", skill: "Skills and playbooks from plugins", "plugin-tool": "Tools from plugins", starter: "Ready-made project starters", "coding-agent": "The Coding Agent (SIMCODE)", pocket: "On the learner's phone (Pocket Simrah)", ai: "Simrah's AI — the last route" };

export async function adminWork({ main, setTitle }) {
  setTitle("Jobs and data in Simrah AI", "/admin");
  if (!document.getElementById("work-style")) document.head.append(h("link", { id: "work-style", rel: "stylesheet", href: "/css/work.css?v=3.8.0" }));
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=3.2.0" }));
  main.className = "main";
  let d; try { d = await api.get("/api/admin/work"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const draw = () => main.replaceChildren(view(d));
  const reload = async () => { d = await api.get("/api/admin/work"); draw(); };
  const failed = (e) => toast(e.message || "That didn't work.");

  function view(d) {
    const p = d.policy, u = d.usage;
    const switchRow = (input, t, s) => h("label", { class: "switch-row" }, h("span", null, h("b", null, t), h("small", null, s)), h("span", { class: "switch" }, input, h("i")));
    const chk = (v) => h("input", { type: "checkbox", checked: !!v });

    /* who can use it */
    const everyoneWork = chk(d.everyone.work), everyoneUnr = chk(d.everyone.unrestrictedChat);
    const save = async (body, msg = "Saved.") => { try { const r = await api.put("/api/admin/work", body); d.policy = r.policy; d.everyone = r.everyone; toast(msg); } catch (e) { failed(e); } };
    everyoneWork.addEventListener("change", () => save({ everyone: { work: everyoneWork.checked } }, everyoneWork.checked ? "Simrah now does several jobs at once for everyone." : "Off for everyone (people you gave it to keep it). A list is answered as one message."));
    everyoneUnr.addEventListener("change", async () => {
      if (everyoneUnr.checked && !(await confirmDialog("Switch Unrestricted chat on for everyone?", "Everyone loses the daily message cap, plan limits on files and web search, the blocked-topic list and the short-answer rule in chat, and gets much more context and the main model. That can cost a lot. Your monthly AI budget cap still applies. Consider giving it to chosen people only.", "Switch on for everyone", true))) { everyoneUnr.checked = false; return; }
      save({ everyone: { unrestrictedChat: everyoneUnr.checked } }, everyoneUnr.checked ? "Unrestricted chat is on for everyone." : "Unrestricted chat is off for everyone (people you gave it to keep it).");
    });

    // data analysis and audit checks, on the phone without AI
    const inChat = chk(d.everyone.analystInChat);
    inChat.addEventListener("change", () => save({ everyone: { analystInChat: inChat.checked } }, inChat.checked ? "Simrah now analyses sheets for everyone." : "Data analysis is off for everyone (people you gave it to keep it)."));

    /* people */
    const peopleBox = h("div"), results = h("div");
    const three = (person, key) => {
      const cur = person[key], set = async (v) => {
        try { await api.put(`/api/admin/users/${person.id}/access`, { features: { [key]: v } }); person[key] = v; toast(v === true ? "Given." : v === false ? "Taken away." : "Back to the setting for everyone."); renderPeople(); }
        catch (e) { failed(e); }
      };
      return h("span", { class: "aw-3", role: "group", "aria-label": ({ work: "Several jobs at once", unrestrictedChat: "Unrestricted chat", analystInChat: "Data analysis" })[key] },
        h("button", { type: "button", "aria-pressed": String(cur === null), onclick: () => set(null) }, "Default"),
        h("button", { type: "button", "aria-pressed": String(cur === true), onclick: () => set(true) }, "On"),
        h("button", { type: "button", class: "off", "aria-pressed": String(cur === false), onclick: () => set(false) }, "Off"));
    };
    const personRow = (x) => h("div", { class: "aw-person" }, h("span", null, h("b", null, x.name || x.email), h("small", { class: "muted" }, ` ${x.email}${x.role === "admin" ? " · administrator" : ""}`)),
      x.role === "admin" ? h("small", { class: "muted" }, "Administrators always have all three") : h("span", { class: "row wrap", style: { gap: "10px" } }, h("span", null, h("small", { class: "muted" }, "Several jobs "), three(x, "work")), h("span", null, h("small", { class: "muted" }, "Unrestricted "), three(x, "unrestrictedChat")), h("span", null, h("small", { class: "muted" }, "Data analysis "), three(x, "analystInChat"))));
    let shown = d.grants;
    const renderPeople = () => { peopleBox.replaceChildren(...(shown.length ? shown.map(personRow) : [h("small", { class: "muted" }, "Nobody has been given or refused any of these yet.")])); };
    const search = h("input", { class: "input", type: "search", placeholder: "Find a person by name or email to give them access", "aria-label": "Find a person" });
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(async () => { const q = search.value.trim(); if (q.length < 2) { shown = d.grants; renderPeople(); return; } try { shown = (await api.get(`/api/admin/work/people?q=${encodeURIComponent(q)}`)).people; renderPeople(); } catch (e) { failed(e); } }, 300); });
    renderPeople();

    /* settings */
    const num = (v, min, max) => h("input", { class: "input", type: "number", min, max, value: v });
    const maxTasks = num(p.maxTasks, 1, 20), maxParallel = num(p.maxParallel, 1, 8), daily = num(p.dailyAiCalls, 0, 5000);
    const batch = chk(p.batchAi), free = chk(p.freeFirst), plug = chk(p.plugins), gh = chk(p.githubInstall);
    const saveSettings = h("button", { class: "btn", type: "button", onclick: () => { save({ policy: { maxTasks: +maxTasks.value, maxParallel: +maxParallel.value, dailyAiCalls: +daily.value, batchAi: batch.checked, freeFirst: free.checked, plugins: plug.checked, githubInstall: gh.checked } }, "Settings saved."); } }, icon("check"), "Save settings");

    /* plugins */
    const source = h("input", { class: "input", type: "text", placeholder: "owner/repo   or   owner/repo@version   or a github.com link", "aria-label": "GitHub project", autocomplete: "off", spellcheck: false });
    const install = h("button", { class: "btn", type: "button" }, icon("download"), "Install from GitHub");
    install.addEventListener("click", async () => {
      const src = source.value.trim(); if (!src) return toast("Enter a GitHub project, like owner/repo.");
      install.disabled = true; install.replaceChildren(icon("clock"), "Downloading…");
      try { const r = await api.post("/api/admin/work/plugins/install", { source: src }); source.value = ""; toast(`${r.plugin.name} installed${r.plugin.updated ? " (updated)" : ""}. It is switched off until you review and enable it.`); await reload(); }
      catch (e) { failed(e); install.disabled = false; install.replaceChildren(icon("download"), "Install from GitHub"); }
    });
    const importEcc = h("button", { class: "btn soft", type: "button", onclick: () => { source.value = "affaan-m/ECC"; install.click(); } }, icon("code"), "Import ECC skills & agents");
    const pluginCard = (pl) => {
      const test = async (t) => {
        try { const r = await api.post(`/api/admin/work/plugins/${pl.id}/test`, { tool: t.id, task: "test" }); toast(r.ok ? `${t.label}: ${r.summary || "worked"} (${r.ms} ms)` : `${t.label} failed: ${r.error}`); } catch (e) { failed(e); }
      };
      const toggle = h("button", { class: "btn small" + (pl.enabled ? " ghost" : ""), type: "button" }, pl.enabled ? "Switch off" : "Review done: switch on");
      toggle.addEventListener("click", async () => {
        if (!pl.enabled) {
          const what = [pl.tools.length ? `${pl.tools.length} tool${pl.tools.length === 1 ? "" : "s"}: ${pl.tools.map((t) => t.label).join(", ")}` : "", pl.playbooks.length ? `${pl.playbooks.length} playbook${pl.playbooks.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
          const note = pl.tools.length ? `\n\nIts tools run in a locked-down process: they can read only their own folder, can't write files or start programs, and get none of your keys. ${pl.network ? "This plugin says it needs the internet, and this server cannot block that." : "The server cannot yet block a plugin's internet use."}` : "";
          if (!(await confirmDialog(`Switch on ${pl.name}?`, `${what}.${note}\n\nFrom ${pl.source?.repo || "files"}${pl.source?.ref ? ` @ ${pl.source.ref}` : ""}.`, "Switch on", false))) return;
        }
        try { await api.post(`/api/admin/work/plugins/${pl.id}/enable`, { enabled: !pl.enabled }); await reload(); } catch (e) { failed(e); }
      });
      const remove = h("button", { class: "btn small ghost", type: "button", onclick: async () => { if (!(await confirmDialog(`Remove ${pl.name}?`, "Its files are deleted from the server.", "Remove", true))) return; try { await api.delete(`/api/admin/work/plugins/${pl.id}`); await reload(); } catch (e) { failed(e); } } }, icon("trash"), "Remove");
      return h("div", { class: "aw-plug" },
        h("h4", null, pl.name, h("span", { class: "aw-tag" + (pl.enabled ? " on" : "") }, pl.enabled ? "On" : "Off"), pl.network ? h("span", { class: "aw-tag warn" }, "Wants internet") : null, h("small", { class: "muted" }, `v${pl.version || "?"}`)),
        pl.description ? h("small", null, pl.description) : null,
        h("small", { class: "muted" }, `${pl.source?.type === "github" ? `GitHub ${pl.source.repo}${pl.source.ref ? ` @ ${pl.source.ref}` : ""}` : "Files"} · ${pl.files} files · installed ${String(pl.installedAt || "").slice(0, 10)}`),
        ...(pl.warnings || []).map((w) => h("div", { class: "aw-warn" }, w)),
        pl.tools.length ? h("details", null, h("summary", null, `${pl.tools.length} tool${pl.tools.length === 1 ? "" : "s"}`), pl.tools.map((t) => h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } }, h("span", null, h("b", null, t.label), h("small", { class: "muted" }, ` when a task says: ${t.keywords.join(", ") || "(nothing)"}`)), pl.enabled && d.sandbox ? h("button", { class: "btn small ghost", type: "button", onclick: () => test(t) }, "Test") : null))) : null,
        pl.playbooks.length ? h("details", null, h("summary", null, `${pl.playbooks.length} playbook${pl.playbooks.length === 1 ? "" : "s"}`), pl.playbooks.map((b) => h("div", null, h("b", null, b.name), h("small", { class: "muted" }, ` when a task says: ${b.keywords.join(", ") || "(nothing)"}`)))) : null,
        h("div", { class: "row wrap", style: { gap: "8px" } }, toggle, remove));
    };
    /* v2.63 find plugins on GitHub (projects tagged simrah-plugin or claude-code-plugin) */
    const find = h("input", { class: "input", type: "search", placeholder: "Search GitHub for plugins (optional words)", "aria-label": "Search GitHub for plugins", autocomplete: "off" });
    const found = h("div", { class: "stack" });
    const findBtn = h("button", { class: "btn ghost", type: "button" }, icon("search"), "Find on GitHub");
    findBtn.addEventListener("click", async () => {
      findBtn.disabled = true; found.replaceChildren(h("small", { class: "muted" }, "Searching GitHub…"));
      try {
        const r = await api.get(`/api/admin/work/plugins/search?q=${encodeURIComponent(find.value.trim())}`);
        found.replaceChildren(...(r.results.length ? r.results.map((x) => h("div", { class: "aw-plug" },
          h("h4", null, x.repo, h("small", { class: "muted" }, ` ★ ${x.stars}${x.licence ? ` · ${x.licence}` : ""}${x.updated ? ` · ${x.updated}` : ""}`)),
          x.description ? h("small", null, x.description) : null,
          h("button", { class: "btn small", type: "button", onclick: () => { source.value = x.repo; lookAt(x.repo); } }, "Check this one"),
          h("button", { class: "btn small ghost", type: "button", onclick: () => { source.value = x.repo; source.scrollIntoView({ block: "center" }); toast("Address filled in. Press Install from GitHub after checking."); } }, "Use this one"))) : [h("small", { class: "muted" }, "Nothing found. Try other words, or paste a GitHub address above.")]));
      } catch (e) { found.replaceChildren(h("small", { class: "muted" }, e.message || "Couldn't search just now.")); }
      findBtn.disabled = false;
    });
    /* v4.0 judge a project before installing it: metadata only, nothing is downloaded whole or run */
    const VERDICTS = { avoid: ["Avoid", "warn"], "requires-code-review": "Requires code review", "review-duplicate": ["Review — similar to something already here", "warn"], "safe-to-review": ["Safe to review", "on"] };
    const checked = h("div", { class: "stack" });
    const lookAt = async (repoSrc) => {
      const src = String(repoSrc || "").trim(); if (!src) return toast("Enter or pick a GitHub project first.");
      source.value = src; checked.replaceChildren(h("small", { class: "muted" }, "Reading the project's public metadata…"));
      try {
        const r = await api.post("/api/admin/work/plugins/evaluate", { source: src }); const rep = r.report;
        const v = VERDICTS[rep.verdict] || [rep.verdict, ""];
        checked.replaceChildren(h("div", { class: "aw-plug" },
          h("h4", null, rep.repo, h("span", { class: "aw-tag" + (Array.isArray(v) ? ` ${v[1]}` : "") }, Array.isArray(v) ? v[0] : v), h("small", { class: "muted" }, ` ★ ${rep.stars}${rep.licence ? ` · ${rep.licence}` : ""}${rep.version ? ` · v${rep.version}` : ""}${rep.updated ? ` · last push ${rep.updated}` : ""}`)),
          h("small", null, `${rep.skills} skill file${rep.skills === 1 ? "" : "s"}${rep.manifestFound ? " and a Simrah manifest" : ", no Simrah manifest"} · ${rep.codeFiles} code file${rep.codeFiles === 1 ? "" : "s"} in the project · risk class: ${rep.risk}.${rep.networkDeclared ? " It says it needs the internet." : ""}`),
          (rep.duplicates || []).length ? [h("small", null, "Simrah already does something like:"), ...rep.duplicates.map((x) => h("div", { class: "aw-person" }, h("span", null, h("b", null, x.label), h("small", { class: "muted" }, ` ${KIND_NAMES[x.kind] || x.kind} · ${Math.round(x.score * 100)}% alike`))))] : [],
          ...(rep.warnings || []).map((w) => h("div", { class: "aw-warn" }, w)),
          h("small", { class: "muted" }, rep.note)));
      } catch (e) { checked.replaceChildren(h("div", { class: "aw-warn" }, e.message || "Couldn't check that project just now.")); }
    };
    const checkBtn = h("button", { class: "btn ghost", type: "button", onclick: () => lookAt(source.value) }, icon("search"), "Check before installing");

    /* v2.62 Pocket Simrah: the small model that runs on learners' phones */
    const pocketBox = h("div", { class: "stack" }), everyonePocket = chk(d.everyone.pocketAi);
    everyonePocket.addEventListener("change", () => save({ everyone: { pocketAi: everyonePocket.checked } }, everyonePocket.checked ? "Pocket Simrah is on for everyone." : "Pocket Simrah is off for everyone."));
    const mb = (n) => `${Math.round(Number(n || 0) / 1048576)} MB`;
    let pollT = null;
    const drawPocket = async () => {
      clearTimeout(pollT);
      let s; try { s = await api.get("/api/admin/pocket"); } catch (e) { return pocketBox.replaceChildren(h("small", { class: "muted" }, e.message)); }
      const run = s.install?.state === "running";
      /* v2.63.5 two sizes: "big" (smarter, 386 MB) and "small" (lighter and faster, 145 MB); learners choose on their phone */
      const one = (id, title) => {
        const m = s.models?.[id] || s, mine = run && (s.install.model || "big") === id;
        const go = h("button", { class: "btn", type: "button", disabled: run }, icon(mine ? "clock" : "download"), mine ? "Downloading…" : m.ready ? "Download again" : "Download to the server");
        go.addEventListener("click", async () => { try { await api.post("/api/admin/pocket", { model: id }); drawPocket(); } catch (e) { failed(e); } });
        const del = m.ready ? h("button", { class: "btn ghost", type: "button", disabled: run }, icon("trash"), "Remove") : null;
        del?.addEventListener("click", async () => { if (await confirmDialog(`Remove the ${title.toLowerCase()} model?`, "Learners who already downloaded it keep it; new downloads stop until you add it again.", "Remove", true)) { try { await api.del(`/api/admin/pocket?model=${id}`); drawPocket(); } catch (e) { failed(e); } } });
        return h("div", { class: "stack" },
          h("p", { class: m.ready ? "" : "muted", style: { margin: 0 } }, h("b", null, `${title} · ${m.mb || ""} MB. `), m.ready ? `${m.label} is on the server (${mb(m.bytes)}). Licence: ${m.licence}.` : "Not on the server yet."),
          mine ? h("div", null, h("progress", { max: s.install.total || 1, value: s.install.got || 0, style: { width: "100%" } }), h("small", { class: "muted" }, `${s.install.step || ""} ${mb(s.install.got)}${s.install.total ? ` of ${mb(s.install.total)}` : ""}`)) : null,
          h("div", { class: "row wrap", style: { gap: "8px" } }, go, del));
      };
      pocketBox.replaceChildren(
        h("small", { class: "muted" }, "Put either or both on the server. Each learner picks the size that suits their phone; the lighter one is suggested for phones with 4 GB of memory or less."),
        one("small", "Lighter and faster"), one("big", "Smarter"),
        s.install?.state === "error" ? h("div", { class: "aw-warn" }, s.install.error) : null);
      if (run) pollT = setTimeout(drawPocket, 2000);
    };
    drawPocket();

    return h("div", { class: "aw" },
      h("section", { class: "card stack" }, h("h3", null, "Pocket Simrah (offline, no AI)"),
        h("p", { class: "small muted", style: { margin: 0 } }, "A small language model that runs on the learner's own phone: it answers short questions with no connection and no AI request, and costs this server only the one-off download (about 390 MB per learner who chooses it). It is a small model, so it is best for short answers; the AI stays better for long or factual work."),
        pocketBox,
        switchRow(everyonePocket, "Pocket Simrah for everyone", "Learners then see it when they tap Simrah at the top of the chat and can download it. Off: only people you give it to (a person's Access page).")),
      h("section", { class: "card stack" }, h("h3", null, "Last 30 days"),
        h("div", { class: "aw-stats" }, stat(u.runs, "Messages with several jobs"), stat(u.tasks, "Jobs done"), stat((u.tool || 0) + (u.plugin || 0) + (u.free || 0), "Done with no AI"), stat(u.ai_calls, "AI requests"), stat(u.saved, "AI requests saved"), stat(u.unrestricted, "Unrestricted messages"), stat(u.people, "People")),
        // v4.0 how each route has actually performed, and what the numbers suggest
        d.routes?.total ? h("details", null, h("summary", null, "How each route performed"),
          h("div", { class: "stack" },
            d.routes.routes.map((r) => h("div", { class: "aw-person" }, h("span", null, h("b", null, ROUTE_NAMES[r.route] || r.route), h("small", { class: "muted" }, ` ${r.total} task${r.total === 1 ? "" : "s"} · ${r.done} done · ${r.failed} failed${r.avgMs ? ` · about ${Math.max(1, Math.round(r.avgMs / 1000))} s each` : ""}`)))),
            ...(d.routes.recommendations || []).map((rec) => h("div", { class: "aw-warn" }, `${ROUTE_NAMES[rec.route] || rec.route}: ${rec.issue}`)))) : null,
        u.top?.length ? h("details", null, h("summary", null, "Most active"), u.top.map((t) => h("div", { class: "aw-person" }, h("span", null, t.name || t.email), h("small", { class: "muted" }, `${t.tasks} tasks · ${t.ai_calls} AI requests`)))) : null),
      h("section", { class: "card stack" }, h("h3", null, "Who can use them"),
        h("p", { class: "small muted", style: { margin: 0 } }, "There is one chat. Simrah sees for herself when a message holds several jobs or a sheet to analyse. Switch a skill off for everyone, or set it for one person below (or on their own page, under Access). Administrators always have them all."),
        switchRow(everyoneWork, "Several jobs at once", "A list of jobs in one message is done side by side: tools and plugins first, the AI only for what is left. AI requests count towards each person's daily messages."),
        switchRow(inChat, "Data analysis", "Sheets are analysed, reconciled and audited on the person's own phone, with no AI."),
        h("div", { class: "aw-warn" }, d.ai ? "Unrestricted chat removes Simrah AI's everyday limits (daily cap, plan limits, blocked topics, short answers) and gives much more context. Simrah's own safety rules and your monthly AI budget cap still apply." : "The AI is not switched on yet (Administration → Keys & services). Simrah still uses her built-in tools and plugins without it."),
        switchRow(everyoneUnr, "Unrestricted chat for everyone", "Not recommended for everyone: it can use a lot of AI. Give it to chosen people instead."),
        h("h4", { style: { margin: "6px 0 0" } }, "People with their own setting"), search, results, peopleBox),
      h("section", { class: "card stack" }, h("h3", null, "How jobs are done"),
        h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Most jobs in one message"), maxTasks), h("label", { class: "field" }, h("span", null, "Jobs running at once"), maxParallel),
          h("label", { class: "field" }, h("span", null, "AI requests per person per day (0 = no cap)"), daily)),
        h("p", { class: "small muted", style: { margin: 0 } }, "The Coding Agent's model and tool rounds are managed under ", h("a", { href: "/admin/coding", "data-link": "" }, "Administration → Coding agent"), "."),
        switchRow(batch, "Put several AI tasks in one request", "Jobs the AI must do are sent together, so the instructions are paid for once. Cheaper than one request each."),
        switchRow(free, "Free sources first", "The encyclopedia, the dollar rate, news and saved answers are tried before the AI."),
        switchRow(plug, "Use plugins", "Off: only the built-in tools are used."),
        switchRow(gh, "Allow installing from GitHub", "Off: no new plugin can be installed (existing ones keep working)."), saveSettings),
      h("section", { class: "card stack" }, h("h3", null, "Plugins from GitHub"),
        h("p", { class: "small muted", style: { margin: 0 } }, "Add tools and playbooks from a public GitHub project; Simrah uses them in Chat, Work and SIMCODE when switched on. SKILL.md files and command files become playbooks. ECC imports its skill library plus agent role prompts as playbooks; they guide Simrah but do not spawn separate agents. No npm packages or install scripts run. New or updated plugins start switched off so you can review them first."),
        d.sandbox ? null : h("div", { class: "aw-warn" }, `This server runs Node.js ${d.node}, which can't sandbox plugin code (it needs 22.13 or newer). Plugin tools are refused here; playbooks still work.`),
        h("div", { class: "row wrap", style: { gap: "8px" } }, source, install, importEcc),
        h("div", { class: "row wrap", style: { gap: "8px" } }, find, findBtn), found,
        h("div", { class: "row wrap", style: { gap: "8px" } }, checkBtn), checked,
        d.plugins.length ? h("div", { class: "stack" }, d.plugins.map(pluginCard)) : h("small", { class: "muted" }, "No plugins installed yet.")),
      // v4.0 everything Simrah can do, in one view: derived from the tools, plugins and sources themselves
      h("section", { class: "card stack" }, h("details", null, h("summary", null, h("b", null, `What Simrah can do (${(d.catalogue || []).length} capabilities)`)),
        h("p", { class: "small muted", style: { margin: 0 } }, "Every route a job can take, cheapest first. This list is read from the tools and plugins themselves — it changes when they change."),
        h("div", { class: "stack" }, ...Object.entries(KIND_NAMES).map(([kind, title]) => {
          const items = (d.catalogue || []).filter((c) => c.kind === kind); if (!items.length) return null;
          return h("div", null, h("h4", { style: { margin: "10px 0 4px" } }, `${title} (${items.length})`),
            items.map((c) => h("div", { class: "aw-person" }, h("span", null, h("b", null, c.label), h("small", { class: "muted" }, ` ${c.description}`)),
              h("span", { class: "row wrap", style: { gap: "6px" } },
                c.status && c.status !== "available" ? h("span", { class: "aw-tag" + (c.status === "active" ? " on" : "") }, c.status) : null,
                c.offline ? h("span", { class: "aw-tag on" }, "works offline") : h("span", { class: "aw-tag" }, "needs internet"),
                h("span", { class: "aw-tag" }, c.cost === "free" ? "no AI cost" : "costs AI")))));
        }).filter(Boolean)))));
  }
  draw();
}
