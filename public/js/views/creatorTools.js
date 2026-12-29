// Creator Workspace, Automations, SIMGRAB and SIMFILES. User-created workspace data stays on this device.
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const userKey = () => state.user?.id || "guest";
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const read = (name, fallback = []) => { try { return JSON.parse(localStorage.getItem(`simrah.${name}.${userKey()}`) || "null") ?? fallback; } catch { return fallback; } };
const write = (name, value) => { try { localStorage.setItem(`simrah.${name}.${userKey()}`, JSON.stringify(value)); } catch { toast("This browser could not save the change."); } };
const link = (label, href, ic = "next", cls = "btn soft") => h("a", { class: cls, href, "data-link": "" }, icon(ic), label);
const shell = (main, setTitle, title, eyebrow, lead, children) => {
  setTitle(title); main.className = "main wide sim-tools";
  main.replaceChildren(h("header", { class: "st-hero slim sim-tools-hero" }, h("p", { class: "st-eyebrow" }, eyebrow), h("h1", null, title), h("p", null, lead)), ...children);
};
const APP_LINKS = [
  ["Image Studio", "/image-studio", "image", "Create or edit artwork"], ["Simcut", "/simcut", "scissors", "Edit clips and captions"],
  ["Simrah Player", "/player", "play", "Review video, audio and images"], ["Simrah Docs", "/docs", "file", "Prepare scripts and documents"],
];
const CHECKS = ["Choose the final export", "Review captions and spelling", "Check crop, sound and cover image", "Confirm audience and destination", "Publish and save the link"];
export async function creatorWorkspace({ main, setTitle }) {
  const projects = read("creator-projects"), list = h("div", { class: "sim-project-list" });
  const input = h("input", { class: "input", maxlength: 80, placeholder: "Project name", "aria-label": "Project name" });
  const add = h("button", { class: "btn primary", type: "button", onclick: () => { const name = input.value.trim(); if (!name) return input.focus(); projects.unshift({ id: uid(), name, checks: [], updated: Date.now() }); write("creator-projects", projects); input.value = ""; draw(); } }, icon("plus"), "New project");
  const draw = () => list.replaceChildren(...(projects.length ? projects : []).map((p) => {
    const checks = h("div", { class: "sim-checks" }, ...CHECKS.map((label, i) => { const box = h("input", { type: "checkbox", checked: p.checks.includes(i), "aria-label": label }); box.addEventListener("change", () => { p.checks = box.checked ? [...new Set([...p.checks, i])] : p.checks.filter((n) => n !== i); p.updated = Date.now(); write("creator-projects", projects); }); return h("label", null, box, label); }));
    const name = h("input", { class: "input sim-project-name", value: p.name, maxlength: 80, "aria-label": "Project name" });
    name.addEventListener("change", () => { p.name = name.value.trim() || "Untitled project"; write("creator-projects", projects); });
    return h("article", { class: "card sim-project" }, h("div", { class: "sim-project-head" }, name, h("button", { class: "icon-btn", type: "button", title: "Delete project", onclick: () => { const i = projects.indexOf(p); if (i >= 0) projects.splice(i, 1); write("creator-projects", projects); draw(); } }, icon("trash"))),
      h("div", { class: "sim-app-links" }, ...APP_LINKS.map(([t, href, ic, sub]) => link(t, href, ic, "sim-tool-link"))),
      h("details", null, h("summary", null, `Publishing checklist · ${p.checks.length}/${CHECKS.length}`), checks));
  }));
  shell(main, setTitle, "Creator Workspace", "SIMRAH CREATE", "Keep the tools, project notes and publishing checks for each piece of content together.", [
    h("section", { class: "card sim-form-row" }, input, add),
    h("p", { class: "small muted" }, "Open a tool to create or edit. Project and checklist data are saved in this browser on this device."),
    list,
    h("section", { class: "card sim-next" }, h("h2", null, "Your creative flow"), h("p", { class: "muted" }, "Create the visual, edit the clip, review it in Player, prepare supporting documents, then run the checklist before publishing."), link("Open Simrah tools", "/simrah", "sparkle"), link("Find saved work", "/find", "search")),
  ]);
  draw();
}

