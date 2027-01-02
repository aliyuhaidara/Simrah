// v3.16.1 Lightweight deterministic repository map for the Coding Agent. Uses regex/structural heuristics only
// (no Tree-sitter, no external AST service, no new dependencies). Results are marked approximate where language
// parsing is heuristic. Builds file tree, language/size, symbols, imports/exports, test associations, recently
// changed files and git history when safely available.

const LANGS = { ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript", ".ts": "typescript", ".tsx": "typescript", ".php": "php", ".py": "python", ".json": "json", ".md": "markdown", ".css": "css", ".html": "html", ".htm": "html", ".sql": "sql", ".yml": "yaml", ".yaml": "yaml", ".xml": "xml", ".sh": "shell", ".java": "java", ".c": "c", ".h": "c", ".cpp": "cpp", ".rb": "ruby", ".go": "go", ".rs": "rust", ".vue": "vue", ".xlsx": "spreadsheet" };
const TEST_RE = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[a-z0-9]+$/i;
export const detectLanguage = (path = "") => { const m = /(\.[a-z0-9]+)$/i.exec(String(path)); return (m && LANGS[m[1].toLowerCase()]) || "text"; };
export const isTestPath = (path = "") => TEST_RE.test(String(path));
const clip = (v, n) => String(v ?? "").slice(0, n);

/** Structural symbol/import/export extraction with per-language heuristics. */
export function extractSymbols(path, text) {
  const lang = detectLanguage(path), lines = String(text || "").split(/\r?\n/);
  const symbols = [], imports = [], exports = [];
  let approximate = true;
  for (let i = 0; i < lines.length && symbols.length < 100; i++) {
    const line = lines[i], ln = i + 1;
    let m;
    if (lang === "javascript" || lang === "typescript") {
      if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/.exec(line))) symbols.push({ name: m[1], kind: "function", line: ln });
      else if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(line))) symbols.push({ name: m[1], kind: "class", line: ln });
      else if ((m = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.exec(line))) symbols.push({ name: m[1], kind: "function", line: ln });
      else if ((m = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(line)) && !/require\(/.test(line)) symbols.push({ name: m[1], kind: "variable", line: ln });
      if ((m = /^\s*import\s+(?:[^'"]+?\s+from\s+)?["']([^"']+)["']/.exec(line))) imports.push({ from: m[1], line: ln });
      else if ((m = /require\(\s*["']([^"']+)["']\s*\)/.exec(line))) imports.push({ from: m[1], line: ln });
      if (/^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/.test(line)) { const ex = /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(line); exports.push(ex[1]); }
      else if ((m = /^\s*export\s*\{([^}]+)\}/.exec(line))) for (const part of m[1].split(",")) { const name = part.trim().split(/\s+as\s+/).pop(); if (name) exports.push(name); }
      approximate = lang === "typescript" ? true : false; // JS/TS heuristics are deterministic but not a full parser
    } else if (lang === "php") {
      if ((m = /^\s*(?:abstract\s+|final\s+)?class\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[1], kind: "class", line: ln });
      else if ((m = /^\s*(?:public|private|protected|static|\s)*function\s+&?([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[1], kind: "function", line: ln });
      else if ((m = /^\s*(?:interface|trait)\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[1], kind: m[0].includes("interface") ? "interface" : "trait", line: ln });
      if ((m = /^\s*namespace\s+([^;]+);/.exec(line))) imports.push({ from: m[1].trim(), kind: "namespace", line: ln });
      if ((m = /^\s*use\s+([^;]+);/.exec(line))) imports.push({ from: m[1].trim(), line: ln });
      if ((m = /^\s*(?:public\s+|abstract\s+|final\s+)?class\s+([A-Za-z_]\w*)/.exec(line))) exports.push(m[1]);
      approximate = false;
    } else if (lang === "python") {
      if ((m = /^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[2], kind: "function", line: ln });
      else if ((m = /^(\s*)class\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[2], kind: "class", line: ln });
      if ((m = /^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w., ]+))/.exec(line))) imports.push({ from: (m[1] || m[2] || "").trim(), line: ln });
      approximate = false;
    } else if (["json", "markdown", "css", "html", "xml", "yaml", "sql", "text"].includes(lang)) {
      approximate = true;
      if (lang === "markdown" && (m = /^(#{1,6})\s+(.+)/.exec(line))) symbols.push({ name: clip(m[2].trim(), 120), kind: "heading", line: ln });
    } else {
      // other languages: generic function/class-like heuristics, explicitly approximate
      if ((m = /^\s*(?:public\s+|private\s+|protected\s+|static\s+|async\s+)*(?:function|fun|func|sub|def)\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[1], kind: "function", line: ln });
      else if ((m = /^\s*(?:public\s+|private\s+|abstract\s+)?(?:class|struct|interface|enum)\s+([A-Za-z_]\w*)/.exec(line))) symbols.push({ name: m[1], kind: "class", line: ln });
      approximate = true;
    }
  }
  return { lang, symbols, imports, exports: [...new Set(exports)], approximate };
}

/** Builds the repository map from loaded text files [{path, data}] (bounded). */
export function buildRepoMap(files = [], { recentChanged = [], git = null, maxFiles = 600 } = {}) {
  const list = (Array.isArray(files) ? files : []).slice(0, maxFiles);
  const fileEntries = list.map((f) => {
    const path = String(f.path || ""), text = String(f.data ?? f.text ?? "");
    const info = extractSymbols(path, text);
    return {
      path, language: detectLanguage(path), size: Number(f.size) || Buffer.byteLength(text), lines: text ? text.split(/\r?\n/).length : 0,
      symbols: info.symbols.slice(0, 80), imports: info.imports.slice(0, 60), exports: info.exports.slice(0, 60), approximate: info.approximate, tests: [],
      isTest: isTestPath(path),
    };
  });
  const byPath = new Map(fileEntries.map((f) => [f.path, f]));
  // test associations: matching basename near a tests folder, or imported by a test file
  for (const f of fileEntries) {
    if (f.isTest) continue;
    const base = f.path.split("/").pop().replace(/\.[^.]+$/, "");
    for (const t of fileEntries) {
      if (!t.isTest) continue;
      const tBase = t.path.split("/").pop().replace(/\.[^.]+$/, "").replace(/\.(test|spec)$/i, "");
      if (tBase === base || t.imports.some((im) => im.from.includes(base))) f.tests.push(t.path);
    }
  }
  const recent = [...new Set([...recentChanged, ...(git?.changed || [])].filter(Boolean))].filter((p) => byPath.has(p));
  return {
    generatedAt: new Date().toISOString(),
    files: fileEntries,
    stats: { files: fileEntries.length, bytes: fileEntries.reduce((n, f) => n + f.size, 0), languages: fileEntries.reduce((acc, f) => { acc[f.language] = (acc[f.language] || 0) + 1; return acc; }, {}), approximateFiles: fileEntries.filter((f) => f.approximate).length },
    recentChanged: recent.slice(0, 50),
    git: git ? { available: !!git.available, changed: (git.changed || []).slice(0, 50), recentCommits: (git.recentCommits || []).slice(0, 10) } : { available: false, changed: [], recentCommits: [] },
    indexFreshness: "built-now",
  };
}

/** Compact map summary for prompts (bounded; symbol names and line numbers only, never full file bodies). */
export function repoMapSummary(map, { maxFiles = 40, maxChars = 6000 } = {}) {
  if (!map?.files?.length) return "";
  const lines = [`Repository map (${map.stats.files} files; heuristics are approximate where marked):`];
  for (const f of map.files.slice(0, maxFiles)) {
    const syms = f.symbols.slice(0, 12).map((s) => `${s.kind}:${s.name}@${s.line}`).join(", ");
    const extra = [f.tests.length ? `tests:${f.tests.slice(0, 3).join(",")}` : "", map.recentChanged.includes(f.path) ? "recently-changed" : "", f.approximate ? "approx" : ""].filter(Boolean).join(" ");
    lines.push(`- ${f.path} [${f.language}, ${f.lines} lines]${syms ? ` ${syms}` : ""}${extra ? ` (${extra})` : ""}`);
    if (lines.join("\n").length > maxChars) break;
  }
  return clip(lines.join("\n"), maxChars);
}

/** Git metadata via the git CLI only when a repository exists; never required and never throws. */
export async function gitHistoryFor(dir = null) {
  if (!dir) return { available: false, changed: [], recentCommits: [] };
  try {
    const { execFile } = await import("node:child_process");
    const run = (args) => new Promise((resolve) => execFile("git", args, { cwd: dir, timeout: 4000, maxBuffer: 256 * 1024 }, (err, out) => resolve(err ? "" : String(out))));
    const status = await run(["status", "--porcelain"]);
    const log = await run(["log", "--oneline", "-10"]);
    const changed = status.split(/\r?\n/).map((l) => l.slice(3).trim()).filter(Boolean).slice(0, 50);
    const recentCommits = log.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 10);
    return { available: changed.length >= 0 && (await run(["rev-parse", "--is-inside-work-tree"])).trim() === "true", changed, recentCommits };
  } catch { return { available: false, changed: [], recentCommits: [] }; }
}
