// Coding Studio: a multi-file, in-browser workshop. Dependency-free editor with syntax colours, live sandboxed preview,
// console, templates, import (files, folders, .zip, project JSON, paste) and export (file, .zip, JSON, single HTML), plus the AI tutor.
import { KIT, kitFiles } from "../code/kit.js";
import { applyTool, setSkillPack, slashInput, formatResult, SLASH_HELP } from "../code/agentTools.js";
import { api } from "../api.js";
import { changesBetween, fetchProjectVersion, loadLinkedProject, syncLinkedProject } from "../code/projectSync.js";
import { fetchProjectZip } from "../chat/projectChat.js";
import { h, icon, sheet, toast } from "../ui.js";
import { state } from "../main.js";

/* ---------- templates ---------- */
const KIT_PICKS = Object.fromEntries(Object.entries(KIT).map(([k, v]) => [k, { name: v.name, note: v.note, files: kitFiles(k) }]));
const T = {
  ...KIT_PICKS,
  web: { name: "Web page", note: "HTML + CSS + JavaScript", files: {
    "index.html": `<main class="card">\n  <h1>Hello, Simrah learner 👋</h1>\n  <p>Edit the files on the left and watch this page change.</p>\n  <button id="btn">Click me</button>\n  <p id="out"></p>\n</main>`,
    "style.css": `body { font-family: system-ui, sans-serif; background: #f4f7fb; display: grid; place-items: center; min-height: 100vh; margin: 0; }\n.card { background: #fff; padding: 28px; border-radius: 18px; box-shadow: 0 10px 30px rgba(0,0,0,.1); text-align: center; }\nbutton { background: #4f46e5; color: #fff; border: 0; padding: 10px 18px; border-radius: 10px; font-size: 16px; cursor: pointer; }`,
    "script.js": `let clicks = 0;\ndocument.getElementById("btn").addEventListener("click", () => {\n  clicks++;\n  document.getElementById("out").textContent = "Clicked " + clicks + " time" + (clicks === 1 ? "" : "s");\n  console.log("clicks:", clicks);\n});` } },
  todo: { name: "To-do app", note: "DOM, events, localStorage-free state", files: {
    "index.html": `<div class="app">\n  <h1>Tasks</h1>\n  <form id="f"><input id="t" placeholder="Add a task" required><button>Add</button></form>\n  <ul id="list"></ul>\n</div>`,
    "style.css": `body{font-family:system-ui;background:#eef2ff;margin:0;padding:24px}.app{max-width:420px;margin:auto;background:#fff;padding:20px;border-radius:16px}\nform{display:flex;gap:8px}input{flex:1;padding:10px;border:1px solid #cbd5e1;border-radius:10px}button{padding:10px 14px;border:0;border-radius:10px;background:#4f46e5;color:#fff}\nli{padding:8px 0;border-bottom:1px solid #e2e8f0;cursor:pointer}li.done{text-decoration:line-through;opacity:.5}`,
    "script.js": `const tasks = [];\nconst list = document.getElementById("list");\nfunction draw() {\n  list.innerHTML = "";\n  tasks.forEach((t, i) => {\n    const li = document.createElement("li");\n    li.textContent = t.text; li.className = t.done ? "done" : "";\n    li.onclick = () => { t.done = !t.done; draw(); };\n    list.append(li);\n  });\n}\ndocument.getElementById("f").onsubmit = (e) => {\n  e.preventDefault();\n  const box = document.getElementById("t");\n  tasks.push({ text: box.value, done: false }); box.value = ""; draw();\n};` } },
  canvas: { name: "Canvas animation", note: "requestAnimationFrame", files: {
    "index.html": `<canvas id="c" width="480" height="320"></canvas>`,
    "style.css": `body{margin:0;background:#0b1220;display:grid;place-items:center;min-height:100vh}canvas{background:#111b30;border-radius:14px;max-width:96vw}`,
    "script.js": `const c = document.getElementById("c"), g = c.getContext("2d");\nconst balls = Array.from({ length: 12 }, () => ({ x: Math.random() * 480, y: Math.random() * 320, vx: (Math.random() - .5) * 4, vy: (Math.random() - .5) * 4, r: 8 + Math.random() * 14, h: Math.random() * 360 }));\nfunction tick() {\n  g.clearRect(0, 0, 480, 320);\n  for (const b of balls) {\n    b.x += b.vx; b.y += b.vy;\n    if (b.x < b.r || b.x > 480 - b.r) b.vx *= -1;\n    if (b.y < b.r || b.y > 320 - b.r) b.vy *= -1;\n    g.fillStyle = "hsl(" + b.h + " 80% 60%)"; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();\n  }\n  requestAnimationFrame(tick);\n}\ntick();` } },
  algo: { name: "JavaScript practice", note: "Console only, algorithms", files: {
    "script.js": `// Open the Console tab to see the output.\nfunction fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }\nconsole.log("Fibonacci:", Array.from({ length: 10 }, (_, i) => fib(i)).join(", "));\n\nfunction isPrime(n) { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; }\nconsole.log("Primes < 50:", Array.from({ length: 50 }, (_, i) => i).filter(isPrime).join(", "));\n\nconsole.table([{ name: "Ada", score: 98 }, { name: "Linus", score: 91 }]);` } },
  blank: { name: "Blank project", note: "Start from nothing", files: { "index.html": "", "style.css": "", "script.js": "" } },
};

