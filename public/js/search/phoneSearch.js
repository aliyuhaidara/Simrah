// v2.42.6 Search everything on this phone, offline: saved courses (lessons and flashcards), Simrah Docs (scans, PDFs,
// Word, Sheets and Slides made in the app), and chats with Simrah. MiniSearch (MIT, github.com/lucaong/minisearch),
// served from this site: it forgives typos ("photosinthesis"), matches the start of words, and ranks titles first.
// Nothing leaves the phone.

let libP = null;
export const loadMiniSearch = () => (libP ||= import("/vendor/minisearch/minisearch.mjs").then((m) => m.default || m.MiniSearch).catch((e) => { libP = null; throw e; }));

const strip = (html) => String(html || "").replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const clip = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n) : s; };

/** Turns what is stored on the phone into search entries. Pure: tests hand it plain objects. */
export function entriesFrom({ bundles = [], docs = [], office = [], chats = [], files = [], local = {} } = {}) {
  const out = [];
  for (const b of bundles) {
    const course = b.pack?.title || "Course";
    for (const t of Object.values(b.topics || {})) {
      out.push({ id: `t:${t.id}`, kind: "lesson", title: t.title || "Lesson", where: course, href: `/topic/${t.id}/learn`,
        text: clip([t.summary, t.explanation, ...(t.keyPoints || []), ...(t.terms || []).flatMap((x) => [x.term, x.definition]), t.analogy, t.example, b.sources?.[t.id]?.text].filter(Boolean).join(" \n"), 40000) });
    }
    for (const c of b.cards || []) out.push({ id: `c:${c.id}`, kind: "card", title: clip(strip(c.front), 140), where: `${course} · flashcard`, href: `/pack/${b.packId}`, text: strip(`${c.front} ${c.back}`) });
  }
  for (const d of docs) {
    const text = d.text || (d.pages || []).map((p) => p.text || "").join(" \n");
    out.push({ id: `d:${d.id}`, kind: "doc", title: d.title || "Document", where: `Simrah Docs${d.folder ? ` · ${d.folder}` : ""}`, href: `/docs/${d.id}`, text: clip(text, 60000), at: d.updated || 0 });
  }
  for (const f of office) {
    const data = f.data || {};
    const text = f.kind === "sheet" ? (data.sheets || []).flatMap((s) => Object.values(s.cells || {}).map(String)).join(" ")
      : f.kind === "slides" ? (data.slides || []).map((s) => [s.title, s.subtitle, ...(s.bullets || []), s.body, s.notes].filter(Boolean).join(" ")).join(" \n")
      : strip(data.html);
    out.push({ id: `o:${f.id}`, kind: f.kind === "sheet" ? "sheet" : f.kind === "slides" ? "slides" : "word", title: f.title || "Untitled", where: { sheet: "Sheets", slides: "Slides" }[f.kind] || "Writer", href: `/docs/${f.kind}?f=${f.id}`, text: clip(text, 60000), at: f.updated || 0 });
  }
  for (const c of chats) {
    const text = (c.messages || []).map((m) => m.content || "").join(" \n");
    if (!text.trim()) continue;
    out.push({ id: `h:${c.id}`, kind: "chat", title: c.title || "Chat with Simrah", where: "Chat", href: `/chat/${c.id}`, text: clip(text, 40000), at: c.updated || 0 });
  }
  for (const f of files) if (!f.trashed) out.push({ id: `f:${f.id}`, kind: "file", title: f.name || "File", where: `SIMFILES${f.path && f.path !== f.name ? ` · ${f.path}` : ""}`, href: "/simfiles", text: `${f.name || ""} ${f.path || ""} ${f.type || ""}`, at: f.added || 0 });
  for (const p of local.projects || []) out.push({ id: `cp:${p.id}`, kind: "workspace", title: p.name || "Creator project", where: "Creator Workspace", href: "/creator", text: `${p.name || ""} ${p.checks?.length || 0} publishing checks`, at: p.updated || 0 });
  for (const a of local.automations || []) out.push({ id: `ca:${a.id}`, kind: "workspace", title: a.name || "Automation", where: `Automation · ${a.category || "Personal"}`, href: "/automations", text: `${a.name || ""} ${a.category || ""} ${a.repeat || ""} ${(a.steps || []).map((s) => s[0]).join(" ")}`, at: a.updated || 0 });
  for (const d of local.downloads || []) out.push({ id: `sg:${d.at}:${d.name}`, kind: "download", title: d.name || "Download", where: "SIMGRAB", href: "/simgrab", text: `${d.name || ""} ${d.url || ""}`, at: d.at || 0 });
  return out;
}

