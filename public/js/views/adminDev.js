import { api } from "../api.js";
import { confirmDialog, fmtBytes, h, icon, toast } from "../ui.js";
import { VIEW_AS, viewAs } from "../devbar.js";
import { aiSection, audienceSection, databaseSection, diagnosticsSection, logSection, trafficSection, updateSection } from "./adminDevTools.js";
import { blueprintSection, savedQueries, toolbox } from "./adminDevPro.js";
import { taskName } from "../aiTasks.js";

/*
 * v1.24 Administration → Developer. v2.41: a developer workspace in six tabs, each loaded only when opened, with a
 * search that jumps to any tool:
 *   Overview     live health (requests a minute, slow and failed requests, event-loop delay, CPU, memory) with
 *                sparklines, system checks, jobs and the toolbox;
 *   Performance  each route as a card (typical, slow and slowest time, errors) and the live request feed;
 *   AI           how fast and reliable each AI task is, how Simrah Chat answered (phone tools vs AI), recent calls,
 *                and the AI console;
 *   Data         SQL console with history, CSV/JSON export and query plans, saved queries, the schema, backups and
 *                the blueprint;
 *   API          a request builder (any method, JSON body, status, time and size) and every route;
 *   Operations   updates, server log, what learners see, signing in as a learner, features and configuration.
 * Everything done here goes in the administrators' log.
 */
const up = (s) => { const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return `${d ? `${d} d ` : ""}${hh} h ${m} min`; };
const ms = (v) => (v == null ? "—" : v >= 10000 ? `${(v / 1000).toFixed(1)} s` : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const tone = (v, warn, bad) => (v == null ? "" : v >= bad ? "bad" : v >= warn ? "warn" : "good");
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(`simrah.dev.${k}`)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(`simrah.dev.${k}`, JSON.stringify(v)); } catch { /* private */ } } };
const section = (id, title, sub, ...body) => h("section", { class: "dv2-sec", id: `dv-${id}` }, h("div", { class: "dv2-sh" }, h("h3", null, title), sub ? h("small", null, sub) : null), ...body);
/** A tiny line chart (no library). */
function spark(values, { w = 120, hgt = 30, max = null } = {}) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${hgt}`); svg.setAttribute("class", "dv2-spark"); svg.setAttribute("aria-hidden", "true");
  if (values.length > 1) {
    const top = Math.max(max ?? 0, ...values, 1), step = w / (values.length - 1);
    const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(hgt - 2 - (v / top) * (hgt - 4)).toFixed(1)}`).join(" ");
    const area = document.createElementNS(ns, "polygon"); area.setAttribute("points", `0,${hgt} ${pts} ${w},${hgt}`); area.setAttribute("class", "area");
    const line = document.createElementNS(ns, "polyline"); line.setAttribute("points", pts); line.setAttribute("class", "line");
    svg.append(area, line);
  }
  return svg;
}

