// v1.42 Administration → Developer → Code & files: the app's own files changed from the app (with the AI's help if
// wanted), the history of every change with undo, npm packages, the data folder and database restore. Server code
// takes effect after a restart; pages and styles after Publish. A change that stops the app from starting is put
// back by itself (safe start).
import { api } from "../api.js";
import { confirmDialog, fmtBytes, h, icon, toast } from "../ui.js";
import { restartButton, withUnlock } from "./devUnlock.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");
const ACTION = { edit: "Changed", create: "Added", delete: "Deleted", upload: "Uploaded", undo: "Undid", publish: "Published", package: "Packages" };

/** Lines added and removed between two texts (common start and end trimmed, then a longest-common-subsequence). */
function lineDiff(a, b) {
  const x = a.split("\n"), y = b.split("\n");
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const xm = x.slice(s, x.length - e), ym = y.slice(s, y.length - e);
  if (xm.length * ym.length > 2_500_000) return null;
  const n = xm.length, m = ym.length;
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = xm[i] === ym[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  if (s) out.push({ t: "same", line: s, text: x[s - 1] });
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && xm[i] === ym[j]) { i++; j++; continue; }
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) out.push({ t: "add", line: s + j + 1, text: ym[j++] });
    else out.push({ t: "del", line: s + i + 1, text: xm[i++] });
  }
  return out;
}
function diffView(a, b) {
  const d = lineDiff(a, b);
  if (!d) return h("p", { class: "small muted" }, "Too many changes to show side by side.");
  const changes = d.filter((l) => l.t !== "same");
  if (!changes.length) return h("p", { class: "small muted" }, "No changes.");
  return h("div", { class: "code-diff" },
    h("p", { class: "tiny muted" }, `${changes.filter((l) => l.t === "add").length} line(s) added, ${changes.filter((l) => l.t === "del").length} removed`),
    h("pre", null, changes.slice(0, 600).map((l) => h("div", { class: l.t }, h("span", { class: "ln" }, String(l.line)), `${l.t === "add" ? "+ " : "- "}${l.text}`))));
}

