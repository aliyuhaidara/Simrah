// v2.95 Simrah AI conversations: on the phone for speed and offline use, with a compressed, encrypted copy in the person's
// account (src/chatVault.js). Clearing the browser or changing phones no longer loses them: whatever the phone lacks comes
// back as soon as they are signed in, what is newer here goes up about a second after each answer, and a deleted chat is
// deleted everywhere.
import { api } from "../api.js";

const stores = new Map();
export function convos(uid) { let s = stores.get(uid); if (!s) stores.set(uid, (s = make(uid))); return s; }
/** What is stored: live-only fields (the streaming flag, status words) stay off the disk. */
const storable = (c) => ({ ...c, messages: c.messages.map(({ live, say, ...m }) => (m.status === "thinking" ? { ...m, status: "error", content: m.content || "This answer was interrupted. Try again." } : m)) });

function make(uid) {
  const KEY = `simrah.chat.sync.${uid}`, signedIn = uid !== "guest"; let dbp = null, timer = 0, busy = null, on = true;
  const idb = () => (dbp ||= new Promise((res, rej) => { const r = indexedDB.open(`simrah-chat-${uid}`, 1); r.onupgradeneeded = () => r.result.createObjectStore("convos", { keyPath: "id" }); r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); }; r.onerror = () => { dbp = null; rej(r.error); }; }));
  // v2.42 a missing chat gives undefined, not the request object
  const txp = async (mode, fn) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("convos", mode), out = fn(t.objectStore("convos")); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); }); };
  // what the server last had of each chat (id → its time), and deletions still to be told
  const memo = () => { try { return { have: {}, gone: [], cleared: 0, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { have: {}, gone: [], cleared: 0 }; } };
  const note = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode: everything is compared again next time */ } };
  const list = async () => (await txp("readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
  const raw = (c) => txp("readwrite", (s) => s.put(c));
  const ripe = (c) => c.messages?.length && !c.messages.some((m) => m.status === "pending" || m.status === "thinking"); // a question still waiting for an answer isn't sent: two phones would both ask it
  const tell = (d) => dispatchEvent(new CustomEvent("simrah-chats", { detail: d }));

  /** Sends what is newer here, in small batches. */
  async function push(all) {
    const m = memo(), due = all.filter((c) => ripe(c) && (m.have[c.id] || 0) < c.updated); let full = false;
    for (let i = 0; i < due.length;) {
      const batch = []; let size = 0; while (i < due.length && batch.length < 20 && (size < 1_000_000 || !batch.length)) { const c = storable(due[i++]), n = JSON.stringify(c).length; if (n > 2_900_000) { full = true; continue; } size += n; batch.push({ chat: c, base: m.have[c.id] || 0 }); }
      if (!batch.length) continue; const r = await api.put("/api/chat/archive", { chats: batch }, { quiet: true, noOffline: true }); if (r.on === false) { on = false; return {}; } full ||= r.full;
      for (const s of r.saved || []) m.have[s.id] = r.merged?.includes(s.id) ? batch.find((x) => x.chat.id === s.id).chat.updated : s.updated; // joined with another phone's copy: the next look brings the joined one here
      for (const id of r.gone || []) { delete m.have[id]; await txp("readwrite", (s) => s.delete(id)); } note(m);
      if (r.merged?.length || r.gone?.length) return { again: true, full };
    }
    return { full };
  }
  /** Compares both sides once and settles the difference. */
  async function sync() {
    if (!signedIn || navigator.onLine === false) return { skipped: true }; if (busy) return busy;
    busy = (async () => {
      let got = 0, removed = 0, full = false;
      for (let round = 0; round < 3; round++) {
        const m = memo(); for (const id of m.gone.slice()) { const r = await api.delete(id === "*" ? "/api/chat/archive" : `/api/chat/archive/${encodeURIComponent(id)}`); if (r?.cleared) m.cleared = r.cleared; m.gone = m.gone.filter((x) => x !== id); note(m); }
        const srv = await api.get("/api/chat/archive", { quiet: true, noOffline: true }); if (srv.offlineCopy) return { skipped: true }; on = srv.on !== false; if (!on) return { on, got, removed };
        const here = new Map((await list().catch(() => [])).map((c) => [c.id, c]));
        for (const c of [...here.values()]) if (srv.gone.includes(c.id) || (srv.cleared > m.cleared && (m.have[c.id] || c.updated <= srv.cleared) && !srv.items.some((x) => x.id === c.id))) { await txp("readwrite", (s) => s.delete(c.id)); here.delete(c.id); delete m.have[c.id]; removed++; }
        m.cleared = Math.max(m.cleared, srv.cleared); note(m);
        // newer there, and nothing new here since: take it. Changed on both: push() sends ours and the server joins the two.
        let want = srv.items.filter((x) => { const c = here.get(x.id); return !c || (x.updated > (m.have[x.id] || 0) && c.updated === m.have[x.id]); }).map((x) => x.id);
        while (want.length) { const r = await api.post("/api/chat/archive/get", { ids: want.slice(0, 40) }, { quiet: true, noOffline: true }); if (!r.chats?.length) break; for (const c of r.chats) { await raw(c); m.have[c.id] = c.updated; got++; } note(m); const done = new Set(r.chats.map((c) => c.id)), rest = want.filter((x) => !done.has(x)); if (rest.length === want.length) break; want = rest; if (got) tell({ got }); }
        for (const x of srv.items) { const c = here.get(x.id); if (c && c.updated === x.updated) m.have[x.id] = x.updated; } note(m);
        const p = await push(await list()); full ||= p.full; if (!p.again) break;
      }
      if (got || removed) tell({ got, removed }); return { on, got, removed, full };
    })().finally(() => { busy = null; });
    return busy;
  }
  const soon = (ms = 1200) => { if (!signedIn || !on) return; clearTimeout(timer); timer = setTimeout(() => { timer = 0; (busy || Promise.resolve()).catch(() => {}).then(async () => { const p = await push(await list()); if (p.again) await sync(); }).catch(() => {}); }, ms); };
  const flush = () => { if (timer) soon(0); };
  addEventListener("online", () => soon(1500)); document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  const forget = (id) => { const m = memo(); if (id === "*") { m.have = {}; m.gone = ["*"]; } else { delete m.have[id]; m.gone = [...new Set([...m.gone, id])]; } note(m); return sync().catch(() => {}); }; // offline: told when the network is back
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* not offered */ } // asks the browser not to clear this by itself when space is low
  return {
    list, sync, get: (id) => txp("readonly", (s) => s.get(id)),
    put: async (c) => { c.updated = Math.max(Date.now(), (c.updated || 0) + 1); const r = await raw(storable(c)); soon(); return r; },
    del: async (id) => { await txp("readwrite", (s) => s.delete(id)); if (signedIn) forget(id); },
    clear: async () => { await txp("readwrite", (s) => s.clear()); if (signedIn) await forget("*"); },
    keepOnline: async (want) => { const r = await api.put("/api/chat/archive/on", { on: !!want }, { quiet: true }); on = r.on; const m = memo(); m.have = {}; note(m); if (on) await sync(); return on; },
  };
}