/* ---------- storage ---------- */
const KEY = () => `simrah.codestudio.v2.${state?.user?.id || "guest"}`;
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY()) || "null"); if (v?.projects?.length) return v; } catch { /* fresh start */ } return null; };
const persist = (d) => { try { localStorage.setItem(KEY(), JSON.stringify(d)); } catch { toast("Browser storage is full. Export your project to keep it."); } };
const uid = () => Math.random().toString(36).slice(2, 9);
const skillsKey = () => `simrah.codestudio.skills.${state?.user?.id || "guest"}`;
const loadSkills = () => { try { const v = JSON.parse(localStorage.getItem(skillsKey()) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const saveSkills = (v) => { try { localStorage.setItem(skillsKey(), JSON.stringify(v)); } catch { toast("Browser storage is full. The skill was not kept."); } };
const mkProject = (tpl, name) => ({ id: uid(), name: name || T[tpl].name, files: Object.entries(T[tpl].files).map(([n, c]) => ({ name: n, code: c })), active: Object.keys(T[tpl].files)[0], updated: Date.now() });

/* ---------- language + highlighting ---------- */
const extOf = (n) => (n.split(".").pop() || "").toLowerCase();
const LANG = { js: "js", mjs: "js", ts: "js", jsx: "js", tsx: "js", json: "js", html: "html", htm: "html", css: "css", py: "py", sql: "sql", md: "md", txt: "txt", svg: "html", xml: "html" };
const KW = {
  js: "const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this super null undefined true false void yield delete interface type enum",
  py: "def return if elif else for while in not and or is None True False class import from as try except finally raise with lambda pass break continue yield global nonlocal async await",
  sql: "select from where insert into values update set delete create table drop alter join left right inner outer on group by order having limit as and or not null primary key foreign references distinct union count sum avg min max like in between case when then else end",
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function tokenize(src, lang) {
  if (lang === "html") {
    return esc(src).replace(/(&lt;!--[\s\S]*?--&gt;)|(&lt;\/?)([a-zA-Z][\w-]*)([^&]*?)(\/?&gt;)/g, (m, c, o, tag, attrs, e) => c ? `<i class="tk-c">${c}</i>` :
      `<i class="tk-p">${o}</i><i class="tk-k">${tag}</i>${attrs.replace(/([\w:-]+)(=)(&quot;[^&]*?&quot;|"[^"]*"|'[^']*')/g, '<i class="tk-a">$1</i>$2<i class="tk-s">$3</i>')}<i class="tk-p">${e}</i>`);
  }
  if (lang === "css") {
    return esc(src).replace(/(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(#[0-9a-fA-F]{3,8}\b)|(-?\d+\.?\d*(?:px|em|rem|%|vh|vw|s|ms|deg)?\b)|([\w-]+)(?=\s*:)|(@[\w-]+)/g, (m, c, s, hex, n, p, at) =>
      c ? `<i class="tk-c">${m}</i>` : s ? `<i class="tk-s">${m}</i>` : hex || n ? `<i class="tk-n">${m}</i>` : p ? `<i class="tk-a">${m}</i>` : `<i class="tk-k">${m}</i>`);
  }
  if (lang === "js" || lang === "py" || lang === "sql") {
    const kw = new RegExp(`\\b(?:${KW[lang].split(" ").join("|")})\\b`, lang === "sql" ? "gi" : "g");
    const cm = lang === "py" ? "#[^\\n]*" : lang === "sql" ? "--[^\\n]*" : "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/";
    const rx = new RegExp(`(${cm})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+\\.?\\d*\\b)|([A-Za-z_$][\\w$]*)(?=\\()|([A-Za-z_$][\\w$]*)`, "g");
    return esc(src).replace(rx, (m, c, s, n, fn, w) => c ? `<i class="tk-c">${m}</i>` : s ? `<i class="tk-s">${m}</i>` : n ? `<i class="tk-n">${m}</i>` : fn ? (kw.test(fn) ? (kw.lastIndex = 0, `<i class="tk-k">${m}</i>`) : `<i class="tk-f">${m}</i>`) : (kw.test(w) ? (kw.lastIndex = 0, `<i class="tk-k">${m}</i>`) : m));
  }
  return esc(src);
}

/* ---------- zip (store on write, inflate on read) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.code), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + data.length;
  }
  const cLen = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cLen, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}
async function readZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("That does not look like a .zip file.");
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = [], dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (name.endsWith("/")) continue;
    const ls = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(ls, ls + csize);
    let bytes;
    if (method === 0) bytes = raw;
    else if (method === 8 && typeof DecompressionStream === "function") bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else continue;
    out.push({ name, bytes });
  }
  return out;
}

/* ---------- helpers ---------- */
const SKIP = /(^|\/)(node_modules|\.git|__MACOSX|\.DS_Store|dist|build)(\/|$)/;
const TEXTY = /\.(html?|css|js|mjs|jsx|ts|tsx|json|md|txt|py|sql|svg|xml|csv|yml|yaml)$/i;
const download = (blob, name) => { const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const slug = (s) => (s || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
const SNIPPETS = [
  ["HTML page", `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>Page</title>\n</head>\n<body>\n  \n</body>\n</html>`],
  ["Flexbox centre", `display: flex;\nalign-items: center;\njustify-content: center;`],
  ["Grid columns", `display: grid;\ngrid-template-columns: repeat(auto-fit, minmax(180px, 1fr));\ngap: 12px;`],
  ["for loop", `for (let i = 0; i < 10; i++) {\n  console.log(i);\n}`],
  ["Fetch (needs network)", `const res = await fetch(url);\nconst data = await res.json();`],
  ["Class", `class Animal {\n  constructor(name) { this.name = name; }\n  speak() { return this.name + " makes a sound"; }\n}`],
  ["Event listener", `document.querySelector("#id").addEventListener("click", (e) => {\n  \n});`],
  ["Python function", `def greet(name):\n    return f"Hello, {name}!"\n\nprint(greet("world"))`],
  ["SQL query", `SELECT name, COUNT(*) AS total\nFROM students\nGROUP BY name\nORDER BY total DESC;`],
];

export async function codeStudio({ main, setTitle, agent = false }) {
  await import("../code/skillPack.js").then((m) => setSkillPack(m.PACK)).catch(() => {}); // offline without it, her own saved skills still work
  const agentMode = () => agent || new URLSearchParams(location.search).has("agent");
  setTitle("SIMCODE", "/simrah");
  main.className = "main wide cs-page";
  let status = { ai: false };
  try { status = await api.get("/api/ai-studio"); } catch { /* the first request will explain */ }

  let data = load() || { projects: [mkProject("web")], current: null, font: 14, wrap: false, auto: true };
  data.current = data.projects.find((p) => p.id === data.current)?.id || data.projects[0].id;
  const proj = () => data.projects.find((p) => p.id === data.current);
  const file = () => proj().files.find((f) => f.name === proj().active) || proj().files[0];
  // v3.15 /code-studio?project=prj_… links SIMCODE to a shared project in the person's account (loaded from the server).
  const linkId = new URLSearchParams(location.search).get("project") || "";
  if (/^prj_[a-f0-9-]+$/i.test(linkId)) {
    try {
      const got = await loadLinkedProject(fetch, linkId);
      const existing = data.projects.find((p) => p.serverId === linkId);
      if (!existing || existing.serverVersion !== got.version) {
        if (existing && !confirm(`Load version ${got.version} of "${got.name}" from your account? Unsynced changes on this device for this project will be replaced.`)) data.current = existing.id;
        else {
          const files = got.files.length ? got.files : [{ name: "index.html", code: "" }];
          const p = existing || { id: uid(), active: files[0].name, updated: Date.now() };
          Object.assign(p, { name: got.name, files, serverId: linkId, serverVersion: got.version, serverBaseline: got.baseline, active: (files.find((f) => /^index\.html?$/i.test(f.name)) || files[0]).name, updated: Date.now() });
          delete p.serverConflict;
          if (!existing) data.projects.unshift(p);
          data.current = p.id; persist(data);
          if (got.skipped?.length) toast(`${got.skipped.length} binary file${got.skipped.length === 1 ? "" : "s"} stayed in your account; SIMCODE edits text files.`);
        }
      } else data.current = existing.id;
    } catch (e) {
      const existing = data.projects.find((p) => p.serverId === linkId);
      if (existing) { data.current = existing.id; toast(`Showing the saved device copy: ${e.message}`); } else toast(e.message);
    }
    data.current = data.projects.find((p) => p.id === data.current)?.id || data.projects[0].id;
  }
  let dirty = false, saveT = null, runT = null, paintT = null, agentTimer = null, agentActive = false, previewResolve = null, previewRunPromise = Promise.resolve(false), paintedLines = -1, logs = [], err = null, aiHistory = [];
  let syncing = false, syncPending = false, syncT = null;
  const pythonFrame = h("iframe", { hidden: true, title: "Isolated Python runtime", src: "/api/code-studio/python-sandbox", sandbox: "allow-scripts allow-same-origin" });
  const pythonCalls = new Map(); let pythonReadyResolve = null, pythonIsReady = false, pythonReady = new Promise((resolve) => { pythonReadyResolve = resolve; });
  const resetPythonReady = () => { pythonIsReady = false; pythonReady = new Promise((resolve) => { pythonReadyResolve = resolve; }); };
  async function runPython(source) {
    if (!String(source || "").trim()) throw new Error("There is no Python code to run.");
    if (!pythonFrame.isConnected) throw new Error("The Python sandbox is not ready.");
    if (!pythonIsReady) await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error("Python runtime is still loading. Try again in a few seconds.")), 45_000); pythonReady.then(() => { clearTimeout(timer); resolve(); }); });
    const id = uid();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pythonCalls.delete(id); reject(new Error("Python stopped after 20 seconds.")); resetPythonReady(); try { pythonFrame.contentWindow.postMessage({ simrahPythonRestart: true }, location.origin); } catch {} }, 20_000);
      pythonCalls.set(id, (result) => { clearTimeout(timer); pythonCalls.delete(id); result.ok ? resolve(result) : reject(new Error(result.error || "Python execution failed.")); });
      pythonFrame.contentWindow.postMessage({ simrahPythonRun: true, id, code: String(source).slice(0, 40_000) }, location.origin);
    });
  }
  async function runSql(source) {
    if (!String(source || "").trim()) throw new Error("There is no SQL statement to run.");
    return api.post("/api/code-studio/sql", { sql: String(source).slice(0, 24_000) });
  }
  async function syncLinkedProjectNow(p) {
    if (!p?.serverId) return;
    if (syncing) { syncPending = true; return; }
    syncing = true;
    if (p === proj()) stamp.textContent = "Saving to your account…";
    try {
      const res = await syncLinkedProject(fetch, p.serverId, { expectedVersion: p.serverVersion || 0, files: p.files, baseline: p.serverBaseline || {}, label: "SIMCODE edit" });
      if (res.conflict) { p.serverConflict = true; persist(data); if (p === proj()) { stamp.textContent = "Changed elsewhere — reload"; toast(res.error || "Project changed elsewhere. Reload before saving."); } return; }
      p.serverVersion = res.version; p.serverBaseline = res.baseline; delete p.serverConflict; p.updated = Date.now(); persist(data);
      if (p === proj()) stamp.textContent = res.unchanged ? "Saved" : `Saved · v${res.version}`;
    } catch (e) {
      if (p === proj()) stamp.textContent = "Saved on this device · sync pending";
      toast(`Project sync failed: ${e.message}`);
    } finally {
      syncing = false;
      if (syncPending) { syncPending = false; if (p.serverId) syncLinkedProjectNow(p); }
    }
  }
  const save = () => {
    const p = proj(); p.updated = Date.now(); persist(data); dirty = false;
    if (p.serverId) { stamp.textContent = "Saving to your account…"; clearTimeout(syncT); syncT = setTimeout(() => { syncLinkedProjectNow(p); }, 50); }
    else stamp.textContent = "Saved";
  };
  const touch = () => { dirty = true; stamp.textContent = "Saving…"; clearTimeout(saveT); saveT = setTimeout(save, 600); if (data.auto) { clearTimeout(runT); runT = setTimeout(run, 650); } };

  /* ----- editor ----- */
  const code = h("textarea", { class: "cs-ta", spellcheck: "false", autocapitalize: "off", autocomplete: "off", autocorrect: "off", "aria-label": "Code editor", wrap: "off" });
  const hl = h("pre", { class: "cs-hl", "aria-hidden": "true" }), gut = h("div", { class: "cs-gut", "aria-hidden": "true" });
  const box = h("div", { class: "cs-ed" }, gut, h("div", { class: "cs-wrap" }, hl, code));
  const pos = h("span", { class: "cs-pos" }, "Ln 1, Col 1"), stamp = h("span", { class: "cs-stamp" }, "Saved");
  function paint() {
    const v = code.value, lang = LANG[extOf(file().name)] || "txt";
    // Large imported files stay responsive: skip expensive syntax colouring beyond 80 KB.
    hl.innerHTML = v.length > 80_000 ? esc(v) + "\n" : tokenize(v, lang) + "\n";
    const n = v.split("\n").length; if (n !== paintedLines) { paintedLines = n; gut.innerHTML = Array.from({ length: n }, (_, i) => i + 1).join("<br>"); }
    box.style.setProperty("--fs", data.font + "px"); box.classList.toggle("wrap", data.wrap); code.setAttribute("wrap", data.wrap ? "soft" : "off");
    gut.style.display = data.wrap ? "none" : "";
  }
  const sync = () => { hl.scrollTop = code.scrollTop; hl.scrollLeft = code.scrollLeft; gut.scrollTop = code.scrollTop; };
  const caret = () => { const s = code.value.slice(0, code.selectionStart).split("\n"); pos.textContent = `Ln ${s.length}, Col ${s.at(-1).length + 1}`; };
  const edit = (start, end, text, selStart, selEnd) => { code.focus(); code.setSelectionRange(start, end); if (!document.execCommand("insertText", false, text)) { code.setRangeText(text, start, end, "end"); } if (selStart != null) code.setSelectionRange(selStart, selEnd ?? selStart); };
  code.addEventListener("input", () => { file().code = code.value; clearTimeout(paintT); paintT = setTimeout(paint, 75); touch(); caret(); });
  code.addEventListener("scroll", sync);
  code.addEventListener("keyup", caret); code.addEventListener("click", caret);
  const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
  code.addEventListener("keydown", (e) => {
    const s = code.selectionStart, en = code.selectionEnd, v = code.value, mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === "Enter") { e.preventDefault(); run(); return; }
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(); toast("Saved."); return; }
    if (mod && e.key === "/") { e.preventDefault(); toggleComment(); return; }
    if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); openFind(); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      const ls = v.lastIndexOf("\n", s - 1) + 1;
      if (s !== en || e.shiftKey) {
        const lineEnd = en; const block = v.slice(ls, lineEnd), lines = block.split("\n");
        const out = e.shiftKey ? lines.map((l) => l.replace(/^( {1,2}|\t)/, "")) : lines.map((l) => "  " + l);
        edit(ls, lineEnd, out.join("\n"), ls, ls + out.join("\n").length);
      } else edit(s, en, "  ");
      return;
    }
    if (e.key === "Enter" && !mod) {
      const ls = v.lastIndexOf("\n", s - 1) + 1, line = v.slice(ls, s), indent = line.match(/^\s*/)[0], prev = v[s - 1], next = v[s];
      e.preventDefault();
      if ((prev === "{" || prev === "(" || prev === "[") && next === PAIRS[prev]) { edit(s, en, "\n" + indent + "  \n" + indent, s + 1 + indent.length + 2); return; }
      const extra = /[{(\[:]\s*$/.test(line) && extOf(file().name) !== "html" ? "  " : ""; edit(s, en, "\n" + indent + extra); return;
    }
    if (PAIRS[e.key] && !mod && !e.altKey) {
      const lang = LANG[extOf(file().name)];
      if (s !== en) { e.preventDefault(); edit(s, en, e.key + v.slice(s, en) + PAIRS[e.key], s + 1, en + 1); return; }
      if ((e.key === "'" && /\w/.test(v[s - 1] || "")) || (lang === "html" && e.key === "'")) return;
      if (v[s] === PAIRS[e.key] && "\"'`".includes(e.key)) { e.preventDefault(); code.setSelectionRange(s + 1, s + 1); return; }
      e.preventDefault(); edit(s, en, e.key + PAIRS[e.key], s + 1); return;
    }
    if (")]}".includes(e.key) && v[s] === e.key && s === en) { e.preventDefault(); code.setSelectionRange(s + 1, s + 1); return; }
    if (e.key === "Backspace" && s === en && PAIRS[v[s - 1]] === v[s] && s > 0) { e.preventDefault(); edit(s - 1, s + 1, ""); }
  });
  function toggleComment() {
    const v = code.value, s = code.selectionStart, en = code.selectionEnd, ls = v.lastIndexOf("\n", s - 1) + 1, ext = extOf(file().name);
    const open = ext === "css" ? "/* " : ext === "html" ? "<!-- " : ext === "py" ? "# " : ext === "sql" ? "-- " : "// ", close = ext === "css" ? " */" : ext === "html" ? " -->" : "";
    const lines = v.slice(ls, en).split("\n"), all = lines.every((l) => !l.trim() || l.trimStart().startsWith(open.trim()));
    const out = lines.map((l) => !l.trim() ? l : all ? l.replace(open.trim() + (l.includes(open) ? " " : ""), "").replace(close ? close.trim() : "\u0000", "") : l.replace(/^(\s*)/, `$1${open}`) + close);
    edit(ls, en, out.join("\n"), ls, ls + out.join("\n").length);
  }

  /* ----- find & replace ----- */
  const fq = h("input", { class: "input", placeholder: "Find", "aria-label": "Find" }), fr = h("input", { class: "input", placeholder: "Replace", "aria-label": "Replace" });
  const fcount = h("small", { class: "muted" });
  const findBar = h("div", { class: "cs-find", hidden: true }, fq, fr, fcount,
    h("button", { class: "btn soft small", type: "button", onclick: () => step(1) }, "Next"), h("button", { class: "btn soft small", type: "button", onclick: () => step(-1) }, "Prev"),
    h("button", { class: "btn soft small", type: "button", onclick: replaceOne }, "Replace"), h("button", { class: "btn soft small", type: "button", onclick: replaceAll }, "All"),
    h("button", { class: "btn soft small", type: "button", "aria-label": "Close find", onclick: () => { findBar.hidden = true; code.focus(); } }, "✕"));
  const hits = () => { const q = fq.value; if (!q) return []; const out = []; let i = -1; const v = code.value.toLowerCase(), l = q.toLowerCase(); while ((i = v.indexOf(l, i + 1)) >= 0) out.push(i); return out; };
  function openFind() { findBar.hidden = false; const sel = code.value.slice(code.selectionStart, code.selectionEnd); if (sel && !sel.includes("\n")) fq.value = sel; fq.focus(); fq.select(); count(); }
  function count() { fcount.textContent = fq.value ? `${hits().length} found` : ""; }
  function step(dir) {
    const hs = hits(); count(); if (!hs.length) return;
    const cur = code.selectionStart; let t = dir > 0 ? hs.find((x) => x >= code.selectionEnd) ?? hs[0] : [...hs].reverse().find((x) => x < cur) ?? hs.at(-1);
    code.focus(); code.setSelectionRange(t, t + fq.value.length);
    const line = code.value.slice(0, t).split("\n").length; code.scrollTop = Math.max(0, (line - 4) * data.font * 1.6); sync(); caret();
  }
  function replaceOne() { if (code.value.slice(code.selectionStart, code.selectionEnd).toLowerCase() === fq.value.toLowerCase() && fq.value) edit(code.selectionStart, code.selectionEnd, fr.value); step(1); }
  function replaceAll() { const q = fq.value; if (!q) return; const n = hits().length; code.value = code.value.split(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")).join(fr.value); file().code = code.value; paint(); touch(); count(); toast(`${n} replaced.`); }
  fq.oninput = count; fq.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); } if (e.key === "Escape") { findBar.hidden = true; code.focus(); } };

  /* ----- files & projects ----- */
  const tabs = h("div", { class: "cs-tabs", role: "tablist" }), tree = h("div", { class: "cs-tree" });
  const projSel = h("select", { class: "input", "aria-label": "Project" });
  function validName(n) { n = n.trim().replace(/^\/+/, ""); if (!n || n.length > 80 || /[\\:*?"<>|]|\.\./.test(n)) { toast("Use a simple file name such as app.js"); return null; } return n; }
  function addFile(name, content = "") {
    name = validName(name ?? ""); if (!name) return;
    if (proj().files.some((f) => f.name === name)) return toast("A file with that name exists.");
    proj().files.push({ name, code: content }); proj().active = name; refresh(); touch();
  }
  function renameFile(f) { const n = validName(prompt("Rename file", f.name) || ""); if (!n || n === f.name) return; if (proj().files.some((x) => x.name === n)) return toast("A file with that name exists."); if (proj().active === f.name) proj().active = n; f.name = n; refresh(); touch(); }
  function removeFile(f) { if (proj().files.length < 2) return toast("A project needs at least one file."); if (!confirm(`Delete ${f.name}?`)) return; proj().files = proj().files.filter((x) => x !== f); proj().active = proj().files[0].name; refresh(); touch(); }
  const fileIcon = (n) => ({ html: "🌐", css: "🎨", js: "⚡", json: "{}", py: "🐍", sql: "🗄", md: "📝" }[extOf(n)] || "📄");
  function renderTree() {
    tree.replaceChildren(...[...proj().files].sort((a, b) => a.name.localeCompare(b.name)).map((f) => h("div", { class: "cs-file" + (f.name === proj().active ? " on" : "") },
      h("button", { type: "button", class: "cs-fname", onclick: () => { proj().active = f.name; refresh(); } }, h("span", null, fileIcon(f.name)), f.name),
      h("button", { type: "button", class: "cs-mini", "aria-label": "Rename " + f.name, onclick: () => renameFile(f) }, "✎"),
      h("button", { type: "button", class: "cs-mini", "aria-label": "Delete " + f.name, onclick: () => removeFile(f) }, "✕"))));
    tabs.replaceChildren(...proj().files.map((f) => h("button", { type: "button", role: "tab", class: "cs-tab" + (f.name === proj().active ? " on" : ""), "aria-selected": String(f.name === proj().active), onclick: () => { proj().active = f.name; refresh(); } }, f.name)));
    projSel.replaceChildren(...data.projects.map((p) => h("option", { value: p.id, selected: p.id === data.current }, p.name)));
  }
  function refresh() { if (/\.html?$/i.test(file().name) && file().name !== viewPage) { viewPage = file().name; trail.length = 0; if (frame) queueMicrotask(run); } renderTree(); code.value = file().code; paint(); caret(); persist(data); }
  projSel.onchange = () => { save(); data.current = projSel.value; refresh(); run(); };

  /* ----- run: sandboxed preview + console ----- */
  let frame = null; const frameWrap = h("div", { class: "cs-frame-wrap" });
  const consoleBox = h("div", { class: "cs-console", role: "log", "aria-live": "polite" }), consoleCount = h("span", { class: "cs-badge", hidden: true });
  const askFix = h("button", { type: "button", class: "btn soft small", hidden: true, onclick: () => { sel("ai"); question.value = `My code shows this error: ${err}. What is wrong and how do I fix it?`; question.focus(); } }, icon("sparkle"), "Ask Simrah to fix");
  const token = uid();
  function log(kind, text) {
    logs.push({ kind, text }); if (logs.length > 300) logs.shift();
    consoleBox.append(h("div", { class: "cs-line " + kind }, text)); consoleBox.scrollTop = consoleBox.scrollHeight;
    const n = logs.filter((l) => l.kind === "error").length; consoleCount.hidden = !n; consoleCount.textContent = String(n);
    if (kind === "error") { err = text.slice(0, 300); askFix.hidden = !status.ai; }
  }
  window.addEventListener("message", onMsg);
  function onMsg(e) {
    if (!e.data) return;
    if (pythonFrame?.contentWindow === e.source) {
      if (e.data.simrahPythonReady) { pythonIsReady = true; pythonReadyResolve?.(); pythonReadyResolve = null; }
      else if (e.data.simrahPython) pythonCalls.get(e.data.id)?.(e.data);
      return;
    }
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data.sandboxReady) { frame.contentWindow.postMessage({ doc: pending, t: token }, "*"); return; }
    if (e.data.t !== token) return;
    if (e.data.k === "ready") { previewResolve?.(true); previewResolve = null; return; }
    if (e.data.k === "nav") { const cur = currentPage(), f = findFile(resolvePath(String(e.data.m), cur ? cur.name : "index.html")); if (f && /\.html?$/i.test(f.name)) { openPage(f.name, false); return; } log("warn", `Link to "${e.data.m}": no such page in this project.`); return; }
    if (e.data.k === "store") {
      try { const [n, entries] = JSON.parse(e.data.m); if ((n === "localStorage" || n === "sessionStorage") && e.data.m.length < 500_000) previewStore.set(proj().id, { ...previewStore.get(proj().id), [n]: Object.fromEntries(entries) }); } catch { /* not storage data */ }
      return;
    }
    if (e.data.k === "ext") { log("warn", `External link ${e.data.m} is blocked in the preview.`); return; }
    log(e.data.k, String(e.data.m).slice(0, 2000));
  }
  const cleanup = new MutationObserver(() => { if (!main.contains(frameWrap)) { window.removeEventListener("message", onMsg); clearTimeout(runT); clearTimeout(saveT); clearTimeout(paintT); clearTimeout(agentTimer); for (const fn of pythonCalls.values()) fn({ ok: false, error: "SIMCODE closed." }); if (dirty) persist(data); cleanup.disconnect(); } });
  cleanup.observe(document.body, { childList: true, subtree: true });
  const bridge = `(()=>{const T=${JSON.stringify(token)},send=(k,m)=>parent.postMessage({t:T,k,m},"*"),fmt=a=>a.map(x=>{try{return typeof x==="string"?x:x instanceof Error?x.stack||x.message:JSON.stringify(x,null,1)}catch{return String(x)}}).join(" ");
['log','info','warn','error','debug'].forEach(k=>{const o=console[k];console[k]=(...a)=>{send(k==="warn"?"warn":k==="error"?"error":"log",fmt(a));try{o.apply(console,a)}catch{}}});
console.table=(d)=>send("log",fmt([d]));
/* v3.13: the preview has no origin of its own, so browser storage threw, forms could not submit and dialogs did nothing. */
const seed=window.__previewStore||{};delete window.__previewStore;for(const n of ['localStorage','sessionStorage']){const m=new Map(Object.entries(seed[n]||{})),save=()=>send('store',JSON.stringify([n,[...m]]));const s={getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v));save()},removeItem:k=>{m.delete(String(k));save()},clear:()=>{m.clear();save()},key:i=>[...m.keys()][i]??null,get length(){return m.size}};try{Object.defineProperty(window,n,{configurable:true,value:s})}catch{}}
window.alert=x=>send('log','alert: '+fmt([x]));window.confirm=x=>(send('log','confirm (the preview answers OK): '+fmt([x])),true);window.prompt=(x,d)=>(send('log','prompt (the preview uses the default): '+fmt([x])),d??null);
document.addEventListener("click",e=>{const a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a)return;const r=a.getAttribute("href");if(!r||r[0]==="#"||/^(mailto:|tel:|javascript:)/i.test(r))return;e.preventDefault();send(/^(https?:)?\\/\\//i.test(r)?"ext":"nav",r)},true);addEventListener("error",e=>send("error",(e.message||"Error")+(e.lineno?" (line "+e.lineno+")":"")));addEventListener("unhandledrejection",e=>send("error","Unhandled promise: "+fmt([e.reason])))})();`;
  const previewStore = new Map(); // what a previewed app saved, kept per project while the studio is open
  const bootStore = () => `window.__previewStore=${JSON.stringify(previewStore.get(proj().id) || {}).replace(/</g, "\\u003c")};`;
  /* ----- multi-page: the page being previewed, links between pages, per-page assets ----- */
  let viewPage = null; const trail = [];
  const pagesOf = () => proj().files.filter((f) => /\.html?$/i.test(f.name));
  const dirOf = (n) => (n.includes("/") ? n.slice(0, n.lastIndexOf("/") + 1) : "");
  function resolvePath(href, from) {
    let h0 = String(href).split("#")[0].split("?")[0]; if (!h0) return null;
    const parts = (h0.startsWith("/") ? h0.slice(1) : dirOf(from) + h0).split("/"), out = [];
    for (const p of parts) { if (p === "." || p === "") continue; if (p === "..") out.pop(); else out.push(p); }
    return out.join("/");
  }
  const findFile = (path) => { if (!path) return null; const P = proj().files; return P.find((f) => f.name === path) || P.find((f) => f.name.toLowerCase() === path.toLowerCase()) || (!path.includes("/") ? P.find((f) => f.name.split("/").pop() === path) : null) || null; };
  const currentPage = () => pagesOf().find((f) => f.name === viewPage) || pagesOf().find((f) => f.name === "index.html") || pagesOf()[0] || null;
  const pageSel = h("select", { class: "input", "aria-label": "Page to preview", onchange: () => openPage(pageSel.value, true) });
  const backBtn = h("button", { type: "button", class: "btn soft small", "aria-label": "Back to the previous page", disabled: true, onclick: () => { const p = trail.pop(); if (p) { viewPage = p; run(); } } }, "◀");
  function drawPages() {
    const pages = pagesOf(), cur = currentPage();
    pageSel.replaceChildren(...pages.map((f) => h("option", { value: f.name, selected: cur && f.name === cur.name }, f.name)));
    pageSel.hidden = pages.length < 2; backBtn.hidden = pages.length < 2; backBtn.disabled = !trail.length;
  }
  function openPage(name, fresh) { const cur = currentPage(); if (!fresh && cur) trail.push(cur.name); else trail.length = 0; viewPage = name; run(); }

  function build(forExport) {
    const P = proj().files, entry = currentPage();
    const body = entry ? entry.code : "", base = entry ? entry.name : "index.html";
    const hasFull = /<html[\s>]|<!doctype/i.test(body);
    const esc2 = (t) => t.replace(/<\/script/gi, "<\\/script");
    let usedLocal = false;
    let doc = hasFull ? body : `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(proj().name)}</title></head><body>${body}</body></html>`;
    // Inline the files this page really links to (stylesheets, scripts, svg images), wherever they sit in the project.
    doc = doc.replace(/<link\b[^>]*>/gi, (m) => {
      const href = (m.match(/href=["']([^"']+)["']/i) || [])[1]; if (!href || !/rel=["']?stylesheet/i.test(m) || /^(https?:)?\/\//i.test(href)) return m;
      const f = findFile(resolvePath(href, base)); if (!f) return m; usedLocal = true; return `<style data-file="${esc(f.name)}">\n${f.code}\n</style>`;
    }).replace(/<script\b([^>]*)\ssrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, pre, src, post) => {
      if (/^(https?:)?\/\//i.test(src)) return m; const f = findFile(resolvePath(src, base)); if (!f) return m; usedLocal = true;
      const mod = /type=["']module["']/i.test(pre + post) || /\.mjs$/i.test(f.name) ? ' type="module"' : "";
      return `<script${mod} data-file="${esc(f.name)}">\n${esc2(f.code)}\n<\/script>`;
    }).replace(/(<img\b[^>]*\ssrc=)["']([^"']+\.svg)["']/gi, (m, pre, src) => { const f = findFile(resolvePath(src, base)); return f ? `${pre}"data:image/svg+xml;utf8,${encodeURIComponent(f.code)}"` : m; });
    // A simple page that links nothing and has no code of its own still gets the project's root stylesheet and script.
    if (!usedLocal && !/<style[\s>]|<script[\s>]/i.test(body)) {
      const root = (re) => P.filter((f) => re.test(f.name) && !f.name.includes("/"));
      const css = root(/\.css$/i).map((f) => `<style data-file="${esc(f.name)}">\n${f.code}\n</style>`).join("\n");
      const js = root(/\.m?js$/i).map((f) => `<script${/\.mjs$/i.test(f.name) ? ' type="module"' : ""}>\n${esc2(f.code)}\n<\/script>`).join("\n");
      const inject = (t, tag, add) => (new RegExp(`</${tag}>`, "i").test(t) ? t.replace(new RegExp(`</${tag}>`, "i"), () => add + `</${tag}>`) : t + add);
      doc = inject(inject(doc, "head", css), "body", js);
    }
    if (!forExport) doc = /<head[^>]*>/i.test(doc) ? doc.replace(/<head[^>]*>/i, (m) => `${m}<script>${bootStore()}${bridge}<\/script>`) : `<script>${bootStore()}${bridge}<\/script>` + doc;
    return doc;
  }
  let pending = "";
  function run() {
    clearTimeout(runT); logs = []; err = null; askFix.hidden = true; consoleBox.replaceChildren(); consoleCount.hidden = true;
    previewRunPromise = new Promise((resolve) => { previewResolve = resolve; setTimeout(() => { if (previewResolve === resolve) { previewResolve = null; resolve(false); } }, 8000); });
    drawPages(); pending = build(false);
    const f = h("iframe", { class: "cs-frame", title: "Sandboxed preview", sandbox: "allow-scripts allow-forms", src: "/api/code-studio/sandbox", style: { width: device.value || "100%" } });
    frame = f; frameWrap.replaceChildren(f); fitFrame();
  }
  // v2.25 a phone, tablet or desktop width is shown whole: the page is laid out at that width and scaled to fit the
  // pane (before, 1100 px was squeezed into a narrow pane with scroll bars).
  function fitFrame() {
    if (!frame) return;
    const w = parseInt(device.value, 10);
    if (!w || device.value === "100%") { Object.assign(frame.style, { width: "100%", height: "100%", transform: "", transformOrigin: "" }); return; }
    const s = Math.min(1, (frameWrap.clientWidth - 2) / w) || 1;
    Object.assign(frame.style, { width: `${w}px`, height: `${Math.max(200, frameWrap.clientHeight / s)}px`, transform: `scale(${s})`, transformOrigin: "0 0" });
  }
  const device = h("select", { class: "input", "aria-label": "Preview size", onchange: () => { data.device = device.value; persist(data); fitFrame(); } },
    ...[["100%", "Fit"], ["390px", "Phone 390"], ["768px", "Tablet 768"], ["1100px", "Desktop 1100"], ["1366px", "Laptop 1366"]].map(([v, n]) => h("option", { value: v }, n)));
  if (data.device) device.value = data.device;
  try { new ResizeObserver(() => fitFrame()).observe(frameWrap); } catch { /* old browser: no scaling */ }

  /* ----- import / export ----- */
  const picker = h("input", { type: "file", multiple: "", hidden: true, accept: ".html,.htm,.css,.js,.mjs,.jsx,.ts,.tsx,.json,.md,.txt,.py,.sql,.svg,.xml,.csv,.yml,.yaml,.zip,.studio" });
  const folder = h("input", { type: "file", hidden: true }); folder.setAttribute("webkitdirectory", ""); folder.setAttribute("directory", "");
  async function ingest(list) {
    const items = []; let skipped = 0, name = null;
    for (const f of list) {
      const rel = (f.webkitRelativePath || f.name).replace(/^\/+/, "");
      if (SKIP.test(rel)) { skipped++; continue; }
      if (/\.zip$/i.test(f.name)) {
        try { for (const z of await readZip(await f.arrayBuffer())) { if (SKIP.test(z.name) || !TEXTY.test(z.name) || z.bytes.length > 1_500_000) { skipped++; continue; } items.push({ name: z.name, code: new TextDecoder().decode(z.bytes) }); } name = f.name.replace(/\.zip$/i, ""); } catch (e) { toast(e.message); }
        continue;
      }
      if (/\.(studio|json)$/i.test(f.name) && f.size < 8_000_000) {
        try { const j = JSON.parse(await f.text()); if (j?.studio === "simrah-code" && Array.isArray(j.files)) { for (const x of j.files) if (x?.name) items.push({ name: String(x.name), code: String(x.code ?? "") }); name = j.name || null; continue; } } catch { /* plain json file */ }
      }
      if (!TEXTY.test(f.name) || f.size > 1_500_000) { skipped++; continue; }
      items.push({ name: rel, code: await f.text() });
    }
    if (!items.length) return toast(skipped ? "Nothing importable: only text files up to 1.5 MB are supported." : "No files chosen.");
    // Drop a shared top-level folder (common for zips and folder picks).
    const first = items[0].name.split("/")[0];
    if (items.length > 1 && items.every((i) => i.name.includes("/") && i.name.split("/")[0] === first)) items.forEach((i) => (i.name = i.name.slice(first.length + 1)));
    const clean = items.map((i) => ({ name: i.name.replace(/\.\./g, "").slice(0, 120), code: i.code })).filter((i) => i.name).slice(0, 200);
    const asNew = clean.length > 1 || proj().files.every((f) => !f.code.trim());
    if (asNew) {
      save(); const p = { id: uid(), name: name || first || "Imported project", files: clean, active: (clean.find((c) => /^index\.html?$/i.test(c.name)) || clean[0]).name, updated: Date.now() };
      data.projects.unshift(p); data.current = p.id;
    } else { for (const c of clean) { const ex = proj().files.find((f) => f.name === c.name); if (ex) ex.code = c.code; else proj().files.push(c); } proj().active = clean[0].name; }
    refresh(); run(); toast(`Imported ${clean.length} file${clean.length === 1 ? "" : "s"}${skipped ? `, skipped ${skipped}` : ""}.`);
  }
  picker.onchange = async () => { await ingest([...picker.files]); picker.value = ""; };
  folder.onchange = async () => { await ingest([...folder.files]); folder.value = ""; };
  const exportMenu = {
    "This file": () => download(new Blob([file().code], { type: "text/plain" }), file().name.split("/").pop()),
    "Project as .zip": () => download(makeZip(proj().files), slug(proj().name) + ".zip"),
    "Single HTML page": () => download(new Blob([build(true)], { type: "text/html" }), slug(proj().name) + ".html"),
    "Backup (.studio)": () => download(new Blob([JSON.stringify({ studio: "simrah-code", version: 2, name: proj().name, files: proj().files }, null, 1)], { type: "application/json" }), slug(proj().name) + ".studio"),
    "Copy this file": async () => { try { await navigator.clipboard.writeText(file().code); toast("Copied."); } catch { toast("Copy was blocked by the browser."); } },
  };
  const exportSel = h("select", { class: "input", "aria-label": "Export", onchange: () => { const f = exportMenu[exportSel.value]; exportSel.selectedIndex = 0; if (f) f(); } },
    h("option", { value: "" }, "Export ▾"), ...Object.keys(exportMenu).map((k) => h("option", { value: k }, k)));
  const importSel = h("select", { class: "input", "aria-label": "Import", onchange: () => {
    const v = importSel.value; importSel.selectedIndex = 0;
    if (v === "files") picker.click(); else if (v === "folder") folder.click();
    else if (v === "paste") { const t = prompt("Paste your code. It will become a new file."); if (t) addFile(prompt("File name (e.g. app.js)", "pasted.js") || "pasted.js", t); }
  } }, h("option", { value: "" }, "Import ▾"), h("option", { value: "files" }, "Files or .zip…"), h("option", { value: "folder" }, "A whole folder…"), h("option", { value: "paste" }, "Paste code…"));
  const drop = h("div", { class: "cs-drop", hidden: true }, h("b", null, "Drop files, a folder or a .zip to import"));
  async function dropped(e) {
    e.preventDefault(); drop.hidden = true;
    const out = []; const walk = async (en, path = "") => {
      if (en.isFile) await new Promise((res) => en.file((f) => { Object.defineProperty(f, "webkitRelativePath", { value: path + f.name }); out.push(f); res(); }, res));
      else if (en.isDirectory) { const rd = en.createReader(); let all = []; for (;;) { const b = await new Promise((r) => rd.readEntries(r, () => r([]))); if (!b.length) break; all = all.concat(b); } for (const c of all) await walk(c, path + en.name + "/"); }
    };
    const its = [...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    if (its.length) for (const en of its) await walk(en); else out.push(...e.dataTransfer.files);
    await ingest(out);
  }
  main.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); drop.hidden = false; } });
  main.addEventListener("dragleave", (e) => { if (e.target === drop) drop.hidden = true; });
  main.addEventListener("drop", dropped);

  /* ----- AI ----- */
  const question = h("textarea", { class: "input", rows: 3, maxlength: 1800, placeholder: "Ask anything about your code…", "aria-label": "Question for Simrah" });
  const answer = h("div", { class: "code-tutor-answer cs-answer", hidden: true });
  const lang = h("select", { class: "input", "aria-label": "Language" }, ...["Auto-detect", "JavaScript", "HTML and CSS", "Python", "SQL", "TypeScript", "Other"].map((n) => h("option", { value: n }, n)));
  const scope = h("select", { class: "input", "aria-label": "What Simrah sees" }, h("option", { value: "file" }, "This file"), h("option", { value: "all" }, "Whole project"), h("option", { value: "sel" }, "Selected text"));
  const ask = h("button", { class: "btn", type: "button", disabled: !status.ai }, icon("sparkle"), status.ai ? "Ask Simrah" : "AI tutor unavailable");
  async function askAI(q) {
    q = (q || question.value).trim(); if (!q) return toast("Ask a question first.");
    let ctx = scope.value === "all" ? proj().files.map((f) => `--- ${f.name} ---\n${f.code}`).join("\n\n") : scope.value === "sel" && code.selectionEnd > code.selectionStart ? code.value.slice(code.selectionStart, code.selectionEnd) : `--- ${file().name} ---\n${file().code}`;
    if (err) ctx += `\n\nConsole error: ${err}`;
    ask.disabled = true; answer.hidden = false; answer.textContent = "Simrah is reading your code…";
    try { import("./studio.js").then((s) => s.noteStudioUse("code", q)).catch(() => {}); const thread = [...aiHistory.slice(-2).map((x) => `Earlier ${x.role}: ${x.text}`), `Current request: ${q}`].join("\n\n").slice(-1750); const r = await api.post("/api/code-studio/tutor", { language: lang.value === "Auto-detect" ? "Auto" : lang.value, question: thread, code: ctx.slice(0, 24000) }); aiHistory.push({ role: "you", text: q.slice(0, 500) }, { role: "Simrah", text: String(r.answer || "").slice(0, 700) }); aiHistory = aiHistory.slice(-6); renderAnswer(r.answer); } catch (e) { answer.textContent = e.message; }
    ask.disabled = !status.ai;
  }
  function renderAnswer(text) {
    answer.replaceChildren(); const parts = String(text).split(/```/);
    parts.forEach((seg, i) => {
      if (i % 2 === 0) { if (seg.trim()) answer.append(h("p", null, seg.trim())); return; }
      const body = seg.replace(/^[\w+-]*\n/, "");
      answer.append(h("div", { class: "cs-snip" }, h("pre", null, h("code", null, body.trimEnd())), h("div", { class: "row wrap" },
        h("button", { type: "button", class: "btn soft small", onclick: () => { edit(code.selectionStart, code.selectionEnd, body.trimEnd()); toast("Inserted at the cursor."); sel("code"); } }, "Insert at cursor"),
        h("button", { type: "button", class: "btn soft small", onclick: () => { code.value = body.trimEnd(); file().code = code.value; paint(); touch(); toast("Replaced this file."); sel("code"); } }, "Replace file"),
        h("button", { type: "button", class: "btn soft small", onclick: async () => { try { await navigator.clipboard.writeText(body.trimEnd()); toast("Copied."); } catch { toast("Copy was blocked."); } } }, "Copy"))));
    });
  }
  ask.onclick = () => askAI();
  const quick = [["Explain", "Explain what this code does, step by step, in simple language."], ["Find bugs", "Find bugs or mistakes in this code and show the corrected version."], ["Improve", "Suggest improvements for readability and best practice, with the improved code."], ["Add comments", "Add helpful comments to this code and show the commented version."], ["Make a quiz", "Write 4 short questions to test my understanding of this code, with answers at the end."]];
  const aiPanel = h("div", { class: "cs-ai" }, h("div", { class: "cs-chips" }, quick.map(([n, q]) => h("button", { type: "button", class: "chip", disabled: !status.ai, onclick: () => askAI(q) }, n))),
    h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Simrah sees"), scope), h("label", { class: "field" }, h("span", null, "Language"), lang)), question, ask, answer,
    h("p", { class: "small muted" }, "Simrah only sees the code you choose above. Avoid passwords and keys. Code runs only in your browser sandbox."));

  /* ----- layout ----- */
  const snip = h("select", { class: "input", "aria-label": "Snippets", onchange: () => { const s = SNIPPETS.find((x) => x[0] === snip.value); snip.selectedIndex = 0; if (s) edit(code.selectionStart, code.selectionEnd, s[1]); } }, h("option", { value: "" }, "Snippets ▾"), ...SNIPPETS.map(([n]) => h("option", { value: n }, n)));
  const tplSel = h("select", { class: "input", "aria-label": "New project", onchange: () => { const k = tplSel.value; tplSel.selectedIndex = 0; if (!k) return; save(); const p = mkProject(k); data.projects.unshift(p); data.current = p.id; refresh(); run(); } },
    h("option", { value: "" }, "New project ▾"), ...Object.entries(T).map(([k, v]) => h("option", { value: k }, `${v.name} · ${v.note}`)));
  const fsz = (d) => { data.font = Math.max(11, Math.min(22, data.font + d)); paint(); persist(data); };
  const wrapBtn = h("button", { type: "button", class: "btn soft small", "aria-pressed": String(data.wrap), onclick: () => { data.wrap = !data.wrap; wrapBtn.setAttribute("aria-pressed", String(data.wrap)); paint(); persist(data); } }, "Wrap");
  const autoBtn = h("button", { type: "button", class: "btn soft small", "aria-pressed": String(data.auto), onclick: () => { data.auto = !data.auto; autoBtn.setAttribute("aria-pressed", String(data.auto)); persist(data); toast(data.auto ? "Live preview on." : "Live preview off. Press Run."); } }, "Live");
  const nameBtn = h("button", { type: "button", class: "btn soft small", onclick: () => { const n = (prompt("Project name", proj().name) || "").trim().slice(0, 60); if (n) { proj().name = n; renderTree(); persist(data); } } }, "Rename");
  const delBtn = h("button", { type: "button", class: "btn soft small", onclick: () => { const linked = !!proj().serverId; if (data.projects.length < 2) return toast(linked ? "Keep at least one local project before removing this device copy." : "Keep at least one project."); if (!confirm(linked ? `Remove the device copy of "${proj().name}"? The project stays in your account.` : `Delete project "${proj().name}"? Export it first if you want a copy.`)) return; data.projects = data.projects.filter((p) => p.id !== data.current); data.current = data.projects[0].id; refresh(); run(); } }, "Delete");
  const addBtn = h("button", { type: "button", class: "btn soft small", onclick: () => { const n = prompt("New file name (e.g. app.js, page.html, notes.md)", "new.js"); if (n) addFile(n); } }, "+ File");

  const panes = { code: null, preview: null, console: null, ai: null };
  const codePane = h("section", { class: "cs-pane cs-codepane" }, tabs, findBar, box, h("div", { class: "cs-status" }, pos, stamp));
  const previewPane = h("section", { class: "cs-pane cs-prevpane" }, h("div", { class: "cs-bar" }, h("span", { class: "row" }, backBtn, h("b", null, "Preview"), pageSel), device), frameWrap);
  const terminalInput = h("input", { class: "input cs-terminal-input", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "help · /grep · /undo · files · run · test · python · sql · open · clear", "aria-label": "SIMCODE sandbox command" });
  function executeCommand() {
    const raw = terminalInput.value.trim(); if (!raw) return;
    const [cmd, ...args] = raw.split(/\s+/), arg = args.join(" "); terminalInput.value = "";
    if (cmd.startsWith("/")) {
      const input = slashInput(raw); if (!input) return log(cmd === "/help" ? "log" : "error", SLASH_HELP);
      if (input.action === "template" && kitFiles(input.name)) { save(); const p = mkProject(input.name, input.title); data.projects.unshift(p); data.current = p.id; refresh(); save(); run(); return log("log", `New project: ${p.name}`); }
      const r = applyTool(proj(), input, loadSkills()); if (r.changed) { refresh(); save(); run(); } else if (input.action === "todo") save();
      return log(r.ok ? "log" : "error", formatResult(r));
    }
    if (cmd === "clear") { logs = []; err = null; askFix.hidden = true; consoleBox.replaceChildren(); consoleCount.hidden = true; return; }
    if (cmd === "help") return log("log", "Commands: help, files, open <file>, run, test, python <code|file.py>, sql <statement|file.sql>, clear. Python runs locally in an isolated Pyodide worker; SQL runs in temporary in-memory SQLite. Also " + SLASH_HELP);
    if (cmd === "files") return log("log", proj().files.map((f) => `${f.name}${f.name === proj().active ? "  (active)" : ""}`).join("\n"));
    if (cmd === "open") { const f = proj().files.find((x) => x.name.toLowerCase() === arg.toLowerCase()); if (!f) return log("error", `No project file named ${arg || "(empty)"}.`); proj().active = f.name; refresh(); sel("code"); return log("log", `Opened ${f.name}.`); }
    if (cmd === "python" || cmd === "sql") {
      const f = proj().files.find((x) => x.name.toLowerCase() === arg.toLowerCase()), source = f?.code || arg;
      (cmd === "python" ? runPython(source) : runSql(source)).then((r) => log("log", cmd === "python" ? r.output : JSON.stringify(r.result ?? r, null, 2))).catch((e) => log("error", e.message)); return;
    }
    if (cmd === "run" || cmd === "test") {
      if (!proj().files.some((f) => /\.html?$/i.test(f.name))) return log("warn", "This preview runs HTML and browser JavaScript. Python and SQL files can be reviewed, but need an external runtime to execute.");
      run(); log("log", cmd === "test" ? "Browser runtime check started. Interact with the preview and inspect this console for errors." : "Running in the isolated browser preview…");
      if (!wideMq.matches) sel("preview"); return;
    }
    log("error", `Unknown command: ${cmd}. Type help for supported commands.`);
  }
  terminalInput.addEventListener("keydown", (e) => { if (e.key === "Enter") executeCommand(); });
  const consolePane = h("section", { class: "cs-pane cs-conpane" }, h("div", { class: "cs-bar" }, h("b", null, "Console / Terminal ", consoleCount), h("span", { class: "row" }, askFix, h("button", { type: "button", class: "btn soft small", onclick: () => { terminalInput.value = "clear"; executeCommand(); } }, "Clear"))), h("div", { class: "cs-terminal" }, terminalInput, h("button", { type: "button", class: "btn soft small", onclick: executeCommand }, "Run command")), consoleBox);
  const aiPane = h("section", { class: "cs-pane cs-aipane" }, h("div", { class: "cs-bar" }, h("b", null, "Ask Simrah"), h("a", { class: "btn soft small", href: "/admin/work", "data-link": "", title: "Manage GitHub plugins and playbooks" }, icon("puzzle"), "Skills & plugins")), aiPanel);
  Object.assign(panes, { code: codePane, preview: previewPane, console: consolePane, ai: aiPane });
  const mtabs = h("div", { class: "cs-mtabs", role: "tablist" });
  const labels = { code: "Code", preview: "Preview", console: "Console", ai: "Simrah" };
  let cur = "code";
  function sel(k) { cur = k; main.querySelector(".cs-grid").dataset.m = k; [...mtabs.children].forEach((b) => b.classList.toggle("on", b.dataset.k === k)); if (k === "console") consoleBox.scrollTop = consoleBox.scrollHeight; }
  for (const k of Object.keys(labels)) mtabs.append(h("button", { type: "button", role: "tab", "data-k": k, onclick: () => sel(k) }, labels[k], null));

  // v2.24 an IDE layout. Computers: one compact bar, the files, the editor and a preview/console split, with
  // Ask Simrah as a side drawer. Phones: the project, Run and a Tools menu at the top, the editor filling the screen,
  // and Code · Preview · Console · Simrah tabs at the bottom under the thumb.
  main.classList.add("cs2");
  const wideMq = matchMedia("(min-width: 901px)");
  const runBtn = h("button", { class: "btn cs2-run", type: "button", title: "Run in the isolated browser preview (Ctrl+Enter)", onclick: () => { run(); if (!wideMq.matches) sel("preview"); } }, icon("play"), h("span", null, "Run"));
  const grid = h("div", { class: "cs-grid cs2-grid", "data-m": "code" }, h("aside", { class: "cs-side" }, h("div", { class: "cs-bar" }, h("b", null, "Explorer"), h("button", { type: "button", class: "cs-mini", "aria-label": "New file", title: "New file", onclick: () => addBtn.click() }, "+")), tree), codePane, h("div", { class: "cs-right" }, previewPane, consolePane), aiPane);
  const aiBtn = h("button", { class: "btn soft small cs2-ai-btn", type: "button", "aria-pressed": "false", onclick: () => toggleAi() }, icon("sparkle"), h("span", null, "Ask Simrah"));
  function toggleAi(force) {
    if (!wideMq.matches) return sel("ai");
    const on = force ?? !grid.classList.contains("ai-on");
    grid.classList.toggle("ai-on", on); aiBtn.setAttribute("aria-pressed", String(on));
    if (on) aiPane.querySelector("textarea")?.focus();
  }
  const fontRow = h("span", { class: "cs2-font" }, h("button", { type: "button", class: "btn soft small", "aria-label": "Smaller text", onclick: () => fsz(-1) }, "A−"), h("button", { type: "button", class: "btn soft small", "aria-label": "Larger text", onclick: () => fsz(1) }, "A+"), wrapBtn);
  // v3.15 unified project workspace: status, pending changes/diff, account version history and download, without leaving SIMCODE.
  const openProjectSheet = async () => {
    const p = proj();
    const pending = p.serverId ? changesBetween(p.files, p.serverBaseline || {}) : [];
    let detail = null;
    if (p.serverId) { try { detail = await api.get(`/api/projects/${encodeURIComponent(p.serverId)}`); } catch (e) { toast(e.message); } }
    const fmt = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
    const row = (label, text) => h("div", { class: "row between", style: { gap: "10px", alignItems: "baseline" } }, h("small", { class: "muted" }, label), h("b", { style: { textAlign: "right", overflowWrap: "anywhere" } }, text));
    const cur = detail?.project;
    sheet(`Project: ${p.name}`, (close) => h("div", { class: "stack", style: { gap: "12px" } },
      h("p", { class: "small muted", style: { margin: 0 } },
        p.serverId ? `Saved in your account${cur ? ` · version ${cur.version} · ${cur.fileCount} files · ${fmt(cur.bytes)}` : ""}` : "Saved on this device only. Upload a ZIP in Chat to keep a versioned copy in your account."),
      p.serverId ? h("div", { class: "row wrap", style: { gap: "8px" } },
        h("button", { class: "btn small", type: "button", onclick: async () => { try { const f = await fetchProjectZip(fetch, p.serverId, p.name); const a = h("a", { href: URL.createObjectURL(f.blob), download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); close(); } catch (e) { toast(e.message); } } }, icon("download"), "Download ZIP"),
        h("a", { class: "btn small ghost", href: `/chat?project=${encodeURIComponent(p.serverId)}`, "data-link": "" }, icon("chat"), "Open in Chat"),
        h("button", { class: "btn small ghost", type: "button", onclick: async () => { close(); await reloadLinkedIfChanged(); toast("Checked your account for changes."); } }, icon("refresh"), "Check for updates")) : null,
      h("div", { class: "stack", style: { gap: "4px" } },
        row("Device files", `${p.files.length} · ${p.files.reduce((n, f) => n + f.code.length, 0).toLocaleString()} characters`),
        row("Local undo checkpoints", String(p.history?.length || 0)),
        p.serverId ? row("Account sync", p.serverConflict ? "Changed elsewhere — reload needed" : pending.length ? `${pending.length} pending change${pending.length === 1 ? "" : "s"}` : `In sync · v${p.serverVersion || 0}`) : null),
      pending.length ? h("section", null, h("h4", { style: { margin: "4px 0" } }, `Pending changes (${pending.length})`),
        ...pending.slice(0, 20).map((c) => row(c.path, c.delete ? "delete" : "write"))) : null,
      detail?.versions?.length ? h("section", null, h("h4", { style: { margin: "4px 0" } }, `Version history (${detail.versions.length})`),
        ...detail.versions.slice(0, 20).map((v) => h("div", { class: "row between", style: { gap: "8px", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border, #e2e8f0)" } },
          h("span", { class: "grow", style: { minWidth: 0 } }, h("b", { style: { display: "block" } }, `v${v.version}`), h("small", { class: "muted" }, `${v.label || v.action || "saved"} · ${new Date(v.createdAt).toLocaleString()}`)),
          h("a", { class: "btn small ghost", href: `/api/projects/${encodeURIComponent(p.serverId)}/archive?version=${v.version}`, download: `${p.name}-v${v.version}.zip`, style: { flex: "none" } }, icon("download"), "ZIP")))) : null,
      h("p", { class: "small muted", style: { margin: 0 } }, "Edits here save on this device and sync to your account automatically. Run browser preview checks here; static PHP/JavaScript/composer diagnostics are available from Simrah's project tool in Chat.")
    ), {});
  };
  const projectBtn = h("button", { type: "button", class: "btn soft small", onclick: () => { openProjectSheet().catch((e) => toast(e.message)); } }, icon("folder"), h("span", null, "Project"));
  const tools = h("div", { class: "cs2-tools" }, tplSel, importSel, exportSel, h("span", { class: "cs2-sep" }), projectBtn, addBtn, nameBtn, delBtn, snip, h("span", { class: "cs2-sep" }), fontRow);
  const more = h("details", { class: "cs2-more" }, h("summary", { class: "btn soft small", "aria-label": "More tools" }, icon("sliders"), h("span", null, "Tools")), tools);
  const layout = () => { more.open = wideMq.matches; if (!wideMq.matches) grid.classList.remove("ai-on"); };
  wideMq.addEventListener?.("change", layout);
  // v2.25 computers choose how the screen is shared: Code (a wide editor), Split (equal) or Preview (a large preview,
  // the files folded away); and a full-screen preview.
  const VIEWS = [["code", "Code", "code"], ["split", "Split", "columns"], ["preview", "Preview", "eye"]];
  const viewSeg = h("div", { class: "cs2-view", role: "group", "aria-label": "Screen layout" });
  const setView = (v) => { data.view = v; persist(data); grid.dataset.view = v; [...viewSeg.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v))); requestAnimationFrame(fitFrame); setTimeout(fitFrame, 80); };
  for (const [v, n, ic] of VIEWS) viewSeg.append(h("button", { type: "button", class: "btn soft small", "data-v": v, title: `${n} layout`, onclick: () => setView(v) }, icon(ic), h("span", null, n)));
  const fullBtn = h("button", { type: "button", class: "cs-mini cs2-full", "aria-label": "Full-screen preview", title: "Full-screen preview", onclick: () => {
    if (document.fullscreenElement) return document.exitFullscreen?.();
    (previewPane.requestFullscreen ? previewPane.requestFullscreen() : Promise.reject()).catch(() => previewPane.classList.toggle("cs2-pv-max"));
  } }, icon("expand"));
  previewPane.querySelector(".cs-bar")?.append(fullBtn);
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(fitFrame));
  const bar = h("div", { class: "cs2-bar" },
    h("span", { class: "cs2-logo" }, icon("code")),
    projSel, runBtn, autoBtn, more, viewSeg, aiBtn);
  setView(data.view || "split");
  main.replaceChildren(
    drop,
    h("header", { class: "cs2-head" }, h("div", null, h("h1", null, "SIMCODE"), h("p", { class: "muted small" }, "AI-assisted coding, live preview and project tools · your projects stay in this browser"))),
    bar,
    grid,
    mtabs,
      h("p", { class: "small muted cs-note" }, "HTML and JavaScript run in the network-blocked preview. Python runs locally in a lazy-loaded isolated worker; SQL uses a temporary in-memory database."),
    picker, folder, pythonFrame);
  layout();
  // v3.15 linked projects: pick up changes made in Chat/Work when the window regains focus, unless local edits are unsynced.
  let reloadBusy = false;
  async function reloadLinkedIfChanged() {
    const p = proj(); if (!p?.serverId || reloadBusy || syncing || agentMode()) return;
    if (changesBetween(p.files, p.serverBaseline || {}).length) return;
    reloadBusy = true;
    try {
      const head = await fetchProjectVersion(fetch, p.serverId);
      if (head.version > (p.serverVersion || 0)) {
        const got = await loadLinkedProject(fetch, p.serverId);
        if (got.version > (p.serverVersion || 0) && !changesBetween(p.files, p.serverBaseline || {}).length) {
          const files = got.files.length ? got.files : p.files;
          Object.assign(p, { name: got.name || p.name, files, serverBaseline: got.baseline, serverVersion: got.version, active: (files.find((f) => f.name === p.active) || files[0]).name, updated: Date.now() });
          delete p.serverConflict; persist(data); refresh(); toast(`Project updated from your account (version ${got.version}).`);
        }
      } else if (head.version === (p.serverVersion || 0) && p.serverConflict) { delete p.serverConflict; persist(data); if (p === proj()) stamp.textContent = "Saved"; }
    } catch { /* offline or transient */ }
    finally { reloadBusy = false; }
  }
  window.addEventListener("focus", () => { reloadLinkedIfChanged(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reloadLinkedIfChanged(); });
  sel("code"); refresh(); run();
  if (proj().serverId) stamp.textContent = `Synced · v${proj().serverVersion}`;
  async function handleAgentJob(job) {
    const a = job.input || {}, action = String(a.action || "inspect");
    if (action === "open") { sel("console"); return { ok: true, opened: true, project: proj().name, files: proj().files.map((f) => ({ name: f.name, bytes: f.code.length })) }; }
    // a starter goes into a project of its own, so it never writes over the person's work
    if (action === "template" && kitFiles(String(a.name || ""))) { save(); const p = { id: uid(), name: String(a.title || KIT[a.name].name).slice(0, 60), files: [], active: "index.html", updated: Date.now() }; data.projects.unshift(p); data.current = p.id; }
    const skills = loadSkills(), done = applyTool(proj(), a, skills);
    if (done) {
      if (done.skillsChanged) { delete done.skillsChanged; saveSkills(skills); }
      if (!done.changed) { if (action === "todo") save(); return done; }
      delete done.changed; refresh(); save(); let loaded = null;
      if (a.run === true) { if (!pagesOf().length) return { ...done, ok: false, error: "The change was saved, but this project has no HTML page to run." }; run(); loaded = await previewRunPromise; await new Promise((r) => setTimeout(r, 150)); }
      else run();
      return { ...done, ok: loaded !== false, ...(loaded === null ? {} : { ran: loaded === true, errors: logs.filter((x) => x.kind === "error").map((x) => x.text).slice(-5) }), ...(loaded === false ? { error: "Preview did not report ready before timeout." } : {}) };
    }
    if (action === "run" || action === "test") {
      const fileName = String(a.file || ""), target = fileName && proj().files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
      if (fileName && !target) return { ok: false, error: `No project file named ${fileName}.` };
      if (target && /\.html?$/i.test(target.name)) viewPage = target.name;
      if (a.language === "python" || /\.py$/i.test(fileName)) return await runPython(String(a.code || target?.code || ""));
      if (a.language === "sql" || /\.sql$/i.test(fileName)) return await runSql(String(a.code || target?.code || ""));
      if (!pagesOf().length) return { ok: false, error: "Add an HTML page before running the browser preview." };
      run(); const loaded = await previewRunPromise; await new Promise((r) => setTimeout(r, 150)); return { ok: loaded, preview: currentPage()?.name, logs: logs.slice(-20), errors: logs.filter((x) => x.kind === "error").map((x) => x.text).slice(-10), ...(loaded ? {} : { error: "Preview did not report ready before timeout." }) };
    }
    if (action === "python") return await runPython(String(a.code || ""));
    if (action === "sql") return await runSql(String(a.code || ""));
    return { ok: false, error: `Unknown SIMCODE action: ${action}.` };
  }
  async function pollAgent() {
    if (!agentMode() || agentActive || !main.contains(frameWrap)) return;
    agentActive = true;
    try {
      const { job } = await api.get("/api/code-studio/agent/next");
      if (job) {
        let result; try { result = await handleAgentJob(job); } catch (e) { result = { ok: false, error: String(e.message || e).slice(0, 1500) }; }
        await api.post("/api/code-studio/agent/result", { id: job.id, result }).catch(() => {});
      }
    } catch { /* Coding Agent may be switched off or temporarily unavailable. */ }
    finally { agentActive = false; if (main.contains(frameWrap) && agentMode()) agentTimer = setTimeout(pollAgent, 800); }
  }
  pollAgent();
  void cur;
}
