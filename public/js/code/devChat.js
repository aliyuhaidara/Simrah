// The developer side of the Coding Agent chat: project commands, a card of what the agent changed, and local code runs.
// Everything here works on the SIMCODE project kept on this device and uses no AI.
import { h, icon, toast } from "../ui.js";
import { applyTool, slashInput, formatResult, safeName } from "./agentTools.js";
import { KIT, kitFiles } from "./kit.js";
import { load, persist, uid, KEY } from "./store.js";
import { tokenize, LANG, extOf } from "./highlight.js";

const MAX_DIFF_LINES = 400;
const workspace = () => load() || { projects: [], current: null, font: 14, wrap: false, auto: true };
const current = (d) => d.projects.find((p) => p.id === d.current) || d.projects[0] || null;
const blankProject = (name = "My project") => ({ id: uid(), name, files: [], active: "index.html", updated: Date.now() });
const copy = (files) => files.map((f) => ({ name: f.name, code: f.code }));
const same = (a, b) => a.length === b.length && a.every((f) => b.some((g) => g.name === f.name && g.code === f.code));

export function projectInfo() {
  const p = current(workspace());
  return p ? { name: p.name, files: p.files.length } : { name: "No project yet", files: 0 };
}

/* ---------- commands typed in the chat ---------- */
export const COMMANDS = [
  ["/files", "List the project's files"], ["/read", "Show a file: /read app.js"], ["/grep", "Search the code: /grep fetch"], ["/glob", "Match file names: /glob *.css"],
  ["/diff", "What the last change did"], ["/undo", "Undo the last change"], ["/todos", "The agent's task list"], ["/new", "Starter: dashboard, landing, app, scene3d, motion"],
  ["/plan", "Agent plans first, changes nothing"], ["/init", "Create SIMRAH.md project rules"], ["/rename", "/rename old.js new.js"], ["/delete", "/delete file.js"], ["/skills", "Saved notes and expert guides"], ["/help", "All commands"],
];
const LOCAL = new Set(COMMANDS.map((c) => c[0]).filter((c) => c !== "/plan"));
const fence = (text, lang = "text") => { const ticks = "`".repeat(Math.max(3, ...(String(text).match(/`+/g) || []).map((x) => x.length + 1))); return `${ticks}${lang}\n${text}\n${ticks}`; };

/** The answer to a local command, or null when the message is for the agent. */
export function runCommand(text) {
  const line = String(text || "").trim(), word = line.split(/\s+/)[0].toLowerCase();
  if (line.includes("\n") || !LOCAL.has(word)) return null;
  if (word === "/help") return COMMANDS.map(([c, d]) => `- \`${c}\` ${d}`).join("\n") + "\n\nThese run on your device with no AI, except `/plan`.";
  const input = slashInput(word + line.slice(word.length));
  if (!input) return null;
  const d = workspace(); let p = current(d);
  if (input.action === "template") {
    if (!kitFiles(String(input.name || ""))) return `Choose a starter: ${Object.keys(KIT).map((k) => `\`/new ${k}\``).join(", ")}.`;
    p = blankProject(String(input.title || KIT[input.name].name).slice(0, 60)); d.projects.unshift(p); d.current = p.id;
  }
  if (!p) return "There is no project yet. Try `/new app`, or ask the agent to build something.";
  const r = applyTool(p, input);
  if (!r) return null;
  if (r.ok && (r.changed || input.action === "todo")) { p.updated = Date.now(); persist(d); }
  const out = formatResult(r);
  if (!r.ok) return out;
  if (input.action === "read") return `**${r.file}** · ${r.totalLines} lines\n\n${fence(out.replace(/^\d+\t/gm, ""), LANG[extOf(r.file)] || "text")}`;
  if (input.action === "diff") return r.diff ? `Since **${r.since}**\n\n${fence(r.diff, "diff")}` : out;
  return ["template", "undo", "init", "rename", "delete"].includes(input.action)
    ? `${input.action === "undo" ? `Undone: ${r.undone}` : input.action === "rename" ? `Renamed ${r.from} to ${r.to}` : input.action === "delete" ? `Deleted ${r.deleted}` : out} · project **${p.name}**`
    : fence(out);
}

/* ---------- what the agent changed ---------- */
/** Line by line difference: [{ t: " " | "-" | "+", s }]. */
export function diffLines(a, b) {
  const x = a === "" ? [] : a.split("\n"), y = b === "" ? [] : b.split("\n");
  let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const m = x.slice(s, x.length - e), n = y.slice(s, y.length - e);
  let mid = [];
  if (m.length * n.length > 1_000_000) mid = [...m.map((l) => ({ t: "-", s: l })), ...n.map((l) => ({ t: "+", s: l }))];
  else {
    const L = Array.from({ length: m.length + 1 }, () => new Uint32Array(n.length + 1));
    for (let i = m.length - 1; i >= 0; i--) for (let j = n.length - 1; j >= 0; j--) L[i][j] = m[i] === n[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < m.length || j < n.length) {
      if (i < m.length && j < n.length && m[i] === n[j]) { mid.push({ t: " ", s: m[i] }); i++; j++; }
      else if (i < m.length && (j >= n.length || L[i + 1][j] >= L[i][j + 1])) mid.push({ t: "-", s: m[i++] });
      else mid.push({ t: "+", s: n[j++] });
    }
  }
  const near = (l) => ({ t: " ", s: l });
  return [...x.slice(Math.max(0, s - 2), s).map(near), ...mid, ...x.slice(x.length - e, x.length - e + 2).map(near)];
}

export function snapshot() {
  return new Map(workspace().projects.map((p) => [p.id, copy(p.files)]));
}

const undoKey = () => `${KEY()}.lastjob`;

/** Compares the projects with a snapshot taken before the job. Returns a small record for the message, or null. */
export function changesSince(before) {
  const d = workspace();
  for (const p of d.projects) {
    const old = before.get(p.id) || [];
    if (same(old, p.files)) continue;
    const names = [...new Set([...old, ...p.files].map((f) => f.name))];
    const files = names.map((name) => {
      const a = old.find((f) => f.name === name), b = p.files.find((f) => f.name === name);
      if (a && b && a.code === b.code) return null;
      const rows = diffLines(a?.code ?? "", b?.code ?? "");
      return { name, kind: !a ? "new" : !b ? "deleted" : "changed", add: rows.filter((r) => r.t === "+").length, del: rows.filter((r) => r.t === "-").length, diff: rows.slice(0, MAX_DIFF_LINES).map((r) => r.t + r.s.slice(0, 300)).join("\n").slice(0, 12_000) };
    }).filter(Boolean);
    const id = uid(), created = !before.has(p.id);
    if (!created) try { localStorage.setItem(undoKey(), JSON.stringify({ id, project: p.id, before: old, after: copy(p.files) })); } catch { /* no room: /undo still works */ }
    return { id, project: p.id, name: p.name, created, files };
  }
  return null;
}

/** Puts the files back as they were before that job, unless they have changed since. */
export function undoJob(id) {
  let job = null; try { job = JSON.parse(localStorage.getItem(undoKey()) || "null"); } catch { /* damaged */ }
  if (job?.id !== id) return { ok: false, error: "Only the latest job can be undone here. Use /undo for single steps." };
  const d = workspace(), p = d.projects.find((x) => x.id === job.project);
  if (!p || !same(p.files, job.after)) return { ok: false, error: "The files have changed since. Use /undo to go back step by step." };
  (p.history ||= []).push({ label: "undo agent job", at: Date.now(), active: p.active, files: copy(p.files) });
  p.files = copy(job.before); if (!p.files.some((f) => f.name === p.active)) p.active = p.files[0]?.name; p.updated = Date.now();
  persist(d); localStorage.removeItem(undoKey());
  return { ok: true };
}

const openProject = (id) => { const d = workspace(); if (d.projects.some((p) => p.id === id)) { d.current = id; persist(d); } };

export function changesEl(c, { onUndone, beforeUndo }) {
  const total = c.files.reduce((n, f) => ({ add: n.add + f.add, del: n.del + f.del }), { add: 0, del: 0 });
  const line = (row) => h("span", { class: row[0] === "+" ? "add" : row[0] === "-" ? "del" : "" }, row + "\n");
  return h("section", { class: "cc-changes", "aria-label": "Files the agent changed" },
    h("header", null, icon("code"), h("b", null, `${c.files.length} file${c.files.length === 1 ? "" : "s"} · ${c.name}`), h("span", { class: "add" }, `+${total.add}`), h("span", { class: "del" }, `−${total.del}`)),
    ...c.files.map((f) => {
      const pre = h("pre", { class: "cc-diff" }), box = h("details", null,
        h("summary", null, h("span", { class: "cc-file" }, f.name), f.kind === "changed" ? null : h("small", null, f.kind), h("span", { class: "add" }, `+${f.add}`), h("span", { class: "del" }, `−${f.del}`)), pre);
      box.addEventListener("toggle", () => { if (box.open && !pre.childNodes.length) pre.append(...f.diff.split("\n").map(line)); });
      return box;
    }),
    h("footer", null,
      h("a", { class: "cc-act", href: "/code-studio", "data-link": "", onclick: () => openProject(c.project) }, icon("panel"), "Open in SIMCODE"),
      c.undone ? h("small", null, "Undone") : c.created ? null : h("button", { type: "button", class: "cc-act", onclick: () => { beforeUndo?.(); const r = undoJob(c.id); if (!r.ok) return toast(r.error); toast("Changes undone."); onUndone(); } }, icon("refresh"), "Undo changes")));
}

/* ---------- running code on the device ---------- */
export const RUNNABLE = new Set(["js", "javascript", "mjs", "html"]);

/** Runs a snippet in the same network-blocked sandbox SIMCODE uses, with its console below. */
export function runnerEl(code, lang) {
  const token = uid() + uid(), out = h("div", { class: "cc-out", role: "log", "aria-live": "polite" });
  const log = (kind, text) => { if (out.childNodes.length < 200) out.append(h("div", { class: kind }, String(text).slice(0, 2000))); };
  const bridge = `<script>(()=>{const T=${JSON.stringify(token)},send=(k,m)=>parent.postMessage({t:T,k,m},"*"),f=a=>a.map(x=>{try{return typeof x==="string"?x:x instanceof Error?x.message:JSON.stringify(x)??String(x)}catch{return String(x)}}).join(" ");for(const k of ["log","info","warn","error","debug"])console[k]=(...a)=>send(k==="warn"||k==="error"?k:"log",f(a));addEventListener("error",e=>send("error",e.message));addEventListener("unhandledrejection",e=>send("error",String(e.reason)));addEventListener("load",()=>setTimeout(()=>send("done",""),50))})()<\/script>`;
  const html = lang === "html";
  const doc = `<!doctype html><meta charset="utf-8">${bridge}${html ? code : `<script>${code.replace(/<\/script/gi, "<\\/script")}<\/script>`}`;
  const frame = h("iframe", { class: "cc-run-frame" + (html ? "" : " hidden"), title: "Sandboxed run", sandbox: "allow-scripts" });
  const onMsg = (e) => {
    if (!frame.isConnected) { if (frame.dataset.on) removeEventListener("message", onMsg); return; }
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.sandboxReady) { frame.dataset.on = "1"; frame.contentWindow.postMessage({ doc, t: token }, "*"); return; }
    if (e.data.t !== token) return;
    if (e.data.k === "done") { if (!out.childNodes.length && !html) log("dim", "Finished with no output."); return; }
    if (e.data.k !== "ready") log(e.data.k, e.data.m);
  };
  addEventListener("message", onMsg);
  frame.src = "/api/code-studio/sandbox";
  return h("div", { class: "cc-runner" }, frame, out);
}

/* ---------- code blocks in answers ---------- */
export function codeBlock(pre, { onRunRemote, onShow }) {
  const code = pre.querySelector("code") || pre, text = (code.textContent || "").replace(/\n$/, "");
  const lang = (code.className.match(/language-([\w+-]+)/)?.[1] || "text").toLowerCase();
  const colour = LANG[lang] || (lang === "javascript" ? "js" : lang === "python" ? "py" : "");
  if (lang === "diff") code.replaceChildren(...text.split("\n").map((l) => h("span", { class: l[0] === "+" ? "add" : l[0] === "-" ? "del" : "" }, l + "\n")));
  else if (colour && text.length < 60_000) code.innerHTML = tokenize(text, colour); // tokenize escapes its input
  pre.setAttribute("data-cc", "1");
  const btn = (label, title, fn) => h("button", { type: "button", class: `cc-code-btn ${label}`, title, onclick: fn }, label);
  const save = () => {
    const name = safeName(prompt("Save in the project as", `snippet.${lang === "javascript" ? "js" : lang === "python" ? "py" : lang === "text" ? "txt" : lang}`) || "");
    if (!name) return;
    const d = workspace(); let p = current(d); if (!p) { p = blankProject(); d.projects.unshift(p); d.current = p.id; }
    const exists = p.files.some((f) => f.name.toLowerCase() === name.toLowerCase());
    if (exists && !confirm(`Replace ${name}?`)) return;
    const r = applyTool(p, { action: "write", file: name, code: text }); if (!r.ok) return toast(r.error);
    persist(d); toast(`Saved ${name} in ${p.name}.`);
  };
  const bar = h("div", { class: "cc-code-bar" },
    h("span", { class: "cc-code-lang" }, lang),
    h("span", { class: "cc-code-lines" }, `${text.split("\n").length} lines`),
    h("div", { class: "cc-code-actions" },
      btn("copy", "Copy code", async () => { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Copying is blocked here."); } }),
      lang === "diff" || lang === "text" ? null : btn("save", "Save into the SIMCODE project", save),
      RUNNABLE.has(lang) ? btn("run", "Run here, on your device", () => onShow(lang, runnerEl(text, lang)))
        : ["python", "py", "sql"].includes(lang) ? btn("run", "Ask the agent to run it", () => onRunRemote(lang, text)) : null));
  const wrap = h("div", { class: "cc-code-wrap" }, bar);
  pre.replaceWith(wrap); wrap.append(pre);
}

/* ---------- empty chat, quick actions and command hints ---------- */
const STARTERS = [
  ["sparkle", "Build", "Build a to-do app with add, complete and delete, then test it."],
  ["search", "Review", "Review my project for bugs and security problems. List them by severity before changing anything."],
  ["zap", "Debug", "Run my project, find any errors and fix them."],
  ["book", "Explain", "Explain how my project works, file by file."],
];
export function emptyEl({ fill }) {
  const p = projectInfo();
  return h("div", { class: "ch-empty cc-empty" },
    h("div", { class: "cc-prompt", "aria-hidden": "true" }, "</>"),
    h("h1", null, "Coding Agent"),
    h("p", null, p.files ? `${p.name} · ${p.files} file${p.files === 1 ? "" : "s"}` : "Describe what to build, or paste an error."),
    h("div", { class: "cc-starters" }, STARTERS.map(([ic, t, q]) => h("button", { type: "button", onclick: () => fill(q) }, icon(ic), h("b", null, t), h("small", null, q)))),
    h("p", { class: "cc-hint" }, "Type ", h("kbd", null, "/"), " for commands. Commands run on your device, without AI."));
}

export function hintsEl(value, { fill }) {
  const v = String(value || "");
  if (!/^\/[a-z]*$/i.test(v)) return null;
  const list = COMMANDS.filter(([c]) => c.startsWith(v.toLowerCase()));
  return list.length ? list.map(([c, d]) => h("button", { type: "button", onclick: () => fill(c + " ") }, h("code", null, c), h("span", null, d))) : null;
}

export function followEl({ send }) {
  return h("div", { class: "ch-follow cc-follow" }, [["Review it", "Review the change for bugs and edge cases."], ["Add tests", "Add tests for it and run them."], ["Explain", "Explain that code briefly."], ["/diff", "/diff"]]
    .map(([t, q]) => h("button", { type: "button", onclick: () => send(q) }, t)));
}
