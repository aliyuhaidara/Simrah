import { monitorEventLoopDelay } from "node:perf_hooks";
import { cpus, freemem, loadavg, totalmem } from "node:os";
/*
 * v1.34 How fast each part of the server answers (Administration → Developer → Speed): per route, since the app
 * started, the number of requests, the errors, and the typical (median), slow (95th percentile) and slowest times.
 * Kept in memory only.
 */
const routes = new Map();
const KEEP = 200;
let since = Date.now();

/** v2.41 "POST /api/chat\\" → "POST /api/chat": the route's pattern left its escape characters in the name. */
export const cleanLabel = (label) => String(label || "").replace(/\\(.)/g, "$1").replace(/\\+$/, "").replace(/\/\?$/, "") || "?";
export function recordRoute(label, status, ms) {
  label = cleanLabel(label);
  noteRequest(label, status, ms);
  let r = routes.get(label);
  if (!r) { if (routes.size > 400) return; r = { n: 0, errors: 0, total: 0, max: 0, ms: [] }; routes.set(label, r); }
  r.n++;
  if (status >= 500) r.errors++;
  r.total += ms;
  if (ms > r.max) r.max = ms;
  r.ms.push(ms);
  if (r.ms.length > KEEP) r.ms.shift();
}
const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
export function perfReport() {
  const list = [...routes.entries()].map(([route, r]) => ({ route, n: r.n, errors: r.errors, avg: Math.round(r.total / r.n), p50: Math.round(pct(r.ms, 50)), p95: Math.round(pct(r.ms, 95)), max: Math.round(r.max), time: Math.round(r.total) }));
  list.sort((a, b) => b.time - a.time);
  return { since: new Date(since).toISOString(), routes: list };
}
export function resetPerf() { routes.clear(); since = Date.now(); }

/* ---------- v2.41 live view for Developer → Overview and Performance ---------- */
const RECENT = 400;
const recent = []; // newest last: { at, route, status, ms }
let loop = null;
try { loop = monitorEventLoopDelay({ resolution: 20 }); loop.enable(); } catch { loop = null; }
let cpuMark = { at: performance.now(), usage: process.cpuUsage() };
/** Every finished request, for the live feed (kept in memory: the last 400). */
export function noteRequest(route, status, ms) {
  recent.push({ at: Date.now(), route, status, ms: Math.round(ms) });
  if (recent.length > RECENT) recent.splice(0, recent.length - RECENT);
}
export function liveReport({ limit = 80 } = {}) {
  const now = Date.now(), minute = recent.filter((r) => now - r.at < 60_000), five = recent.filter((r) => now - r.at < 300_000);
  const usage = process.cpuUsage(cpuMark.usage), elapsed = performance.now() - cpuMark.at;
  cpuMark = { at: performance.now(), usage: process.cpuUsage() };
  const cpu = elapsed > 0 ? Math.min(100, Math.round(((usage.user + usage.system) / 1000 / elapsed) * 1000) / 10) : 0;
  const ms = (v) => Math.round((Number(v) || 0) / 1e4) / 100; // nanoseconds → ms, 2 places
  const out = {
    at: new Date(now).toISOString(), uptime: Math.round(process.uptime()), memory: process.memoryUsage(), cpu, cores: cpus().length, load: loadavg(), freeMem: freemem(), totalMem: totalmem(),
    eventLoop: loop ? { p50: ms(loop.percentile(50)), p99: ms(loop.percentile(99)), max: ms(loop.max) } : null,
    rpm: minute.length, errors5m: five.filter((r) => r.status >= 500).length, clientErrors5m: five.filter((r) => r.status >= 400 && r.status < 500).length,
    slow5m: five.filter((r) => r.ms > 2000).length, p95_5m: (() => { const s = five.map((r) => r.ms).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : 0; })(),
    recent: recent.slice(-Math.max(1, Math.min(RECENT, limit))).reverse(),
  };
  loop?.reset();
  return out;
}
