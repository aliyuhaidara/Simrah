// v1.28 more of Administration → Developer: install an update from the phone (with rollback), restart, the data
// dashboard, the server log, a database backup, safe changes to data, an AI console and who sees each feature.
import { api } from "../api.js";
import { confirmDialog, fmtBytes, h, icon, toast } from "../ui.js";
import { hardRefresh } from "../main.js";

const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const TYPE_LABEL = { secondary: "Secondary", university: "University", tertiary: "Poly / college", professional: "Professional", both: "Work + study" };
const pct = (a, b) => (b ? Math.round((1 - a / b) * 100) : 0);

/** After a restart: waits for the new version to answer, then reloads into it. */
async function waitForRestart(note) {
  note.textContent = "Restarting… this page reloads by itself when the app is back.";
  const started = Date.now();
  const before = await fetch("/api/version", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
  await new Promise((r) => setTimeout(r, 2500));
  for (;;) {
    try {
      const v = await (await fetch("/api/version", { cache: "no-store" })).json();
      if (v.version && (v.version !== before.version || Date.now() - started > 12_000)) return hardRefresh(v.version);
    } catch { /* still starting */ }
    if (Date.now() - started > 90_000) { note.textContent = "The app hasn't come back yet. Restart it from cPanel → Setup Node.js App."; return; }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

/* ---------- install an update ---------- */
export async function updateSection() {
  const box = h("div", { class: "card stack dvt-update" });
  const draw = async () => {
    const d = await api.get("/api/admin/dev/update");
    const file = h("input", { type: "file", accept: ".gz,.tgz,application/gzip,application/x-gzip", class: "sr-only", id: "dvt-file" });
    const bar = h("div", { class: "du-prog", hidden: true }, h("i"));
    // v2.99 the button itself fills as the file goes up (css/craft.css)
    const pick = h("label", { class: "btn soft", for: "dvt-file" }, icon("upload"), h("span", null, "Choose the update file"));
    const idle = () => { bar.hidden = true; file.value = ""; pick.classList.remove("cx-prog", "cx-part"); pick.lastChild.textContent = "Choose the update file"; };
    const note = h("p", { class: "small muted", style: { margin: 0 } });
    file.addEventListener("change", () => {
      const f = file.files[0];
      if (!f) return;
      bar.hidden = false; pick.classList.add("cx-prog", "cx-part"); pick.style.setProperty("--cx-p", "0");
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/dev/update");
      xhr.setRequestHeader("content-type", "application/gzip");
      xhr.upload.onprogress = (e) => { if (!e.lengthComputable) return; const p = Math.round((e.loaded / e.total) * 100); bar.firstChild.style.width = `${p}%`; pick.style.setProperty("--cx-p", String(p / 100)); pick.lastChild.textContent = p < 100 ? `Uploading ${p}%` : "Checking the file…"; };
      xhr.onload = () => {
        let r = null;
        try { r = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status >= 200 && xhr.status < 300) draw();
        else { idle(); toast(r?.error || "That file couldn't be checked."); }
      };
      xhr.onerror = () => { idle(); toast("Upload failed. Check the connection."); };
      xhr.send(f);
    });
    const p = d.pending;
    const pendingCard = p ? h("div", { class: "dvt-pending" },
      h("p", { class: "dvt-ver" }, h("b", null, p.current), icon("next"), h("b", null, p.version)),
      h("p", { class: "small", style: { margin: 0 } }, `${p.changed} file${p.changed === 1 ? "" : "s"} changed · ${p.added} new · ${fmtBytes(p.bytes)}`),
      p.version === p.current ? h("p", { class: "small muted", style: { margin: 0 } }, "Same version as the one installed: installing it again puts back any file that differs.") : null,
      p.older ? h("p", { class: "notice error small" }, "This is an older version than the one installed. Install it only if you mean to go back.") : null,
      p.notes ? h("details", null, h("summary", null, "What's in it"), h("pre", { class: "dev-config" }, p.notes)) : null,
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("button", { class: "btn", type: "button", onclick: async (e) => {
          if (!(await confirmDialog(`Install ${p.version}?`, "A copy of every file it replaces is kept, so you can roll back. The app restarts, and learners' screens refresh by themselves.", "Install and restart"))) return;
          e.target.disabled = true;
          try { const r = await api.post("/api/admin/dev/update/apply", {}); toast(`Installed ${r.entry.to}`); if (r.restarting) waitForRestart(note); else { note.textContent = r.note; draw(); } } catch (err) { e.target.disabled = false; toast(err.message); }
        } }, icon("download"), "Install and restart"),
        h("button", { class: "btn ghost", type: "button", onclick: async () => { await api.post("/api/admin/dev/update/cancel", {}); draw(); } }, "Cancel"))) : null;
    const history = d.history.length ? h("div", { class: "dvt-history" }, h("small", { class: "muted" }, "Installed from here"),
      d.history.slice(0, 8).map((x) => h("div", { class: "dvt-hist" },
        h("span", { class: "grow" }, h("b", null, x.kind === "rollback" ? `Rolled back ${x.from} → ${x.to}` : `${x.from} → ${x.to}`), h("small", null, `${when(x.at)}${x.by ? ` · ${x.by}` : ""}${x.kind === "update" ? ` · ${x.changed} changed, ${x.added} new` : ""}`)),
        x.canRollback ? h("button", { class: "btn ghost small", type: "button", onclick: async (e) => {
          if (!(await confirmDialog(`Roll back to ${x.from}?`, `The files go back to how they were before ${x.to} was installed, and the app restarts. Learners' data isn't touched.`, "Roll back", "hold"))) return;
          e.target.disabled = true;
          try { const r = await api.post(`/api/admin/dev/update/rollback/${encodeURIComponent(x.id)}`, {}); toast(`Back on ${r.entry.to}`); if (r.restarting) waitForRestart(note); else { note.textContent = r.note; draw(); } } catch (err) { e.target.disabled = false; toast(err.message); }
        } }, icon("history"), "Roll back") : null))) : null;
    const restart = h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Restart the app");
    restart.addEventListener("click", async () => {
      if (!(await confirmDialog("Restart the app?", "It takes a few seconds. Anyone in the middle of something just sees it reload.", "Restart"))) return;
      try { const r = await api.post("/api/admin/dev/restart", {}); if (r.restarting) waitForRestart(note); else toast(r.note); } catch (e) { toast(e.message); }
    });
    box.replaceChildren(
      h("div", { class: "row between wrap", style: { gap: "8px" } },
        h("div", null, h("b", null, `Running ${d.running}`), d.onDisk !== d.running ? h("small", { class: "muted", style: { display: "block" } }, `Files on the server are ${d.onDisk}: restart to use them.`) : null),
        restart),
      p ? pendingCard : h("div", { class: "stack" },
        h("p", { class: "small muted", style: { margin: 0 } }, "Choose the learn-with-simrah-…-update.tar.gz file. It's checked first and nothing changes until you press Install. No cPanel or Terminal needed."),
        pick, file, bar),
      note, history);
  };
  await draw().catch((e) => box.replaceChildren(h("p", { class: "notice error small" }, e.message)));
  return box;
}

/* ---------- the data dashboard ---------- */
export async function trafficSection() {
  const box = h("div", { class: "card stack" });
  try {
    const t = await api.get("/api/admin/dev/traffic");
    const tile = (label, x) => h("div", { class: "stat-tile" }, h("span", { class: "st-label" }, label), h("b", { class: "st-value" }, fmtBytes(x.sent)), h("small", { class: "st-note" }, `${pct(x.sent, x.raw)}% saved · ${x.requests.toLocaleString()} requests`));
    const max = Math.max(1, ...t.days.map((d) => d.sent));
    box.replaceChildren(
      h("div", { class: "stat-row" }, tile("Today", t.today), tile("7 days", t.week), tile("30 days", t.month),
        h("div", { class: "stat-tile" }, h("span", { class: "st-label" }, "Per learner today"), h("b", { class: "st-value" }, t.learners ? fmtBytes(t.today.sent / t.learners) : "–"), h("small", { class: "st-note" }, `${t.learners} learner${t.learners === 1 ? "" : "s"} today`))),
      t.days.length > 1 ? h("div", { class: "du-bars", style: { height: "90px" } }, t.days.map((d) => h("div", { class: "du-bar", title: `${d.day}: ${fmtBytes(d.sent)}` }, h("i", { style: { height: `${Math.max(3, Math.round((d.sent / max) * 100))}%` } }), h("small", null, String(Number(d.day.slice(8))))))) : null,
      t.routes.length ? h("div", { class: "dev-table" }, h("table", { class: "table" },
        h("thead", null, h("tr", null, h("th", null, "What (7 days)"), h("th", null, "Requests"), h("th", null, "Sent"), h("th", null, "Saved"))),
        h("tbody", null, t.routes.map((r) => h("tr", null, h("td", null, r.route), h("td", null, r.requests.toLocaleString()), h("td", null, fmtBytes(r.sent)), h("td", null, `${pct(r.sent, r.raw)}%`)))))) : h("p", { class: "muted small" }, "Nothing counted yet. Figures appear a minute after learners use the app."),
      h("p", { class: "tiny muted", style: { margin: 0 } }, "What the server sent. Each learner sees their own figure in Me → My data and offline."));
  } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
  return box;
}

/* ---------- on-demand system checks ---------- */
export async function diagnosticsSection() {
  const box = h("div", { class: "card stack" });
  const results = h("div", { class: "dvt-checks", role: "status", "aria-live": "polite" });
  const note = h("small", { class: "muted" }, "Run checks when something seems wrong. They read system status and SQLite integrity; they do not change learner records.");
  const run = h("button", { class: "btn soft", type: "button" }, icon("shield"), "Run system checks");
  run.addEventListener("click", async () => {
    run.disabled = true;
    results.replaceChildren(h("p", { class: "muted small" }, "Checking the database and server…"));
    try {
      const d = await api.post("/api/admin/dev/diagnostics", {});
      note.textContent = `Checked ${when(d.checkedAt)} · ${d.elapsedMs} ms · ${d.summary.passed} passed · ${d.summary.warnings} warnings · ${d.summary.failed} failed`;
      results.replaceChildren(...d.checks.map((c) => h("div", { class: `dvt-check ${c.status}` },
        h("span", { class: "dvt-check-icon" }, icon(c.status === "ok" ? "check" : c.status === "fail" ? "x" : c.status === "warn" ? "flag" : "help")),
        h("div", { class: "grow" }, h("b", null, c.label), h("small", { class: "muted", style: { display: "block" } }, c.detail),
          c.freeBytes !== undefined ? h("small", { class: "tiny muted" }, `${fmtBytes(c.freeBytes)} free of ${fmtBytes(c.totalBytes)}`) : null,
          c.failed24h ? h("small", { class: "tiny muted" }, `${c.failed24h} failed job${c.failed24h === 1 ? "" : "s"} in the last 24 hours`) : null))));
    } catch (e) { results.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
    finally { run.disabled = false; }
  });
  box.replaceChildren(h("div", { class: "row between wrap", style: { gap: "8px" } }, h("div", { class: "stack", style: { gap: "4px" } }, h("b", null, "Read-only health report"), note), run), results);
  return box;
}

/* ---------- the server log ---------- */
export function logSection() {
  let level = "all", timer = 0;
  const q = h("input", { class: "input", type: "search", placeholder: "Search the log" });
  const list = h("div", { class: "dvt-log" });
  const counts = h("small", { class: "muted" });
  const exportErrors = h("button", { class: "btn ghost small", type: "button", title: "Export retained application errors, including server-side HTTP 5xx failures, as JSON" }, icon("download"), "Export errors");
  exportErrors.addEventListener("click", async () => {
    exportErrors.disabled = true;
    try {
      const search = q.value.trim();
      const r = await api.get(`/api/admin/dev/logs?level=error&limit=600&q=${encodeURIComponent(search)}`);
      if (!r.lines.length) return toast("There are no matching errors to export.");
      const report = {
        app: "Simrah",
        exportedAt: new Date().toISOString(),
        filter: { level: "error", search: search || null },
        entries: r.lines.map(({ at, level, message }) => ({ at, level, message })),
      };
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `simrah-server-errors-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(`Exported ${r.lines.length} retained error entr${r.lines.length === 1 ? "y" : "ies"}.`);
    } catch (e) { toast(e.message); }
    finally { exportErrors.disabled = false; }
  });
  const load = async () => {
    try {
      const r = await api.get(`/api/admin/dev/logs?level=${level}&q=${encodeURIComponent(q.value)}`);
      counts.textContent = `${r.total} lines kept · ${r.counts.error || 0} errors · ${r.counts.slow || 0} slow · ${r.counts.warn || 0} warnings`;
      list.replaceChildren(...(r.lines.length ? r.lines.map((l) => h("div", { class: `dvt-line ${l.level}` }, h("span", { class: "dvt-at" }, when(l.at)), h("b", null, l.level), h("code", null, l.message))) : [h("p", { class: "muted small" }, "Nothing here.")]));
    } catch (e) { list.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
  };
  const seg = h("div", { class: "seg" }, [["all", "All"], ["error", "Errors"], ["slow", "Slow"], ["warn", "Warnings"], ["log", "Messages"]].map(([v, l]) => {
    const b = h("button", { type: "button", class: v === level ? "on" : "" }, l);
    b.addEventListener("click", () => { level = v; for (const x of seg.children) x.classList.toggle("on", x === b); load(); });
    return b;
  }));
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 300); });
  const live = h("input", { type: "checkbox" });
  let liveTimer = 0;
  live.addEventListener("change", () => { clearInterval(liveTimer); if (live.checked) liveTimer = setInterval(() => (list.isConnected ? load() : clearInterval(liveTimer)), 5000); });
  const clear = h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Clear the log?", "The lines kept in memory are removed.", "Clear", true)) { await api.del("/api/admin/dev/logs"); load(); } } }, icon("trash"), "Clear");
  load();
  return h("div", { class: "card stack" }, seg, q,
    h("div", { class: "row between wrap", style: { gap: "8px" } }, counts, h("div", { class: "row wrap", style: { gap: "8px" } }, h("label", { class: "check-row" }, live, h("span", null, "Live")), h("button", { class: "btn ghost small", type: "button", onclick: load }, icon("refresh"), "Refresh"), exportErrors, clear)),
    list);
}

/* ---------- the database ---------- */
export function databaseSection() {
  const sql = h("textarea", { class: "input dev-sql", rows: 3, spellcheck: "false", placeholder: "UPDATE users SET daily_goal = 20 WHERE email = 'learner@example.com'" });
  const out = h("div");
  const confirmBox = h("input", { class: "input", placeholder: "Type APPLY", hidden: true, autocomplete: "off" });
  const tryBtn = h("button", { class: "btn soft", type: "button" }, icon("eye"), "Try it (nothing changes)");
  const applyBtn = h("button", { class: "btn danger", type: "button", hidden: true }, icon("check"), "Apply");
  sql.addEventListener("input", () => { applyBtn.hidden = confirmBox.hidden = true; out.replaceChildren(); });
  tryBtn.addEventListener("click", async () => {
    try {
      const r = await api.post("/api/admin/dev/sql-write", { sql: sql.value });
      out.replaceChildren(h("p", { class: "small" }, `This would change ${r.changes} row${r.changes === 1 ? "" : "s"}. Nothing has changed yet.`));
      applyBtn.hidden = confirmBox.hidden = false;
      confirmBox.value = "";
    } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
  });
  applyBtn.addEventListener("click", async () => {
    if (confirmBox.value.trim() !== "APPLY") return toast("Type APPLY to confirm.");
    applyBtn.disabled = true;
    try {
      const r = await api.post("/api/admin/dev/sql-write", { sql: sql.value, apply: true, confirm: "APPLY" });
      out.replaceChildren(h("p", { class: "notice small" }, `Done: ${r.changes} row${r.changes === 1 ? "" : "s"} changed. A copy of the database from just before is kept on the server (${r.backup}).`));
      applyBtn.hidden = confirmBox.hidden = true;
    } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { applyBtn.disabled = false; }
  });
  return h("div", { class: "card stack" },
    h("div", { class: "row between wrap", style: { gap: "8px" } },
      h("span", { class: "small" }, h("b", null, "Back up: "), "a full copy of the database, to keep somewhere safe."),
      h("a", { class: "btn soft small", href: "/api/admin/dev/backup", download: "" }, icon("download"), "Download backup")),
    h("hr"),
    h("p", { class: "small", style: { margin: 0 } }, h("b", null, "Change data: "), "one INSERT, UPDATE, DELETE or REPLACE. It is tried first and undone, so you see how many rows it would change. Applying keeps a copy of the database from just before."),
    sql, h("div", { class: "row wrap", style: { gap: "8px" } }, tryBtn, confirmBox, applyBtn), out);
}

/* ---------- the AI console ---------- */
export async function aiSection() {
  const box = h("div", { class: "card stack" });
  let d;
  try { d = await api.get("/api/admin/dev/ai"); } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); return box; }
  const prompt = h("textarea", { class: "input", rows: 3, placeholder: "Ask the AI engine anything, e.g. Explain double entry to a JSS 3 student in three sentences." });
  const fast = h("input", { type: "checkbox" });
  const out = h("div");
  const send = h("button", { class: "btn", type: "button", disabled: !d.on }, icon("send"), "Send");
  send.addEventListener("click", async () => {
    if (!prompt.value.trim()) return toast("Write a prompt first.");
    send.disabled = true;
    out.replaceChildren(h("p", { class: "muted small" }, "Waiting for the AI…"));
    try {
      const r = await api.post("/api/admin/dev/ai", { prompt: prompt.value, fast: fast.checked });
      out.replaceChildren(h("p", { class: "tiny muted" }, `${r.model} · ${(r.ms / 1000).toFixed(1)} s`), h("div", { class: "dvt-ai" }, r.text));
    } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { send.disabled = false; }
  });
  box.replaceChildren(
    h("p", { class: "small", style: { margin: 0 } }, d.on ? `${d.provider} · ${d.model}${d.fast ? ` (fast: ${d.fast})` : ""} · today ${d.today.calls} calls, ${d.today.failed} failed` : "The AI engine isn't set up."),
    prompt,
    h("div", { class: "row between wrap", style: { gap: "8px" } }, h("label", { class: "check-row" }, fast, h("span", null, "Use the fast model")), send),
    out,
    d.recent.length ? h("details", null, h("summary", null, "The last 30 AI calls"), h("div", { class: "dev-table" }, h("table", { class: "table" },
      h("thead", null, h("tr", null, ["When", "Task", "Model", "In", "Out", "Result"].map((c) => h("th", null, c)))),
      h("tbody", null, d.recent.map((r) => h("tr", null, h("td", null, when(r.created_at)), h("td", null, r.purpose), h("td", null, r.model), h("td", null, String(r.input_tokens)), h("td", null, String(r.output_tokens)), h("td", { title: r.error || "" }, r.ok ? "ok" : `failed: ${(r.error || "").slice(0, 60)}`))))))) : null);
  return box;
}

/* ---------- who sees each feature ---------- */
export async function audienceSection() {
  const box = h("div", { class: "card stack" });
  let d;
  try { d = await api.get("/api/admin/dev/audience"); } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); return box; }
  const sel = Object.fromEntries(d.features.map((f) => [f.id, new Set(d.audience[f.id] || d.types)]));
  const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try { await api.put("/api/admin/dev/audience", Object.fromEntries(Object.entries(sel).map(([k, s]) => [k, [...s]]))); toast("Saved. Learners see it on their next screen."); } catch (e) { toast(e.message); } finally { save.disabled = false; }
  });
  const limited = Object.keys(d.audience).length;
  box.replaceChildren(h("details", { class: "dvt-aud-wrap" },
    h("summary", null, h("b", null, limited ? `${limited} feature${limited === 1 ? "" : "s"} limited to some learners` : "Every feature is for every kind of learner"), h("small", { class: "muted", style: { display: "block" } }, "Tap to choose who sees each part of the app")),
    h("p", { class: "small muted", style: { margin: 0 } }, "These switches control learner modules only. Business accounts use the separate business workspace and never receive learner navigation. Manage business subscriptions and individual business features from the account profile in Administration → Learners. Administrators can open all business tools. Global learner feature switches are in App settings."),
    ...d.features.map((f) => h("div", { class: "dvt-aud" }, h("b", null, f.label),
      h("div", { class: "chips" }, d.types.map((t) => {
        const c = h("button", { type: "button", class: "chip" + (sel[f.id].has(t) ? " on" : "") }, TYPE_LABEL[t] || t);
        c.addEventListener("click", () => { const s = sel[f.id]; if (s.has(t)) { if (s.size === 1) return toast("Leave at least one, or switch the feature off in App settings."); s.delete(t); } else s.add(t); c.classList.toggle("on", s.has(t)); });
        return c;
      })))),
    save));
  return box;
}

/** The new sections, in the order they appear on the Developer page. */
export async function devToolsSections() {
  const title = (_ico, t) => h("h3", { class: "section-title" }, t);
  const [update, diagnostics, traffic, ai, audience] = await Promise.all([updateSection(), diagnosticsSection(), trafficSection(), aiSection(), audienceSection()]);
  return [
    title("download", "Install an update"), update,
    title("shield", "System checks"), diagnostics,
    title("chart", "Data the server sends"), traffic,
    title("file", "Server log"), logSection(),
    title("database", "Database"), databaseSection(),
    title("sparkle", "AI console"), ai,
    title("group", "Who sees what"), audience,
  ];
}
