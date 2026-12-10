// v1.34 more of Administration → Developer: the toolbox (Modules, Customise, Integrations), saved queries with emailed
// reports, how fast each route answers, an API explorer, and the app's blueprint (export, import, undo).
import { api } from "../api.js";
import { confirmDialog, h, icon, modal, toast } from "../ui.js";
import { refreshUser } from "../main.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never");
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function toolbox() {
  const tile = (href, ic, title, sub) => h("a", { class: "card flat dv-tool", href, "data-link": "" }, h("span", { class: "tt-ico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), h("small", { class: "muted" }, sub)), icon("next"));
  return h("div", { class: "dv-tools" },
    tile("/admin/modules", "puzzle", "Modules", "Build new parts of the app from blocks: pages, quizzes, forms, countdowns, AI boxes"),
    tile("/admin/home", "home", "Home screen", "What learners see on Home, and in what order"), // v1.43
    tile("/admin/customize", "palette", "Customise", "Your own CSS, rename anything, gradual roll-outs, beta testers"),
    tile("/admin/code", "code", "Code & files", "Change the app's code, pages and pictures (with the AI), packages, data folder, database restore"), // v1.42
    tile("/admin/services", "key", "Keys & services", "AI provider, models and keys, voice, Paystack, email, WhatsApp"), // v1.41
    tile("/admin/env", "sliders", "Server settings", "Every setting from cPanel's Setup Node.js App, and new ones"), // v1.42
    tile("/admin/integrations", "globe", "Integrations", "Webhooks, API keys, live Google Sheets"));
}

/** Saved queries, under the SQL console. `show(r)` draws a result in the console's output. */
export function savedQueries({ sqlBox, show }) {
  const box = h("div", { class: "stack" });
  const edit = async (q = null) => {
    const name = h("input", { class: "input", value: q?.name || "", placeholder: "e.g. New learners this week" });
    const sql = h("textarea", { class: "input dev-sql", rows: 4, spellcheck: "false" }, q?.sql || sqlBox.value);
    const every = h("select", { class: "input" }, [["off", "Don't email it"], ["daily", "Email it every day"], ["weekly", "Email it every week"]].map(([v, l]) => h("option", { value: v, selected: (q?.every || "off") === v }, l)));
    const day = h("select", { class: "input", hidden: (q?.every || "off") !== "weekly" }, DAYS.map((d, i) => h("option", { value: i, selected: (q?.day ?? 1) === i }, d)));
    const hour = h("select", { class: "input" }, Array.from({ length: 24 }, (_, i) => h("option", { value: i, selected: (q?.hour ?? 7) === i }, `${String(i).padStart(2, "0")}:00`)));
    const to = h("input", { class: "input", value: q?.to || "", placeholder: "you@example.com, team@example.com" });
    every.addEventListener("change", () => (day.hidden = every.value !== "weekly"));
    const ok = await modal(q ? "Change saved query" : "Save this query", h("div", { class: "stack" },
      h("label", { class: "field" }, h("span", null, "Name"), name), h("label", { class: "field" }, h("span", null, "Query (reads only)"), sql),
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "Report"), every), h("label", { class: "field" }, h("span", null, "Day"), day), h("label", { class: "field" }, h("span", null, "Time (Nigeria)"), hour)),
      h("label", { class: "field" }, h("span", null, "Email to"), to, h("small", { class: "muted" }, "The result comes as a spreadsheet (CSV). Needs email set up on the server."))),
    [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }]);
    if (!ok) return;
    try {
      const body = { name: name.value, sql: sql.value, every: every.value, day: Number(day.value), hour: Number(hour.value), to: to.value };
      q ? await api.put(`/api/admin/dev/queries/${q.id}`, body) : await api.post("/api/admin/dev/queries", body);
      toast("Saved"); draw();
    } catch (e) { toast(e.message); }
  };
  const draw = async () => {
    let list = [];
    try { list = (await api.get("/api/admin/dev/queries")).queries; } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); return; }
    box.replaceChildren(
      h("div", { class: "row between wrap" }, h("b", null, "Saved queries"), h("button", { class: "btn ghost small", type: "button", onclick: () => edit() }, icon("saved"), "Save the query above")),
      list.length ? h("ul", { class: "dv-queries" }, list.map((q) => h("li", null,
        h("button", { class: "dv-q-run", type: "button", title: q.sql, onclick: async () => { sqlBox.value = q.sql; try { show(await api.post(`/api/admin/dev/queries/${q.id}/run`, {})); } catch (e) { toast(e.message); } } },
          icon("play"), h("span", null, h("b", null, q.name), h("small", { class: "muted" }, q.every === "off" ? "Run it with one tap" : `${q.every === "daily" ? "Every day" : `Every ${DAYS[q.day]}`} at ${String(q.hour).padStart(2, "0")}:00 to ${q.to} · last sent ${when(q.lastRun)}${q.lastError ? ` · ${q.lastError}` : ""}`))),
        h("span", { class: "row" },
          h("a", { class: "icon-btn", href: `/api/admin/dev/queries/${q.id}/csv`, download: "", "aria-label": "Download (CSV)", title: "Download (CSV)" }, icon("download")),
          q.to ? h("button", { class: "icon-btn", type: "button", "aria-label": "Email it now", title: "Email it now", onclick: async () => { try { const r = await api.post(`/api/admin/dev/queries/${q.id}/send`, {}); toast(`Sent ${r.rows} rows to ${r.to}`); draw(); } catch (e) { toast(e.message); } } }, icon("mail")) : null,
          h("button", { class: "icon-btn", type: "button", "aria-label": "Change", onclick: () => edit(q) }, icon("pencil")),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: async () => { if (await confirmDialog(`Remove "${q.name}"?`, "The query and its report are removed.", "Remove", true)) { await api.del(`/api/admin/dev/queries/${q.id}`); draw(); } } }, icon("trash")))))) : h("p", { class: "small muted", style: { margin: 0 } }, "Save a query you use often to run it with one tap, download it, or have it emailed to you every day or week."));
  };
  draw();
  return box;
}