/** A search index over the entries (MiniSearch class given, so tests can pass the module). */
export function buildIndex(MiniSearch, entries) {
  const ms = new MiniSearch({
    fields: ["title", "where", "text"], storeFields: ["kind", "title", "where", "href", "text", "at"],
    searchOptions: { boost: { title: 3, where: 1.2 }, prefix: true, fuzzy: (term) => (term.length > 4 ? 0.2 : term.length > 3 ? 1 : 0), combineWith: "AND" },
  });
  ms.addAll(entries);
  return ms;
}

/** A short piece of the text around the first word that matched, for the result card. Pure. */
export function snippet(text, terms, size = 160) {
  const t = String(text || "").replace(/\s+/g, " ");
  if (!t) return "";
  const low = t.toLowerCase();
  let at = -1;
  for (const w of terms || []) { const i = low.indexOf(String(w).toLowerCase()); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return t.slice(0, size) + (t.length > size ? "…" : "");
  const start = Math.max(0, at - Math.round(size / 3));
  return (start ? "…" : "") + t.slice(start, start + size).trim() + (start + size < t.length ? "…" : "");
}

/** Searches; AND first (every word), then OR when nothing matched every word. */
export function searchIndex(ms, q, limit = 40) {
  q = String(q || "").trim();
  if (!q) return [];
  let r = ms.search(q);
  if (!r.length) r = ms.search(q, { combineWith: "OR" });
  return r.slice(0, limit).map((x) => ({ id: x.id, kind: x.kind, title: x.title, where: x.where, href: x.href, score: x.score, snippet: snippet(x.text, x.terms) }));
}

/* ---------- reading the phone's stores (browser only) ---------- */
async function readBundles() {
  const out = [];
  try {
    const cache = await caches.open("lwm-data-v1");
    for (const req of await cache.keys()) {
      if (!/\/api\/packs\/[^/]+\/offline$/.test(new URL(req.url).pathname)) continue;
      try { out.push(await (await cache.match(req)).json()); } catch { /* a broken copy */ }
    }
  } catch { /* no caches here */ }
  return out;
}
async function readChats(uid) { try { const { convos } = await import("../chat/convos.js"); return await convos(uid).list(); } catch { return []; } }
async function readFiles(uid) {
  try { const all = await new Promise((resolve, reject) => { const req = indexedDB.open("simrah-simfiles-v1", 1); req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "id" }); req.onsuccess = () => { const db = req.result, q = db.transaction("files", "readonly").objectStore("files").getAll(); q.onsuccess = () => { db.close(); resolve(q.result || []); }; q.onerror = () => { db.close(); reject(q.error); }; }; req.onerror = () => reject(req.error); }); return all.filter((f) => String(f.owner) === String(uid)); } catch { return []; }
}
function readLocal(uid) {
  const get = (name) => { try { return JSON.parse(localStorage.getItem(`simrah.${name}.${uid}`) || "[]") || []; } catch { return []; } };
  return { projects: get("creator-projects"), automations: get("automations"), downloads: get("simgrab-history") };
}
async function readDocs(uid) {
  try {
    const { docStore } = await import("../docs/store.js");
    const S = docStore(uid);
    const docs = await S.list().catch(() => []);
    let office = [];
    try {
      const idxBlob = await S.blob("office:index"); const idx = idxBlob ? JSON.parse(await idxBlob.text()) : [];
      office = (await Promise.all(idx.slice(0, 200).map(async (x) => { try { const b = await S.blob(`office:${x.id}`); return b ? JSON.parse(await b.text()) : null; } catch { return null; } }))).filter(Boolean);
    } catch { /* none */ }
    return { docs, office };
  } catch { return { docs: [], office: [] }; }
}

let built = null;
/** The index for this person, built once per visit to the page (a few hundred ms for a big phone). */
export async function phoneIndex(uid, { fresh = false } = {}) {
  if (built && built.uid === uid && !fresh) return built;
  const [MiniSearch, bundles, chats, d, files] = await Promise.all([loadMiniSearch(), readBundles(), readChats(uid), readDocs(uid), readFiles(uid)]);
  const entries = entriesFrom({ bundles, chats, docs: d.docs, office: d.office, files, local: readLocal(uid) });
  built = { uid, ms: buildIndex(MiniSearch, entries), count: entries.length, counts: entries.reduce((m, e) => ((m[e.kind] = (m[e.kind] || 0) + 1), m), {}) };
  return built;
}