export async function adminCode({ main, setTitle }) {
  setTitle("Code & files", "/admin/dev");
  main.className = "main wide admin-page";
  main.dataset.norename = "";
  let tab = new URLSearchParams(location.search).get("tab") || "code";
  let d = await api.get("/api/admin/code/tree");
  const body = h("div", { class: "stack" });

  /* ---------- what waits for a restart, and safe start ---------- */
  function topBar() {
    const p = d.pending;
    const out = [];
    if (d.safe.lastRevert && Date.now() - Date.parse(d.safe.lastRevert.at) < 7 * 86400_000) {
      out.push(h("div", { class: "notice error stack" },
        h("b", null, `On ${when(d.safe.lastRevert.at)} the app didn't start after a change, so it was put back by itself.`),
        h("small", null, `Changes undone: ${(d.safe.lastRevert.labels || []).join("; ") || "—"}`),
        d.safe.lastRevert.error ? h("details", null, h("summary", { class: "small" }, "What went wrong"), h("pre", { class: "dev-config" }, d.safe.lastRevert.error)) : null,
        // v1.65.2 close the notice once it has been dealt with
        h("div", null, h("button", { class: "btn ghost small", type: "button", onclick: async (e) => { try { await api.post("/api/admin/safe/dismiss", {}); e.target.closest(".notice")?.remove(); d.safe.lastRevert = null; } catch (err) { toast(err.message); } } }, icon("check"), "Dismiss"))));
    }
    if (p.server.length || p.pages.length) {
      const note = h("input", { class: "input", placeholder: "What changed (goes in the changelog)", maxlength: 300 });
      const pub = h("button", { class: "btn small", type: "button" }, icon("refresh"), p.pages.length ? "Publish and restart" : "Restart to apply");
      pub.addEventListener("click", () => withUnlock(async () => {
        if (!(await confirmDialog(p.pages.length ? "Publish these changes?" : "Restart the app?", p.pages.length ? "The version goes up by one, so every phone fetches the new files, and the app restarts. Learners' screens refresh by themselves." : "The app restarts in a few seconds.", p.pages.length ? "Publish" : "Restart"))) return;
        pub.disabled = true;
        try {
          const r = await api.post("/api/admin/code/publish", { note: note.value });
          toast(r.version ? `Version ${r.version}. ${r.note}` : r.note);
          if (r.restarting) setTimeout(() => location.reload(), 6000);
        } catch (e) { toast(e.message); } finally { pub.disabled = false; }
      }));
      out.push(h("div", { class: "card flat stack" },
        h("b", { style: { display: "block" } }, "Waiting to take effect"),
        p.server.length ? h("small", { style: { display: "block" } }, `Server code (after a restart): ${p.server.join(", ")}`) : null,
        p.pages.length ? h("small", { style: { display: "block" } }, `Pages and styles (after Publish): ${p.pages.join(", ")}`) : null,
        p.pages.length ? note : null,
        d.restart === "manual" ? h("small", { class: "muted" }, "This server can't restart itself: restart it in cPanel → Setup Node.js App.") : pub));
    }
    return out;
  }

  /* ---------- code ---------- */
  let open = null; // { path, text, size, original }
  let filter = "";
  const area = h("textarea", { class: "input code-area", spellcheck: false, autocapitalize: "off", autocomplete: "off", wrap: "off", "aria-label": "File contents" });
  area.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); area.setRangeText("  ", area.selectionStart, area.selectionEnd, "end"); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveOpen(); }
  });
  const dirty = () => open && open.text !== null && area.value !== open.original;

  async function openFile(path) {
    if (dirty() && !(await confirmDialog("Leave without saving?", `Your changes to ${open.path} will be lost.`, "Leave", true))) return;
    try {
      const f = await api.get(`/api/admin/code/file?path=${encodeURIComponent(path)}`);
      open = { ...f, original: f.text };
      if (f.text !== null) area.value = f.text;
      draw();
    } catch (e) { toast(e.message); }
  }
  async function saveOpen(btn) {
    if (!open || open.text === null) return;
    await withUnlock(async () => {
      if (btn) btn.disabled = true;
      try {
        const r = await api.put("/api/admin/code/file", { path: open.path, text: area.value });
        open.original = area.value;
        d.pending = r.pending;
        toast(r.unchanged ? "No changes." : open.path.startsWith("public/") ? "Saved. Publish to send it to every phone." : "Saved. Restart to use it.");
        draw();
      } catch (e) { toast(e.message.split("\n")[0]); showProblem(e.message); } finally { if (btn) btn.disabled = false; }
    });
  }
  const problem = h("div");
  const showProblem = (msg) => problem.replaceChildren(msg ? h("pre", { class: "notice error small", style: { whiteSpace: "pre-wrap" } }, msg) : "");

  function aiPanel() {
    const ask = h("textarea", { class: "input", rows: 3, placeholder: open ? `What should change in ${open.path}? For example: add a "Share" button under the score.` : "" });
    const go = h("button", { class: "btn soft small", type: "button", disabled: !d.ai }, icon("sparkle"), "Write the change");
    const out = h("div", { class: "stack" });
    go.addEventListener("click", async () => {
      if (!ask.value.trim()) return toast("Say what to change.");
      go.disabled = true;
      out.replaceChildren(h("p", { class: "small muted" }, "The AI is writing the file… (up to a minute or two for a big file)"));
      try {
        const r = await api.post("/api/admin/code/ai", { path: open.path, instruction: ask.value, text: area.value });
        if (!r.text) { out.replaceChildren(h("p", { class: "notice small" }, r.summary)); return; }
        const use = h("button", { class: "btn small", type: "button" }, "Use this (then Save)");
        use.addEventListener("click", () => { area.value = r.text; out.replaceChildren(h("p", { class: "small" }, "Put in the editor. Read it over, then Save.")); });
        out.replaceChildren(
          r.summary ? h("p", { class: "small" }, r.summary) : null,
          r.problem ? h("pre", { class: "notice error small", style: { whiteSpace: "pre-wrap" } }, `The AI's version has a mistake, so it can't be saved as it is:\n${r.problem}`) : null,
          diffView(area.value, r.text), r.problem ? null : use);
      } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { go.disabled = false; }
    });
    return h("details", { class: "card flat" }, h("summary", null, icon("sparkle"), " Ask the AI to make a change"),
      h("div", { class: "stack", style: { marginTop: "8px" } }, d.ai ? null : h("p", { class: "small muted" }, "Set up the AI in Keys & services first."), ask, go, out));
  }

  function fileHistory() {
    const box = h("div", { class: "stack" });
    const det = h("details", { class: "card flat" }, h("summary", null, icon("history"), " Changes to this file"), box);
    det.addEventListener("toggle", async () => {
      if (!det.open) return;
      const { changes } = await api.get(`/api/admin/code/history?path=${encodeURIComponent(open.path)}`);
      box.replaceChildren(...(changes.length ? changes.map(changeRow) : [h("p", { class: "small muted" }, "Not changed from the app yet.")]));
    });
    return det;
  }

  function editor() {
    if (!open) return h("div", { class: "card flat" }, h("p", { class: "muted small", style: { margin: 0 } }, "Choose a file to read or change it, or add a new one."));
    const head = h("div", { class: "row between wrap", style: { gap: "8px" } },
      h("div", null, h("b", null, open.path), h("small", { class: "muted", style: { display: "block" } }, `${fmtBytes(open.size)} · ${open.path.startsWith("public/") ? "a page, style or picture: Publish to send it to phones" : "server code: restart to use it"}`)),
      h("div", { class: "row wrap", style: { gap: "6px" } },
        h("a", { class: "btn ghost small", href: `/api/admin/code/raw?path=${encodeURIComponent(open.path)}`, download: "" }, icon("download"), "Download"),
        replaceBtn(open.path),
        h("button", { class: "btn ghost small", type: "button", onclick: () => removeFile(open.path) }, icon("trash"), "Delete")));
    if (open.text === null) return h("div", { class: "card stack" }, head, h("p", { class: "small muted" }, "This file isn't text (or is very large), so it can't be edited here. Download it, or Replace it with a new one."), fileHistory());
    const save = h("button", { class: "btn small", type: "button" }, icon("check"), "Save");
    save.addEventListener("click", () => saveOpen(save));
    const revert = h("button", { class: "btn ghost small", type: "button", onclick: () => { area.value = open.original; showProblem(""); } }, "Undo my edits");
    showProblem("");
    return h("div", { class: "card stack" }, head, area, problem, h("div", { class: "row wrap", style: { gap: "8px" } }, save, revert, h("small", { class: "muted" }, "Ctrl+S saves. JavaScript and JSON are checked before saving.")), aiPanel(), fileHistory());
  }

  function replaceBtn(path) {
    const pick = h("input", { type: "file", hidden: true });
    pick.addEventListener("change", () => pick.files[0] && upload(path, pick.files[0]));
    return h("span", null, pick, h("button", { class: "btn ghost small", type: "button", onclick: () => pick.click() }, icon("upload"), "Replace"));
  }
  const upload = (path, file) => withUnlock(async () => {
    try {
      const r = await api.post(`/api/admin/code/upload?path=${encodeURIComponent(path)}`, file, { headers: { "content-type": "application/octet-stream" } });
      d = await api.get("/api/admin/code/tree");
      toast(`${r.path} saved.`);
      open = null;
      await openFile(r.path);
    } catch (e) { toast(e.message.split("\n")[0]); showProblem(e.message); }
  });
  const removeFile = (path) => withUnlock(async () => {
    if (!(await confirmDialog(`Delete ${path}?`, "A copy is kept in the history, so it can be put back.", "Delete", true))) return;
    try { await api.del(`/api/admin/code/file?path=${encodeURIComponent(path)}`); d = await api.get("/api/admin/code/tree"); open = null; draw(); toast("Deleted."); } catch (e) { toast(e.message); }
  });

  function fileList() {
    const search = h("input", { class: "input", type: "search", placeholder: "Find a file (e.g. views/me.js)", value: filter, "aria-label": "Find a file" });
    const list = h("div", { class: "code-files" });
    const fill = () => {
      const q = filter.toLowerCase();
      const hits = d.files.filter((f) => !q || f.path.toLowerCase().includes(q));
      list.replaceChildren(...hits.slice(0, 120).map((f) => h("button", { type: "button", class: open?.path === f.path ? "on" : "", title: fmtBytes(f.size), onclick: () => openFile(f.path) }, f.path)),
        hits.length > 120 ? h("small", { class: "muted" }, `${hits.length - 120} more: type more of the name.`) : h("small", { class: "muted" }, `${hits.length} file${hits.length === 1 ? "" : "s"}`));
    };
    search.addEventListener("input", () => { filter = search.value; fill(); });
    fill();
    const path = h("input", { class: "input", placeholder: "public/js/views/myPage.js", spellcheck: false });
    const pick = h("input", { type: "file", hidden: true });
    pick.addEventListener("change", () => { if (pick.files[0]) upload(path.value.trim() || `public/brand/${pick.files[0].name}`, pick.files[0]); });
    const create = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "New file");
    create.addEventListener("click", () => withUnlock(async () => {
      const p = path.value.trim();
      if (!p) return toast("Type where the file goes.");
      try { await api.put("/api/admin/code/file", { path: p, text: "" }); d = await api.get("/api/admin/code/tree"); open = null; await openFile(p); } catch (e) { toast(e.message); }
    }));
    return h("div", { class: "card stack" }, search, list,
      h("details", null, h("summary", { class: "small" }, "Add a file"),
        h("div", { class: "stack", style: { marginTop: "8px" } }, path,
          h("div", { class: "row wrap", style: { gap: "6px" } }, create, pick, h("button", { class: "btn ghost small", type: "button", onclick: () => pick.click() }, icon("upload"), "Upload a file")),
          h("small", { class: "muted" }, "Pictures and fonts go under public/ (for example public/brand/). A new page needs a route in public/js/main.js; the AI can add it."))));
  }

  /* ---------- history ---------- */
  function changeRow(c) {
    const undo = h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Put back");
    undo.addEventListener("click", () => withUnlock(async () => {
      if (!(await confirmDialog("Put this file back?", `${c.path} goes back to how it was before this change (${when(c.at)}).`, "Put back"))) return;
      try { const r = await api.post(`/api/admin/code/history/${c.id}/undo`); d.pending = r.pending; toast("Put back."); if (open?.path === c.path) { open = null; await openFile(c.path); } else draw(); } catch (e) { toast(e.message); }
    }));
    const look = h("button", { class: "btn ghost small", type: "button" }, "Compare");
    const out = h("div");
    look.addEventListener("click", async () => {
      try {
        const old = await api.get(`/api/admin/code/history/${c.id}`);
        const now = await api.get(`/api/admin/code/file?path=${encodeURIComponent(c.path)}`).catch(() => ({ text: "" }));
        out.replaceChildren(old.text === null || now.text === null ? h("p", { class: "small muted" }, "Not a text file.") : diffView(old.text, now.text ?? ""));
      } catch (e) { out.replaceChildren(h("p", { class: "small muted" }, e.message)); }
    });
    return h("div", { class: "card flat stack" },
      h("div", { class: "row between wrap", style: { gap: "6px" } },
        h("div", null, h("b", null, `${ACTION[c.action] || c.action} ${c.path}`), h("small", { class: "muted", style: { display: "block" } }, `${when(c.at)}${c.by ? ` · ${c.by}` : ""}${c.note ? ` · ${c.note}` : ""}`)),
        h("div", { class: "row", style: { gap: "6px" } }, c.action !== "package" ? look : null, c.action !== "package" ? undo : null)),
      out);
  }
  async function historyTab() {
    const { changes } = await api.get("/api/admin/code/history");
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Every change made here, newest first. Put back returns a file to how it was before that change (and can itself be put back). Installing an update or rolling one back is in Developer → Updates."),
      ...(changes.length ? changes.map(changeRow) : [h("p", { class: "muted" }, "No changes made from the app yet.")]));
  }

  /* ---------- packages ---------- */
  async function packagesTab() {
    let p = await api.get("/api/admin/code/packages");
    const box = h("div", { class: "stack" });
    const spec = h("input", { class: "input", placeholder: "Package name, e.g. dayjs or dayjs@1.11.13", spellcheck: false, autocapitalize: "off" });
    const add = h("button", { class: "btn small", type: "button" }, icon("plus"), "Add");
    const log = h("pre", { class: "dev-config", hidden: true });
    const fill = () => box.replaceChildren(...(p.list.length ? p.list.map((x) => h("div", { class: "card flat row between wrap", style: { gap: "8px" } },
      h("div", null, h("b", null, x.name), h("small", { class: "muted", style: { display: "block" } }, x.installed ? `${x.installed} installed (asks for ${x.want})` : `asks for ${x.want}, not installed`)),
      h("button", { class: "btn ghost small", type: "button", onclick: () => withUnlock(async () => {
        if (!(await confirmDialog(`Remove ${x.name}?`, "Code that uses it will stop working.", "Remove", true))) return;
        try { const r = await api.del(`/api/admin/code/packages?name=${encodeURIComponent(x.name)}`); p = r; log.hidden = false; log.textContent = r.log; fill(); } catch (e) { toast(e.message); }
      }) }, icon("trash"), "Remove"))) : [h("p", { class: "small muted" }, "No packages yet: the app runs on Node's own modules.")]));
    add.addEventListener("click", () => withUnlock(async () => {
      if (!spec.value.trim()) return toast("Type a package name.");
      add.disabled = true;
      log.hidden = false; log.textContent = "Installing…";
      try { const r = await api.post("/api/admin/code/packages", { spec: spec.value.trim() }); p = r; log.textContent = r.log || "Done."; spec.value = ""; fill(); toast("Added. Restart to use it."); } catch (e) { log.textContent = e.message; } finally { add.disabled = false; }
    }));
    fill();
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "New technology from npmjs.com, for code you or the AI write: import it by name in server code (src/) and restart. ", p.npm ? "This server has npm, so packages come with everything they need." : "This server has no npm, so only packages that need no others can be added here."),
      h("div", { class: "card stack" }, h("div", { class: "row", style: { gap: "8px" } }, spec, add), log), box);
  }

  /* ---------- data folder ---------- */
  let dir = "";
  async function dataTab() {
    const r = await api.get(`/api/admin/data/files?dir=${encodeURIComponent(dir)}`);
    const crumbs = h("div", { class: "row wrap", style: { gap: "4px" } }, h("button", { class: "chip", type: "button", onclick: () => { dir = ""; draw(); } }, "data"),
      ...dir.split("/").filter(Boolean).map((part, i, all) => h("button", { class: "chip", type: "button", onclick: () => { dir = all.slice(0, i + 1).join("/"); draw(); } }, part)));
    const pick = h("input", { type: "file", hidden: true, multiple: true });
    pick.addEventListener("change", () => withUnlock(async () => {
      for (const f of pick.files) {
        try { await api.post(`/api/admin/data/upload?path=${encodeURIComponent((dir ? dir + "/" : "") + f.name)}`, f, { headers: { "content-type": "application/octet-stream" } }); toast(`${f.name} uploaded.`); } catch (e) { toast(e.message); }
      }
      draw();
    }));
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "The app's own files: uploads, recordings, law texts, backups and logs. The keys file and the live database are looked after by the app (download the database from Developer → Back up)."),
      h("div", { class: "card stack" }, h("div", { class: "row between wrap", style: { gap: "8px" } }, crumbs, h("span", null, pick, h("button", { class: "btn soft small", type: "button", onclick: () => pick.click() }, icon("upload"), "Upload here"))),
        r.items.length ? h("div", { class: "code-data" }, r.items.map((it) => h("div", { class: "row between", style: { gap: "8px" } },
          it.dir ? h("button", { class: "linkish", type: "button", onclick: () => { dir = it.path; draw(); } }, icon("layers"), ` ${it.name}/`) : h("span", null, it.name, h("small", { class: "muted" }, ` · ${fmtBytes(it.size)} · ${when(it.at)}`)),
          h("span", { class: "row", style: { gap: "4px" } },
            !it.dir && !it.locked ? h("a", { class: "btn ghost small", href: `/api/admin/data/file?path=${encodeURIComponent(it.path)}`, download: "" }, icon("download")) : null,
            it.locked ? h("span", { class: "pill" }, "App only") : h("button", { class: "btn ghost small", type: "button", "aria-label": `Delete ${it.name}`, onclick: () => withUnlock(async () => {
              if (!(await confirmDialog(`Delete ${it.name}?`, it.dir ? "Only an empty folder can be deleted." : "It can't be brought back from here.", "Delete", "hold"))) return;
              try { await api.del(`/api/admin/data/file?path=${encodeURIComponent(it.path)}`); draw(); } catch (e) { toast(e.message); }
            }) }, icon("trash")))))) : h("p", { class: "small muted" }, "Empty.")));
  }

  /* ---------- database ---------- */
  async function databaseTab() {
    const r = await api.get("/api/admin/data/backups");
    const restore = (from, file) => withUnlock(async () => {
      if (!(await confirmDialog("Restore this database?", "Everything since that copy was made is replaced by it: accounts, courses, progress and settings. The current database is kept in backups first, so this can be undone the same way. The app restarts.", "Restore and restart", "hold"))) return;
      try {
        const out = from ? await api.post(`/api/admin/data/restore?from=${encodeURIComponent(from)}`) : await api.post("/api/admin/data/restore", file, { headers: { "content-type": "application/octet-stream" } });
        toast(out.note);
        if (out.restarting) setTimeout(() => location.reload(), 8000); else draw();
      } catch (e) { toast(e.message); }
    });
    const pick = h("input", { type: "file", hidden: true, accept: ".sqlite,.db" });
    pick.addEventListener("change", () => pick.files[0] && restore(null, pick.files[0]));
    return h("div", { class: "stack" },
      r.pending ? h("div", { class: "notice row between wrap", style: { gap: "8px" } }, "A restored database goes in at the next restart.", h("span", { class: "row", style: { gap: "6px" } }, d.restart === "manual" ? null : restartButton(), h("button", { class: "btn ghost small", type: "button", onclick: async () => { await api.del("/api/admin/data/restore"); draw(); } }, "Cancel"))) : null,
      h("div", { class: "card stack" },
        h("p", { class: "small", style: { margin: 0 } }, h("b", null, "Download a copy: "), "Developer → ", h("a", { href: "/admin/dev", "data-link": "" }, "Back up the database"), ". Keep one before big changes."),
        h("p", { class: "small", style: { margin: 0 } }, h("b", null, "Restore from your own copy: "), "a .sqlite file you downloaded before. It is checked first."),
        h("span", null, pick, h("button", { class: "btn soft small", type: "button", onclick: () => pick.click() }, icon("upload"), "Choose a database file"))),
      h("h3", { class: "section-title" }, "Copies kept on the server"),
      ...(r.backups.length ? r.backups.map((b) => h("div", { class: "card flat row between wrap", style: { gap: "8px" } },
        h("div", null, h("b", null, b.name), h("small", { class: "muted", style: { display: "block" } }, `${fmtBytes(b.size)} · ${when(b.at)}`)),
        h("button", { class: "btn ghost small", type: "button", onclick: () => restore(b.path) }, "Restore"))) : [h("p", { class: "small muted" }, "None yet. Copies are made before SQL changes and restores.")]));
  }

  const TABS = [["code", "Files"], ["history", "History"], ["packages", "Packages"], ["data", "Data folder"], ["database", "Database"]];
  const seg = h("div", { class: "seg", role: "tablist" }, TABS.map(([id, label]) => h("button", { type: "button", class: id === tab ? "on" : "", role: "tab", onclick: () => { tab = id; history.replaceState(null, "", `/admin/code?tab=${id}`); draw(); } }, label)));

  async function draw() {
    for (const b of seg.children) b.classList.toggle("on", TABS[[...seg.children].indexOf(b)][0] === tab);
    let content;
    try {
      content = tab === "code" ? h("div", { class: "code-split" }, fileList(), editor())
        : tab === "history" ? await historyTab() : tab === "packages" ? await packagesTab() : tab === "data" ? await dataTab() : await databaseTab();
    } catch (e) { content = h("p", { class: "notice error" }, e.message); }
    body.replaceChildren(...topBar(), content);
  }
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("code"), " Code & files"),
    h("p", { class: "lead" }, "Change the app itself from here: its code, pages, styles and pictures, new packages, the data folder and the database. Every change is checked, kept in the history and can be put back. If a change stops the app from starting, the app puts it back by itself."),
    seg, body);
  await draw();
  const leave = (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", leave);
}
