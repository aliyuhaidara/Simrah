// v3.4 Storage: texts packed in the database, backups compressed, repeated files stored once, and everything still opens.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { gunzipSync, inflateSync } from "node:zlib";
const dir = mkdtempSync(join(tmpdir(), "simrah-storage-")); process.env.DATA_DIR = dir; process.env.NODE_ENV = "test";
const { closeDatabase, db, now, openDatabase } = await import("../src/db.js"); openDatabase();
const { pack, unpack, plainLength } = await import("../src/packing.js"); const S = await import("../src/storage.js");
after(() => { closeDatabase(); rmSync(dir, { recursive: true, force: true }); });
const long = (k) => `Lesson ${k}. ` + Array.from({ length: 400 }, (_, i) => `The kidney filters blood, sentence ${i} of lesson ${k}, ₦${i}.`).join(" ");
const lesson = (k, text) => db.run("INSERT INTO syllabus_lessons (key, subject, cls, title, lesson, created_at) VALUES (?,?,?,?,?,?)", k, "biology", "ss1", `Title ${k}`, text, now());

test("a packed text opens as it was, and a short or random one is left alone", () => {
  const t = long("a"), b = pack(t); assert.ok(b.length < Buffer.byteLength(t) / 4); assert.equal(unpack(b), t); assert.equal(plainLength(b), t.length);
  assert.equal(inflateSync(b.subarray(8)).toString(), t, "PHP's gzuncompress reads the same bytes");
  assert.equal(pack(Buffer.from(Array.from({ length: 900 }, () => Math.floor(Math.random() * 256))).toString("base64")), null); assert.equal(unpack("plain"), "plain"); assert.equal(unpack(null), null);
});
test("packing the database is invisible to the app, survives a rewrite, and can be undone", async () => {
  for (let i = 0; i < 150; i++) lesson(`k${i}`, long(i)); lesson("short", "A short lesson.");
  const r = await S.packTexts(); assert.equal(r.texts, 150); assert.ok(r.saved > 1_000_000);
  assert.ok(db.raw("SELECT lesson FROM syllabus_lessons WHERE key='k7'")[0].lesson instanceof Uint8Array);
  assert.equal(db.get("SELECT lesson FROM syllabus_lessons WHERE key='k7'").lesson, long(7)); assert.equal(db.all("SELECT key, lesson FROM syllabus_lessons").filter((x) => typeof x.lesson !== "string").length, 0);
  assert.equal(db.get("SELECT plain_len(lesson) AS n FROM syllabus_lessons WHERE key='k7'").n, long(7).length); assert.equal(db.get("SELECT plain_len(lesson) AS n FROM syllabus_lessons WHERE key='short'").n, 15);
  db.run("UPDATE syllabus_lessons SET lesson=? WHERE key='k7'", long("new")); assert.equal(db.get("SELECT lesson FROM syllabus_lessons WHERE key='k7'").lesson, long("new"));
  assert.equal((await S.packTexts()).texts, 1); const back = await S.packTexts({ back: true }); assert.equal(back.texts, 150);
  assert.equal(db.raw("SELECT COUNT(*) AS n FROM syllabus_lessons WHERE typeof(lesson)='blob'")[0].n, 0); assert.equal(db.get("SELECT lesson FROM syllabus_lessons WHERE key='k9'").lesson, long(9));
});
test("tidy up: backups compressed with their date, repeated files stored once, leftovers cleared, the file smaller", async () => {
  const old = new Date(Date.now() - 5 * 86_400_000), put = (p, data, at) => { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), data); if (at) utimesSync(join(dir, p), at, at); };
  put("backups/before-sql-1.sqlite", long("db").repeat(6), old); put("backups/download-1.sqlite", "x".repeat(5000), old); put("tmp/a.bin", "y".repeat(4000), old); put("tmp/new.bin", "in use");
  const book = Buffer.from(long("book").repeat(3)); put("uploads/one", book); put("uploads/two", book); put("uploads/other", Buffer.from(long("diff").repeat(3))); put("uploads/mine.pdf", "small", old);
  const r = await S.tidyUp({ by: "Test" }); assert.ok(r.after < r.before, `${r.before} → ${r.after}`); assert.equal(r.did.texts.texts, 150); assert.equal(r.did.database.done, true);
  assert.deepEqual(readdirSync(join(dir, "backups")), ["before-sql-1.sqlite.gz"]); assert.equal(gunzipSync(readFileSync(join(dir, "backups/before-sql-1.sqlite.gz"))).toString(), long("db").repeat(6)); assert.equal(Math.round(statSync(join(dir, "backups/before-sql-1.sqlite.gz")).mtimeMs / 1000), Math.round(old / 1000));
  assert.equal(statSync(join(dir, "uploads/one")).ino, statSync(join(dir, "uploads/two")).ino); assert.ok(readFileSync(join(dir, "uploads/two")).equals(book)); assert.notEqual(statSync(join(dir, "uploads/one")).ino, statSync(join(dir, "uploads/other")).ino);
  rmSync(join(dir, "uploads/one")); assert.ok(readFileSync(join(dir, "uploads/two")).equals(book), "deleting one leaves the other");
  assert.ok(!existsSync(join(dir, "tmp/a.bin")) && existsSync(join(dir, "tmp/new.bin")) && existsSync(join(dir, "uploads/mine.pdf")));
  const rep = await S.storageReport(); assert.ok(rep.total > 0 && rep.areas[0].bytes >= rep.areas.at(-1).bytes && rep.care.last.by === "Test"); assert.equal(rep.job.on, false);
  assert.equal(db.get("SELECT lesson FROM syllabus_lessons WHERE key='k3'").lesson, long(3));
});
test("every column that may be packed exists, and no query measures or searches it inside SQL", () => {
  const src = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(join(d, e.name)) : /\.m?js$/.test(e.name) && src.push([e.name, readFileSync(join(d, e.name), "utf8")]); }; walk(new URL("../src", import.meta.url).pathname);
  const bad = [];
  for (const [table, cols] of Object.entries(S.PACKED)) {
    const has = new Set(db.raw(`PRAGMA table_info("${table}")`).map((c) => c.name)); if (has.size) for (const c of cols) assert.ok(has.has(c), `${table}.${c}`); // the course tables are made when src/pro starts
    for (const [name, s] of src) for (const m of s.matchAll(/["`](?:SELECT|UPDATE|DELETE)[^"`]*["`]/g)) if (new RegExp(`\\b(?:FROM|UPDATE|JOIN)\\s+${table}\\b`).test(m[0])) for (const c of cols) if (new RegExp(`\\b(?:json_\\w+|length|substr|instr|lower|upper|trim|replace)\\s*\\(\\s*(?:\\w+\\.)?${c}\\b|\\b${c}\\s+(?:LIKE|MATCH|GLOB)\\b`, "i").test(m[0]) && name !== "aiCache.js" && name !== "storage.js") bad.push(`${name}: ${m[0].slice(0, 120)}`);
  }
  assert.deepEqual(bad, []);
});
