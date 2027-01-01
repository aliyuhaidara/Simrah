// v3.15 AI provider resilience: bounded jittered backoff, retryable-error classification and a per provider/model circuit breaker.
export const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504, 529]);
export const isRetryableStatus = (status) => RETRYABLE_STATUS.has(Number(status));

/** Error worth retrying: transient HTTP status, timeout or network fault. Never auth/config, budget or cancellation. */
export function isRetryableError(error) {
  if (!error || error.allowance || error.cancelled || error.status === 499) return false;
  if (error.retryable === true) return true;
  if (error.retryable === false) return false;
  const status = Number(error.status);
  if (Number.isFinite(status) && status > 0) return isRetryableStatus(status);
  if (error.name === "TimeoutError" || (error.name === "AbortError" && !error.cancelled)) return true;
  return /timeout|timed out|network|fetch failed|econn|etimedout|econnreset|socket|overload|temporar|rate limit|try again/i.test(String(error.message || ""));
}

/** Provider outage (eligible for fallback routing) but not a bad key/model/budget error. */
export function isProviderOutage(error) {
  if (!isRetryableError(error)) return false;
  if (/API error (400|401|402|403|404)\b/.test(String(error?.message || ""))) return false;
  return true;
}

/**
 * Exponential backoff with jitter (bounded). retry-after is respected first (with small jitter).
 * `pauseMs` is the app's configured retry pause; 0 (used by tests) makes waits instant.
 */
export function retryDelayMs({ attempt = 0, retryAfterSec = null, pauseMs = 5000, baseMs = 250, maxMs = 4000, random = Math.random } = {}) {
  if (Number(pauseMs) <= 0) return 0;
  const rnd = Math.max(0, Math.min(1, Number(random()) || 0));
  const ra = Number(retryAfterSec);
  if (Number.isFinite(ra) && ra > 0) {
    const cap = Math.max(1000, Number(pauseMs) * 4 || 20_000);
    return Math.min(cap, Math.min(20, ra) * 1000 + Math.round(ra * 100 * rnd));
  }
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jittered = exp * (0.5 + 0.5 * rnd);
  return Math.max(0, Math.round(Math.min(maxMs, jittered)));
}

export function createCircuitBreaker({ threshold = 5, cooldownMs = 60_000, now = Date.now } = {}) {
  const entries = new Map();
  const entry = (key) => entries.get(key) || { failures: 0, openedAt: 0 };
  const refresh = (key) => {
    const e = entry(key);
    if (e.openedAt && now() - e.openedAt >= cooldownMs) { e.openedAt = 0; } // cooldown elapsed: allow the next call through
    entries.set(key, e); return e;
  };
  const api = {
    /** True when a call may proceed (closed or cooldown elapsed). */
    allow(key) { return !refresh(key).openedAt; },
    recordSuccess(key) { entries.delete(key); },
    recordFailure(key) {
      const e = refresh(key); e.failures++;
      if (e.failures >= Math.max(1, threshold)) e.openedAt = now();
      entries.set(key, e);
    },
    state(key) {
      const e = refresh(key);
      return { open: !!e.openedAt, failures: e.failures, retryInMs: e.openedAt ? Math.max(0, cooldownMs - (now() - e.openedAt)) : 0 };
    },
    reset(key) { if (key) entries.delete(key); else entries.clear(); },
    size: () => entries.size,
  };
  return api;
}