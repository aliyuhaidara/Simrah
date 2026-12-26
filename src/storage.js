// v3.4 Administration → Developer → Storage: what the app's own files take up, and Tidy up, which makes them smaller.
//   • Long texts in the database (lessons, chapters, saved answers, storyboards) are packed (packing.js). They open as before.
//   • Database copies kept as backups are compressed; Restore opens them as they are.
//   • Files kept more than once are stored once, and every place that had the file still has it.
//   • Leftovers of work that was cut short are cleared, and the space the database no longer uses is given back.
// Nothing a person wrote or uploaded is removed. Once a week, at night in Nigeria, this can run by itself.
import { closeSync, createReadStream, createWriteStream, existsSync, linkSync, openSync, readSync, readdirSync, renameSync, rmSync, statSync, statfsSync, utimesSync } from "node:fs";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { resolve, relative, sep } from "node:path";
import { createGzip } from "node:zlib";
import { config } from "./config.js";
import { db } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { pack, unpack } from "./packing.js";
import { getSetting, putSetting } from "./settings.js";

/* ---------- what may be packed: long texts that are only ever read whole, never searched inside SQL ---------- */
export const PACKED = {
  topics: ["source_text", "explanation", "deep", "bites", "key_points", "terms"], sources: ["text", "structure"],
  ai_cache: ["text", "sources"], answer_bank: ["data"], tutor_messages: ["content", "citations"], course_summaries: ["markdown"],
  storyboards: ["board"], syllabus_lessons: ["lesson"], school_lesson_drafts: ["content"], lesson_languages: ["markdown"],
  deen_knowledge: ["content"], uni_courses: ["outline"], pro_lessons: ["body"], pro_explained: ["data"], solves: ["solution", "extra", "thread"],
  promo_mocks: ["questions"], pro_mocks: ["questions"], cert_attempts: ["questions"], career_searches: ["data"], viva_sessions: ["turns", "report"], cv_docs: ["data"],
};
const MIN_CHARS = 1200, BATCH = 60;
const WHERE = {
  "studyloop.sqlite": "database", v2: "business", uploads: "uploads", "message-files": "messages", "broadcast-files": "messages", videos: "videos", "ai-videos": "videos",
  bin: "tools", voice: "audio", "deen-audio": "audio", quran: "faith", tafsir: "faith", "library-books": "library", catalogue: "library", "lesson-wiki": "library",
  "module-media": "pictures", "link-card": "pictures", pocket: "offline", backups: "backups", restore: "backups", updates: "updates", "code-history": "updates", safe: "updates", cache: "temporary", tmp: "temporary",
};
const NAMES = {
  database: ["Database", "Accounts, lessons, progress, chats and settings"], business: ["Simrah Business", "Shops' records and documents"], uploads: ["Uploaded books and notes", "What learners and administrators uploaded"],
  messages: ["Files sent in chats and messages", "Pictures, voice notes and documents"], videos: ["Videos", "Copies kept for the video pages"], tools: ["Video tools", "The programs that make video copies"],
  audio: ["Recordings", "Voices and recitations, made once for everyone"], faith: ["Qur'an and tafsir", "Texts kept on the server"], library: ["Library books", "Books and their page notes"], pictures: ["Pictures", "Module and link card pictures"],
  offline: ["Phone packs", "Lessons made ready for phones to keep"], backups: ["Database backups", "Copies made before a big change"], updates: ["Update history", "What Undo and the code history need"], temporary: ["Temporary files", "Safe to clear at any time"], other: ["Other files", ""],
};

const rest = () => new Promise((r) => setImmediate(r));
const root = () => resolve(config.dataDir);
const stat = (f) => { try { return statSync(f); } catch { return null; } };
/** Every file under the data folder: [path from it, size, changed at, device and inode, number of names it has]. */
async function walk() {
  const out = [], todo = [root()]; let n = 0;
  while (todo.length) {
    const dir = todo.pop(); let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of list) {
      const p = resolve(dir, e.name);
      if (e.isDirectory()) todo.push(p);
      else if (e.isFile()) { const s = stat(p); if (s) out.push({ path: relative(root(), p).split(sep).join("/"), size: s.size, at: s.mtimeMs, ino: `${s.dev}:${s.ino}`, links: s.nlink }); }
      if (++n % 800 === 0) await rest();
    }
  }
  return out;
}

