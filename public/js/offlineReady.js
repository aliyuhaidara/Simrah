// v3.4 Simrah made ready for a day with no internet. Pages used to open offline only after they had been opened online once.
// Now what each part of Simrah needs is fetched quietly ahead of time, so a page opens the first time even with no signal.
//
// Small parts (a few kilobytes) come by themselves once a day. Larger ones (games, the document tools, the Haidar
// applications, the Qur'an and Bible texts) come by themselves on Wi-Fi where that is sensible, or when the person asks on
// Me, My data and offline. In "Offline first" mode nothing is fetched ahead. Every address here only reads: none uses AI.
import { hrefOn } from "./appSwitches.js";
import { dataMode, lowData, conn } from "./dataMode.js";
import { waiting } from "./outbox.js";

const DATA = "lwm-data-v1", LOG = "simrah-ready", DAY = 864e5;
const hasCaches = () => "caches" in globalThis;
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const readLog = () => { try { return JSON.parse(localStorage.getItem(LOG) || "{}"); } catch { return {}; } };
const writeLog = (id, entry) => { try { localStorage.setItem(LOG, JSON.stringify({ ...readLog(), [id]: entry })); } catch { /* private window */ } window.dispatchEvent(new CustomEvent("offline-ready", { detail: id })); };
export const clearReady = () => { try { localStorage.removeItem(LOG); } catch { /* ignore */ } };

/**
 * paths: what to fetch; more(answers): further addresses that follow from the answers; files: scripts of the app that are
 * not part of the first install; run and has: a part with its own way of saving. size is what the person is told, in KB.
 */
const PARTS = [
  { id: "study", name: "Study", icon: "book", href: "/study", size: 30, note: "Plan, timetable, mistakes, review, focus, exam kit, notes and progress",
    paths: () => ["/api/dashboard", "/api/insights", "/api/future", "/api/growth/summary", "/api/mistakes", "/api/review", "/api/timetable", "/api/me/nudges", "/api/record?days=90", "/api/notes", "/api/exam-kit", "/api/school", "/api/wellbeing", "/api/noticed", "/api/solve", "/api/library/stats", "/api/catalogue?sort=popular", "/api/catalogue?sort=popular&section=higher", "/api/recall"],
    more: (a) => (a["/api/recall"]?.decks || []).slice(0, 60).map((d) => `/api/recall/decks/${d.id}`) },
  { id: "account", name: "Your account", icon: "user", size: 12, note: "Profile, plan, wallet, notifications and history",
    paths: () => ["/api/me", "/api/quota", "/api/me/migration", "/api/notifications", "/api/push/state", "/api/history", "/api/knowme", "/api/circles", "/api/wallet", "/api/plans", "/api/passes", "/api/chat/prefs", "/api/chat/archive", "/api/next"] },
  { id: "career", name: "Career", icon: "briefcase", href: "/career", size: 40, note: "Career guide, toolkit, CGPA planner and CVs",
    paths: () => ["/api/career", "/api/career/cgpa", "/api/cv-studio", "/api/pro"] },
  { id: "kitchen", name: "Chef Simrah", icon: "flame", href: "/chef", size: 4, note: "Pantry, favourites, week plan and shopping list",
    paths: () => ["/api/chef", "/api/chef/shopping", "/api/chef/plan", "/api/chef/cooked"] },
  { id: "daily", name: "Money and everyday", icon: "wallet", href: "/apps", size: 12, note: "Ajo, deals, surveys, safety card, translator phrasebook, finds and the law library's list",
    paths: () => ["/api/ajo", "/api/deals", "/api/surveys", "/api/safe", "/api/translate", "/api/identify", "/api/health-desk/status", "/api/law", "/api/library/books"] },
  { id: "faith", name: "My Faith", icon: "cross", href: "/faith", who: (u) => u?.profile?.religion === "christianity", size: 8, note: "Today, prayers, reading plans, memory verses and notes",
    paths: () => [`/api/faith?day=${day()}`, "/api/faith/notes", "/api/faith/prayers"] },
  { id: "bible", name: "The Bible", icon: "book", href: "/faith/bible", big: true, who: (u) => u?.profile?.religion === "christianity", size: 1200, note: "The whole King James Version",
    has: async () => (await import("./views/faithBible.js")).haveBible("kjv"), run: async () => { const m = await import("./views/faithBible.js"); if (!(await m.haveBible("kjv"))) await m.keepBible("kjv"); } },
  { id: "quran", name: "The Qur'an", icon: "quran", href: "/deen/quran", big: true, who: (u) => u?.profile?.religion !== "christianity", size: 2000, note: "All 114 surahs in Arabic, English and Hausa",
    has: async () => { const m = await import("./deenOffline.js"); return (await m.deenOfflineStatus()).text >= 114; }, run: async (o) => { const m = await import("./deenOffline.js"), r = await m.saveQuranText(o); if (r.failed) throw new Error("Some surahs couldn't be fetched. Try again to finish."); } },
  { id: "games", name: "Brain training", icon: "puzzle", href: "/games", big: true, wifi: true, size: 220, note: "Every game and its word list",
    files: (f) => f === "/js/views/games.js" || f.startsWith("/js/games/") },
  { id: "docs", name: "Document tools", icon: "file", href: "/docs", big: true, wifi: true, size: 1100, note: "PDF reader and maker, Word files, spreadsheet formulas, maths and dates",
    has: async () => { const m = await import("./offline.js"); return m.docsReady(); }, run: async () => { const m = await import("./offline.js"); await m.warmDocs(); if (!(await m.docsReady())) throw new Error("The document tools couldn't be saved just now. Try again."); } },
  { id: "simcut", name: "Simcut", icon: "scissors", href: "/simcut", big: true, size: 800, note: "The whole video editor, its ready-made videos and the editor in Simrah Player",
    has: async () => (await import("./cut/keep.js")).simcutKept(), run: async (o) => { if (!(await (await import("./cut/keep.js")).keepSimcut(o))) throw new Error("Simcut couldn't be saved in full just now. Try again."); } }, // v3.5
  ...[["office", "Office Desk", "briefcase", 620], ["audit", "Audit House", "clipboard", 700], ["insight", "Insight Studio", "chart", 260]].map(([id, name, icon, size]) => ({
    id, name, icon, href: `/${id}`, big: true, size, note: "Every page of the application",
    has: async () => (await import("./suiteKeep.js")).suiteKept(id), run: async (o) => { if (!(await (await import("./suiteKeep.js")).keepSuite(id, o))) throw new Error(`${name} couldn't be saved in full just now. Try again.`); } })),
];

