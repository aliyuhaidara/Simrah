// v2.90.4 Pocket Simrah downloads in the background (a new file, so an older copy of the app can never mix with it).
// Where the browser offers Background Fetch (Chrome and Edge on Android and computers), the model download is handed to the
// browser itself: it carries on with the page closed, the phone locked or the app switched away, shows its own progress in
// the notification shade, and survives a lost connection. When it finishes, the service worker keeps the file in the cache
// (sw.js: "backgroundfetchsuccess") and the next time Simrah is open (or right now, if it is) the file is moved into the
// model store of the engine (wllama's CacheManager) and Pocket Simrah is switched on. Browsers without Background Fetch (iPhone,
// Firefox) keep the old way, which now also resumes from where it stopped.
const FLAG = "simrah.pocket.v1", CACHE = "simrah-pocket-bg", LIB = "/vendor/wllama/index.js";
const urlOf = (updated, id) => new URL(`/api/pocket/${id === "small" ? "small/" : ""}${Number(updated) || 0}/model.gguf`, location.origin).href;
const idOf = (id, updated) => `simrah-pocket-${id}-${Number(updated) || 0}`;
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

export const bgSupported = async () => {
  try { if (!("serviceWorker" in navigator)) return false; const reg = await navigator.serviceWorker.ready; return !!reg.backgroundFetch; } catch { return false; }
};
const installedFlag = () => { try { return JSON.parse(ls.get(FLAG) || "null"); } catch { return null; } };

/** Starts (or continues watching) the background download. onProgress(fraction, loaded, total). Resolves when it has finished and is saved. */
export async function bgDownload({ id, updated, bytes }, onProgress) {
  const reg = await navigator.serviceWorker.ready, key = idOf(id, updated), url = urlOf(updated, id);
  // a copy already finished earlier (the page was closed when it completed): just save it
  if (await (await caches.open(CACHE)).match(url)) return finalize({ id, updated, bytes });
  let bgf = await reg.backgroundFetch.get(key);
  if (!bgf) bgf = await reg.backgroundFetch.fetch(key, new Request(url, { credentials: "include" }), { title: "Pocket Simrah", icons: [{ src: "/icons/icon-192.png?v=6", sizes: "192x192", type: "image/png" }], downloadTotal: bytes || 0 });
  try { navigator.storage?.persist?.(); } catch { /* optional */ }
  return new Promise((resolve, reject) => {
    const report = () => onProgress?.(bgf.downloadTotal ? bgf.downloaded / bgf.downloadTotal : 0, bgf.downloaded, bgf.downloadTotal || bytes || 0);
    const done = async () => {
      if (bgf.result === "success") { try { await new Promise((r) => setTimeout(r, 600)); resolve(await finalize({ id, updated, bytes })); } catch (e) { reject(e); } }
      else if (bgf.result === "failure") reject(new Error(bgf.failureReason === "quota-exceeded" ? "There isn't enough storage on this phone for the model." : "The download didn't finish. Try again."));
    };
    bgf.addEventListener("progress", () => { report(); if (bgf.result) done(); });
    report(); if (bgf.result) done();
    // when the page was closed and came back, the 'progress' event may not fire again: look every few seconds
    const t = setInterval(async () => { try { report(); if (bgf.result) { clearInterval(t); done(); } else if (!(await reg.backgroundFetch.get(key))) { clearInterval(t); if (await (await caches.open(CACHE)).match(url)) done2(); } } catch { clearInterval(t); } }, 3000);
    const done2 = async () => { try { resolve(await finalize({ id, updated, bytes })); } catch (e) { reject(e); } };
  });
}

/** Moves a finished download from the browser's cache into the engine's model store and switches Pocket Simrah on. */
export async function finalize({ id, updated, bytes }) {
  const url = urlOf(updated, id), cache = await caches.open(CACHE), res = await cache.match(url);
  if (!res || !res.body) throw new Error("The downloaded model wasn't found. Try the download again.");
  const size = Number(res.headers.get("content-length")) || bytes || 0;
  const { CacheManager } = await import(LIB);
  const cm = new CacheManager(), name = await cm.getNameFromURL(url);
  await cm.write(name, res.body, { originalURL: url, originalSize: size, etag: "" });
  ls.set(FLAG, JSON.stringify({ id, updated, bytes: bytes || size, at: Date.now() }));
  await cache.delete(url);
  return true;
}

/** Called when Simrah opens: a download that finished while the app was closed is saved now (quietly). */
export async function bgResume() {
  try {
    if (!("caches" in window) || installedFlag()?.updated) return false;
    const cache = await caches.open(CACHE), keys = await cache.keys();
    for (const req of keys) {
      const m = /\/api\/pocket\/(small\/)?(\d+)\/model\.gguf$/.exec(new URL(req.url).pathname);
      if (m) { await finalize({ id: m[1] ? "small" : "big", updated: Number(m[2]), bytes: 0 }); window.dispatchEvent(new CustomEvent("pocket-ready")); return true; }
    }
  } catch (e) { console.warn("[pocket] background save", e); }
  return false;
}
