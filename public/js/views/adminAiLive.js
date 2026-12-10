// v2.60 Administration → Live AI usage: who is using the AI, for which task, as it happens. Calls appear here the moment they
// start (Running now) and again when they finish (the feed); the totals, the people and the tasks update with them.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const WINDOWS = [["15m", "15 min"], ["1h", "1 hour"], ["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]];
const FAMILY = { chat: "Chat", research: "Research", work: "Work", image: "Image", hear: "Hearing", docs: "Docs", solve: "Solve", general: "General", route: "Routing", deen: "Deen", cv: "CV", course: "Courses" };
const cap = (s) => String(s || "").replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
/** "chat-work-task" → "Work · task", "research-notes" → "Research · notes" */
export function niceTask(task) {
  const t = String(task || "general"), i = t.indexOf("-"), family = i > 0 ? t.slice(0, i) : t, job = i > 0 ? t.slice(i + 1) : "";
  if (family === "chat" && /^work/.test(job)) return `Work · ${cap(job.replace(/^work-?/, "")) || "task"}`;
  return `${FAMILY[family] || cap(family)}${job ? ` · ${cap(job)}` : ""}`;
}
const naira = (n) => { n = Number(n) || 0; return `₦${n >= 100 ? Math.round(n).toLocaleString() : n >= 1 ? n.toFixed(1) : n.toFixed(2)}`; };
const tok = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n); };
const ago = (iso) => { const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)); return s < 5 ? "now" : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; };
const nm = (u) => (u?.name || u?.email || "Someone");

