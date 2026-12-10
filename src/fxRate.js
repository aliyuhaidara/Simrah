import { getSetting, putSetting } from "./settings.js";

/*
 * v1.30 the dollar rate for AI spending, kept up to date by itself: the naira per US dollar from open.er-api.com (free,
 * no key), fetched every six hours. The Zakat prices (deenPrices.js) fetch the same rate; whichever is newer is used.
 * If the service can't be reached the last rate stays in use for a week, then the administrator's own figure.
 */
const FX_URL = () => process.env.FX_API_URL || "https://open.er-api.com/v6/latest/USD";
const EVERY_MS = 6 * 3600_000;
const RETRY_MS = 30 * 60_000;

let busy = null, failedAt = 0, lastError = "";
export const fxStatus = () => ({ lastError, failedAt: failedAt ? new Date(failedAt).toISOString() : null });

/** Fetches today's naira rate. Never throws; returns { rate, at } or null. */
export function refreshFx({ force = false } = {}) {
  const have = getSetting("fxUsdNgn", null);
  if (!force) {
    if (have?.at && Date.now() - Date.parse(have.at) < EVERY_MS) return Promise.resolve(have);
    if (Date.now() - failedAt < RETRY_MS) return Promise.resolve(have);
  }
  if (busy) return busy;
  busy = (async () => {
    try {
      const res = await fetch(FX_URL(), { headers: { Accept: "application/json", "User-Agent": "learn-with-simrah" }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`${new URL(FX_URL()).host} said ${res.status}`);
      const j = await res.json();
      const rate = Number(j.rates?.NGN ?? j.conversion_rates?.NGN);
      if (!Number.isFinite(rate) || rate < 50 || rate > 20_000) throw new Error("The rate looks wrong, so it wasn't used.");
      const next = { rate: Math.round(rate * 100) / 100, at: new Date().toISOString() };
      putSetting("fxUsdNgn", next);
      failedAt = 0; lastError = "";
      return next;
    } catch (e) {
      failedAt = Date.now(); lastError = String(e.message || e).slice(0, 200);
      return have;
    } finally { busy = null; }
  })();
  return busy;
}
