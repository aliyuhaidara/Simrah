// v3.5 Keeps Simcut (and, since v3.6, the editor of Simrah Player, which is built on it) on the phone, so the whole editor opens and works with no internet: its scripts (kept with the app's
// own files), the video library (kept with the other libraries), and the covers of the ready-made videos.
const LIBS = ["/vendor/mediabunny/mediabunny.min.mjs", "/vendor/mediabunny/aac.min.mjs", "/vendor/mediabunny/mp3.min.mjs"], VENDOR = "lwm-vendor-v1";
const ours = (f) => f.startsWith("/js/cut/") || f.startsWith("/js/player/") || f === "/css/player-edit.css" || f === "/js/views/simcut.js" || f === "/css/simcut.css";
const shell = async (v) => caches.open(`lwm-shell-${v}`);
async function list() { const m = await (await fetch("/asset-manifest.json", { cache: "no-store" })).json(); return { v: m.version, files: Object.keys(m.hashes || {}).filter(ours), hashes: m.hashes || {} }; }
/** The covers shown on the home page. */
const covers = async () => Object.keys((await import("./auto.js")).READY).map((id) => `/brand/cut/${id}.webp`);

/** Whether all of it is on the phone. Works with no internet: asks what an earlier keep() wrote down. */
export async function simcutKept() {
  if (!("caches" in globalThis)) return false;
  try { const L = JSON.parse(localStorage.getItem("simcut-kept") || "null"); if (!L?.length) return false; for (const f of L) if (!(await caches.match(f, { ignoreSearch: true }))) return false; return true; } catch { return false; }
}
/** Fetches what is missing or has changed. The service worker puts each file where it belongs. True when all of it is there. */
export async function keepSimcut({ onProgress, signal } = {}) {
  if (!("caches" in globalThis) || !navigator.serviceWorker?.controller || navigator.onLine === false) return false;
  const { v, files, hashes } = await list(), box = await shell(v), libs = await caches.open(VENDOR), want = [];
  for (const f of files) { const r = await box.match(f); if (!r || r.headers.get("x-asset-hash") !== hashes[f]) want.push(f); }
  for (const f of LIBS) if (!(await libs.match(f))) want.push(f);
  const pics = await covers(); for (const f of pics) if (!(await caches.match(f))) want.push(f);
  let ok = true, n = 0; const all = want.length;
  await Promise.all([0, 1, 2].map(async () => { for (let f; !signal?.aborted && (f = want.shift());) { try { const r = await fetch(f, { signal }); await r.blob(); if (!r.ok) ok = false; } catch { ok = false; } onProgress?.(++n, all); } }));
  if (!ok || signal?.aborted) return false;
  try { localStorage.setItem("simcut-kept", JSON.stringify([...files, ...LIBS, ...pics])); } catch { /* private window */ } return true;
}