export async function storageReport() {
  const files = await walk(), areas = new Map(), seen = new Set(); let total = 0;
  for (const f of files) {
    const first = f.path.replace(/^(studyloop\.sqlite)-(wal|shm)$/, "$1").split("/")[0], id = WHERE[first] || "other";
    const a = areas.get(id) || areas.set(id, { id, name: NAMES[id][0], about: NAMES[id][1], bytes: 0, files: 0 }).get(id);
    a.files++; if (f.links > 1) { if (seen.has(f.ino)) continue; seen.add(f.ino); }
    a.bytes += f.size; total += f.size;
  }
  let disk = null; try { const s = statfsSync(root()); disk = { free: s.bavail * s.bsize, total: s.blocks * s.bsize }; } catch { /* the host doesn't say */ }
  const page = db.get("PRAGMA page_size")?.page_size || 4096, unused = (db.get("PRAGMA freelist_count")?.freelist_count || 0) * page;
  return {
    total, unused, disk, areas: [...areas.values()].sort((a, b) => b.bytes - a.bytes),
    largest: files.filter((f) => !/^(studyloop\.sqlite|v2\/|bin\/)/.test(f.path)).sort((a, b) => b.size - a.size).slice(0, 12).map((f) => ({ path: f.path, size: f.size, at: new Date(f.at).toISOString() })),
    job: job.view(), care: care(),
  };
}

/* ---------- the steps ---------- */
const tableCols = (t) => { try { return new Set(db.raw(`PRAGMA table_info("${t}")`).map((c) => c.name)); } catch { return new Set(); } };
/** Packs (or, with back, opens again) every long text. Answers with how many characters' worth of bytes it saved. */
export async function packTexts({ back = false, note = () => {} } = {}) {
  let saved = 0, texts = 0;
  for (const [table, cols] of Object.entries(PACKED)) {
    const has = tableCols(table);
    for (const col of cols) {
      if (!has.has(col)) continue;
      const pick = back ? `typeof("${col}")='blob'` : `typeof("${col}")='text' AND length("${col}")>${MIN_CHARS}`;
      let last = -1;
      for (;;) {
        let n = 0;
        try {
          db.tx(() => {
            const rows = db.raw(`SELECT rowid AS _r, "${col}" AS v FROM "${table}" WHERE rowid>? AND ${pick} ORDER BY rowid LIMIT ${BATCH}`, last);
            n = rows.length;
            for (const r of rows) {
              last = r._r; const next = back ? unpack(r.v) : pack(r.v);
              if (next == null || next === r.v) continue;
              db.run(`UPDATE "${table}" SET "${col}"=? WHERE rowid=?`, next, r._r);
              texts++; saved += (back ? -1 : 1) * (Buffer.byteLength(back ? next : r.v) - (back ? r.v.length : next.length));
            }
          });
        } catch (e) { if (/locked|busy/i.test(e.message)) { await new Promise((r) => setTimeout(r, 400)); continue; } console.warn(`[storage] ${table}.${col}: ${e.message}`); break; }
        note(texts); if (n < BATCH) break; await rest();
      }
    }
  }
  return { texts, saved };
}

const isCopy = /\.(sqlite|db)$/;
/** Compresses database copies in backups. The date on the file stays, because the list is sorted by it. */
export async function packBackups() {
  const dir = resolve(root(), "backups"); let files = 0, saved = 0;
  if (!existsSync(dir)) return { files, saved };
  for (const f of readdirSync(dir)) {
    if (!isCopy.test(f) || f.startsWith("download-")) continue;
    const from = resolve(dir, f), s = stat(from); if (!s || Date.now() - s.mtimeMs < 60_000) continue;
    const tmp = `${from}.gz.part`, to = `${from}.gz`;
    try { await pipeline(createReadStream(from), createGzip({ level: 7 }), createWriteStream(tmp, { mode: 0o600 })); utimesSync(tmp, s.atime, s.mtime); renameSync(tmp, to); rmSync(from); files++; saved += s.size - statSync(to).size; }
    catch (e) { rmSync(tmp, { force: true }); console.warn(`[storage] ${f}: ${e.message}`); }
  }
  return { files, saved };
}

