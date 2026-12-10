import { inspect } from "node:util";

/*
 * v1.28 the server log (Administration → Developer → Server log): the last 600 lines the server wrote (console.log,
 * warn and error), plus requests that failed (5xx) or were slow (over 4 s), kept in memory so an administrator can
 * see what went wrong without a terminal or cPanel. Secrets that look like keys or tokens are blanked out.
 */
const MAX = 600;
const lines = [];
let seq = 0;

const SECRETS = /\b(sk-[A-Za-z0-9_-]{8,}|sk_(live|test)_[A-Za-z0-9]{8,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+[A-Za-z0-9._-]{12,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/g;
const clean = (s) => s.replace(SECRETS, "•••");
const text = (args) => clean(args.map((a) => (typeof a === "string" ? a : a instanceof Error ? a.stack || a.message : inspect(a, { depth: 3, breakLength: 160 }))).join(" ")).slice(0, 4000);

export function addLog(level, message) {
  lines.push({ id: ++seq, at: new Date().toISOString(), level, message: clean(String(message)).slice(0, 4000) });
  if (lines.length > MAX) lines.splice(0, lines.length - MAX);
}

let hooked = false;
/** Copies what the server prints into the log (it still goes to the console as before). */
export function hookConsole() {
  if (hooked) return;
  hooked = true;
  for (const level of ["log", "info", "warn", "error"]) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      try { addLog(level === "info" ? "log" : level, text(args)); } catch { /* never break printing */ }
      orig(...args);
    };
  }
  process.on("warning", (w) => addLog("warn", `${w.name}: ${w.message}`));
}

/** A request that failed on the server or took long. */
export function noteRequest(method, path, status, ms) {
  if (status >= 500) addLog("error", `${method} ${path} → ${status} in ${ms} ms`);
  else if (ms > 4000) addLog("slow", `${method} ${path} → ${status} took ${(ms / 1000).toFixed(1)} s`);
}

/** Newest first. level: all | error | warn | slow | log. q: words to look for. */
export function readLog({ level = "all", q = "", after = 0, limit = 300 } = {}) {
  const want = String(q || "").toLowerCase();
  const out = [];
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    const l = lines[i];
    if (l.id <= after) break;
    if (level !== "all" && l.level !== level) continue;
    if (want && !l.message.toLowerCase().includes(want)) continue;
    out.push(l);
  }
  const counts = lines.reduce((c, l) => ((c[l.level] = (c[l.level] || 0) + 1), c), {});
  return { lines: out, counts, total: lines.length, last: seq };
}
export const clearLog = () => { lines.length = 0; };
