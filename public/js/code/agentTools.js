// Coding Agent project tools for SIMCODE. Pure: works on { files:[{name,code}], active, todos, history }. No DOM, no network, no AI.
import { KIT, KIT_CSS, kitFiles } from "./kit.js";
const KIT_CLASSES = [...new Set(KIT_CSS.replace(/\{[^{}]*\}/g, " ").match(/\.[a-z][a-z0-9-]*/g))].join(" ");
export const MEMORY_FILE = "SIMRAH.md";
// the only actions allowed while planning
export const READ_ONLY = ["skills", "open", "inspect", "ls", "read", "glob", "grep", "diff"];
const MAX_FILE = 200_000, MAX_HISTORY = 20, MAX_HISTORY_CHARS = 600_000, OUT = 11_000;

export function safeName(n) {
  const s = String(n || "").trim().replace(/^\/+/, "");
  return !s || s.length > 80 || /[\\:*?"<>|\n]|\.\./.test(s) ? null : s;
}
const find = (p, n) => p.files.find((f) => f.name.toLowerCase() === String(n || "").trim().replace(/^\/+/, "").toLowerCase());
const fail = (error) => ({ ok: false, error });
const lines = (code) => code.split("\n");
export const globRe = (glob) => new RegExp("^" + String(glob || "*").split(/(\*\*\/?|\*|\?)/).map((x) => x.startsWith("**") ? ".*" : x === "*" ? "[^/]*" : x === "?" ? "[^/]" : x.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("") + "$", "i");

// Keeps the files as they were before a change, so any change can be undone.
export function checkpoint(p, label) {
  const h = (p.history ||= []);
  h.push({ label: String(label).slice(0, 120), at: Date.now(), active: p.active, files: p.files.map((f) => ({ name: f.name, code: f.code })) });
  const size = () => h.reduce((n, c) => n + c.files.reduce((m, f) => m + f.code.length, 0), 0);
  while (h.length > MAX_HISTORY || (h.length > 1 && size() > MAX_HISTORY_CHARS)) h.shift();
}

export function lineDiff(a, b) {
  const x = lines(a), y = lines(b);
  let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  if (s === x.length && s === y.length) return "";
  return [`@@ line ${s + 1} @@`, ...x.slice(s, x.length - e).map((l) => "- " + l), ...y.slice(s, y.length - e).map((l) => "+ " + l)].join("\n");
}

function replaceOne(code, edit) {
  let old = String(edit?.old ?? ""), neu = String(edit?.new ?? "");
  // files made on Windows end lines with CR LF; the model writes plain line breaks
  if (code.includes("\r\n") && !code.includes(old)) { old = old.replace(/\r?\n/g, "\r\n"); neu = neu.replace(/\r?\n/g, "\r\n"); }
  if (!old) return fail("Provide the exact existing text in old.");
  if (old === neu) return fail("old and new are the same.");
  const count = code.split(old).length - 1;
  if (!count) return fail("old was not found. Read the file again and copy the text exactly.");
  if (count > 1 && !edit.all) return fail(`old appears ${count} times. Include more surrounding lines, or set all:true.`);
  return { ok: true, count: edit.all ? count : 1, code: edit.all ? code.split(old).join(neu) : code.replace(old, () => neu) };
}

const INIT = (p) => `# Project notes for Simrah\n\nProject: ${p.name || "Untitled"}\n\n## Files\n${p.files.filter((f) => f.name !== MEMORY_FILE).map((f) => `- ${f.name} (${lines(f.code).length} lines)`).join("\n")}\n\n## Conventions\n- (add rules Simrah should follow here)\n`;

// Returns a result object, or null when the action is not a file tool (open, run, test, python, sql).
// Skills the agent saves for later jobs: short notes kept on this device, shared by all projects. The model itself does not retrain.
const MAX_SKILLS = 60, PART = 5000;
// Expert guides that come with the app. Loaded only when the coding screen is opened, and only the one asked for is sent to the AI.
let pack = [];
export const setSkillPack = (list) => { pack = Array.isArray(list) ? list : []; };
const STEM = (w) => w.replace(/(ing|ed|es|s)$/, "");
function guideFor(want) {
  const exact = pack.find((s) => s.name === want.trim().toLowerCase().replace(/\s+/g, "-")); if (exact) return exact;
  const words = [...new Set((want.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !/^(the|and|for|with|this|that|how|use)$/.test(w)).map(STEM))];
  const rank = pack.map((s) => ({ s, n: words.reduce((t, w) => t + (s.name.includes(w) ? 3 : 0) + (s.desc.toLowerCase().includes(w) ? 1 : 0), 0) })).sort((a, b) => b.n - a.n)[0];
  return rank && rank.n > 1 ? rank.s : null;
}
function skillTool(store, action, a) {
  const title = String(a.title || "").trim().slice(0, 80), at = store.findIndex((s) => s.title.toLowerCase() === title.toLowerCase());
  if (action === "learn") {
    const text = String(a.text || "").trim().slice(0, 1500); if (!title || !text) return fail("Give the skill a short title and the note to keep.");
    if (at >= 0) store[at] = { title, text }; else { store.unshift({ title, text }); store.length = Math.min(store.length, MAX_SKILLS); }
    return { ok: true, learned: title, skillsChanged: true };
  }
  if (action === "forget") { if (at < 0) return fail("No saved skill has that title."); store.splice(at, 1); return { ok: true, forgotten: title, skillsChanged: true }; }
  const want = String(a.pattern || title), words = want.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return { ok: true, skills: store.map((s) => s.title), ...(pack.length ? { guides: pack.map((s) => s.name) } : {}) };
  const found = store.map((s) => ({ s, n: words.filter((w) => `${s.title} ${s.text}`.toLowerCase().includes(w)).length })).filter((x) => x.n).sort((x, y) => y.n - x.n).slice(0, 3);
  const guide = guideFor(want), from = Math.max(0, Math.floor(Number(a.offset)) || 0), more = guide && guide.text.length > from + PART;
  return { ok: true, found: found.map((x) => x.s), ...(guide ? { guide: guide.name, content: guide.text.slice(from, from + PART), ...(more ? { nextOffset: from + PART } : {}) } : {}) };
}

export function applyTool(p, a = {}, store = []) {
  const action = String(a.action || "inspect");
  if (["learn", "skills", "forget"].includes(action)) return skillTool(store, action, a);
  if (action === "template") {
    const files = kitFiles(String(a.name || ""), a.title); if (!files) return fail(`Choose a starter: ${Object.keys(KIT).join(", ")}.`);
    checkpoint(p, `starter ${a.name}`);
    for (const [name, code] of Object.entries(files)) { const f = find(p, name); if (f) f.code = code; else p.files.push({ name, code }); }
    p.active = "index.html";
    // its page files come back with it, so the agent can edit at once instead of spending a step reading them
    return { ok: true, starter: a.name, files: Object.keys(files), code: Object.fromEntries(Object.entries(files).filter(([n]) => n !== "kit.css")), note: `Working starter written. Change only what the person asked, with edit; no need to read these files again. kit.css classes: ${KIT_CLASSES}.`, changed: true };
  }
  if (action === "ls") return { ok: true, project: p.name, active: p.active, files: p.files.map((f) => ({ name: f.name, lines: lines(f.code).length, bytes: f.code.length })) };
  if (action === "inspect") {
    const mem = find(p, MEMORY_FILE);
    const text = p.files.filter((f) => f !== mem).map((f) => `--- ${f.name} ---\n${f.code === KIT_CSS ? "(Simrah UI kit, unchanged)" : f.code}`).join("\n\n");
    return { ok: true, project: p.name, active: p.active, ...(mem ? { projectNotes: mem.code.slice(0, 3000) } : {}), todos: p.todos || [], ...(store.length ? { savedSkills: store.slice(0, 30).map((s) => s.title) } : {}), files: text.slice(0, OUT), truncated: text.length > OUT, ...(text.length > OUT ? { hint: "Use grep, then read with offset and limit." } : {}) };
  }
  if (action === "read") {
    const f = find(p, a.file); if (!f) return fail(`No project file named ${a.file || "(empty)"}.`);
    const all = lines(f.code), from = Math.max(1, Math.floor(Number(a.offset)) || 1), n = Math.min(2000, Math.max(1, Math.floor(Number(a.limit)) || 400));
    let out = "", i = from - 1;
    for (; i < Math.min(all.length, from - 1 + n); i++) { const row = `${i + 1}\t${all[i]}\n`; if (out.length + row.length > OUT && out) break; out += row; }
    return { ok: true, file: f.name, totalLines: all.length, content: out.slice(0, OUT), ...(i < all.length ? { nextOffset: i + 1 } : {}) };
  }
  if (action === "glob") { const re = globRe(a.pattern); return { ok: true, matches: p.files.map((f) => f.name).filter((n) => re.test(n)) }; }
  if (action === "grep") {
    const q = String(a.pattern || ""); if (!q) return fail("Provide a pattern to search for.");
    // Model-written patterns run on the page, so anything that can backtrack badly is searched as plain text.
    let re = null; if (q.length <= 100 && !/[+*}]\)?[+*{]|\([^)]*[+*|][^)]*\)[+*{]/.test(q)) try { re = new RegExp(q, "i"); } catch { re = null; }
    const only = a.file ? globRe(a.file) : null, hits = []; let total = 0;
    for (const f of p.files) { if (only && !only.test(f.name)) continue; lines(f.code).forEach((l, i) => { const s = l.slice(0, 2000); if (re ? re.test(s) : s.toLowerCase().includes(q.toLowerCase())) { total++; if (hits.length < 60) hits.push(`${f.name}:${i + 1}: ${s.trim().slice(0, 160)}`); } }); }
    return { ok: true, total, matches: hits, truncated: total > hits.length };
  }
  if (action === "todo") {
    if (Array.isArray(a.todos)) p.todos = a.todos.slice(0, 30).map((t) => ({ text: String(t?.text ?? t).slice(0, 200), status: ["pending", "in_progress", "done"].includes(t?.status) ? t.status : "pending" }));
    return { ok: true, todos: p.todos || [] };
  }
  if (action === "diff") {
    const last = p.history?.at(-1); if (!last) return { ok: true, diff: "", note: "No changes recorded yet." };
    const names = [...new Set([...last.files, ...p.files].map((f) => f.name))];
    const diff = names.map((n) => { const d = lineDiff(last.files.find((f) => f.name === n)?.code ?? "", p.files.find((f) => f.name === n)?.code ?? ""); return d ? `--- ${n}\n${d}` : ""; }).filter(Boolean).join("\n");
    return { ok: true, since: last.label, diff: diff.slice(0, OUT), truncated: diff.length > OUT };
  }
  if (action === "undo") {
    const last = p.history?.pop(); if (!last) return fail("Nothing to undo.");
    p.files = last.files; p.active = find(p, last.active)?.name || p.files[0]?.name;
    return { ok: true, undone: last.label, files: p.files.map((f) => f.name), changed: true };
  }
  if (action === "init") {
    if (find(p, MEMORY_FILE)) return { ok: true, note: `${MEMORY_FILE} already exists.` };
    checkpoint(p, `init ${MEMORY_FILE}`); p.files.push({ name: MEMORY_FILE, code: INIT(p) }); return { ok: true, written: MEMORY_FILE, changed: true };
  }
  if (action === "write") {
    const name = safeName(a.file || "agent.js"), code = String(a.code ?? "");
    if (!name || !code) return fail("Provide a valid file name and non-empty code.");
    if (code.length > MAX_FILE) return fail("That file is too large.");
    const f = find(p, name); checkpoint(p, `write ${name}`);
    if (f) f.code = code; else p.files.push({ name, code });
    p.active = f?.name || name; return { ok: true, written: p.active, bytes: code.length, changed: true };
  }
  if (action === "edit" || action === "multi_edit") {
    const f = find(p, a.file); if (!f) return fail(`No project file named ${a.file || "(empty)"}.`);
    const edits = action === "edit" ? [a] : Array.isArray(a.edits) ? a.edits : [];
    if (!edits.length) return fail("Provide edits as a list of {old, new}.");
    let code = f.code, count = 0;
    for (const [i, e] of edits.entries()) { const r = replaceOne(code, e); if (!r.ok) return fail(edits.length > 1 ? `Edit ${i + 1}: ${r.error} No edit was applied.` : r.error); code = r.code; count += r.count; }
    if (code.length > MAX_FILE) return fail("That file would become too large.");
    const diff = lineDiff(f.code, code); checkpoint(p, `edit ${f.name}`); f.code = code; p.active = f.name;
    return { ok: true, edited: f.name, replacements: count, diff: diff.slice(0, 2000), changed: true };
  }
  if (action === "delete") {
    const f = find(p, a.file); if (!f) return fail(`No project file named ${a.file || "(empty)"}.`);
    if (p.files.length < 2) return fail("A project must keep at least one file.");
    checkpoint(p, `delete ${f.name}`); p.files.splice(p.files.indexOf(f), 1);
    if (p.active === f.name) p.active = p.files[0].name;
    return { ok: true, deleted: f.name, changed: true };
  }
  if (action === "rename") {
    const f = find(p, a.file), to = safeName(a.to); if (!f) return fail(`No project file named ${a.file || "(empty)"}.`);
    if (!to || (find(p, to) && find(p, to) !== f)) return fail("Provide a new file name that is valid and not already used.");
    checkpoint(p, `rename ${f.name} → ${to}`); if (p.active === f.name) p.active = to; const from = f.name; f.name = to;
    return { ok: true, renamed: from, to, changed: true };
  }
  return null;
}