// Only folders whose files are written once, under a name of their own, and never changed in place.
const ONCE = ["uploads", "message-files", "broadcast-files", "module-media"];
const hashOf = async (file) => { const h = createHash("sha256"); for await (const c of createReadStream(file)) h.update(c); return h.digest("hex"); };
const headOf = (file) => { const fd = openSync(file, "r"); try { const b = Buffer.alloc(4096); return createHash("sha1").update(b.subarray(0, readSync(fd, b, 0, 4096, 0))).digest("hex"); } finally { closeSync(fd); } };
/** The same file kept twice is stored once: both names stay and open the same bytes. */
export async function keepOnce(note = () => {}) {
  const bySize = new Map(); let files = 0, saved = 0, looked = 0;
  for (const f of await walk()) if (f.size > 16_384 && ONCE.includes(f.path.split("/")[0])) (bySize.get(f.size) || bySize.set(f.size, []).get(f.size)).push(f);
  for (const same of bySize.values()) {
    if (same.length < 2) continue;
    const known = new Map();
    for (const f of same) {
      const path = resolve(root(), f.path); note(++looked);
      try {
        const head = headOf(path), others = same.filter((o) => o !== f && (o.head ??= headOf(resolve(root(), o.path))) === head); if (!others.length) continue;
        const id = await hashOf(path), first = known.get(id);
        if (!first) { known.set(id, f); continue; }
        if (first.ino === f.ino) continue;
        const tmp = `${path}.once-${process.pid}`;
        linkSync(resolve(root(), first.path), tmp); renameSync(tmp, path); files++; saved += f.size;
      } catch (e) { if (["EPERM", "ENOTSUP", "EXDEV", "EMLINK", "ENOSYS"].includes(e.code)) return { files, saved, refused: true }; }
      await rest();
    }
  }
  return { files, saved };
}