export function speedSection() {
  const box = h("div", { class: "card stack" });
  const filter = h("input", { class: "input", type: "search", placeholder: "Filter, e.g. deen" });
  let data = null;
  const table = h("div", { class: "dev-table" });
  const drawTable = () => {
    const f = filter.value.toLowerCase();
    const rows = data.routes.filter((r) => !f || r.route.toLowerCase().includes(f)).slice(0, 60);
    table.replaceChildren(rows.length ? h("table", { class: "table dv-speed" },
      h("thead", null, h("tr", null, ["Route", "Calls", "Typical", "Slow (95%)", "Slowest", "Errors"].map((c) => h("th", null, c)))),
      h("tbody", null, rows.map((r) => h("tr", { class: r.p95 > 2000 ? "slow" : r.p95 > 800 ? "meh" : "" }, h("td", null, h("code", null, r.route)), h("td", null, r.n), h("td", null, `${r.p50} ms`), h("td", null, `${r.p95} ms`), h("td", null, `${r.max} ms`), h("td", null, r.errors || ""))))) : h("p", { class: "muted small" }, "Nothing yet."));
  };
  const load = async () => {
    try { data = await api.get("/api/admin/dev/perf"); } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); return; }
    box.replaceChildren(
      h("div", { class: "row between wrap" }, h("small", { class: "muted" }, `Since ${when(data.since)}, slowest overall first. Red: 1 in 20 calls takes over 2 seconds.`),
        h("span", { class: "row", style: { gap: "6px" } }, h("button", { class: "btn ghost small", type: "button", onclick: load }, icon("refresh"), "Refresh"), h("button", { class: "btn ghost small", type: "button", onclick: async () => { await api.del("/api/admin/dev/perf"); load(); } }, "Start again"))),
      filter, table);
    drawTable();
  };
  filter.addEventListener("input", () => data && drawTable());
  load();
  return box;
}

/** Tap a GET route in the list to see what it answers (routes without :parts only). */
export function tryRoute(path) {
  const out = h("pre", { class: "dev-config" }, "Loading…");
  modal(`GET ${path}`, out, [{ label: "Close", value: true }]);
  fetch(path, { credentials: "same-origin" }).then(async (r) => { const t = await r.text(); let body = t; try { body = JSON.stringify(JSON.parse(t), null, 2); } catch { /* text */ } out.textContent = `${r.status} ${r.statusText} · ${t.length.toLocaleString()} bytes\n\n${body.slice(0, 40000)}`; }).catch((e) => (out.textContent = e.message));
}

