// v2.49 Administration → Live: the whole app at a glance and in hand, from a phone.
// Now (refreshes every 8 s): who is online, AI health and spend, background jobs, errors, what needs attention.
// Controls: maintenance, AI pause, sign-ups, update everyone now, sign everyone out.
// Apps & plans: switch any part of the app on or off, and choose which plans include it.
// People: find anyone and change their plan, give unlimited, pause or sign them out.
// Search engines: the five steps for Google and Bing, done from here.
import { api } from "../api.js";
import { superAdmin } from "../navroles.js";
import { confirmDialog, h, icon, toast } from "../ui.js";
import { taskName } from "../aiTasks.js";

const css = () => { if (!document.getElementById("v249-style")) document.head.append(h("link", { id: "v249-style", rel: "stylesheet", href: "/css/v249.css?v=2.49.0" })); };
const TABS = [["now", "Now", "activity"], ["control", "Controls", "sliders"], ["apps", "Apps & plans", "apps"], ["people", "People", "users"], ["seo", "Search engines", "search"]];
const n = (x) => Number(x || 0).toLocaleString("en-NG");
const since = (iso) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(iso).toLocaleDateString(); };
const upFor = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} days`);

export async function adminLive({ main, setTitle, query }) {
  css(); setTitle("Live control", "/admin"); main.className = "main wide lv-main";
  if (!superAdmin()) { main.replaceChildren(h("div", { class: "empty" }, h("h2", null, "Administrator access required"), h("p", { class: "muted" }, "Switch back to your administrator account."))); return; }
  let tab = query?.get?.("tab") || sessionStorage.getItem("lv-tab") || "now";
  let data = null, timer = 0, seo = null;
  const body = h("div", { class: "lv-body" });
  const stamp = h("span", { class: "lv-stamp" }, "Connecting…");
  const tabsEl = h("nav", { class: "lv-tabs", role: "tablist" }, ...TABS.map(([id, label, ic]) => h("button", { type: "button", role: "tab", "data-id": id, class: "lv-tab" + (id === tab ? " on" : ""), "aria-selected": String(id === tab), onclick: () => { tab = id; sessionStorage.setItem("lv-tab", id); for (const b of tabsEl.children) { const on = b.dataset.id === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); } paint(); } }, icon(ic), h("span", null, label))));
  main.replaceChildren(h("header", { class: "lv-head" }, h("div", null, h("p", { class: "lv-eyebrow" }, h("i", { class: "lv-dot" }), "Live"), h("h2", null, "Live control"), stamp)), tabsEl, body);

  async function load() {
    try { data = await api.get("/api/admin/live", { quiet: true, noOffline: true }); stamp.textContent = `Updated ${new Date().toLocaleTimeString()} · v${data.version} · up ${upFor(data.uptime)}`; stamp.classList.remove("bad"); }
    catch (e) { stamp.textContent = `Can't reach the server: ${e.message}`; stamp.classList.add("bad"); }
    if (tab === "now" || !body.childElementCount) paint();
  }
  const tick = () => { if (!main.isConnected || !document.querySelector(".lv-main")) { clearInterval(timer); return; } if (!document.hidden) load(); };
  timer = setInterval(tick, 8000);
  await load();

  function paint() {
    if (!data) { body.replaceChildren(h("p", { class: "muted" }, "Loading…")); return; }
    const view = { now: nowView, control: controlView, apps: appsView, people: peopleView, seo: seoView }[tab] || nowView;
    const keep = tab === "people" || tab === "seo" ? body.firstChild?.dataset?.tab === tab : false;
    if (keep) return; // forms in progress aren't wiped by the refresh
    const el = view(); el.dataset.tab = tab; body.replaceChildren(el);
  }
  const act = async (fn, ok) => { try { const r = await fn(); if (ok) toast(ok); await load(); paint(); return r; } catch (e) { toast(e.message); return null; } };

  /* ---------- Now ---------- */
  function nowView() {
    const d = data, ai = d.ai, c = d.controls || {};
    const tile = (label, value, sub = "", cls = "") => h("div", { class: `lv-tile ${cls}` }, h("small", null, label), h("b", null, value), sub ? h("span", null, sub) : null);
    const failRate = ai.hour.calls ? Math.round((ai.hour.failed / ai.hour.calls) * 100) : 0;
    const flags = [
      c.maintenance?.on && ["warn", "Maintenance mode is on: learners see “back soon”."],
      (c.aiPaused || ai.autoPaused) && ["bad", `AI is paused${ai.autoPaused ? `: ${ai.autoPaused}` : " by an administrator"}.`],
      ai.missingModels?.length && ["bad", `Set aside (the key can't use them): ${ai.missingModels.join(", ")}. Other models answer instead.`],
      failRate >= 20 && ["bad", `${failRate}% of AI calls failed in the last hour.`],
      c.signupsPaused && ["warn", "New sign-ups are paused."],
    ].filter(Boolean);
    return h("div", { class: "lv-now" },
      flags.length ? h("div", { class: "lv-flags" }, ...flags.map(([k, t]) => h("p", { class: `lv-flag ${k}` }, icon(k === "bad" ? "alert" : "info"), t)), (c.aiPaused || ai.autoPaused || ai.missingModels?.length) ? h("button", { class: "btn small", type: "button", onclick: () => act(() => api.post("/api/admin/live/ai-resume", {}), "AI resumed.") }, icon("play"), "Resume AI now") : null)
        : h("p", { class: "lv-flag ok" }, icon("check"), "Everything is running normally."),
      h("div", { class: "lv-tiles" },
        tile("Online now", n(d.numbers.onlineNow), "last 5 minutes", "accent"),
        tile("Active today", n(d.numbers.activeToday)),
        tile("Sign-ups today", n(d.numbers.signupsToday)),
        tile("AI calls · hour", n(ai.hour.calls), `${n(ai.hour.failed)} failed${ai.hour.avgMs ? ` · ${(ai.hour.avgMs / 1000).toFixed(1)} s avg` : ""}`, failRate >= 20 ? "bad" : ""),
        tile("AI calls · today", n(ai.today.calls), `${n(ai.today.failed)} failed`),
        tile("AI spend · month", ai.spend?.ngn != null ? `₦${n(Math.round(ai.spend.ngn))}` : "—", ai.spend?.budget ? `budget ₦${n(ai.spend.budget)}` : ""),
        tile("Running in background", n(d.background.length), "long AI jobs"),
        tile("Server", `${d.memoryMb} MB`, `${d.node}`)),
      h("section", { class: "lv-card" }, h("h3", null, icon("zap"), " AI models"),
        h("dl", { class: "lv-dl" }, ...Object.entries(ai.models).filter(([, m]) => m).flatMap(([k, m]) => [h("dt", null, { main: "Main", fast: "Fast", solve: "Quick Solve", research: "Research" }[k]), h("dd", { class: ai.missingModels.includes(m) ? "bad" : "" }, m)])),
        ai.lastFailure ? h("p", { class: "lv-small" }, h("b", null, "Last failure: "), `${taskName(ai.lastFailure.task)} on ${ai.lastFailure.model}, ${since(ai.lastFailure.at)}: ${ai.lastFailure.error}`) : null,
        ai.busiest.length ? h("div", { class: "lv-bars" }, ...ai.busiest.map((b) => h("div", { class: "lv-barrow" }, h("span", { title: b.purpose }, taskName(b.purpose)), h("i", { style: { width: `${Math.max(6, Math.round((b.n / ai.busiest[0].n) * 100))}%` }, class: b.bad ? "has-bad" : "" }), h("b", null, `${b.n}${b.bad ? ` · ${b.bad} failed` : ""}`)))) : null),
      d.attention?.length ? h("section", { class: "lv-card" }, h("h3", null, icon("alert"), " Needs attention"), h("ul", { class: "lv-list" }, ...d.attention.slice(0, 8).map((a) => h("li", null, h("b", null, a.title || a.label || "Check"), a.detail || a.text ? h("span", null, ` — ${a.detail || a.text}`) : null, a.href ? h("a", { href: a.href, "data-link": "" }, " Open") : null)))) : null,
      h("section", { class: "lv-card" }, h("div", { class: "lv-row" }, h("h3", null, icon("alert"), ` Server errors (${d.errors.length})`), d.errors.length ? h("button", { class: "btn ghost small", type: "button", onclick: () => act(() => api.post("/api/admin/live/errors/clear", {}), "Cleared.") }, "Clear") : null),
        d.errors.length ? h("ul", { class: "lv-errs" }, ...d.errors.map((e) => h("li", null, h("code", null, `${e.method} ${e.path}`), h("span", null, e.message), h("small", null, since(e.at))))) : h("p", { class: "muted lv-small" }, "No server errors recorded.")),
      d.background.length ? h("section", { class: "lv-card" }, h("h3", null, icon("clock"), " Long jobs still running"), h("ul", { class: "lv-list" }, ...d.background.map((b) => h("li", null, h("code", null, b.path), h("span", null, ` · ${b.seconds}s`))))) : null,
      h("section", { class: "lv-card" }, h("h3", null, icon("users"), ` Online now (${d.online.length})`),
        d.online.length ? h("ul", { class: "lv-people" }, ...d.online.map((u) => h("li", null, h("b", null, u.name || u.email), h("small", null, [u.plan, u.type, since(u.seen)].filter(Boolean).join(" · "))))) : h("p", { class: "muted lv-small" }, "Nobody in the last 5 minutes.")));
  }

  /* ---------- Controls ---------- */
  function controlView() {
    const c = data.controls || {};
    const sw = (label, sub, on, onToggle, danger = false) => { const input = h("input", { type: "checkbox", role: "switch", checked: !!on, "aria-label": label }); input.onchange = async () => { input.disabled = true; if (danger && input.checked && !(await confirmDialog(label, sub, "Turn on", true))) { input.checked = false; input.disabled = false; return; } await onToggle(input.checked); input.disabled = false; }; return h("label", { class: "lv-switch" }, h("span", null, h("b", null, label), h("small", null, sub)), input); };
    const msg = h("input", { class: "input", placeholder: "Message learners see (optional)", value: c.maintenance?.message || "" });
    return h("div", { class: "lv-controls" },
      h("section", { class: "lv-card" }, h("h3", null, icon("shield"), " Switches"),
        sw("Maintenance mode", "Everyone but administrators sees a “back soon” message.", c.maintenance?.on, (on) => act(() => api.put("/api/admin/ops/controls", { maintenance: { on, message: msg.value } }), on ? "Maintenance is on." : "The app is open again."), true), msg,
        sw("Pause all AI", "Stops every AI call (lessons, chat, research). Tools that need no AI keep working.", c.aiPaused, (on) => act(() => api.put("/api/admin/ops/controls", { aiPaused: on }), on ? "AI paused." : "AI resumed."), true),
        sw("Pause new sign-ups", "Nobody new can create an account until you switch this off.", c.signupsPaused, (on) => act(() => api.put("/api/admin/ops/controls", { signupsPaused: on }), on ? "Sign-ups paused." : "Sign-ups open."))),
      h("section", { class: "lv-card" }, h("h3", null, icon("zap"), " One-tap actions"),
        h("div", { class: "lv-actions" },
          h("button", { class: "btn", type: "button", onclick: () => act(() => api.post("/api/admin/live/ai-resume", {}), "AI resumed and models re-checked.") }, icon("play"), "Resume AI"),
          h("button", { class: "btn", type: "button", onclick: async () => { if (await confirmDialog("Update everyone now?", "Every open copy of the app reloads to the latest version within seconds.", "Update now")) act(() => api.post("/api/admin/ops/refresh", {}), "Everyone is updating now."); } }, icon("refresh"), "Update everyone now"),
          h("button", { class: "btn ghost", type: "button", onclick: async () => { if (await confirmDialog("Sign everyone out?", "Every session except yours ends. People sign in again.", "Sign everyone out", true)) act(() => api.post("/api/admin/ops/signout-all", {}), "Everyone was signed out."); } }, icon("logout"), "Sign everyone out"),
          h("a", { class: "btn ghost", href: "/admin/occasions", "data-link": "" }, icon("mail"), "Message everyone"),
          h("a", { class: "btn ghost", href: "/admin/control", "data-link": "" }, icon("chart"), "Command centre"),
          h("a", { class: "btn ghost", href: "/admin/settings", "data-link": "" }, icon("sliders"), "App settings and plans"))),
      h("p", { class: "lv-small muted" }, `Sessions open: ${n(c.sessions)} · ${data.billing ? "Learners pay (plans apply)" : "Billing is off: everyone is on the pilot allowance and per-plan rules wait until billing is on"}.`));
  }

  /* ---------- Apps & plans ---------- */
  function appsView() {
    const plans = data.planList;
    const aiCard = h("section", { class: "lv-card" }, h("h3", null, icon("sparkle"), " Daily AI calls per plan"),
      h("p", { class: "lv-small muted" }, "How many Simrah questions and chat messages each plan gets in 24 hours. Saved the moment you tap Save; it applies to everyone on that plan now."),
      ...data.planAi.map((p) => {
        const a = h("input", { class: "input", type: "number", min: 0, max: 2000, value: p.assistantDay, "aria-label": `${p.name} Simrah questions a day`, inputmode: "numeric" });
        const c = h("input", { class: "input", type: "number", min: 0, max: 2000, value: p.chatDay, "aria-label": `${p.name} chat messages a day`, inputmode: "numeric" });
        return h("div", { class: "lv-aiplan" }, h("b", null, p.name),
          h("label", null, h("small", null, "Questions / day"), a), h("label", null, h("small", null, "Chat messages / day"), c),
          h("button", { class: "btn small", type: "button", onclick: async () => { await act(() => api.put("/api/admin/live/plan-ai", { plan: p.id, assistantDay: a.value, chatDay: c.value }), `${p.name}: ${a.value} questions and ${c.value} chat messages a day.`); } }, "Save"));
      }));
    return h("div", { class: "lv-apps" }, aiCard, mediaCard(),
      h("p", { class: "lv-small muted" }, "Switch any part of the app on or off for everyone, and tap the plans that include it. With no plan chosen it is in every plan. ", data.billing ? "" : h("b", null, "Billing is off, so plan rules wait until learners pay. "), "A learner's own access on their page always wins."),
      ...data.features.map((f) => {
        const input = h("input", { type: "checkbox", role: "switch", checked: f.on, "aria-label": `${f.label} on` });
        input.onchange = async () => { input.disabled = true; await act(() => api.post("/api/admin/live/feature", { key: f.id, on: input.checked }), `${f.label} ${input.checked ? "on" : "off"} for everyone.`); input.disabled = false; };
        const chosen = new Set(f.plans || []);
        const chips = h("div", { class: "lv-chips" }, ...plans.map((p) => h("button", { type: "button", class: "lv-chip" + (chosen.has(p.id) || !f.plans ? " on" : "") + (!f.plans ? " all" : ""), "aria-pressed": String(chosen.has(p.id) || !f.plans), onclick: async () => {
          const next = new Set(f.plans || plans.map((x) => x.id)); if (next.has(p.id)) next.delete(p.id); else next.add(p.id);
          if (!next.size) { toast("Keep at least one plan, or switch the app off."); return; }
          await act(() => api.put("/api/admin/live/feature-plans", { key: f.id, plans: [...next] }), `${f.label}: ${next.size === plans.length ? "every plan" : [...next].map((id) => plans.find((x) => x.id === id)?.name).join(", ")}`);
        } }, p.name)));
        return h("div", { class: "lv-app" + (f.on ? "" : " off") }, h("div", { class: "lv-row" }, h("b", null, f.label), input), chips);
      }));
  }

  /* v2.51 Simrah Player: administrators' own channels ("Simrah picks") and channels they hide. */
  function mediaCard() {
    const box = h("section", { class: "lv-card lv-media" }, h("h3", null, icon("tv"), " Simrah Player channels"), h("p", { class: "lv-small muted" }, "Loading…"));
    (async () => {
      let m; try { m = await api.get("/api/admin/media"); } catch (e) { box.lastChild.textContent = e.message; return; }
      const rows = h("div", { class: "lv-picks" }), picks = m.featured.map((f) => ({ ...f, cat: f.cats?.[0] || "general" }));
      const hidden = h("textarea", { class: "input", rows: 2, placeholder: "Channel ids to hide, one per line (e.g. SomeChannel.ng)", "aria-label": "Hidden channels" }); hidden.value = m.hidden.join("\n");
      const CATS = ["news", "sports", "documentary", "kids", "education", "music", "movies", "entertainment", "religious", "general"];
      const draw = () => rows.replaceChildren(...picks.map((p, i) => {
        const f = (k, ph, type = "text") => { const x = h("input", { class: "input", type, placeholder: ph, value: p[k] || "", "aria-label": ph }); x.oninput = () => (p[k] = x.value); return x; };
        const kind = h("select", { class: "input", "aria-label": "TV or radio" }, h("option", { value: "tv" }, "TV"), h("option", { value: "radio" }, "Radio")); kind.value = p.kind || "tv"; kind.onchange = () => (p.kind = kind.value);
        const cat = h("select", { class: "input", "aria-label": "Category" }, ...CATS.map((c) => h("option", { value: c }, c))); cat.value = p.cat; cat.onchange = () => (p.cat = cat.value);
        return h("div", { class: "lv-pick" }, f("name", "Name"), f("url", "Stream address (https://…m3u8 or audio)", "url"), kind, cat, f("logo", "Logo address (optional)", "url"), f("note", "Note (optional)"),
          h("button", { type: "button", class: "btn soft small", onclick: () => { picks.splice(i, 1); draw(); } }, icon("trash"), "Remove"));
      }));
      draw();
      // v2.52 extra official links shown in the player's Hausa shelf and the Sports leagues list
      const linkRows = h("div", { class: "lv-picks" }), links = (m.links || []).map((l) => ({ ...l }));
      const GROUPS = [["hausa", "Hausa & Arewa TV"], ["football", "Football"], ["basketball", "Basketball"], ["gridiron", "American football"], ["cricket", "Cricket"], ["rugby", "Rugby"], ["motorsport", "Motorsport"], ["tennis", "Tennis"], ["combat", "Boxing & MMA"], ["golf", "Golf"], ["olympic", "Olympics & more"]];
      const drawLinks = () => linkRows.replaceChildren(...links.map((l, i) => {
        const f = (k, ph, type = "text") => { const x = h("input", { class: "input", type, placeholder: ph, value: l[k] || "", "aria-label": ph }); x.oninput = () => (l[k] = x.value); return x; };
        const g = h("select", { class: "input", "aria-label": "Where it shows" }, ...GROUPS.map(([id, label]) => h("option", { value: id }, label))); g.value = l.group || "football"; g.onchange = () => (l.group = g.value);
        return h("div", { class: "lv-pick" }, f("name", "Name"), f("url", "Link (https://…)", "url"), g, f("note", "Note (optional)"), h("button", { type: "button", class: "btn soft small", onclick: () => { links.splice(i, 1); drawLinks(); } }, icon("trash"), "Remove"));
      }));
      drawLinks();
      box.replaceChildren(h("h3", null, icon("tv"), " Simrah Player channels"),
        h("p", { class: "lv-small muted" }, `${n(m.channels)} free channels from the public directory${m.updated ? `, updated ${since(m.updated)}` : ""}${m.error ? ` (last refresh failed: ${m.error})` : ""}. Add your own picks: only streams the broadcaster offers free to the public. They show first, marked "Simrah pick".`),
        rows,
        h("div", { class: "lv-row" },
          h("button", { type: "button", class: "btn soft small", onclick: () => { picks.push({ name: "", url: "", kind: "tv", cat: "news" }); draw(); } }, icon("plus"), "Add a channel"),
          h("button", { type: "button", class: "btn soft small", onclick: () => act(() => api.post("/api/admin/media/refresh", {}), "Channel list refreshed.") }, icon("refresh"), "Refresh the list")),
        h("label", null, h("small", null, "Hidden channels"), hidden),
        h("h4", null, "Official links"), h("p", { class: "lv-small muted" }, "Pages that open in a new tab from the Hausa & Arewa shelf and the Sports leagues list: a channel's official page, a league's site. Simrah already lists Arewa24, Saira Movies, Algaita TV and the main leagues."),
        linkRows, h("button", { type: "button", class: "btn soft small", onclick: () => { links.push({ name: "", url: "", group: "football" }); drawLinks(); } }, icon("plus"), "Add a link"),
        h("button", { type: "button", class: "btn small", onclick: () => act(() => api.put("/api/admin/media", { links: links.filter((l) => l.name || l.url), featured: picks.filter((p) => p.name || p.url), hidden: hidden.value.split(/\s+/).filter(Boolean) }), "Player channels saved.") }, "Save"));
    })();
    return box;
  }

  /* ---------- People ---------- */
  function peopleView() {
    const q = h("input", { class: "input", type: "search", placeholder: "Name or email", "aria-label": "Find a person" });
    const out = h("div", { class: "lv-found" });
    let t = 0;
    const find = async () => { const v = q.value.trim(); if (v.length < 2) { out.replaceChildren(); return; } try { const r = await api.get(`/api/admin/live/users?q=${encodeURIComponent(v)}`, { quiet: true, noOffline: true }); out.replaceChildren(...(r.users.length ? r.users.map(person) : [h("p", { class: "muted" }, "Nobody found.")])); } catch (e) { out.replaceChildren(h("p", { class: "notice error" }, e.message)); } };
    q.oninput = () => { clearTimeout(t); t = setTimeout(find, 300); };
    const person = (u) => {
      const plan = h("select", { class: "input", "aria-label": "Plan" }, ...data.planList.map((p) => h("option", { value: p.id, selected: p.id === u.plan }, p.name)));
      const months = h("select", { class: "input", "aria-label": "For how long" }, ...[[1, "1 month"], [3, "3 months"], [6, "6 months"], [12, "1 year"], [0, "No end date"]].map(([m, l]) => h("option", { value: m }, l)));
      const redo = () => find();
      return h("div", { class: "lv-person" + (u.suspended ? " paused" : "") },
        h("div", { class: "lv-row" }, h("div", null, h("b", null, u.name || u.email), h("small", null, `${u.email} · ${u.planName}${u.unlimited ? " · unlimited" : ""}${u.role === "admin" ? " · admin" : ""}${u.suspended ? " · paused" : ""}${u.seen ? ` · seen ${since(u.seen)}` : ""}`))),
        h("div", { class: "lv-row wrap" }, plan, months, h("button", { class: "btn small", type: "button", onclick: async () => { try { await api.post(`/api/admin/users/${u.id}/plan`, { plan: plan.value, months: Number(months.value) }); toast(`${u.name || u.email} is now on ${plan.selectedOptions[0].textContent}.`); redo(); } catch (e) { toast(e.message); } } }, "Set plan")),
        h("div", { class: "lv-bonus" }, h("small", null, `AI today: ${u.usedToday} of ${u.dayLimit >= 1e6 ? "no limit" : u.dayLimit}${u.bonus ? ` (includes +${u.bonus.assistantDay} questions, +${u.bonus.chatDay} chat${u.bonus.until ? ` until ${u.bonus.until}` : ""})` : ""}`),
          (() => { const qn = h("input", { class: "input", type: "number", min: 0, max: 5000, placeholder: "+ questions", "aria-label": "Extra questions a day", value: u.bonus?.assistantDay || "" }), cn = h("input", { class: "input", type: "number", min: 0, max: 5000, placeholder: "+ chat", "aria-label": "Extra chat messages a day", value: u.bonus?.chatDay || "" }), dn = h("select", { class: "input", "aria-label": "For how long" }, ...[[7, "7 days"], [30, "30 days"], [90, "90 days"], [0, "Until removed"]].map(([d, l]) => h("option", { value: d }, l)));
            return h("div", { class: "lv-row wrap" }, qn, cn, dn, h("button", { class: "btn small", type: "button", onclick: async () => { try { await api.put(`/api/admin/users/${u.id}/access`, { bonus: { assistantDay: qn.value, chatDay: cn.value, days: Number(dn.value) } }); toast("Daily AI allowance extended."); redo(); } catch (e) { toast(e.message); } } }, "Extend"), u.bonus ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.put(`/api/admin/users/${u.id}/access`, { bonus: null }); toast("Extra allowance removed."); redo(); } catch (e) { toast(e.message); } } }, "Remove extra") : null); })()),
        h("div", { class: "lv-row wrap" },
          h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.put(`/api/admin/users/${u.id}/access`, { unlimited: !u.unlimited }); toast(u.unlimited ? "Limits apply again." : "No limits for them now."); redo(); } catch (e) { toast(e.message); } } }, u.unlimited ? "Remove unlimited" : "Give unlimited"),
          h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.post(`/api/admin/users/${u.id}/signout`, {}); toast("Signed out on every device."); } catch (e) { toast(e.message); } } }, "Sign out"),
          u.role !== "admin" ? h("button", { class: "btn ghost small" + (u.suspended ? "" : " danger"), type: "button", onclick: async () => { if (!u.suspended && !(await confirmDialog("Pause this account?", `${u.name || u.email} can't use the app until you unpause it.`, "Pause", true))) return; try { await api.patch(`/api/admin/users/${u.id}`, { suspended: !u.suspended }); toast(u.suspended ? "Unpaused." : "Paused."); redo(); } catch (e) { toast(e.message); } } }, u.suspended ? "Unpause" : "Pause") : null,
          h("a", { class: "btn ghost small", href: `/admin/learners?q=${encodeURIComponent(u.email)}`, "data-link": "" }, "Full page")));
    };
    setTimeout(() => q.focus(), 50);
    return h("div", { class: "lv-peoplev" }, h("section", { class: "lv-card" }, h("h3", null, icon("search"), " Find anyone"), q, out));
  }

  /* ---------- Search engines ---------- */
  function seoView() {
    const box = h("div", { class: "lv-seo" }, h("p", { class: "muted" }, "Loading…"));
    (async () => { try { seo = await api.get("/api/admin/seo", { quiet: true, noOffline: true }); draw(); } catch (e) { box.replaceChildren(h("p", { class: "notice error" }, e.message)); } })();
    function draw() {
      const site = h("input", { class: "input", value: seo.site || seo.origin || "", placeholder: "https://study.haidar.com.ng", inputmode: "url" });
      const google = h("input", { class: "input", value: seo.google, placeholder: "Paste the Google code or the whole <meta> tag" });
      const bing = h("input", { class: "input", value: seo.bing, placeholder: "Paste the Bing code or the whole <meta> tag" });
      const same = h("textarea", { class: "input", rows: 3, placeholder: "https://facebook.com/…\nhttps://x.com/…\nhttps://instagram.com/…" }, (seo.sameAs || []).join("\n"));
      const save = async (patch, ok) => { try { seo = await api.put("/api/admin/seo", patch); toast(ok); draw(); } catch (e) { toast(e.message); } };
      const report = h("div", { class: "lv-check" });
      const step = (num, title, ...kids) => h("section", { class: "lv-card lv-step" }, h("h3", null, h("span", { class: "lv-num" }, num), title), ...kids);
      const ext = (href, label) => h("a", { class: "btn ghost small", href, target: "_blank", rel: "noopener" }, label, icon("share"));
      box.replaceChildren(
        h("p", { class: "lv-small muted" }, "Search engines only list a site after it is registered with them and its pages are submitted. Do these five steps once; the app keeps the sitemap up to date by itself."),
        step("1", "Your site address",
          h("p", { class: "lv-small" }, "The address every search result, sitemap entry and share link uses."), h("div", { class: "lv-row wrap" }, site, h("button", { class: "btn small", type: "button", onclick: () => save({ site: site.value }, "Site address saved.") }, "Save")),
          h("p", { class: "lv-small muted" }, `Sitemap: ${seo.sitemap}`)),
        step("2", "Google Search Console",
          h("ol", { class: "lv-small lv-ol" }, h("li", null, "Open Search Console and add a property: choose ", h("b", null, "URL prefix"), ` and type ${seo.origin}/`), h("li", null, "Choose the ", h("b", null, "HTML tag"), " method, copy the tag and paste it below, then Save."), h("li", null, "Back in Search Console press ", h("b", null, "Verify"), ". Then open Sitemaps and submit ", h("code", null, "sitemap.xml"), ".")),
          h("div", { class: "lv-row wrap" }, google, h("button", { class: "btn small", type: "button", onclick: () => save({ google: google.value }, "Google code saved: it is on every page now.") }, "Save")),
          h("div", { class: "lv-row wrap" }, ext(seo.links.googleAdd, "Open Search Console"), ext(seo.links.google, "Sitemaps"))),
        step("3", "Bing Webmaster Tools",
          h("ol", { class: "lv-small lv-ol" }, h("li", null, "Open Bing Webmaster Tools (sign in with Microsoft or Google). You can ", h("b", null, "import from Google Search Console"), " once step 2 is done, or add the site and choose ", h("b", null, "HTML Meta Tag"), "."), h("li", null, "Paste the code below and Save, then Verify in Bing. Bing also feeds DuckDuckGo, Yahoo and Ecosia.")),
          h("div", { class: "lv-row wrap" }, bing, h("button", { class: "btn small", type: "button", onclick: () => save({ bing: bing.value }, "Bing code saved.") }, "Save")),
          h("div", { class: "lv-row wrap" }, ext(seo.links.bing, "Open Bing Webmaster Tools"))),
        step("4", "Ask to be listed now",
          h("p", { class: "lv-small" }, "Sends every public page to Bing, Yandex and the other IndexNow engines at once. Run it after each big update. In Google, use URL Inspection → Request indexing for the home page and /features."),
          h("div", { class: "lv-row wrap" }, h("button", { class: "btn small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { const r = await api.post("/api/admin/seo/indexnow", {}); seo = r; toast(`${r.note} (${r.urls} pages)`); draw(); } catch (er) { toast(er.message); e.currentTarget.disabled = false; } } }, icon("send"), "Submit all pages now"), ext(seo.links.inspect, "Google URL Inspection")),
          seo.lastPing ? h("p", { class: "lv-small muted" }, `Last sent ${since(seo.lastPing.at)}: ${seo.lastPing.urls} pages, ${seo.lastPing.ok ? "accepted" : `answer ${seo.lastPing.status}`}.`) : null),
        step("5", "Your social profiles",
          h("p", { class: "lv-small" }, "Links to Simrah's pages on Facebook, X, Instagram, LinkedIn, YouTube or TikTok, one per line. Google uses them to connect them to Simrah, with the logo."),
          same, h("button", { class: "btn small", type: "button", onclick: () => save({ sameAs: same.value }, "Profiles saved.") }, "Save")),
        h("section", { class: "lv-card" }, h("div", { class: "lv-row" }, h("h3", null, icon("check"), " Check what search engines see"), h("button", { class: "btn small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; report.replaceChildren(h("p", { class: "muted lv-small" }, "Checking your live site…")); try { const r = await api.post("/api/admin/seo/check", {}); report.replaceChildren(h("p", { class: "lv-small" }, h("b", null, `${r.ok} of ${r.total} good`), ` · ${r.origin}`), h("ul", { class: "lv-checks" }, ...r.items.map((x) => h("li", { class: x.ok ? "ok" : "bad" }, icon(x.ok ? "check" : "alert"), h("b", null, x.label), h("span", null, x.detail))))); } catch (er) { report.replaceChildren(h("p", { class: "notice error" }, er.message)); } e.currentTarget.disabled = false; } }, "Run check")), report,
          h("div", { class: "lv-row wrap" }, ext(seo.links.richResults, "Google rich results test"), ext(seo.links.siteSearch, "What Google has listed"), ext(seo.sitemap, "Sitemap"), ext(seo.robots, "robots.txt"))));
    }
    return box;
  }
}