/** The parts this person has. */
export const partsFor = (user, features) => PARTS.filter((p) => (!p.who || p.who(user) || user?.role === "admin") && (!p.href || hrefOn(p.href, features)));

async function fetchOne(path, cache, signal) {
  const res = await fetch(path, { credentials: "same-origin", signal });
  if (res.status === 401) throw Object.assign(new Error("Please sign in again."), { stop: true });
  if (!res.ok || !/json/.test(res.headers.get("content-type") || "")) return res.status < 500 ? undefined : null; // undefined: not for this person; null: try again
  const text = await res.text(), was = await cache.match(path);
  if (!was?.headers.get("x-offline-edit") || !waiting()) await cache.put(path, new Response(text, { headers: { "content-type": "application/json; charset=utf-8", "x-saved-at": new Date().toISOString() } }));
  try { return JSON.parse(text); } catch { return null; }
}

/** Gets one part ready. Resolves to { saved, missed }. */
export async function makeReady(id, { onProgress, signal, gap = 0 } = {}) {
  const p = PARTS.find((x) => x.id === id);
  if (!p || !hasCaches()) throw new Error("This phone can't keep files for offline use.");
  const kept = [];
  let missed = 0;
  if (p.run) { await p.run({ onProgress, signal }); }
  else if (p.files) {
    const m = await (await fetch("/asset-manifest.json", { cache: "no-store", signal })).json(), list = Object.keys(m.hashes || {}).filter(p.files);
    for (const [i, f] of list.entries()) { if (signal?.aborted) break; try { const r = await fetch(f, { signal }); await r.blob(); if (r.ok) kept.push(f); else missed++; } catch { missed++; } onProgress?.(i + 1, list.length); }
  } else {
    const cache = await caches.open(DATA), list = p.paths(), answers = {};
    for (let i = 0; i < list.length; i++) {
      if (signal?.aborted) break;
      try {
        const d = await fetchOne(list[i], cache, signal);
        if (d === null) missed++; else if (d !== undefined) { kept.push(list[i]); answers[list[i]] = d; }
      } catch (e) { if (e.stop || navigator.onLine === false) throw e; missed++; }
      if (i === p.paths().length - 1 && p.more) list.push(...p.more(answers).filter((x) => !list.includes(x)));
      onProgress?.(i + 1, list.length);
      if (gap) await new Promise((r) => setTimeout(r, gap)); // gently, so a whole class opening Simrah together is no strain
    }
  }
  if (signal?.aborted) return { saved: kept.length, missed, stopped: true };
  writeLog(id, { at: Date.now(), kept, missed });
  return { saved: kept.length, missed };
}