export function blueprintSection() {
  const box = h("div", { class: "card stack" });
  const file = h("input", { type: "file", accept: ".json,application/json", class: "sr-only", id: "bp-file" });
  const result = h("div");
  file.addEventListener("change", async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    let bp;
    try { bp = JSON.parse(await f.text()); } catch { return toast("That isn't a blueprint file."); }
    try {
      const p = await api.post("/api/admin/dev/blueprint/preview", bp);
      const withModules = h("input", { type: "checkbox", checked: true });
      const typed = h("input", { class: "input", placeholder: "Type IMPORT" });
      const ok = await modal("Import this blueprint?", h("div", { class: "stack" },
        h("p", { class: "small", style: { margin: 0 } }, `From ${p.from || "an app"} ${p.appVersion ? `(version ${p.appVersion})` : ""}, saved ${when(p.at)}.`),
        p.changes.length ? h("div", null, h("b", { class: "small" }, `${p.changes.length} setting${p.changes.length === 1 ? "" : "s"} change:`), h("div", { class: "dn-chips wrap" }, p.changes.map((c) => h("span", { class: "chip" }, `${c.key}${c.kind === "new" ? " (new)" : ""}`)))) : h("p", { class: "small muted" }, "No settings change."),
        p.modules.length ? h("div", null, h("b", { class: "small" }, `${p.modules.length} module${p.modules.length === 1 ? "" : "s"}:`), h("div", { class: "dn-chips wrap" }, p.modules.map((m) => h("span", { class: "chip" }, `${m.name} (${m.kind === "new" ? "added" : "replaced"})`))), h("label", { class: "check-row" }, withModules, h("span", null, "Import the modules too"))) : null,
        h("p", { class: "tiny muted", style: { margin: 0 } }, "A copy of your set-up as it is now is kept first, so you can undo it below. Keys and passwords you have now are kept."), typed),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Import", class: "danger", value: true }]);
      if (!ok) return;
      const r = await api.post("/api/admin/dev/blueprint/apply", { blueprint: bp, modules: withModules.checked, confirm: typed.value.trim().toUpperCase() });
      toast(`Imported: ${r.changes.length} settings, ${r.modules.length} modules`);
      await refreshUser();
      draw();
    } catch (e) { toast(e.message); }
  });
  const draw = async () => {
    let backups = [];
    try { backups = (await api.get("/api/admin/dev/blueprint?view=1")).backups; } catch { /* fine */ }
    result.replaceChildren(backups.length ? h("div", { class: "dvt-history" }, h("small", { class: "muted" }, "Copies kept before an import"), backups.map((b) => h("div", { class: "dvt-hist" },
      h("span", { class: "grow" }, h("b", null, b.replace(/^before-import-|\.json$/g, "").replace(/T(\d\d)-(\d\d)-(\d\d)/, " $1:$2"))),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog("Put this set-up back?", "Settings go back to how they were before that import. Modules from that time are put back too (modules added since stay).", "Put it back"))) return; try { await api.post(`/api/admin/dev/blueprint/restore/${encodeURIComponent(b)}`, {}); toast("Put back"); await refreshUser(); draw(); } catch (e) { toast(e.message); } } }, icon("history"), "Undo to this")))) : null);
  };
  box.append(
    h("p", { class: "small muted", style: { margin: 0 } }, "Everything you have set up, in one file: features and who sees them, roll-outs, Simrah's character and engine, added helpers, the look, your stylesheet and word changes, the announcement, contact details, knowledge, allowances, plans and prices, alerts, certificates, My Deen, saved queries and every module. No learners or their data, and no keys or passwords. Keep a copy before a big change, or move a set-up to a second installation."),
    h("div", { class: "row wrap", style: { gap: "8px" } }, h("a", { class: "btn soft", href: "/api/admin/dev/blueprint", download: "" }, icon("download"), "Download the blueprint"), h("label", { class: "btn ghost", for: "bp-file" }, icon("upload"), "Import a blueprint"), file),
    result);
  draw();
  return box;
}
