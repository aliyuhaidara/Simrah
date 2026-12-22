// v2.34 Simrah Docs: documents live on this phone (IndexedDB), one database per signed-in person, so a shared phone
// keeps each person's papers apart. Nothing here is uploaded. A document is
//   { id, title, kind, mode, created, updated, text, folder, starred, pdf: bool (original PDF kept), sheets?,
//     pages: [{ id, w, h, quad, filter, rot, marks: [], words?, text?, pdfIndex? }] }
// and its pictures are blobs keyed "<pageId>:src" (the original), "<pageId>:img" (cleaned) and "<pageId>:th" (thumbnail);
// an imported PDF's own bytes are kept as "<docId>:pdf" so its pages stay sharp, searchable and vector.

let dbp = null, dbFor = "";
function open(user) {
  const name = `simrah-docs-${user || "guest"}`;
  if (dbp && dbFor === name) return dbp;
  dbFor = name;
  dbp = new Promise((res, rej) => {
    if (!("indexedDB" in self)) return rej(new Error("This browser can't keep documents. Update it or use Chrome."));
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("docs")) d.createObjectStore("docs", { keyPath: "id" }); if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(new Error("Simrah Docs couldn't open its storage. Private browsing may block it."));
  });
  return dbp;
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (user, stores, mode, fn) => { const d = await open(user); const t = d.transaction(stores, mode); const out = await fn(t); await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error || new Error("Storage is full. Delete old documents or free space on the phone.")); t.onabort = () => rej(t.error || new Error("Storage is full. Delete old documents or free space on the phone.")); }); return out; };

export const newId = (p = "d") => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function docStore(user) {
  return {
    list: () => tx(user, ["docs"], "readonly", (t) => req(t.objectStore("docs").getAll())).then((l) => l.sort((a, b) => (b.updated || 0) - (a.updated || 0))),
    get: (id) => tx(user, ["docs"], "readonly", (t) => req(t.objectStore("docs").get(id))),
    put: (doc) => tx(user, ["docs"], "readwrite", (t) => { doc.updated = Date.now(); return req(t.objectStore("docs").put(doc)); }),
    blob: (key) => tx(user, ["blobs"], "readonly", (t) => req(t.objectStore("blobs").get(key))),
    putBlob: (key, blob) => tx(user, ["blobs"], "readwrite", (t) => req(t.objectStore("blobs").put(blob, key))),
    putBlobs: (map) => tx(user, ["blobs"], "readwrite", (t) => Promise.all(Object.entries(map).map(([k, b]) => req(t.objectStore("blobs").put(b, k))))), // v2.91 a page's pictures in one go
    dropBlobs: (keys) => tx(user, ["blobs"], "readwrite", (t) => Promise.all(keys.map((k) => req(t.objectStore("blobs").delete(k))))),
    async remove(doc) {
      const keys = [...(doc.pdfKeys || []), ...doc.pages.flatMap((p) => [`${p.id}:src`, `${p.id}:img`, `${p.id}:th`])];
      await tx(user, ["docs", "blobs"], "readwrite", (t) => Promise.all([req(t.objectStore("docs").delete(doc.id)), ...keys.map((k) => req(t.objectStore("blobs").delete(k)))]));
    },
    async usage() { try { const e = await navigator.storage?.estimate?.(); return e ? { used: e.usage || 0, quota: e.quota || 0 } : null; } catch { return null; } },
  };
}