const RECIPE = [
  { name: "Study session", category: "Study", steps: [["Open study plan", "/study"], ["Review saved notes", "/find?q=notes"], ["Start Focus", "/focus"]] },
  { name: "Creator publish prep", category: "Business", steps: [["Open Creator Workspace", "/creator"], ["Edit in Simcut", "/simcut"], ["Review in Player", "/player"]] },
  { name: "Weekly admin review", category: "Admin", steps: [["Open notices", "/inbox"], ["Review tasks", "/office"], ["Check reports", "/insight"]] },
];
export async function automations({ main, setTitle }) {
  const saved = read("automations"), recipes = h("div", { class: "sim-auto-grid" }), mine = h("div", { class: "sim-auto-grid" });
  const name = h("input", { class: "input", maxlength: 80, placeholder: "Workflow name", "aria-label": "Workflow name" });
  const category = h("select", { class: "input", "aria-label": "Workflow category" }, ...["Study", "Business", "Admin", "Personal"].map((x) => h("option", { value: x }, x)));
  const repeat = h("select", { class: "input", "aria-label": "Repeat preference" }, ...["Manual", "Daily", "Weekdays", "Weekly", "Monthly"].map((x) => h("option", { value: x }, x)));
  const stepApp = h("select", { class: "input", "aria-label": "Workflow step app" }, ...[["Study plan", "/study"], ["Find saved work", "/find"], ["Focus", "/focus"], ["Creator Workspace", "/creator"], ["Image Studio", "/image-studio"], ["Simcut", "/simcut"], ["Simrah Player", "/player"], ["Simrah Docs", "/docs"], ["SIMFILES", "/simfiles"], ["SIMGRAB", "/simgrab"], ["Inbox", "/inbox"], ["Office Desk", "/office"]].map(([x, href]) => h("option", { value: href }, x)));
  let draftSteps = [];
  const draft = h("div", { class: "sim-draft-steps" });
  const draw = () => {
    recipes.replaceChildren(...RECIPE.map((r) => h("article", { class: "card sim-auto" }, h("span", { class: "sim-pill" }, r.category), h("h2", null, r.name), h("ol", null, ...r.steps.map(([s]) => h("li", null, s))), h("button", { class: "btn soft", type: "button", onclick: () => { const copy = { id: uid(), name: r.name, category: r.category, steps: r.steps, repeat: "Manual" }; saved.unshift(copy); write("automations", saved); draw(); toast("Workflow added to your automations."); } }, icon("plus"), "Add workflow"))));
    mine.replaceChildren(...saved.map((a) => h("article", { class: "card sim-auto" }, h("div", { class: "sim-project-head" }, h("h2", null, a.name), h("button", { class: "icon-btn", type: "button", title: "Remove workflow", onclick: () => { saved.splice(saved.indexOf(a), 1); write("automations", saved); draw(); } }, icon("trash"))), h("p", { class: "small muted" }, `${a.category} · ${a.repeat || "Manual run"} preference · ${a.steps.length} steps`), h("ol", null, ...a.steps.map(([s, href]) => h("li", null, link(s, href, "next", "sim-step-link")))))));
  };
  const refreshDraft = () => draft.replaceChildren(...draftSteps.map((href, i) => h("div", { class: "sim-draft-row" }, h("span", null, `Step ${i + 1}`), h("select", { class: "input", "aria-label": `Step ${i + 1} destination`, value: href, onchange: (e) => { draftSteps[i] = e.target.value; } }, ...["/study", "/find", "/focus", "/creator", "/image-studio", "/simcut", "/player", "/docs", "/simfiles", "/simgrab", "/inbox", "/office"].map((to) => { const labels = { "/study": "Study plan", "/find": "Find saved work", "/focus": "Focus", "/creator": "Creator Workspace", "/image-studio": "Image Studio", "/simcut": "Simcut", "/player": "Simrah Player", "/docs": "Simrah Docs", "/simfiles": "SIMFILES", "/simgrab": "SIMGRAB", "/inbox": "Inbox", "/office": "Office Desk" }; return h("option", { value: to }, labels[to]); })), h("button", { class: "icon-btn", type: "button", title: "Remove step", onclick: () => { draftSteps.splice(i, 1); refreshDraft(); } }, icon("trash")))));
  const addStep = h("button", { class: "btn soft", type: "button", onclick: () => { if (draftSteps.length >= 8) return toast("A workflow can have up to eight steps."); draftSteps.push(stepApp.value); refreshDraft(); } }, icon("plus"), "Add step");
  const create = h("button", { class: "btn primary", type: "button", onclick: () => { const title = name.value.trim(); if (!title || !draftSteps.length) return toast("Add a name and at least one workflow step."); const labels = { "/study": "Study plan", "/find": "Find saved work", "/focus": "Focus", "/creator": "Creator Workspace", "/image-studio": "Image Studio", "/simcut": "Simcut", "/player": "Simrah Player", "/docs": "Simrah Docs", "/simfiles": "SIMFILES", "/simgrab": "SIMGRAB", "/inbox": "Inbox", "/office": "Office Desk" }; saved.unshift({ id: uid(), name: title, category: category.value, repeat: repeat.value, steps: draftSteps.map((to) => [labels[to], to]) }); write("automations", saved); name.value = ""; draftSteps = []; refreshDraft(); draw(); toast("Workflow saved."); } }, icon("save"), "Save workflow");
  shell(main, setTitle, "Automations", "SIMRAH WORKFLOWS", "Save repeatable study, business, admin and personal routines as clear, user-started workflows.", [
    h("section", { class: "card sim-note" }, icon("bulb"), h("span", null, h("b", null, "Schedule preference, user-started"), h("small", null, "Choose a repeat rhythm and save the routine. Each step is a link you open yourself; this version does not run in the background or trigger actions without you."))),
    h("section", { class: "card sim-builder" }, h("h2", null, "Build a workflow"), h("div", { class: "sim-builder-fields" }, name, category, repeat), draft,
      h("div", { class: "sim-builder-actions" }, stepApp, addStep, create)),
    h("h2", { class: "sim-section-title" }, "Starter workflows"), recipes,
    h("h2", { class: "sim-section-title" }, "My automations"), mine,
  ]);
  draw();
}

