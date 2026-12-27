// v2.96 a small book kept on the phone first and copied to the account when there is internet. Everything opens and saves offline.
import { api } from "../api.js";

let dbp;
const idb = () => (dbp ??= new Promise((yes, no) => { const r = indexedDB.open("simrah-books-v1", 1); r.onupgradeneeded = () => r.result.createObjectStore("pages", { keyPath: "key" }); r.onsuccess = () => yes(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
const run = async (mode, fn) => { const d = await idb(); return new Promise((yes, no) => { const t = d.transaction("pages", mode), r = fn(t.objectStore("pages")); t.oncomplete = () => yes(r?.result); t.onerror = () => no(t.error); }); };
const books = new Map();

export function openBook(uid, app) {
  const name = `${uid}|${app}|`; if (books.has(name)) return books.get(name);
  const range = () => IDBKeyRange.bound(name, `${name}\uffff`), rows = async () => (await run("readonly", (s) => s.getAll(range()))) || [], seqKey = `simrah.book.${name}`; let busy = null, timer = 0;
  const book = {
    async all() { return (await rows()).filter((r) => r.data != null).map((r) => ({ id: r.id, ...r.data, key: r.id })); },
    async get(id) { return (await run("readonly", (s) => s.get(name + id)))?.data ?? null; },
    async put(id, data) { const old = await run("readonly", (s) => s.get(name + id)); await run("readwrite", (s) => s.put({ key: name + id, id, at: Math.max(Date.now(), (old?.at || 0) + 1), data, dirty: 1 })); clearTimeout(timer); timer = setTimeout(() => book.sync().catch(() => {}), 700); },
    remove: (id) => book.put(id, null),
    async waiting() { return (await rows()).filter((r) => r.dirty).length; },
    /** Sends what changed here and takes what changed elsewhere. Returns true when something new arrived. */
    sync() {
      return (busy ??= (async () => {
        if (navigator.onLine === false) return false; let fresh = false, since = 0; try { since = +localStorage.getItem(seqKey) || 0; } catch { /* from the start */ } if (!(await rows()).length) since = 0;
        for (let turn = 0; turn < 400; turn++) {
          const dirty = (await rows()).filter((r) => r.dirty), send = []; let size = 0; for (const r of dirty) { size += JSON.stringify(r.data ?? null).length; if (send.length && (send.length >= 100 || size > 1_500_000)) break; send.push(r); }
          const got = await api.post(`/api/books/${app}`, { since, items: send.map((r) => ({ id: r.id, at: r.at, data: r.data })) }, { quiet: true, noOffline: true });
          for (const r of send) { const now = await run("readonly", (s) => s.get(r.key)); if (now && now.at === r.at) await run("readwrite", (s) => s.put({ ...now, dirty: 0 })); }
          for (const i of got.items) { const mine = await run("readonly", (s) => s.get(name + i.id)); if (mine && mine.at >= i.at) continue; await run("readwrite", (s) => s.put({ key: name + i.id, id: i.id, at: i.at, data: i.data, dirty: 0 })); fresh = true; }
          since = got.seq; try { localStorage.setItem(seqKey, since); } catch { /* private window */ } if (!got.more && send.length === dirty.length) break;
        }
        return fresh;
      })().finally(() => { busy = null; dispatchEvent(new CustomEvent("simrah:book")); }));
    },
  };
  books.set(name, book); addEventListener("online", () => book.sync().catch(() => {})); return book;
}
/** Signing out: pages already copied to the account leave the phone; ones still waiting stay until that person signs in again. */
export async function clearBooks() { try { const all = (await run("readonly", (s) => s.getAll())) || []; await run("readwrite", (s) => { for (const r of all) if (!r.dirty) s.delete(r.key); }); for (const k of Object.keys(localStorage)) if (k.startsWith("simrah.book.")) localStorage.removeItem(k); } catch { /* nothing kept */ } }
/** A line that tells the truth about where the book is, and changes when that changes. */
export function whereFoot(book) {
  const el = document.createElement("p"); el.className = "ev-note"; let seen = false;
  const say = async () => { if (el.isConnected) seen = true; else if (seen) { for (const e of ["simrah:book", "offline"]) removeEventListener(e, say); return; } const n = await book.waiting().catch(() => 0); el.textContent = !n ? "Saved on this phone and in your account." : navigator.onLine === false ? `${n} ${n === 1 ? "change is" : "changes are"} only on this phone. ${n === 1 ? "It's" : "They're"} copied to your account when you're online.` : "Saved on this phone. Copying to your account."; };
  for (const e of ["simrah:book", "offline"]) addEventListener(e, say); say(); return el;
}
