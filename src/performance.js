// v3.15 Performance measurements from the app's own ledger: chat first-token percentiles (measured inside the streaming
// path when first_ms is recorded) and provider call durations (external provider latency included; not separable from
// app overhead without provider traces). Local storage/service targets are measured in tests and recorded separately.
import { db } from "./db.js";

const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
const round = (n) => (n == null ? null : Math.round(n * 10) / 10);

/** Nearest-rank percentile of the finite numeric values (0..1); null when there are no samples. */
export function percentile(values, p) {
  const list = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (!list.length) return null;
  const at = Math.min(list.length - 1, Math.max(0, Math.ceil(Math.max(0, Math.min(1, Number(p) || 0)) * list.length) - 1));
  return list[at];
}

export function summariseLatencies(values) {
  const list = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
  if (!list.length) return { samples: 0, p50: null, p95: null, avg: null, max: null };
  const sum = list.reduce((a, b) => a + b, 0);
  return { samples: list.length, p50: round(percentile(list, 0.5)), p95: round(percentile(list, 0.95)), avg: round(sum / list.length), max: round(Math.max(...list)) };
}

export function performanceReport({ days = 30, targets = { firstTokenP50Ms: 2000, firstTokenP95Ms: 5000 } } = {}) {
  const d = Math.max(1, Math.min(365, Math.floor(Number(days)) || 30));
  const since = new Date(Date.now() - d * 86_400_000).toISOString();
  const firstAll = safe(() => db.all("SELECT first_ms AS ms FROM ai_usage WHERE created_at>=? AND first_ms IS NOT NULL AND first_ms>=0 ORDER BY id DESC LIMIT 5000", since), []).map((r) => r.ms);
  const firstChat = safe(() => db.all("SELECT first_ms AS ms FROM ai_usage WHERE created_at>=? AND first_ms IS NOT NULL AND first_ms>=0 AND purpose LIKE 'chat%' ORDER BY id DESC LIMIT 5000", since), []).map((r) => r.ms);
  const durations = safe(() => db.all("SELECT duration_ms AS ms FROM ai_usage WHERE created_at>=? AND duration_ms IS NOT NULL AND duration_ms>=0 ORDER BY id DESC LIMIT 5000", since), []).map((r) => r.ms);
  const firstToken = summariseLatencies(firstChat.length ? firstChat : firstAll);
  const providerLatency = summariseLatencies(durations);
  return {
    range: { days: d, since },
    chat: {
      firstToken,
      targets,
      withinTarget: { p50: firstToken.samples ? firstToken.p50 <= targets.firstTokenP50Ms : null, p95: firstToken.samples ? firstToken.p95 <= targets.firstTokenP95Ms : null },
      note: "Measured inside the app from request dispatch to the first streamed token (first_ms in ai_usage). External provider latency is included but not separable without provider traces.",
    },
    providerLatency: { ...providerLatency, note: "Duration of logged model calls (provider network + provider processing + app overhead), from duration_ms in ai_usage." },
    samples: { firstToken: firstToken.samples, totalCalls: providerLatency.samples },
  };
}