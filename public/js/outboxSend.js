// v3.4 The outbox: changes made with no internet, kept on the phone and sent when it is back.
//
// One file for both sides. The page imports it (outbox.js) and the service worker loads it too (sw.js), so what was done
// offline is sent even if Simrah has been closed since. Nothing is dropped in silence: a change the server turns down
// stays on the list with the reason, for the person to try again or remove (Me, My data and offline).
(() => {
  const DB = "simrah-outbox", root = typeof self === "undefined" ? globalThis : self;
  if (root.SimrahOutbox) return;
  let opening = null;
  const open = () => (opening ??= new Promise((yes, no) => {
    const r = root.indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("items", { keyPath: "n", autoIncrement: true }); r.result.createObjectStore("ids"); };
    r.onsuccess = () => { r.result.onclose = () => { opening = null; }; yes(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  }));
  const run = async (store, mode, work) => { const db = await open(); return new Promise((yes, no) => { const t = db.transaction(store, mode), q = work(t.objectStore(store)); t.oncomplete = () => yes(q?.result); t.onerror = t.onabort = () => no(t.error); }); };

  const all = () => run("items", "readonly", (s) => s.getAll());
  const put = (item) => run("items", "readwrite", (s) => s.put(item));
  const remove = (n) => run("items", "readwrite", (s) => s.delete(n));
  const names = async () => { const [k, v] = await Promise.all([run("ids", "readonly", (s) => s.getAllKeys()), run("ids", "readonly", (s) => s.getAll())]); return k.map((x, i) => [x, v[i]]); };
  const clear = async () => { await run("items", "readwrite", (s) => s.clear()); await run("ids", "readwrite", (s) => s.clear()); };

  /** The real id of something made offline, read from the server's answer: { temp, list, match } or { temp, id: "field" }. */
  function realId(data, made) {
    if (made.id) return data?.[made.id] || null;
    const list = made.list.split(".").reduce((o, k) => o?.[k], data);
    return (Array.isArray(list) ? list : []).find((x) => Object.entries(made.match).every(([k, v]) => String(x[k] ?? "").trim() === String(v ?? "").trim()))?.id || null;
  }

  async function sendNow() {
    const out = { sent: 0, turned: 0, left: 0, stop: "", paths: [] };
    for (const it of await all()) {
      if (it.failed) { out.turned++; continue; }
      let path = it.path, body = it.body === undefined ? undefined : JSON.stringify(it.body);
      for (const [temp, real] of await names()) { path = path.replaceAll(temp, encodeURIComponent(real)); body = body?.replaceAll(temp, real); }
      if (/\blocal-[a-z0-9]{6,}/.test(path)) { it.failed = "The item this belongs to was not saved."; await put(it); out.turned++; continue; }
      let res;
      try { res = await root.fetch(path, { method: it.method, credentials: "same-origin", headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), "x-offline-id": it.id, "x-offline-at": it.at }, body }); }
      catch { out.stop = "offline"; break; }
      if (res.status === 401) { out.stop = "signin"; break; }
      if (res.status === 408 || res.status === 429 || res.status >= 500) { it.tries = (it.tries || 0) + 1; await put(it); out.stop = "server"; break; }
      const data = await res.json().catch(() => null);
      if (res.ok) {
        for (const m of it.made || []) { const id = realId(data, m); if (id) await run("ids", "readwrite", (s) => s.put(String(id), m.temp)); }
        await remove(it.n); out.sent++; out.paths.push(it.path);
      } else { it.failed = data?.error || `The server answered ${res.status}.`; await put(it); out.turned++; }
    }
    out.left = (await all()).length;
    if (!out.left) await run("ids", "readwrite", (s) => s.clear());
    return out;
  }
  let busy = null;
  /** Sends everything waiting, oldest first. The page and the worker never send at the same time. */
  const send = () => (busy ??= (root.navigator?.locks ? root.navigator.locks.request("simrah-outbox", sendNow) : sendNow()).finally(() => { busy = null; }));

  root.SimrahOutbox = { all, put, remove, clear, send };
})();