export async function adminDev({ main, setTitle }) {
  setTitle("Developer", "/admin");
  main.className = "main dv2";
  const d = await api.get("/api/admin/dev");
  const sys = d.system;
  const alive = () => document.body.contains(main) && main.classList.contains("dv2");

  /* ---------------- Overview: live health ---------------- */
  const series = { rpm: [], cpu: [], rss: [], loop: [] };
  let paused = false, aiTotals = null;
  const tiles = h("div", { class: "dv2-tiles" });
  const feedMini = h("div", { class: "dv2-feed mini" });
  const tile = (label, value, sub, cls = "", chart = null) => h("div", { class: `dv2-tile ${cls}` }, h("span", { class: "lbl" }, label), h("b", null, value), sub ? h("small", null, sub) : null, chart);
  const drawLive = (L) => {
    for (const [k, v] of [["rpm", L.rpm], ["cpu", L.cpu], ["rss", L.memory.rss / 1048576], ["loop", L.eventLoop?.p99 ?? 0]]) { series[k].push(v); if (series[k].length > 60) series[k].shift(); }
    tiles.replaceChildren(
      tile("Requests / min", String(L.rpm), `p95 ${ms(L.p95_5m)} (5 min)`, "", spark(series.rpm)),
      tile("Errors (5 min)", String(L.errors5m), `${L.clientErrors5m} refused · ${L.slow5m} slow (>2 s)`, L.errors5m ? "bad" : L.slow5m ? "warn" : "good"),
      tile("Event-loop delay", ms(L.eventLoop?.p99), L.eventLoop ? `typical ${ms(L.eventLoop.p50)} · worst ${ms(L.eventLoop.max)}` : "not measured", tone(L.eventLoop?.p99, 50, 200), spark(series.loop)),
      tile("CPU", `${L.cpu}%`, `${L.cores} core${L.cores === 1 ? "" : "s"} · load ${L.load.map((x) => x.toFixed(2)).join(" ")}`, tone(L.cpu, 60, 90), spark(series.cpu, { max: 100 })),
      tile("Memory", fmtBytes(L.memory.rss), `heap ${fmtBytes(L.memory.heapUsed)} · server free ${fmtBytes(L.freeMem)}`, "", spark(series.rss)),
      tile("AI (24 h)", aiTotals ? String(aiTotals.calls) : "…", aiTotals ? `${aiTotals.failed} failed · typical ${ms(aiTotals.p50)} · slow ${ms(aiTotals.p95)}` : "loading", aiTotals?.failed ? "warn" : ""),
      tile("Up for", up(L.uptime), `v${sys.version} · Node ${sys.node}`));
    feedMini.replaceChildren(...L.recent.slice(0, 8).map(reqRow));
  };
  const reqRow = (r) => h("div", { class: `dv2-req s${String(r.status)[0]}${r.ms > 2000 ? " slow" : ""}` }, h("time", null, new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })), h("b", null, r.status), h("code", null, r.route), h("span", null, ms(r.ms)));
  let lastLive = null;
  const poll = async () => {
    if (!alive()) return;
    if (!paused && !document.hidden) { try { lastLive = await api.get("/api/admin/dev/live?limit=120", { noOffline: true }); drawLive(lastLive); feedDraw?.(); } catch { /* next tick */ } }
    setTimeout(poll, 5000);
  };
  const loadAiTotals = async () => { if (!alive()) return; try { aiTotals = (await api.get("/api/admin/dev/ai-monitor?hours=24")).totals; if (lastLive) drawLive(lastLive); } catch { /* shown as loading */ } setTimeout(loadAiTotals, 60000); };
  const pauseBtn = h("button", { class: "btn ghost small", type: "button", onclick: () => { paused = !paused; pauseBtn.replaceChildren(icon(paused ? "play" : "pause"), paused ? "Resume live" : "Pause live"); } }, icon("pause"), "Pause live");

  const safe = await api.get("/api/admin/safe").catch(() => ({}));
  const reverted = safe.lastRevert && Date.now() - Date.parse(safe.lastRevert.at) < 7 * 86400_000
    ? h("div", { class: "notice error" }, h("b", null, "The app didn't start after a change, so it was put back by itself. "), `${new Date(safe.lastRevert.at).toLocaleString()}: ${(safe.lastRevert.labels || []).join("; ")}. `, h("a", { href: "/admin/code?tab=history", "data-link": "" }, "Details in Code & files"), " ",
      h("button", { class: "linklike", type: "button", onclick: async (e) => { try { await api.post("/api/admin/safe/dismiss", {}); e.target.closest(".notice")?.remove(); } catch { /* stays */ } } }, "Dismiss")) : null;
  const job = (j) => {
    const b = h("button", { class: "btn soft small", type: "button" }, icon("play"), "Run now");
    const res = h("small", { class: "muted" });
    b.addEventListener("click", async () => { b.disabled = true; try { const r = await api.post(`/api/admin/dev/jobs/${j.id}`, {}); res.textContent = `Done in ${r.ms} ms · ${JSON.stringify(r.result).slice(0, 120)}`; } catch (e) { res.textContent = e.message; } finally { b.disabled = false; } });
    return h("div", { class: "card flat dev-job" }, h("div", { class: "grow" }, h("b", null, j.name), h("small", { class: "muted", style: { display: "block" } }, j.note), res), b);
  };

  /* ---------------- Performance ---------------- */
  let feedDraw = null;
  const perfBox = () => {
    const box = h("div", { class: "stack" }), list = h("div", { class: "dv2-routes" });
    const filter = h("input", { class: "input", type: "search", placeholder: "Filter routes, e.g. chat" });
    const sort = h("select", { class: "input dv2-sort", "aria-label": "Sort routes" }, [["p95", "Slowest first (95%)"], ["time", "Most time in total"], ["n", "Most called"], ["errors", "Most errors"]].map(([v, l]) => h("option", { value: v, selected: store.get("perfSort", "p95") === v }, l)));
    let data = null;
    const draw = () => {
      const f = filter.value.toLowerCase(), key = sort.value; store.set("perfSort", key);
      const rows = data.routes.filter((r) => !f || r.route.toLowerCase().includes(f)).sort((a, b) => b[key] - a[key]).slice(0, 80);
      const top = Math.max(...rows.map((r) => r.p95), 1);
      list.replaceChildren(...(rows.length ? rows.map((r) => {
        const [method, ...path] = r.route.split(" ");
        return h("div", { class: `dv2-route ${tone(r.p95, 800, 2000)}` },
          h("div", { class: "top" }, h("b", { class: `m-${method.toLowerCase()}` }, method), h("code", null, path.join(" "))),
          h("div", { class: "bar" }, h("i", { style: { width: `${Math.max(2, Math.round((Math.log10(r.p95 + 1) / Math.log10(top + 1)) * 100))}%` } })),
          h("div", { class: "nums" }, h("span", null, h("small", null, "Calls"), h("b", null, r.n.toLocaleString())), h("span", null, h("small", null, "Typical"), h("b", null, ms(r.p50))), h("span", null, h("small", null, "Slow 95%"), h("b", null, ms(r.p95))), h("span", null, h("small", null, "Slowest"), h("b", null, ms(r.max))), h("span", { class: r.errors ? "err" : "" }, h("small", null, "Errors"), h("b", null, String(r.errors)))));
      }) : [h("p", { class: "muted small" }, "No requests yet.")]));
    };
    const load = async () => { try { data = await api.get("/api/admin/dev/perf"); note.textContent = `Since ${new Date(data.since).toLocaleString()} · ${data.routes.length} routes. Colours: green under 0.8 s, amber under 2 s, red slower (for 1 call in 20).`; draw(); } catch (e) { list.replaceChildren(h("p", { class: "notice error small" }, e.message)); } };
    const note = h("small", { class: "muted" });
    filter.addEventListener("input", () => data && draw()); sort.addEventListener("change", () => data && draw());
    box.append(note, h("div", { class: "row wrap dv2-bar" }, filter, sort, h("button", { class: "btn ghost small", type: "button", onclick: load }, icon("refresh"), "Refresh"), h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Start the timings again?", "The counts and times go back to zero.", "Start again", false)) { await api.del("/api/admin/dev/perf"); load(); } } }, "Start again")), list);
    load();
    return box;
  };
  const feedBox = () => {
    const box = h("div", { class: "dv2-feed" }), mode = h("div", { class: "dv2-seg", role: "group", "aria-label": "Show" });
    let only = "all";
    [["all", "All"], ["err", "Errors"], ["slow", "Slow"]].forEach(([v, l]) => mode.append(h("button", { type: "button", class: v === only ? "on" : "", onclick: (e) => { only = v; mode.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); feedDraw(); } }, l)));
    feedDraw = () => { if (!lastLive) return; const rows = lastLive.recent.filter((r) => only === "all" || (only === "err" ? r.status >= 400 : r.ms > 2000)); box.replaceChildren(...(rows.length ? rows.slice(0, 120).map(reqRow) : [h("p", { class: "muted small" }, "Nothing to show yet.")])); };
    feedDraw();
    return h("div", { class: "stack" }, h("div", { class: "row between wrap" }, h("small", { class: "muted" }, "Every request as it finishes (the last 400 are kept in memory). Updates every 5 seconds."), mode), box);
  };

  /* ---------------- AI ---------------- */
  const aiBox = () => {
    const box = h("div", { class: "stack" }), hours = h("select", { class: "input dv2-sort", "aria-label": "Period" }, [["1", "Last hour"], ["24", "Last 24 hours"], ["168", "Last 7 days"]].map(([v, l]) => h("option", { value: v, selected: v === "24" }, l)));
    const body = h("div", { class: "stack" });
    const load = async () => {
      body.replaceChildren(h("p", { class: "muted small" }, "Loading…"));
      let m; try { m = await api.get(`/api/admin/dev/ai-monitor?hours=${hours.value}`); } catch (e) { body.replaceChildren(h("p", { class: "notice error small" }, e.message)); return; }
      const top = Math.max(...m.tasks.map((t) => t.p95 || 0), 1);
      body.replaceChildren(
        h("div", { class: "dv2-tiles" },
          tile("Engine", m.enabled ? m.provider : "off", m.enabled ? `${m.model}${m.fastModel ? ` · fast: ${m.fastModel}` : ""}` : "Set the AI key in Keys & services", m.paused ? "bad" : ""),
          tile("Calls", String(m.totals.calls), `${m.totals.failed} failed`, m.totals.failed ? "warn" : "good"),
          tile("Typical / slow", `${ms(m.totals.p50)}`, `95% within ${ms(m.totals.p95)}`, tone(m.totals.p95, 8000, 20000)),
          tile("Simrah Chat", m.chat.phoneShare == null ? "—" : `${m.chat.phoneShare}% on the phone`, `${m.chat.tools} by phone tools · ${m.chat.asks} by the AI · ${m.chat.routed} interpreter calls · ${m.chat.web} web`)),
        m.paused ? h("p", { class: "notice error small" }, m.paused) : null,
        h("div", { class: "dv2-routes" }, m.tasks.length ? m.tasks.map((t) => h("div", { class: `dv2-route ${t.failRate > 10 ? "bad" : tone(t.p95, 8000, 20000)}` },
          h("div", { class: "top" }, h("b", { class: "m-ai" }, "AI"), h("span", { class: "grow" }, h("b", null, taskName(t.task)), h("small", { class: "muted" }, ` ${t.task} · ${t.models.join(", ")}`))),
          h("div", { class: "bar" }, h("i", { style: { width: `${t.p95 ? Math.max(2, Math.round((t.p95 / top) * 100)) : 0}%` } })),
          h("div", { class: "nums" }, h("span", null, h("small", null, "Calls"), h("b", null, String(t.calls))), h("span", null, h("small", null, "Typical"), h("b", null, ms(t.p50))), h("span", null, h("small", null, "Slow 95%"), h("b", null, ms(t.p95))), h("span", null, h("small", null, "Tokens in/out"), h("b", null, `${Math.round(t.input / 1000)}k / ${Math.round(t.output / 1000)}k`)), h("span", { class: t.failed ? "err" : "" }, h("small", null, "Failed"), h("b", null, `${t.failed}${t.failed ? ` (${t.failRate}%)` : ""}`))),
          t.lastError ? h("small", { class: "dv2-err" }, `Last error ${new Date(t.lastError.at).toLocaleString()}: ${t.lastError.error}`) : null)) : [h("p", { class: "muted small" }, "No AI calls in this period.")]),
        h("details", { class: "card flat" }, h("summary", null, h("b", null, "Recent AI calls"), h("small", { class: "muted" }, ` · ${m.recent.length}`)),
          h("div", { class: "dv2-feed" }, m.recent.map((r) => h("div", { class: `dv2-req ${r.ok ? "s2" : "s5"}${r.ms > 15000 ? " slow" : ""}` }, h("time", null, new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })), h("b", null, r.ok ? "ok" : "fail"), h("code", null, `${taskName(r.task)}${r.error ? ` — ${r.error}` : ""}`), h("span", null, ms(r.ms)))))));
    };
    hours.addEventListener("change", load); load();
    box.append(h("div", { class: "row wrap dv2-bar" }, hours, h("button", { class: "btn ghost small", type: "button", onclick: load }, icon("refresh"), "Refresh"), h("a", { class: "btn ghost small", href: "/admin", "data-link": "" }, icon("chart"), "AI spending")), body);
    return box;
  };

  /* ---------------- Data: SQL console, schema ---------------- */
  const sql = h("textarea", { class: "input dev-sql", rows: 4, spellcheck: "false", placeholder: "SELECT id, name, email, created_at FROM users ORDER BY created_at DESC LIMIT 20" });
  const out = h("div", { class: "dev-out" });
  const run = h("button", { class: "btn", type: "button" }, icon("play"), "Run");
  let lastResult = null;
  const show = (r) => {
    lastResult = r;
    const csv = () => [r.columns.join(","), ...r.rows.map((row) => r.columns.map((c) => { const v = row[c] == null ? "" : String(row[c]); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(","))].join("\n");
    const dl = (text, name, type) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };
    out.replaceChildren(
      h("div", { class: "row between wrap" }, h("p", { class: "tiny muted", style: { margin: 0 } }, `${r.rows.length}${r.more ? "+" : ""} row${r.rows.length === 1 ? "" : "s"} · ${r.ms} ms`),
        r.rows.length ? h("span", { class: "row", style: { gap: "4px" } }, h("button", { class: "btn ghost small", type: "button", onclick: () => dl(csv(), "query.csv", "text/csv") }, icon("download"), "CSV"), h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(JSON.stringify(r.rows, null, 2)); toast("Copied as JSON."); } }, icon("copy"), "JSON")) : null),
      r.rows.length ? h("div", { class: "dev-table" }, h("table", { class: "table" },
        h("thead", null, h("tr", null, r.columns.map((c) => h("th", null, c)))),
        h("tbody", null, r.rows.map((row) => h("tr", null, r.columns.map((c) => h("td", null, row[c] == null ? h("i", { class: "muted" }, "null") : String(row[c])))))))) : h("p", { class: "muted" }, "No rows."));
  };
  const hist = h("select", { class: "input dv2-sort", "aria-label": "Earlier queries" });
  const drawHist = () => hist.replaceChildren(h("option", { value: "" }, "History…"), ...store.get("sqlHistory", []).map((q) => h("option", { value: q }, q.slice(0, 80))));
  hist.addEventListener("change", () => { if (hist.value) { sql.value = hist.value; hist.value = ""; } });
  const runSql = async (text = sql.value) => {
    if (!text.trim()) return toast("Write a query first.");
    run.disabled = true;
    try { show(await api.post("/api/admin/dev/sql", { sql: text })); if (text === sql.value) { store.set("sqlHistory", [text, ...store.get("sqlHistory", []).filter((x) => x !== text)].slice(0, 20)); drawHist(); } }
    catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { run.disabled = false; }
  };
  run.addEventListener("click", () => runSql());
  sql.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") runSql(); });
  const explain = h("button", { class: "btn ghost", type: "button", title: "How SQLite will run it (indexes used, full scans)", onclick: () => runSql(`EXPLAIN QUERY PLAN ${sql.value.trim().replace(/^explain( query plan)?\s+/i, "")}`) }, icon("search"), "Plan");
  drawHist();
  const sqlBox = () => h("div", { class: "card stack" }, sql,
    h("div", { class: "row between wrap", style: { gap: "8px" } },
      h("div", { class: "dn-chips" }, [
        ["Newest people", "SELECT name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 20"],
        ["AI calls by task (30 days)", "SELECT purpose, COUNT(*) AS calls, SUM(input_tokens) AS tokens_in, SUM(output_tokens) AS tokens_out, SUM(ok = 0) AS failed, CAST(AVG(duration_ms) AS INT) AS avg_ms FROM ai_usage WHERE created_at >= datetime('now', '-30 day') GROUP BY purpose ORDER BY calls DESC"],
        ["Slowest AI calls today", "SELECT created_at, purpose, model, duration_ms, input_tokens, output_tokens, ok FROM ai_usage WHERE created_at >= date('now') AND duration_ms IS NOT NULL ORDER BY duration_ms DESC LIMIT 30"],
        ["Chat use (14 days)", "SELECT day, SUM(asks) AS ai_answers, SUM(tools) AS phone_tools, SUM(web) AS web, COUNT(*) AS people FROM chat_daily WHERE day >= date('now', '-14 day') GROUP BY day ORDER BY day DESC"],
        ["Failed AI calls", "SELECT created_at, purpose, model, error FROM ai_usage WHERE ok = 0 ORDER BY id DESC LIMIT 30"],
      ].map(([l, q]) => h("button", { class: "chip", type: "button", onclick: () => { sql.value = q; runSql(); } }, l))),
      h("span", { class: "row", style: { gap: "6px" } }, hist, explain, run)),
    out, h("hr"), savedQueries({ sqlBox: sql, show }));
  const schemaBox = () => {
    const box = h("div", { class: "stack" }), q = h("input", { class: "input", type: "search", placeholder: "Find a table or column" }), list = h("div", { class: "dv2-schema" });
    let tables = [];
    const draw = () => { const t = q.value.trim().toLowerCase(); list.replaceChildren(...tables.filter((x) => !t || x.name.includes(t) || x.columns.some((c) => c.name.toLowerCase().includes(t))).map((x) => h("details", { class: "dv2-tbl" },
      h("summary", null, icon("database"), h("b", null, x.name), h("small", { class: "muted" }, `${x.rows == null ? "?" : x.rows.toLocaleString()} rows · ${x.columns.length} columns${x.indexes.length ? ` · ${x.indexes.length} indexes` : ""}`)),
      h("table", { class: "table" }, h("tbody", null, x.columns.map((c) => h("tr", { class: t && c.name.toLowerCase().includes(t) ? "hit" : "" }, h("td", null, h("code", null, c.name)), h("td", null, c.type || "—"), h("td", null, [c.pk ? "key" : "", c.notnull ? "required" : "", c.default != null ? `default ${c.default}` : ""].filter(Boolean).join(" · ")))))),
      x.indexes.length ? h("p", { class: "tiny muted" }, "Indexes: ", x.indexes.map((i) => `${i.name} (${i.columns.join(", ")})${i.unique ? " unique" : ""}`).join("; ")) : null,
      h("button", { class: "btn ghost small", type: "button", onclick: () => { sql.value = `SELECT * FROM ${x.name} LIMIT 50`; runSql(); sql.scrollIntoView({ block: "center" }); } }, icon("play"), "Look inside")))); };
    q.addEventListener("input", draw);
    api.get("/api/admin/dev/schema").then((r) => { tables = r.tables; draw(); }).catch((e) => list.replaceChildren(h("p", { class: "notice error small" }, e.message)));
    box.append(q, list); return box;
  };

  /* ---------------- API: request builder ---------------- */
  const apiBox = () => {
    const method = h("select", { class: "input dv2-method", "aria-label": "Method" }, ["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => h("option", null, m)));
    const path = h("input", { class: "input", placeholder: "/api/admin/dev/live", list: "dv2-paths", value: "/api/config" });
    const paths = h("datalist", { id: "dv2-paths" }, d.routes.map((r) => h("option", { value: r.path.replace(/:x/g, "") })));
    const body = h("textarea", { class: "input dev-sql", rows: 4, spellcheck: "false", placeholder: '{ "example": true }', hidden: true });
    const res = h("div", { class: "dev-out" });
    method.addEventListener("change", () => { body.hidden = method.value === "GET" || method.value === "DELETE"; });
    const send = h("button", { class: "btn", type: "button" }, icon("send"), "Send");
    send.addEventListener("click", async () => {
      if (!path.value.startsWith("/")) return toast("Start the path with /");
      if (method.value !== "GET" && !(await confirmDialog(`${method.value} ${path.value}?`, "This request can change data, exactly as the app would. It is sent as you.", "Send", true))) return;
      let payload; if (!body.hidden && body.value.trim()) { try { payload = JSON.stringify(JSON.parse(body.value)); } catch { return toast("The body isn't valid JSON."); } }
      send.disabled = true; const t0 = performance.now();
      try {
        const r = await fetch(path.value, { method: method.value, credentials: "same-origin", headers: payload ? { "content-type": "application/json" } : {}, body: payload });
        const text = await r.text(), took = performance.now() - t0; let pretty = text; try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch { /* text */ }
        res.replaceChildren(h("div", { class: "row wrap dv2-bar" }, h("b", { class: `dv2-code s${String(r.status)[0]}` }, `${r.status} ${r.statusText}`), h("small", { class: "muted" }, `${ms(took)} · ${fmtBytes(new Blob([text]).size)} · ${r.headers.get("content-type") || ""}`), h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(pretty); toast("Copied."); } }, icon("copy"), "Copy")), h("pre", { class: "dev-config" }, pretty.slice(0, 200000)));
      } catch (e) { res.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { send.disabled = false; }
    });
    const filter = h("input", { class: "input", type: "search", placeholder: "Filter routes, e.g. deen" });
    const list = h("ul", { class: "dev-routes" });
    const drawRoutes = () => list.replaceChildren(...d.routes.filter((r) => !filter.value || `${r.method} ${r.path}`.toLowerCase().includes(filter.value.toLowerCase())).map((r) => h("li", null, h("b", { class: `m-${r.method.toLowerCase()}` }, r.method), h("button", { class: "dv-try", type: "button", title: "Load into the request builder", onclick: () => { method.value = r.method; method.dispatchEvent(new Event("change")); path.value = r.path.replace(/:x/g, ""); path.focus(); path.scrollIntoView({ block: "center" }); } }, h("code", null, r.path), icon("next")))));
    filter.addEventListener("input", drawRoutes); drawRoutes();
    return [section("request", "Request builder", "Send any request as yourself and see the status, time, size and answer.", h("div", { class: "card stack" }, h("div", { class: "row dv2-bar" }, method, path, send), paths, body, res)),
      section("routes", `API routes (${d.routes.length})`, "Tap a route to load it into the builder.", filter, list)];
  };

  /* ---------------- Operations: view as, sign in as ---------------- */
  const who = h("input", { class: "input", placeholder: "Their email" });
  const actBtn = h("button", { class: "btn soft", type: "button" }, icon("eye"), "Sign in as them");
  actBtn.addEventListener("click", async () => {
    const email = who.value.trim().toLowerCase(); if (!email) return toast("Type their email.");
    actBtn.disabled = true;
    try {
      const r = await api.post("/api/admin/dev/sql", { sql: `SELECT id, name, role FROM users WHERE email = '${email.replace(/'/g, "''")}'` });
      const u = r.rows[0]; if (!u) throw new Error("No one has that email.");
      if (!(await confirmDialog(`Sign in as ${u.name}?`, "For up to two hours you'll see exactly what they see. Their password, email and payments stay locked.", "Sign in as them", false))) return;
      await api.post("/api/admin/dev/act", { user: u.id }); location.href = "/";
    } catch (e) { toast(e.message); } finally { actBtn.disabled = false; }
  });
  const va = viewAs() || {};
  const sel = (label, key, opts) => h("label", { class: "field" }, h("span", null, label), h("select", { class: "input", "data-k": key }, h("option", { value: "" }, "As I am"), opts.map(([v, l]) => h("option", { value: v, selected: va[key] === v }, l))));
  const vaBox = h("div", { class: "pe-grid" },
    sel("Account environment", "role", [["secondary", "Secondary school"], ["university", "University"], ["tertiary", "Polytechnic / college"], ["professional", "Professional"], ["both", "Working and studying"], ["self-employed", "Business account"], ["researcher", "Academic research"]]),
    sel("Religion", "religion", [["islam", "Islam"], ["christianity", "Christianity"], ["personal", "Personal"]]),
    sel("Gender", "gender", [["male", "Male"], ["female", "Female"]]));
  const vaSave = h("button", { class: "btn soft", type: "button" }, icon("eye"), "Apply on this phone");
  vaSave.addEventListener("click", () => {
    const v = Object.fromEntries([...vaBox.querySelectorAll("select")].map((s) => [s.dataset.k, s.value]).filter(([, x]) => x));
    try { Object.keys(v).length ? localStorage.setItem(VIEW_AS, JSON.stringify(v)) : localStorage.removeItem(VIEW_AS); } catch { /* private */ }
    toast(Object.keys(v).length ? "Applied. A banner shows while it's on." : "Back to how you are.");
    setTimeout(() => v.role === "self-employed" ? location.assign("/business") : v.role === "researcher" ? location.assign("/research") : location.reload(), 600);
  });
  const v2Password = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "Current account password", "aria-label": "Current account password" });
  const v2Status = h("p", { class: "small muted", "aria-live": "polite" }, "Confirm your account to view asset footprint, cache controls, offline sync and redacted payment webhook activity.");
  const v2Tools = h("div", { class: "stack" });
  const v2Confirm = h("button", { class: "btn soft", type: "button" }, icon("shield"), "Confirm and open");
  v2Confirm.addEventListener("click", async () => {
    v2Confirm.disabled = true;
    try { const client = await import("/v2/assets/api.mjs"); await client.loadSession(); await client.api("/admin/step-up", { method: "POST", body: { password: v2Password.value } }); v2Password.value = ""; const panel = await import("/v2/assets/telemetry.mjs"); v2Tools.replaceChildren(panel.telemetryPanel().element); v2Status.textContent = "Developer controls are open for five minutes."; }
    catch (e) { v2Status.textContent = e.message; } finally { v2Confirm.disabled = false; }
  });

  /* ---------------- tabs ---------------- */
  const TABS = [
    { id: "overview", label: "Overview", ic: "chart", tools: ["Live health", "System checks", "Jobs", "Toolbox"], build: async () => {
      return [reverted,
        section("live", "Live health", "Refreshes every 5 seconds while this page is open.", h("div", { class: "row between wrap dv2-bar" }, h("small", { class: "muted" }, `${sys.platform} · process ${sys.pid} · data ${fmtBytes(d.storage.data.bytes)} (${d.storage.data.files} files) · database ${fmtBytes(d.storage.database)}`), pauseBtn), tiles,
          h("div", { class: "card flat stack" }, h("div", { class: "row between" }, h("b", null, "Latest requests"), h("button", { class: "linklike", type: "button", onclick: () => openTab("perf", "dv-feed") }, "See all")), feedMini)),
        section("checks", "System checks", "Database integrity, data folder, disk, background jobs, AI and email.", await diagnosticsSection()),
        section("jobs", "Jobs", "Run a background job now.", h("div", { class: "stack" }, d.jobs.map(job))),
        section("toolbox", "Toolbox", null, toolbox())];
    } },
    { id: "perf", label: "Performance", ic: "bolt", tools: ["Route speed", "Live requests", "Data the server sends"], build: async () => [
      section("speed", "Route speed", "Every API route since the app started.", perfBox()),
      section("feed", "Live requests", null, feedBox()),
      section("traffic", "Data the server sends", null, await trafficSection())] },
    { id: "ai", label: "AI", ic: "sparkle", tools: ["AI monitor", "AI console", "Chat routing"], build: async () => [
      section("aimon", "AI monitor", "How fast and reliable each AI task is. A slow chat shows here as a slow \"Simrah Chat\" task.", aiBox()),
      section("aiconsole", "AI console", "Ask the AI directly, as the app does.", await aiSection())] },
    { id: "data", label: "Data", ic: "database", tools: ["SQL console", "Schema", "Database backups", "Blueprint"], build: async () => [
      section("sql", "SQL console", "Reads only. Ctrl/⌘ + Enter runs it; Plan shows how SQLite runs it.", sqlBox()),
      section("schema", "Schema", "Every table, its columns, keys and indexes.", schemaBox()),
      section("db", "Database", "Backups and careful changes.", databaseSection()),
      section("blueprint", "Blueprint", "Everything you have set up, in one file.", blueprintSection())] },
    { id: "api", label: "API", ic: "code", tools: ["Request builder", "API routes"], build: async () => apiBox() },
    { id: "ops", label: "Operations", ic: "sliders", tools: ["Install an update", "Server log", "Who sees what", "See what learners see", "Features", "Configuration"], build: async () => [
      section("update", "Install an update", null, await updateSection()),
      section("log", "Server log", null, logSection()),
      section("audience", "Who sees what", null, await audienceSection()),
      section("viewas", "See what learners see", null, h("div", { class: "card stack" },
        h("p", { class: "small", style: { margin: 0 } }, h("b", null, "View as: "), "the menus and pages as a kind of person sees them, on this phone only. Your account doesn't change."), vaBox, vaSave, h("hr"),
        h("p", { class: "small", style: { margin: 0 } }, h("b", null, "Sign in as someone: "), "see their exact account for up to two hours, to help with a problem. A banner shows the whole time, with a button back to your account."),
        h("div", { class: "row", style: { gap: "8px" } }, who, actBtn))),
      section("features", "Features", null, h("div", { class: "dn-chips wrap" }, Object.entries(d.features).map(([k, v]) => h("span", { class: "chip", "aria-pressed": String(v !== false) }, `${k}: ${v === false ? "off" : "on"}`))),
        h("p", { class: "tiny muted" }, h("a", { href: "/admin/settings", "data-link": "" }, "Switch features in App settings"), " · ", h("a", { href: "/admin/control", "data-link": "" }, "Command centre"))),
      section("v2", "Business and premium diagnostics", "Asset footprint, cache controls, offline sync and payment webhooks.", h("div", { class: "card stack" }, h("div", { class: "row wrap", style: { gap: "8px" } }, v2Password, v2Confirm), v2Status, v2Tools)),
      section("config", "Configuration", "Secrets are always hidden.", h("pre", { class: "dev-config" }, JSON.stringify(d.config, null, 2)), h("p", { class: "tiny muted" }, `AI: ${sys.ai ? `${sys.provider} · ${sys.model}` : "off"} · ${sys.platform} · process ${sys.pid}`))] },
  ];
  const bar = h("nav", { class: "dv2-tabs", role: "tablist", "aria-label": "Developer areas" });
  const panes = h("div", { class: "dv2-panes" });
  const built = new Map();
  const openTab = async (id, scrollTo = "") => {
    const t = TABS.find((x) => x.id === id) || TABS[0];
    store.set("tab", t.id);
    const u = new URL(location.href); u.searchParams.set("tab", t.id); history.replaceState(history.state, "", u);
    bar.querySelectorAll("button").forEach((b) => { const on = b.dataset.id === t.id; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); if (on) b.scrollIntoView({ inline: "center", block: "nearest" }); });
    for (const [k, el] of built) el.hidden = k !== t.id;
    if (!built.has(t.id)) {
      const pane = h("div", { class: "dv2-pane", role: "tabpanel" }, h("p", { class: "muted small" }, "Loading…"));
      built.set(t.id, pane); panes.append(pane);
      try { pane.replaceChildren(...(await t.build()).filter(Boolean)); } catch (e) { pane.replaceChildren(h("p", { class: "notice error" }, e.message)); }
    }
    if (scrollTo) requestAnimationFrame(() => document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  TABS.forEach((t) => bar.append(h("button", { type: "button", role: "tab", "data-id": t.id, onclick: () => openTab(t.id) }, icon(t.ic), t.label)));
  // jump to any tool
  const jumpIn = h("input", { class: "input dv2-find", type: "search", placeholder: "Jump to a tool: SQL, AI monitor, logs, schema…", "aria-label": "Jump to a tool" });
  const hits = h("div", { class: "dv2-hits", hidden: true });
  const SLUG = { "Live health": "dv-live", "System checks": "dv-checks", Jobs: "dv-jobs", Toolbox: "dv-toolbox", "Route speed": "dv-speed", "Live requests": "dv-feed", "Data the server sends": "dv-traffic", "AI monitor": "dv-aimon", "AI console": "dv-aiconsole", "Chat routing": "dv-aimon", "SQL console": "dv-sql", Schema: "dv-schema", "Database backups": "dv-db", Blueprint: "dv-blueprint", "Request builder": "dv-request", "API routes": "dv-routes", "Install an update": "dv-update", "Server log": "dv-log", "Who sees what": "dv-audience", "See what learners see": "dv-viewas", Features: "dv-features", Configuration: "dv-config" };
  jumpIn.addEventListener("input", () => {
    const t = jumpIn.value.trim().toLowerCase();
    const found = t ? TABS.flatMap((x) => x.tools.map((tool) => [x, tool])).filter(([x, tool]) => `${tool} ${x.label}`.toLowerCase().includes(t)) : [];
    hits.hidden = !found.length;
    hits.replaceChildren(...found.slice(0, 8).map(([x, tool]) => h("button", { type: "button", onclick: () => { jumpIn.value = ""; hits.hidden = true; openTab(x.id, SLUG[tool]); } }, icon(x.ic), h("span", null, tool), h("small", null, x.label))));
  });
  main.replaceChildren(
    h("div", { class: "dv2-head" }, h("h2", { class: "page-title" }, icon("code"), " Developer"), h("small", { class: "muted" }, `v${sys.version} · ${sys.ai ? `${sys.provider} · ${sys.model}` : "AI off"} · up ${up(sys.uptime)}`)),
    h("div", { class: "dv2-findbox" }, jumpIn, hits),
    bar, panes);
  // v2.42 an update whose server code hasn't started yet: the new pages are here but their server answers aren't
  api.get("/api/admin/dev/live?limit=1", { noOffline: true }).catch((e) => {
    if (e.status !== 404) return;
    const restart = h("button", { class: "btn small", type: "button", onclick: async () => { restart.disabled = true; try { await api.post("/api/admin/dev/restart", {}); toast("Restarting… the page reloads in a few seconds."); setTimeout(() => location.reload(), 6000); } catch (er) { toast(er.message); restart.disabled = false; } } }, icon("refresh"), "Restart the server now");
    main.querySelector(".dv2-head")?.after(h("div", { class: "notice error stack" }, h("b", null, `The server is still running the older code (it says v${sys.version}).`), h("span", { class: "small" }, "The update's files are installed, but the server must restart to use them: the live health, AI monitor and schema tools need it. Restart below, or from cPanel → Setup Node.js App → Restart."), restart));
  });
  const want = new URLSearchParams(location.search).get("tab") || store.get("tab", "overview");
  openTab(want);
  poll(); loadAiTotals();
}