// "/grep foo" typed in the SIMCODE terminal: same tools, no AI used.
export const SLASH_HELP = "/new <dashboard|landing|app|scene3d|motion> [title] · /skills · /files · /read <file> [line] · /grep <text> · /glob <pattern> · /diff · /undo · /todos · /init · /delete <file> · /rename <file> <new> (no AI used)";
// "grep -n 'add(' app.js" or "grep add event": flags are dropped and a file name at the end limits the search.
function grepInput(rest) {
  const parts = (String(rest).match(/"[^"]*"|'[^']*'|\S+/g) || []).filter((x) => !/^-[a-zA-Z]+$/.test(x));
  const file = parts.length > 1 && /^[^"']*(\*|\.(html?|css|js|mjs|ts|json|py|sql|md|txt))$/i.test(parts.at(-1)) ? parts.pop() : "";
  const pattern = parts.join(" ").replace(/^(["'])(.*)\1$/, "$2").replace(/\\\|/g, "|");
  return { action: "grep", pattern, ...(file ? { file } : {}) };
}
export function slashInput(line) {
  const [cmd, ...args] = String(line).trim().slice(1).split(/\s+/);
  const map = { new: { action: "template", name: args[0], title: args.slice(1).join(" ") }, skills: { action: "skills", pattern: args.join(" ") }, files: { action: "ls" }, read: { action: "read", file: args[0], offset: args[1] }, grep: grepInput(args.join(" ")), glob: { action: "glob", pattern: args[0] }, diff: { action: "diff" }, undo: { action: "undo" }, todos: { action: "todo" }, init: { action: "init" }, delete: { action: "delete", file: args[0] }, rename: { action: "rename", file: args[0], to: args[1] } };
  return Object.hasOwn(map, cmd) ? map[cmd] : null;
}
export function formatResult(r) {
  // (a starter lists its files; its code is for the agent)
  if (!r.ok) return r.error;
  if (r.starter) return `Created: ${r.files.join(", ")}`;
  if (r.skills) return [...r.skills, ...(r.guides ? ["Built-in guides:", ...r.guides] : [])].join("\n") || "No saved skills yet.";
  if (r.found) return [...r.found.map((s) => `${s.title}: ${s.text}`), r.guide ? `${r.guide}\n\n${r.content}` : ""].filter(Boolean).join("\n\n") || "No skill matches.";
  if (r.content !== undefined) return r.content;
  if (r.diff !== undefined) return r.diff || r.note || "No differences.";
  if (r.matches) return r.matches.join("\n") || "No matches.";
  if (r.todos) return r.todos.map((t) => `${t.status === "done" ? "[x]" : t.status === "in_progress" ? "[~]" : "[ ]"} ${t.text}`).join("\n") || "No tasks yet.";
  if (r.files) return r.files.map((f) => (typeof f === "string" ? f : `${f.name}  ${f.lines} lines`)).join("\n");
  return r.note || "Done.";
}

// A terminal line from the agent, turned into the same tool call. No real shell: only these commands exist.
export const TERMINAL_HELP = "One command at a time, no pipes. Terminal commands: ls, cat <file>, grep <text>, glob <pattern>, run [file], test, python <code|file.py>, sql <statement|file.sql>, diff, undo, rm <file>, mv <file> <new>, init, todos.";
export function terminalInput(command) {
  const line = String(command || "").trim().replace(/^\//, "");
  const chain = line.split(/\s*(?:&&|;)\s*/).filter(Boolean);
  if (chain.length > 1) return chain.every((c) => /^(ls|wc|files)\b/.test(c)) ? { action: "ls" } : null; // one command at a time
  if (/^(ls|wc|files)\b/.test(line)) return { action: "ls" }; // the file list already gives line counts
  const [cmd = "", ...args] = line.split(/\s+/), rest = line.slice(cmd.length).trim();
  if (cmd === "run" || cmd === "test") return { action: "run", file: args[0] || "" };
  if (cmd === "python" || cmd === "sql") return !rest ? null : new RegExp(`^\\S+\\.${cmd === "sql" ? "sql" : "py"}$`, "i").test(rest) ? { action: "run", file: rest, language: cmd } : { action: cmd, code: rest };
  const alias = { ls: "files", cat: "read", rm: "delete", mv: "rename" };
  return slashInput("/" + [Object.hasOwn(alias, cmd) ? alias[cmd] : cmd, ...args].join(" "));
}