const safeUrl = (text) => {
  let u; try { u = new URL(text); } catch { throw new Error("Enter a complete URL beginning with https://."); }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error("Use a public HTTP or HTTPS file link without sign-in details.");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1" || /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) throw new Error("Private network and local device links are not allowed.");
  return u;
};
export async function simgrab({ main, setTitle }) {
  const url = h("input", { class: "input", type: "url", placeholder: "Paste a direct public file URL", "aria-label": "Direct file URL", autocomplete: "url" });
  const name = h("input", { class: "input", maxlength: 160, placeholder: "Save as (optional)", "aria-label": "File name" });
  const status = h("p", { class: "small muted", role: "status", "aria-live": "polite" }, "Supports direct public file links when the source allows browser downloads.");
  const history = read("simgrab-history");
  const download = h("button", { class: "btn primary", type: "button", onclick: async () => {
    try {
      const target = safeUrl(url.value.trim()); status.textContent = "Requesting the file from its source…";
      const response = await fetch(target.href, { mode: "cors", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`The source returned ${response.status}.`);
      const size = Number(response.headers.get("content-length") || 0);
      if (size > 250 * 1024 * 1024) throw new Error("This browser download is capped at 250 MB.");
      let blob;
      if (response.body?.getReader) {
        const reader = response.body.getReader(), chunks = []; let total = 0;
        while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > 250 * 1024 * 1024) { await reader.cancel(); throw new Error("This browser download is capped at 250 MB."); } chunks.push(value); }
        blob = new Blob(chunks, { type: response.headers.get("content-type") || "application/octet-stream" });
      } else blob = await response.blob();
      let pathName = target.pathname.split("/").pop() || "simgrab-download"; try { pathName = decodeURIComponent(pathName); } catch { /* retain the encoded name */ }
      const suggested = pathName.replace(/[\\/:*?\"<>|\u0000-\u001f]/g, "_").slice(0, 150) || "simgrab-download";
      const filename = name.value.trim().replace(/[\\/:*?\"<>|\u0000-\u001f]/g, "_").slice(0, 150) || suggested;
      const objectUrl = URL.createObjectURL(blob), a = h("a", { href: objectUrl, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      history.unshift({ url: target.href, name: filename, at: Date.now() }); write("simgrab-history", history.slice(0, 10)); status.textContent = `Download started: ${filename}`;
    } catch (e) {
      status.textContent = `${e.message || "The download failed."} Some sites block browser access (CORS), require sign-in, or redirect. Try “Open source link” for a normal browser download. SIMGRAB does not extract streaming pages or bypass access controls.`;
    }
  } }, icon("download"), "Download file");
  const direct = h("form", { class: "sim-direct-form", onsubmit: (e) => { e.preventDefault(); try { const u = safeUrl(url.value.trim()); window.open(u.href, "_blank", "noopener,noreferrer"); status.textContent = "Opened the source link. If it serves a file attachment, your browser will save it."; } catch (err) { status.textContent = err.message; } } }, h("button", { class: "btn soft", type: "submit" }, icon("link"), "Open source link"));
  shell(main, setTitle, "SIMGRAB", "SIMRAH DOWNLOADS", "Save public direct video, audio and file links when the source permits it.", [
    h("section", { class: "card sim-grab-card" }, h("label", { class: "sim-label" }, "Direct file URL", url), h("label", { class: "sim-label" }, "File name", name), h("div", { class: "row wrap" }, download, direct), status),
    h("section", { class: "card sim-note" }, icon("shield"), h("span", null, h("b", null, "Private by design"), h("small", null, "Requests go from your browser to the link you entered. SIMGRAB does not proxy files or download DRM protected or sign-in-only streams."))),
    history.length ? h("section", { class: "sim-history" }, h("h2", null, "Recent downloads"), ...history.slice(0, 8).map((x) => h("a", { class: "card sim-history-row", href: x.url, target: "_blank", rel: "noopener noreferrer" }, icon("download"), h("span", null, h("b", null, x.name), h("small", { class: "muted" }, new URL(x.url).hostname)), icon("link")))) : null,
  ]);
}

const DB_NAME = "simrah-simfiles-v1", STORE = "files";
function fileDb() { return new Promise((resolve, reject) => { const req = indexedDB.open(DB_NAME, 1); req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" }); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
async function fileOp(mode, action) { const db = await fileDb(); return new Promise((resolve, reject) => { const tx = db.transaction(STORE, mode), result = action(tx.objectStore(STORE)); tx.oncomplete = () => { db.close(); resolve(result?.result); }; tx.onerror = () => { db.close(); reject(tx.error); }; }); }
const getFiles = () => fileOp("readonly", (s) => s.getAll()).then((all) => all.filter((f) => f.owner === userKey()));
const putFile = (value) => fileOp("readwrite", (s) => s.put(value));
const delFile = (id) => fileOp("readwrite", (s) => s.delete(id));
const fileKind = (f) => f.type?.startsWith("image/") ? "Image" : f.type?.startsWith("video/") ? "Video" : f.type?.startsWith("audio/") ? "Audio" : f.type?.includes("pdf") ? "PDF" : "File";
const saveBlob = (blob, filename) => { const u = URL.createObjectURL(blob), a = h("a", { href: u, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
export async function simfiles({ main, setTitle }) {
  let files = await getFiles().catch(() => []), query = "", sort = "name", filter = "All", view = "All";
  const selected = new Set();
  const chooser = h("input", { type: "file", multiple: true, class: "sim-hidden-input", "aria-label": "Choose files" });
  const folder = h("input", { type: "file", multiple: true, webkitdirectory: "", class: "sim-hidden-input", "aria-label": "Choose folder" });
  const search = h("input", { class: "input sim-file-search", type: "search", placeholder: "Search your library", "aria-label": "Search files" });
  const sortSelect = h("select", { class: "input", "aria-label": "Sort files" }, h("option", { value: "name" }, "Name"), h("option", { value: "date" }, "Recently added"), h("option", { value: "size" }, "Size"));
  const filters = h("div", { class: "row wrap" }), views = h("div", { class: "row wrap" }), bulk = h("div", { class: "row wrap sim-bulk" }), list = h("div", { class: "sim-file-grid" }), status = h("p", { class: "small muted", role: "status" });
  const importInput = async (input) => {
    const chosen = [...(input.files || [])];
    for (const f of chosen) await putFile({ id: uid(), owner: userKey(), name: f.name, path: f.webkitRelativePath || f.name, type: f.type || "application/octet-stream", size: f.size, modified: f.lastModified, added: Date.now(), blob: f, trashed: false, favorite: false });
    files = await getFiles(); input.value = ""; status.textContent = `${chosen.length} file${chosen.length === 1 ? "" : "s"} added to this device's SIMFILES library.`; draw();
  };
  chooser.addEventListener("change", () => importInput(chooser).catch(() => toast("Could not add those files.")));
  folder.addEventListener("change", () => importInput(folder).catch(() => toast("Could not add that folder.")));
  const draw = () => {
    const live = files.filter((f) => !f.trashed), kinds = ["All", "Image", "Video", "Audio", "PDF", "File"];
    filters.replaceChildren(...kinds.map((k) => h("button", { class: "chip" + (filter === k ? " on" : ""), type: "button", "aria-pressed": String(filter === k), onclick: () => { filter = k; selected.clear(); draw(); } }, k)));
    views.replaceChildren(...["All", "Favorites", "Trash"].map((v) => h("button", { class: "chip" + (view === v ? " on" : ""), type: "button", "aria-pressed": String(view === v), onclick: () => { view = v; selected.clear(); draw(); } }, v)));
    let shown = files.filter((f) => (view === "Trash" ? f.trashed : !f.trashed && (view !== "Favorites" || f.favorite)) && (view === "Trash" || filter === "All" || fileKind(f) === filter) && `${f.name} ${f.path}`.toLowerCase().includes(query));
    shown.sort((a, b) => sort === "date" ? b.added - a.added : sort === "size" ? b.size - a.size : a.name.localeCompare(b.name));
    bulk.replaceChildren(selected.size ? h("span", { class: "small muted" }, `${selected.size} selected`) : null, selected.size ? h("button", { class: "chip", type: "button", onclick: async () => { if (view === "Trash" && !confirm(`Permanently delete ${selected.size} selected file(s)?`)) return; for (const id of [...selected]) { const f = files.find((x) => x.id === id); if (!f) continue; if (view === "Trash") await delFile(id); else { f.trashed = true; await putFile(f); } } selected.clear(); files = await getFiles(); draw(); } }, icon("trash"), view === "Trash" ? "Delete selected permanently" : "Move selected to trash") : null, view === "Trash" && selected.size ? h("button", { class: "chip", type: "button", onclick: async () => { for (const id of [...selected]) { const f = files.find((x) => x.id === id); if (f) { f.trashed = false; await putFile(f); } } selected.clear(); files = await getFiles(); draw(); } }, icon("undo"), "Restore selected") : null);
    list.replaceChildren(...shown.map((f) => {
      const pick = h("input", { type: "checkbox", checked: selected.has(f.id), "aria-label": `Select ${f.name}`, onchange: () => { pick.checked ? selected.add(f.id) : selected.delete(f.id); draw(); } });
      const info = h("div", { class: "sim-file-info" }, h("b", null, f.name), h("small", null, `${fileKind(f)} · ${formatSize(f.size)} · ${f.path}`));
      const actions = h("div", { class: "row wrap" }, !f.trashed ? h("button", { class: "chip", type: "button", "aria-label": f.favorite ? "Remove favorite" : "Add favorite", onclick: async () => { f.favorite = !f.favorite; await putFile(f); files = await getFiles(); draw(); } }, icon("star"), f.favorite ? "Favorited" : "Favorite") : null,
        !f.trashed ? h("button", { class: "chip", type: "button", onclick: () => preview(f) }, icon("eye"), "Preview") : null,
        !f.trashed ? h("button", { class: "chip", type: "button", onclick: () => { const n = prompt("New file name", f.name); if (n?.trim()) { f.name = n.trim().slice(0, 180); putFile(f).then(async () => { files = await getFiles(); draw(); }); } } }, icon("pencil"), "Rename") : null,
        !f.trashed ? h("button", { class: "chip", type: "button", onclick: () => saveBlob(f.blob, f.name) }, icon("download"), "Download") : null,
        !f.trashed ? h("button", { class: "chip", type: "button", onclick: async () => { if (navigator.share && f.blob.size < 20 * 1024 * 1024) { try { const file = new File([f.blob], f.name, { type: f.type }); if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: f.name }); } catch (e) { if (e.name === "AbortError") return; } } saveBlob(f.blob, f.name); } }, icon("share"), "Share/export") : null,
        f.trashed ? h("button", { class: "chip", type: "button", onclick: async () => { f.trashed = false; await putFile(f); files = await getFiles(); draw(); } }, icon("undo"), "Restore") : null,
        h("button", { class: "chip", type: "button", onclick: async () => { const wasTrashed = f.trashed; if (wasTrashed && !confirm(`Permanently delete “${f.name}”?`)) return; if (wasTrashed) await delFile(f.id); else { f.trashed = true; await putFile(f); } files = await getFiles(); draw(); toast(wasTrashed ? "File permanently deleted." : "Moved to SIMFILES trash."); } }, icon("trash"), f.trashed ? "Delete permanently" : "Trash"));
      return h("article", { class: "card sim-file-card" }, pick, h("span", { class: "sim-file-icon" }, icon(f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "music" : "file")), info, actions);
    }));
    status.textContent = `${shown.length} items · ${formatSize(live.reduce((n, f) => n + f.size, 0))} stored in this browser`;
  };
  const preview = (f) => {
    const u = URL.createObjectURL(f.blob); let media;
    if (f.type.startsWith("image/")) media = h("img", { src: u, alt: f.name, class: "sim-preview-media" });
    else if (f.type.startsWith("video/")) media = h("video", { src: u, controls: true, class: "sim-preview-media" });
    else if (f.type.startsWith("audio/")) media = h("audio", { src: u, controls: true });
    else if (f.type === "application/pdf") media = h("iframe", { src: u, title: f.name, class: "sim-preview-frame" });
    else { URL.revokeObjectURL(u); return saveBlob(f.blob, f.name); }
    const close = h("button", { class: "btn soft", type: "button", onclick: () => { panel.remove(); URL.revokeObjectURL(u); } }, "Close preview"), panel = h("div", { class: "sim-preview", role: "dialog", "aria-modal": "true", "aria-label": `Preview ${f.name}` }, h("div", { class: "sim-preview-box" }, h("b", null, f.name), close, media)); document.body.append(panel);
  };
  search.addEventListener("input", () => { selected.clear(); query = search.value.trim().toLowerCase(); draw(); }); sortSelect.addEventListener("change", () => { sort = sortSelect.value; draw(); });
  shell(main, setTitle, "SIMFILES", "SIMRAH FILES", "A private library for files and folders you choose to add on this device.", [
    h("section", { class: "card sim-files-top" }, h("div", { class: "row wrap" }, h("button", { class: "btn primary", type: "button", onclick: () => chooser.click() }, icon("upload"), "Add files"), h("button", { class: "btn soft", type: "button", onclick: () => folder.click() }, icon("folder"), "Import folder"), sortSelect),
      h("div", { class: "sim-file-tools" }, search, filters), views, bulk, status), list,
    h("section", { class: "card sim-note" }, icon("shield"), h("span", null, h("b", null, "Stored in this browser"), h("small", null, "SIMFILES only manages items you select. Clearing browser data can remove this library; export important files with Download or Share."))),
  ]);
  draw();
}
function formatSize(n) { if (!n) return "0 B"; const i = Math.min(3, Math.floor(Math.log(n) / Math.log(1024))); return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${["B", "KB", "MB", "GB"][i]}`; }