/** Whether a part is really on this phone now: "ready", "part" or "none", and when it was fetched. */
export async function stateOf(p) {
  const log = readLog()[p.id];
  if (p.has) { const on = await p.has().catch(() => false); return { state: on ? "ready" : "none", at: log?.at || null }; }
  if (!log?.kept?.length || !hasCaches()) return { state: "none", at: null };
  let there = 0;
  if (p.files) { const shells = await Promise.all((await caches.keys()).filter((k) => k.startsWith("lwm-shell-")).map((k) => caches.open(k))); for (const f of log.kept) for (const c of shells) if (await c.match(f)) { there++; break; } }
  else { const c = await caches.open(DATA); for (const f of log.kept) if (await c.match(f)) there++; }
  return { state: there === log.kept.length && !log.missed ? "ready" : there ? "part" : "none", at: log.at };
}

let running = null;
/** Once a day, quietly: the small parts on any connection, and the larger ones marked for Wi-Fi when there is Wi-Fi. */
export function autoReady(user, features) {
  if (running || !user || navigator.onLine === false || !hasCaches() || dataMode() === "offline") return running;
  const wifi = ["wifi", "ethernet"].includes(conn().type) || (!conn().type && !lowData()), saver = lowData(), log = readLog();
  return (running = (async () => {
    for (const p of partsFor(user, features)) {
      if (p.big && !(p.wifi && wifi)) continue;
      const age = Date.now() - (log[p.id]?.at || 0);
      if (age < (p.big ? 14 * DAY : saver ? 2 * DAY : DAY * 0.8) && !(p.big && (await stateOf(p)).state !== "ready")) continue;
      try { await makeReady(p.id, { gap: 120 }); } catch (e) { if (e.stop || navigator.onLine === false) break; }
    }
    // The browser may clear a site's files when the phone is full; this asks it to keep Simrah's. (Firefox would show a question, so it is asked there only by the button.)
    if (!/firefox/i.test(navigator.userAgent)) await navigator.storage?.persist?.().catch(() => {});
  })().catch(() => {}).finally(() => { running = null; }));
}

/** Looks through everything saved: broken copies are thrown away, and missing files of the app are fetched again. */
export async function checkSaved({ onProgress } = {}) {
  const out = { looked: 0, fetched: 0, removed: 0, missing: 0 };
  const data = await caches.open(DATA);
  for (const k of await data.keys()) {
    const r = await data.match(k); out.looked++;
    if (!/json/.test(r?.headers.get("content-type") || "")) continue;
    try { await r.json(); } catch { await data.delete(k); out.removed++; }
  }
  if (navigator.onLine === false) return out;
  const m = await (await fetch("/asset-manifest.json", { cache: "no-store" })).json(), shell = await caches.open(`lwm-shell-${m.version}`);
  for (const [i, f] of m.files.entries()) {
    const r = await shell.match(f), want = m.hashes?.[f]; out.looked++;
    if (!r || (want && r.headers.get("x-asset-hash") !== want)) {
      try { const x = await fetch(f, { cache: "reload" }); await x.blob(); if (x.ok) out.fetched++; else out.missing++; } catch { out.missing++; }
    }
    if (i % 20 === 0) onProgress?.(i, m.files.length);
  }
  onProgress?.(1, 1);
  return out;
}
