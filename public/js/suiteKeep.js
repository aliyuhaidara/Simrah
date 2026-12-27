// v3.0 (a file of its own since 3.4) Saves Insight Studio, Audit House or Office Desk on the phone, so it opens with no internet.
const BOX = "lwm-suite-v1"; // also read by public/sw.js

/** True when this application's pages are on the phone in full, whatever their version. */
export async function suiteKept(app) { try { return !!(await (await caches.open(BOX)).match(`/suite/kept-${app}`)); } catch { return false; } }

/** Saves one application's pages, only when they changed (about 1 MB, sent compressed). True when all of it is there. */
export async function keepSuite(app, { onProgress, signal } = {}) {
  if (!("caches" in window) || navigator.onLine === false) return false;
  const list = await (await fetch("/suite/files.json", { cache: "no-cache" })).json(), box = await caches.open(BOX), sign = `/suite/kept-${app}`;
  if ((await (await box.match(sign))?.text()) === list.version) return true;
  const want = [...list[app]], total = want.length;
  const have = new Set((await box.keys()).map((r) => { const u = new URL(r.url); return u.pathname + u.search; }));
  let ok = true, done = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let f; !signal?.aborted && (f = want.shift());) {
      if (!(/\?v=/.test(f) && have.has(f))) {
        try { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw 0; await box.put(f, new Response(await r.blob(), { headers: { "content-type": r.headers.get("content-type") || "" } })); } catch { ok = false; }
      }
      onProgress?.(++done, total);
    }
  }));
  if (!ok || signal?.aborted) return false; // tried again the next time it opens
  await box.put(sign, new Response(list.version));
  for (const r of await box.keys()) { const v = new URL(r.url).searchParams.get("v"); if (v && v !== list.version) await box.delete(r); }
  return true;
}