export async function adminAiLive({ main, setTitle }) {
  setTitle("Live AI usage", "/admin");
  if (!document.getElementById("ailive-style")) document.head.append(h("link", { id: "ailive-style", rel: "stylesheet", href: "/css/aiLive.css?v=2.60.0" }));
  main.className = "main";
  let win = "1h", only = null, paused = false, d = null, running = [], feed = [], live = "connecting", gone = false, q = "";
  const open = new Set(); const root = h("div", { class: "al" }); main.replaceChildren(root);
  const alive = () => !gone && root.isConnected;

  const load = async () => {
    try { d = await api.get(`/api/admin/ai-live?window=${win}${only ? `&user=${encodeURIComponent(only.id)}` : ""}`); running = d.inflight; if (!paused || !feed.length) feed = d.recent; draw(); }
    catch (e) { if (!d) root.replaceChildren(h("p", { class: "notice" }, e.message)); }
  };
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (alive() && !paused) load(); }, 1500); };

  /* ---- the live connection ---- */
  const connect = async () => {
    while (alive()) {
      const ctl = new AbortController(); const stopIfGone = setInterval(() => { if (!alive()) ctl.abort(); }, 2000);
      try {
        const res = await fetch("/api/admin/ai-live/stream", { credentials: "same-origin", signal: ctl.signal, headers: { accept: "application/x-ndjson" } });
        if (!res.ok || !res.body) throw new Error("no stream");
        live = "live"; paintStatus();
        const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
        for (;;) {
          const c = await rd.read(); if (c.done) break;
          buf += dec.decode(c.value, { stream: true }); let k;
          while ((k = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, k); buf = buf.slice(k + 1); let e; try { e = JSON.parse(line); } catch { continue; } onEvent(e); }
        }
      } catch { /* reconnect below */ }
      clearInterval(stopIfGone);
      if (!alive()) return;
      live = "retry"; paintStatus(); await new Promise((r) => setTimeout(r, 3000)); await load();
    }
  };
  const onEvent = (e) => {
    if (e.t === "hello") running = e.inflight || [];
    else if (e.t === "start") { if (!running.some((c) => c.id === e.call.id)) running.push(e.call); }
    else if (e.t === "stop") running = running.filter((c) => c.id !== e.id);
    else if (e.t === "call") { if (!paused && (!only || e.call.userId === only.id)) { feed = [{ ...e.call, userId: e.call.userId }, ...feed].slice(0, 60); } later(); }
    else return;
    drawRunning(); if (e.t === "call") drawFeed();
  };

  /* ---- pieces ---- */
  const search = h("input", { class: "input", type: "search", placeholder: "Find a person", "aria-label": "Find a person" });
  search.addEventListener("input", () => { q = search.value; draw(); search.focus(); });
  const statusEl = h("span", { class: "al-live" });
  const paintStatus = () => { statusEl.className = `al-live ${live}`; statusEl.replaceChildren(h("i"), live === "live" ? (paused ? "Paused" : "Live") : live === "retry" ? "Reconnecting…" : "Connecting…"); };
  const runBox = h("section", { class: "card al-sec" }), feedBox = h("section", { class: "card al-sec" });
  const tick = setInterval(() => { if (!alive()) { gone = true; clearInterval(tick); return; } drawRunning(true); }, 1000);

  function drawRunning(onlyTimes) {
    if (onlyTimes) { for (const el of runBox.querySelectorAll("[data-since]")) el.textContent = `${Math.max(0, Math.round((Date.now() - Number(el.dataset.since)) / 1000))}s`; return; }
    runBox.replaceChildren(h("h3", null, "Running now", h("span", { class: "al-count" }, String(running.length))),
      running.length ? h("ul", { class: "al-list" }, running.map((c) => h("li", { class: "al-run" }, h("i", { class: "al-pulse", "aria-hidden": "true" }),
        h("span", { class: "al-main" }, h("b", null, nm(c.user)), h("small", null, niceTask(c.task), c.model ? ` · ${c.model}` : "")),
        h("span", { class: "al-since", "data-since": String(c.at) }, `${Math.max(0, Math.round((Date.now() - c.at) / 1000))}s`)))) : h("p", { class: "al-empty" }, "Nothing is using the AI at this moment."));
  }
  function callRow(c) {
    return h("li", { class: "al-call" + (c.ok ? "" : " bad") }, h("span", { class: "al-dot", "aria-hidden": "true" }),
      h("span", { class: "al-main" }, h("b", null, nm(c.user)), h("small", null, niceTask(c.task), " · ", c.model || "?", !c.ok && c.error ? ` · ${c.error}` : "")),
      h("span", { class: "al-meta" }, h("b", null, c.ok ? naira(c.ngn) : "Failed"), h("small", null, `${tok(c.input)} in · ${tok(c.output)} out${c.ms != null ? ` · ${c.ms >= 1000 ? (c.ms / 1000).toFixed(1) + "s" : c.ms + "ms"}` : ""} · ${ago(c.at)}`)));
  }
  function drawFeed() {
    feedBox.replaceChildren(h("h3", null, "Live feed", h("button", { class: "btn small ghost", type: "button", onclick: () => { paused = !paused; paintStatus(); if (!paused) load(); else drawFeed(); } }, icon(paused ? "play" : "pause"), paused ? "Resume" : "Pause")),
      only ? h("p", { class: "al-filter" }, `Only ${nm(only.user)} `, h("button", { class: "btn small ghost", type: "button", onclick: () => { only = null; load(); } }, icon("close"), "Show everyone")) : null,
      feed.length ? h("ul", { class: "al-list" }, feed.slice(0, 40).map(callRow)) : h("p", { class: "al-empty" }, "No AI calls yet."));
  }

  function draw() {
    if (!d) return;
    const t = d.totals, b = d.budget;
    const people = d.byUser.filter((u) => !q || `${u.user.name} ${u.user.email}`.toLowerCase().includes(q.toLowerCase()));
    const tile = (n, l, cls = "") => h("div", { class: `al-stat ${cls}` }, h("b", null, n), h("small", null, l));
    const max = Math.max(1, ...d.series.map((s) => s.calls));
    const bars = h("div", { class: "al-spark", role: "img", "aria-label": `AI calls a minute over the last 30 minutes, about ${t.perMinute} a minute now` }, d.series.map((s) => { const i = h("i"); i.style.height = `${Math.max(4, Math.round((s.calls / max) * 100))}%`; i.title = `${s.calls} calls`; return i; }));
    root.replaceChildren(
      h("div", { class: "al-top" }, statusEl, h("div", { class: "al-wins", role: "group", "aria-label": "Time window" }, WINDOWS.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(win === k), onclick: () => { win = k; load(); } }, l)))),
      d.paused ? h("div", { class: "al-warn" }, `The AI is paused: ${d.paused}`) : !d.enabled ? h("div", { class: "al-warn" }, "The AI is not switched on (Administration → Keys & services).") : null,
      h("section", { class: "card al-sec" },
        h("div", { class: "al-stats" }, tile(t.calls.toLocaleString(), "AI calls"), tile(naira(t.ngn), t.priced ? "Estimated cost" : "Estimated cost (some models unpriced)"), tile(t.people, "People"), tile(tok(t.input + t.output), "Tokens"), tile(t.failed, "Failed", t.failed ? "bad" : ""), tile(`${t.perMinute}`, "Calls a minute")),
        b?.cap ? h("div", { class: "al-budget" }, h("small", null, `This month: ${naira(b.used)} of ${naira(b.cap)}${b.over ? " · cap reached" : ""}`), (() => { const bar = h("i"); bar.style.width = `${Math.min(100, Math.round((b.used / b.cap) * 100))}%`; return h("div", { class: "al-bar" + (b.over ? " over" : "") }, bar); })()) : null,
        h("small", { class: "muted" }, "Last 30 minutes"), bars),
      runBox,
      h("section", { class: "card al-sec" }, h("h3", null, "By person", h("span", { class: "al-count" }, String(d.byUser.length))), d.byUser.length > 6 ? search : null,
        people.length ? h("ul", { class: "al-list" }, people.map((u) => {
          const isOpen = open.has(u.userId || "sys");
          return h("li", { class: "al-person" },
            h("button", { class: "al-prow", type: "button", "aria-expanded": String(isOpen), onclick: () => { const k = u.userId || "sys"; if (open.has(k)) open.delete(k); else open.add(k); draw(); } },
              h("span", { class: "al-main" }, h("b", null, nm(u.user)), h("small", null, `${u.user.email ? `${u.user.email} · ` : ""}last ${ago(u.lastAt)}`)),
              h("span", { class: "al-meta" }, h("b", null, naira(u.ngn)), h("small", null, `${u.calls} calls · ${tok(u.input + u.output)} tokens${u.failed ? ` · ${u.failed} failed` : ""}`))),
            isOpen ? h("div", { class: "al-tasks" }, u.tasks.map((t2) => h("div", { class: "al-task" }, h("span", { class: "al-main" }, h("b", null, niceTask(t2.task)), h("small", null, `${t2.calls} call${t2.calls === 1 ? "" : "s"}${t2.failed ? ` · ${t2.failed} failed` : ""} · ${tok(t2.input + t2.output)} tokens`)), h("b", { class: "al-cost" }, naira(t2.ngn)))),
              u.userId ? h("button", { class: "btn small ghost", type: "button", onclick: () => { only = { id: u.userId, user: u.user }; load(); toast(`Showing ${nm(u.user)}'s calls in the feed.`); } }, icon("eye"), "Watch this person") : null) : null);
        })) : h("p", { class: "al-empty" }, d.byUser.length ? "No one matches." : "No AI use in this time.")),
      h("section", { class: "card al-sec" }, h("h3", null, "By task", h("span", { class: "al-count" }, String(d.byTask.length))),
        d.byTask.length ? h("ul", { class: "al-list" }, d.byTask.map((t2) => h("li", { class: "al-task" }, h("span", { class: "al-main" }, h("b", null, niceTask(t2.task)), h("small", null, `${t2.calls} call${t2.calls === 1 ? "" : "s"} · ${t2.people} ${t2.people === 1 ? "person" : "people"}${t2.avgMs != null ? ` · avg ${t2.avgMs >= 1000 ? (t2.avgMs / 1000).toFixed(1) + "s" : t2.avgMs + "ms"}` : ""}${t2.failed ? ` · ${t2.failed} failed` : ""} · ${tok(t2.input + t2.output)} tokens`)), h("b", { class: "al-cost" }, naira(t2.ngn))))) : h("p", { class: "al-empty" }, "No AI use in this time.")),
      feedBox,
      h("small", { class: "muted" }, "Costs are estimates from the models' token prices (with estimated tax), the same way as the spending lists. Cached answers and phone tools cost nothing and are not counted."));
    drawRunning(); drawFeed(); paintStatus();
  }

  root.replaceChildren(h("p", { class: "notice" }, "Loading…"));
  await load();
  connect();
  const poll = setInterval(() => { if (!alive()) { gone = true; clearInterval(poll); clearInterval(tick); return; } if (!paused) load(); }, 30_000);
}
