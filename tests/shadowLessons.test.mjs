import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "shadow-"));
const { openDatabase, db } = await import("../src/db.js");
openDatabase?.();
const { shadowPacks, syncShadows, queueUpgrades } = await import("../src/pipeline.js");
const at = new Date().toISOString();
const pack = (id, track, cls) => db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?, 'system', ?, 'ready', 0, ?, ?, ?)", id, id, JSON.stringify({ subject: "biology", track, cls }), at, at);
const topic = (id, pk, title, engine, pending = 0) => db.run("INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, summary, engine, ai_pending, created_at) VALUES (?,?,0,?,?,?,?,?,?,?)", id, pk, title, "src", 500, engine === "ai" ? "A good summary" : "stub", engine, pending, at);

test("SS classes and NECO repeat WAEC, and the repeats are never rewritten, only copied", () => {
  pack("waec", "waec", null); pack("ss2", "class", "SS 2"); pack("neco", "neco", null); pack("ijmb", "ijmb", null);
  topic("w1", "waec", "The Cell", "ai"); topic("s1", "ss2", "The cell!", "builtin", 1); topic("n1", "neco", "The Cell", "builtin", 1); topic("i1", "ijmb", "The Cell", "builtin", 1);
  assert.deepEqual(shadowPacks().map((x) => x.id).sort(), ["neco", "ss2"]);
  db.run("INSERT INTO jobs (id, kind, pack_id, user_id, status, progress, message, created_at, updated_at) VALUES ('j1','upgrade','ss2','system','paused',0,'x',?,?)", at, at);
  assert.equal(syncShadows(), 2);
  assert.equal(db.get("SELECT summary, engine, ai_pending FROM topics WHERE id='s1'").summary, "A good summary");
  assert.equal(db.get("SELECT engine FROM topics WHERE id='n1'").engine, "ai");
  assert.equal(db.get("SELECT engine FROM topics WHERE id='i1'").engine, "builtin", "IJMB stands apart");
  queueUpgrades();
  assert.equal(db.get("SELECT status FROM jobs WHERE id='j1'").status, "cancelled");
});
