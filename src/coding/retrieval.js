// v3.16.1 Symbol-aware context retrieval for the Coding Agent. Returns exact source excerpts with file path,
// symbol name, line range, retrieval method and confidence; never returns compressed/reconstructed code for edits.
// Supports filename, symbol, exact-text, import/reference, test-association and recent-diff search.
import { isTestPath } from "./repoMap.js";

const clip = (v, n) => String(v ?? "").slice(0, n);

function exactRange(text, startLine, maxLines) {
  const lines = String(text || "").split(/\r?\n/);
  const from = Math.max(0, Math.min(lines.length - 1, startLine - 1));
  return { lineStart: from + 1, lineEnd: Math.min(lines.length, from + maxLines), excerpt: lines.slice(from, from + maxLines).join("\n") };
}

function symbolRange(text, symbol, maxLines = 60) {
  const lines = String(text || "").split(/\r?\n/);
  const start = Math.max(0, symbol.line - 1);
  // Extend until next top-level symbol declaration or a bounded maximum; exact original lines only.
  let end = Math.min(lines.length, start + 2);
  const baseIndent = (lines[start] || "").match(/^\s*/)[0].length;
  while (end < lines.length && end - start < maxLines) {
    const next = lines[end];
    if (/^\s*(?:export\s+)?(?:async\s+)?(?:function|class|const|let|var|def|public|private|protected|static)\b/.test(next) && (next.match(/^\s*/)[0].length <= baseIndent) && /[{(]\s*$|=>/.test(next)) break;
    end++;
  }
  return { lineStart: start + 1, lineEnd: end, excerpt: lines.slice(start, end).join("\n") };
}

/**
 * Symbol-aware search over a repository map and its loaded files.
 * files: [{path, data}] (exact content). map: buildRepoMap(files).
 */
export function searchCode({ map, files = [], query = "", maxResults = 8 } = {}) {
  const textByPath = new Map((files || []).map((f) => [String(f.path), String(f.data ?? f.text ?? "")]));
  const q = String(query || "").trim();
  const ql = q.toLowerCase();
  if (!ql) return { results: [], indexFreshness: "current" };
  const out = [];
  const fresh = map?.indexFreshness || "current";
  const push = (r) => { if (out.length < maxResults) out.push({ indexFreshness: fresh, ...r }); };

  // filename matches
  for (const f of map?.files || []) {
    if (f.path.toLowerCase().includes(ql)) push({ path: f.path, symbol: "", kind: "file", lineStart: 1, lineEnd: Math.min(f.lines, 1), excerpt: "", method: "filename", confidence: f.path.split("/").pop().toLowerCase() === ql ? "high" : "medium" });
  }
  // symbol matches (exact name highest confidence, then prefix/substring)
  for (const f of map?.files || []) {
    for (const s of f.symbols || []) {
      const name = s.name.toLowerCase();
      if (name === ql || name.includes(ql)) {
        const text = textByPath.get(f.path) ?? "";
        const r = text ? symbolRange(text, s) : { lineStart: s.line, lineEnd: s.line, excerpt: "" };
        push({ path: f.path, symbol: s.name, kind: s.kind, ...r, method: "symbol", confidence: name === ql ? "high" : "medium" });
      }
    }
  }
  // exact text matches (exact source lines, bounded)
  for (const [path, text] of textByPath) {
    if (!text) continue;
    const idx = text.toLowerCase().indexOf(ql);
    if (idx < 0) continue;
    const lineStart = text.slice(0, idx).split(/\r?\n/).length;
    if (out.some((r) => r.path === path && r.method === "exact-text")) continue;
    push({ path, symbol: "", kind: "text", ...exactRange(text, lineStart, 8), method: "exact-text", confidence: "medium" });
  }
  // import/reference matches
  for (const f of map?.files || []) {
    const imp = (f.imports || []).find((im) => String(im.from).toLowerCase().includes(ql));
    if (imp) {
      const text = textByPath.get(f.path) ?? "";
      const r = text ? exactRange(text, imp.line, 4) : { lineStart: imp.line, lineEnd: imp.line, excerpt: `import ${imp.from}` };
      push({ path: f.path, symbol: imp.from, kind: "import", ...r, method: "import", confidence: "medium" });
    }
  }
  // test associations
  for (const f of map?.files || []) {
    if ((f.tests || []).some((t) => t.toLowerCase().includes(ql)) || (isTestPath(f.path) && f.path.toLowerCase().includes(ql))) {
      const text = textByPath.get(f.path) ?? "";
      push({ path: f.path, symbol: "", kind: "test", ...exactRange(text, 1, 5), method: "test-association", confidence: "medium" });
    }
  }
  // recently changed files matching query terms
  for (const p of map?.recentChanged || []) {
    if (p.toLowerCase().includes(ql)) { const text = textByPath.get(p) ?? ""; push({ path: p, symbol: "", kind: "diff", ...exactRange(text, 1, 6), method: "recent-diff", confidence: "low" }); }
  }
  return { results: out.slice(0, maxResults), indexFreshness: fresh, query: clip(q, 120) };
}

/** Concise structured handoff between coding agents/stages (no full transcripts). */
export function structuredHandoff({ objective = "", findings = [], relevantFiles = [], changesMade = [], unresolvedQuestions = [], testsRequired = [], risks = [] } = {}) {
  const arr = (v, n = 20) => (Array.isArray(v) ? v : v ? [v] : []).slice(0, n).map((x) => clip(typeof x === "string" ? x : JSON.stringify(x), 400));
  const handoff = {
    objective: clip(objective, 800), findings: arr(findings), relevantFiles: arr(relevantFiles), changesMade: arr(changesMade),
    unresolvedQuestions: arr(unresolvedQuestions), testsRequired: arr(testsRequired), risks: arr(risks),
  };
  const md = [
    `Objective: ${handoff.objective}`, `Findings:\n${handoff.findings.map((x) => `- ${x}`).join("\n") || "- (none)"}`,
    `Relevant files:\n${handoff.relevantFiles.map((x) => `- ${x}`).join("\n") || "- (none)"}`, `Changes made:\n${handoff.changesMade.map((x) => `- ${x}`).join("\n") || "- (none)"}`,
    `Unresolved questions:\n${handoff.unresolvedQuestions.map((x) => `- ${x}`).join("\n") || "- (none)"}`, `Tests required:\n${handoff.testsRequired.map((x) => `- ${x}`).join("\n") || "- (none)"}`,
    `Risks:\n${handoff.risks.map((x) => `- ${x}`).join("\n") || "- (none)"}`,
  ].join("\n");
  return { handoff, markdown: md.slice(0, 4000) };
}
