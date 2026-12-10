import { getSetting, putSetting } from "./settings.js";

/*
 * v1.24.1 live gold and silver prices for the Zakat calculator and its nisab. Simrah works the naira price per gram
 * out from the world price of gold and silver (US dollars per troy ounce) and the dollar rate, refreshed every few
 * hours, so the administrator no longer has to type it. If the services can't be reached, the last prices (or the ones
 * the administrator typed) stay in use. Free services, no key: api.gold-api.com and open.er-api.com.
 */
const env = process.env;
const METAL_URL = () => (env.GOLD_API_URL || "https://api.gold-api.com/price").replace(/\/$/, "");
const FX_URL = () => env.FX_API_URL || "https://open.er-api.com/v6/latest/USD";
const GRAMS_PER_OUNCE = 31.1034768;
export const REFRESH_EVERY_MS = 6 * 3600_000;
const RETRY_AFTER_MS = 30 * 60_000;
export const STALE_AFTER_MS = 7 * 86400_000;

async function json(url) {
  const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "learn-with-simrah" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} said ${res.status}`);
  return res.json();
}
const positive = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : null);

/** What was last fetched: { goldPerGram, silverPerGram, usdNgn, goldUsdOz, silverUsdOz, at } or null. */
export const storedPrices = () => {
  const p = getSetting("deenPrices", null);
  return p && positive(p.goldPerGram) && positive(p.silverPerGram) ? p : null;
};
/** The stored prices when they are recent enough to use. */
export function livePrices(now = Date.now()) {
  const p = storedPrices();
  return p && now - Date.parse(p.at) < STALE_AFTER_MS ? p : null;
}

let busy = null, failedAt = 0, lastError = "";
export const priceStatus = () => ({ lastError, failedAt: failedAt ? new Date(failedAt).toISOString() : null });

/** Fetches the world prices and the dollar rate, and keeps the naira price per gram. Never throws. */
export function refreshPrices({ force = false } = {}) {
  const have = storedPrices();
  if (!force) {
    if (have && Date.now() - Date.parse(have.at) < REFRESH_EVERY_MS) return Promise.resolve(have);
    if (Date.now() - failedAt < RETRY_AFTER_MS) return Promise.resolve(have);
  }
  if (busy) return busy;
  busy = (async () => {
    try {
      const [gold, silver, fx] = await Promise.all([json(`${METAL_URL()}/XAU`), json(`${METAL_URL()}/XAG`), json(FX_URL())]);
      const goldUsdOz = positive(gold.price ?? gold.rate ?? gold.ask), silverUsdOz = positive(silver.price ?? silver.rate ?? silver.ask), usdNgn = positive(fx.rates?.NGN ?? fx.conversion_rates?.NGN);
      if (!goldUsdOz || !silverUsdOz || !usdNgn) throw new Error("The price services sent back something unexpected.");
      // Sanity: gold between $200 and $50,000 an ounce, silver between $2 and $2,000, the naira between 50 and 20,000 to the dollar.
      if (goldUsdOz < 200 || goldUsdOz > 50_000 || silverUsdOz < 2 || silverUsdOz > 2000 || usdNgn < 50 || usdNgn > 20_000) throw new Error("The prices look wrong, so they weren't used.");
      const next = {
        goldPerGram: Math.round((goldUsdOz * usdNgn) / GRAMS_PER_OUNCE),
        silverPerGram: Math.round((silverUsdOz * usdNgn) / GRAMS_PER_OUNCE),
        usdNgn: Math.round(usdNgn * 100) / 100, goldUsdOz: Math.round(goldUsdOz * 100) / 100, silverUsdOz: Math.round(silverUsdOz * 100) / 100,
        at: new Date().toISOString(),
      };
      putSetting("deenPrices", next);
      failedAt = 0; lastError = "";
      return next;
    } catch (e) {
      failedAt = Date.now(); lastError = String(e.message || e).slice(0, 200);
      return storedPrices();
    } finally { busy = null; }
  })();
  return busy;
}