/** What cut-short work left behind: never anything a person made. */
export async function clearLeftovers() {
  const day = 86_400_000; let files = 0, saved = 0;
  for (const f of await walk()) {
    const age = Date.now() - f.at, p = f.path;
    if (!((/^tmp\//.test(p) && age > day) || (/^backups\/(download-|.*\.part$)/.test(p) && age > day / 4) || (/^restore\/upload-/.test(p) && age > day / 4) || (/\.(tmp|once-\d+)$/.test(p) && age > day))) continue;
    try { rmSync(resolve(root(), p)); files++; saved += f.size; } catch { /* in use */ }
  }
  const cut = (d) => new Date(Date.now() - d * day).toISOString(); let rows = 0;
  for (const [sql, at] of [["DELETE FROM sessions WHERE expires_at<?", cut(0)], ["DELETE FROM auth_attempts WHERE at<?", cut(2)]]) try { rows += Number(db.run(sql, at).changes || 0); } catch { /* a table this copy doesn't have */ }
  return { files, saved, rows };
}

/** Gives back the space inside the database file that nothing uses. The app waits while this runs, a second or two for most. */
export function shrinkDatabase(always = false) {
  const file = resolve(root(), "studyloop.sqlite");
  const size = () => ["", "-wal"].reduce((n, x) => n + (stat(file + x)?.size || 0), 0), before = size();
  const page = db.get("PRAGMA page_size")?.page_size || 4096, unused = (db.get("PRAGMA freelist_count")?.freelist_count || 0) * page;
  if (!always && unused < Math.max(2 * 1048576, before * 0.04)) { try { db.all("PRAGMA wal_checkpoint(TRUNCATE)"); } catch { /* busy */ } return { saved: Math.max(0, before - size()), done: false }; }
  try { const s = statfsSync(root()); if (s.bavail * s.bsize < before * 1.5) return { saved: 0, done: false, why: "There isn't enough free space on the server to rewrite the database file. Free some space first, then tidy up again." }; } catch { /* the host doesn't say */ }
  try { db.all("PRAGMA wal_checkpoint(TRUNCATE)"); db.exec("VACUUM"); db.all("PRAGMA wal_checkpoint(TRUNCATE)"); }
  catch (e) { return { saved: 0, done: false, why: /locked|busy/i.test(e.message) ? "The database was busy, so its unused space stays for now. Try again at a quieter time." : e.message }; }
  return { saved: Math.max(0, before - size()), done: true };
}

/* ---------- one tidy-up at a time ---------- */
const STEPS = [["leftovers", "Clearing leftovers"], ["texts", "Packing long texts"], ["files", "Storing repeated files once"], ["backups", "Compressing backups"], ["database", "Giving back unused space"]];
const job = { on: false, step: "", count: 0, started: 0, error: "", view: () => ({ on: job.on, step: job.step, count: job.count, steps: STEPS.map(([id, name]) => ({ id, name })), error: job.error }) };
const care = () => ({ auto: true, last: null, history: [], ...getSetting("storageCare", {}) });
const saveCare = (patch) => putSetting("storageCare", { ...care(), ...patch });

export async function tidyUp({ by = "Simrah" } = {}) {
  if (job.on) throw new HttpError(409, "A tidy-up is already running.");
  Object.assign(job, { on: true, step: "leftovers", count: 0, started: Date.now(), error: "" });
  const size = async () => { const seen = new Set(); let n = 0; for (const f of await walk()) { if (f.links > 1) { if (seen.has(f.ino)) continue; seen.add(f.ino); } n += f.size; } return n; };
  try {
    const before = await size(), out = {}, at = (id) => { job.step = id; job.count = 0; }, note = (n) => { job.count = n; };
    out.leftovers = await clearLeftovers(); at("texts"); out.texts = await packTexts({ note }); at("files"); out.files = await keepOnce(note);
    at("backups"); out.backups = await packBackups(); at("database"); await rest(); out.database = shrinkDatabase(out.texts.texts > 0);
    const after = await size(), last = { at: new Date().toISOString(), by, before, after, saved: Math.max(0, before - after), seconds: Math.round((Date.now() - job.started) / 1000), did: out };
    saveCare({ last, history: [...care().history, { at: last.at, before, after, by }].slice(-24) });
    return last;
  } catch (e) { job.error = String(e.message || e).slice(0, 240); throw e; }
  finally { job.on = false; job.step = ""; }
}

/** Once a week between 2 and 4 in the morning in Nigeria, when the switch is on and the app has been up for a day. */
export function startStorageCare() {
  const t = setInterval(() => {
    const c = care(), hour = (new Date().getUTCHours() + 1) % 24;
    if (!c.auto || job.on || hour < 2 || hour > 3 || process.uptime() < 3600) return;
    if (!c.since) return void saveCare({ since: new Date().toISOString() });
    if (Date.now() - Date.parse(c.since) < 86_400_000 / 2 || (c.last && Date.now() - Date.parse(c.last.at) < 6.5 * 86_400_000)) return;
    tidyUp().then((r) => console.log(`[storage] tidied up: ${Math.round(r.saved / 1048576)} MB given back`)).catch((e) => console.warn("[storage]", e.message));
  }, 20 * 60_000); t.unref?.();
}

export function registerStorage(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/storage", (ctx) => { requireAdmin(ctx); return storageReport(); });
  router.get("/api/admin/storage/job", (ctx) => { requireAdmin(ctx); return { job: job.view(), last: care().last }; });
  router.post("/api/admin/storage/tidy", (ctx) => {
    const admin = requireAdmin(ctx); if (job.on) throw new HttpError(409, "A tidy-up is already running.");
    adminLog(admin, "storage-tidy", null, "Tidy up"); tidyUp({ by: admin.name || "Administrator" }).catch((e) => console.warn("[storage]", e.message));
    return { job: job.view() };
  });
  router.put("/api/admin/storage/auto", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); saveCare({ auto: b.auto === true }); adminLog(admin, "storage-auto", null, b.auto === true ? "on" : "off"); return { care: care() }; });
  // For going back to a release before 3.4, which can't open packed texts (an Undo of the update does this by itself).
  router.post("/api/admin/storage/unpack", async (ctx) => { const admin = requireAdmin(ctx); if (job.on) throw new HttpError(409, "A tidy-up is running. Wait for it to finish."); saveCare({ auto: false }); const r = await packTexts({ back: true }); adminLog(admin, "storage-unpack", null, `${r.texts} texts`); return r; });
}
