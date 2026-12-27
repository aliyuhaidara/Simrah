// v0.6: the course catalogue — a finished course is shared once and other learners add a copy without uploading
// or spending AI calls. Covers offering, review, adding, isolation between copies, privacy and limits.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v060-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker, queueUpgrades } = await import("../src/pipeline.js");
const { aiLessonsLeft } = await import("../src/plans.js");

let server, base;
before(async () => {
  openDatabase();
  // These tests are about the features themselves; the pilot's weekly allowance (tested in v090) is lifted out of the way.
  (await import("../src/settings.js")).saveAllowances({ courses: 50, solves: 200, assistantDay: 500 });
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const raw = body instanceof Uint8Array;
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers }, body: body ? (raw ? body : JSON.stringify(body)) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  return { call };
}
const until = async (fn, what = "condition", tries = 300) => {
  for (let i = 0; i < tries; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error("timed out waiting for " + what);
};
const sentence = (n, topic) => Array.from({ length: n }, (_, i) => `${topic} is an important idea number ${i + 1}, because it means that people must understand and apply each rule, for example when planning a real project.`).join(" ");
const course = (name) => `# ${name}: Part One\n\n${sentence(10, name + " basics")}\n\n# ${name}: Part Two\n\n${sentence(10, name + " practice")}`;
const put = (c, path, text) => c.call("PUT", path, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });

async function learner(name = "Simrah A", { admin = false } = {}) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  c.id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", c.id);
  return c;
}
async function build(c, title = "ACC 101 Principles of Accounting", text = course(title)) {
  const { data: { id } } = await c.call("POST", "/api/packs", { title });
  await put(c, `/api/packs/${id}/files?name=module.txt`, text);
  await c.call("POST", `/api/packs/${id}/build`, {});
  return until(async () => { const d = (await c.call("GET", `/api/packs/${id}`)).data; return d.status === "ready" || d.status === "failed" ? d : null; }, "the course to be built");
}
const offer = (c, packId, extra = {}) => c.call("POST", `/api/packs/${packId}/share`, { agree: true, ...extra });
const mode = (m) => db.run("INSERT INTO settings (key, value) VALUES ('catalogueMode', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(m));

test("a learner offers a finished course, the administrator approves it, another learner adds it with no AI calls", async () => {
  mode("review");
  const amina = await learner("Amina Bello");
  const p = await build(amina);
  assert.equal(p.catalogue.on, true);
  assert.equal(p.catalogue.canOffer, true);
  assert.equal(p.catalogue.entry, null);

  // What the share dialog starts from.
  const info = (await amina.call("GET", `/api/packs/${p.id}/share`)).data;
  assert.equal(info.blocker, null);
  assert.equal(info.suggested.category, "accounting");
  assert.match(info.suggested.blurb, /lessons covering/);

  // The learner has to confirm they may share it.
  assert.equal((await amina.call("POST", `/api/packs/${p.id}/share`, {})).status, 400);
  const offered = await offer(amina, p.id, { blurb: "Double entry from the ground up.", institution: "NOUN", level: "100 level", credit: true });
  assert.equal(offered.status, 200, JSON.stringify(offered.data));
  assert.equal(offered.data.status, "pending");
  assert.equal(offered.data.credit, "Amina"); // first name only, and only because she asked for it
  assert.ok(offered.data.lessons >= 2 && offered.data.questions > 0 && offered.data.cards > 0);
  const entryId = offered.data.id;
  assert.ok(existsSync(db.get("SELECT stored_path FROM catalogue WHERE id=?", entryId).stored_path));

  // Nobody else sees it until it is approved.
  const bola = await learner("Bola Ade");
  assert.equal((await bola.call("GET", "/api/catalogue")).data.items.length, 0);
  assert.equal((await bola.call("GET", `/api/catalogue/${entryId}`)).status, 404);
  assert.equal((await bola.call("POST", `/api/catalogue/${entryId}/add`, {})).status, 404);
  // The owner sees where it stands.
  assert.equal((await amina.call("GET", "/api/catalogue")).data.mine[0].status, "pending");

  // Only an administrator can review.
  assert.equal((await bola.call("POST", `/api/admin/catalogue/${entryId}/review`, { action: "approve" })).status, 403);
  const admin = await learner("Haidar", { admin: true });
  const queue = (await admin.call("GET", "/api/admin/catalogue")).data;
  assert.equal(queue.pending.length, 1);
  assert.equal(queue.pending[0].owner.name, "Amina Bello");
  const ok = await admin.call("POST", `/api/admin/catalogue/${entryId}/review`, { action: "approve" });
  assert.equal(ok.data.status, "listed");

  // Now it can be found, previewed and added.
  const list = (await bola.call("GET", "/api/catalogue?q=accounting+noun")).data;
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].added, null);
  assert.equal((await bola.call("GET", "/api/catalogue?q=chemistry")).data.items.length, 0);
  assert.equal((await bola.call("GET", "/api/catalogue?category=law")).data.items.length, 0);
  const detail = (await bola.call("GET", `/api/catalogue/${entryId}`)).data;
  assert.equal(detail.outline.length, offered.data.lessons);
  assert.ok(detail.sample.title && detail.sample.summary);
  assert.equal(JSON.stringify(detail).includes("stored_path"), false);

  const aiCalls = mock.calls.length;
  const added = await bola.call("POST", `/api/catalogue/${entryId}/add`, {});
  assert.equal(added.status, 200, JSON.stringify(added.data));
  assert.equal(added.data.already, false);
  assert.equal(mock.calls.length, aiCalls, "adding from the catalogue makes no AI calls");
  const copy = (await bola.call("GET", `/api/packs/${added.data.packId}`)).data;
  assert.equal(copy.status, "ready");
  assert.equal(copy.topics.length, p.topics.length);
  assert.ok(copy.topics.every((t) => t.engine === "ai" && t.mastery.level === "new"));
  assert.deepEqual(copy.questions, p.questions);
  assert.equal(copy.catalogue.from, entryId);
  assert.equal(copy.catalogue.canOffer, false);
  assert.deepEqual(copy.ai, { enabled: true, waiting: 0, upgrading: false, shared: false });

  // Adding again gives back the same course rather than a second copy.
  const again = await bola.call("POST", `/api/catalogue/${entryId}/add`, {});
  assert.equal(again.data.packId, added.data.packId);
  assert.equal(again.data.already, true);
  assert.equal((await bola.call("GET", "/api/packs")).data.length, 1);
  assert.equal((await bola.call("GET", "/api/catalogue")).data.items[0].added, added.data.packId);
  assert.equal(db.get("SELECT adds FROM catalogue WHERE id=?", entryId).adds, 1);

  // The copy is a full course: lesson steps point at its own questions, cards are Bola's, quizzes and marking work.
  const lesson = (await bola.call("GET", `/api/topics/${copy.topics[0].id}`)).data;
  const checks = lesson.bites.filter((b) => b.type === "check");
  assert.ok(checks.length > 0);
  for (const b of checks) assert.equal(db.get("SELECT pack_id FROM questions WHERE id=?", b.question.id).pack_id, copy.id);
  assert.ok(db.get("SELECT COUNT(*) AS n FROM cards WHERE pack_id=? AND user_id=?", copy.id, bola.id).n > 0);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM cards WHERE pack_id=? AND user_id<>?", copy.id, bola.id).n, 0);
  const quiz = (await bola.call("POST", "/api/quiz", { packId: copy.id, count: 5 })).data;
  assert.equal(quiz.questions.length, 5);
  const q = db.get("SELECT * FROM questions WHERE pack_id=? AND type='mcq' LIMIT 1", copy.id);
  const marked = (await bola.call("POST", "/api/check", { questionId: q.id, answer: q.answer })).data;
  assert.equal(marked.correct, true);
  assert.ok((await bola.call("GET", `/api/packs/${copy.id}/offline`)).data.questions.length > 0);

  // Bola's work stays Bola's: Amina's course and the catalogue are untouched, and Amina cannot open Bola's copy.
  assert.equal(db.get("SELECT COUNT(*) AS n FROM attempts WHERE pack_id=?", p.id).n, 0);
  assert.equal((await amina.call("GET", `/api/packs/${copy.id}`)).status, 404);
  assert.equal((await amina.call("GET", `/api/topics/${copy.topics[0].id}`)).status, 404);

  // A copy does not count against the learner's AI lessons, and is never queued for an AI rewrite.
  assert.equal(aiLessonsLeft({ id: bola.id }), 2000, "catalogue copies use none of the AI-lesson allowance");
  queueUpgrades();
  assert.equal(db.get("SELECT COUNT(*) AS n FROM jobs WHERE pack_id=? AND kind='upgrade'", copy.id).n, 0);

  // The listing survives the owner deleting her own course; the copy survives the listing being removed.
  assert.equal((await amina.call("DELETE", `/api/packs/${p.id}`)).status, 200);
  const carol = await learner("Carol Obi");
  assert.equal((await carol.call("POST", `/api/catalogue/${entryId}/add`, {})).status, 200);
  assert.equal((await bola.call("DELETE", `/api/catalogue/${entryId}`)).status, 403);
  assert.equal((await amina.call("DELETE", `/api/catalogue/${entryId}`)).status, 200); // the owner can always withdraw
  assert.equal((await bola.call("GET", "/api/catalogue")).data.items.length, 0);
  assert.equal((await bola.call("GET", `/api/packs/${copy.id}`)).data.topics.length, p.topics.length);
});

test("past questions travel with the course", async () => {
  mode("open");
  const a = await learner("Dayo");
  const p = await build(a, "BUS 205 Business Environment");
  const up = await put(a, `/api/packs/${p.id}/past/file?name=BUS205-2023.txt`, "BUS 205 — MAY 2023\n\nSECTION A\n1. Which of the following is a current asset? A. Bank loan B. Inventory C. Share capital D. Retained earnings\n\nSECTION B\n2. State the accounting equation and explain each term. (4 marks)");
  assert.equal(up.status, 200, JSON.stringify(up.data));
  await until(async () => (await a.call("GET", `/api/packs/${p.id}/past`)).data.sets.every((s) => s.status === "ready"), "the past paper to be read");
  const had = (await a.call("GET", `/api/packs/${p.id}/past`)).data;
  assert.ok(had.total > 0);

  // "open": a learner's offer is listed straight away.
  const e = (await offer(a, p.id)).data;
  assert.equal(e.status, "listed");
  assert.equal(e.past, had.total);
  assert.equal(e.credit, null);

  const b = await learner("Efe");
  const { packId } = (await b.call("POST", `/api/catalogue/${e.id}/add`, {})).data;
  const got = (await b.call("GET", `/api/packs/${packId}/past`)).data;
  assert.equal(got.total, had.total);
  assert.equal(got.sets.length, 1);
  assert.notEqual(got.sets[0].id, had.sets[0].id);
  const quiz = (await b.call("POST", "/api/quiz", { packId, origin: "past", setId: got.sets[0].id, count: 5 })).data;
  assert.ok(quiz.questions.length > 0 && quiz.questions.every((q) => q.origin === "past"));
});

test("only complete courses can be shared, copies cannot be re-shared, private courses stay private", async () => {
  mode("review");
  const a = await learner("Femi");
  const admin = await learner("Admin Two", { admin: true });
  const p = await build(a, "LAW 101 Contract Law");

  // A lesson the AI has not written yet blocks sharing.
  const t = db.get("SELECT id FROM topics WHERE pack_id=? LIMIT 1", p.id);
  db.run("UPDATE topics SET engine='builtin' WHERE id=?", t.id);
  const blocked = await offer(a, p.id);
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.error, /still waiting to be written by the AI/);
  db.run("UPDATE topics SET engine='ai', ai_pending=0 WHERE id=?", t.id);

  // Marked private: the administrator cannot add it and it is not offered to them.
  assert.equal((await a.call("PATCH", `/api/packs/${p.id}`, { private: true })).status, 200);
  assert.equal((await admin.call("GET", "/api/admin/catalogue")).data.eligible.some((x) => x.packId === p.id), false);
  assert.equal((await admin.call("POST", "/api/admin/catalogue", { packId: p.id })).status, 403);
  assert.equal((await a.call("PATCH", `/api/packs/${p.id}`, { private: false })).status, 200);

  // The administrator can add any finished, non-private course directly; it is listed at once, with no name on it.
  const elig = (await admin.call("GET", "/api/admin/catalogue")).data.eligible.find((x) => x.packId === p.id);
  assert.ok(elig);
  assert.equal(elig.suggested.category, "law");
  const listed = await admin.call("POST", "/api/admin/catalogue", { packId: p.id, title: "Contract Law (LAW 101)", category: "law" });
  assert.equal(listed.status, 200, JSON.stringify(listed.data));
  assert.equal(listed.data.status, "listed");
  assert.equal(listed.data.credit, null);
  assert.equal(listed.data.addedByAdmin, true);
  // The owner is told, and can withdraw or (once withdrawn) make it private.
  const mine = (await a.call("GET", `/api/packs/${p.id}`)).data.catalogue;
  assert.equal(mine.entry.status, "listed");
  assert.equal((await a.call("PATCH", `/api/packs/${p.id}`, { private: true })).status, 409);

  // Someone who added it cannot offer their copy back.
  const b = await learner("Gbenga");
  const { packId } = (await b.call("POST", `/api/catalogue/${listed.data.id}/add`, {})).data;
  const re = await offer(b, packId);
  assert.equal(re.status, 409);
  assert.match(re.data.error, /came from the Library/);

  // Editing, hiding, featuring and declining.
  const edited = await admin.call("PATCH", `/api/admin/catalogue/${listed.data.id}`, { title: "Contract Law", blurb: "Offer, acceptance, consideration.", category: "law", audience: "student" });
  assert.equal(edited.data.title, "Contract Law");
  assert.equal((await admin.call("POST", `/api/admin/catalogue/${listed.data.id}/review`, { action: "feature" })).data.featured, true);
  assert.equal((await admin.call("POST", `/api/admin/catalogue/${listed.data.id}/review`, { action: "hide" })).data.status, "hidden");
  assert.equal((await b.call("GET", "/api/catalogue")).data.items.some((x) => x.id === listed.data.id), false);
  assert.equal((await admin.call("POST", `/api/admin/catalogue/${listed.data.id}/review`, { action: "show" })).data.status, "listed");
  assert.equal((await admin.call("POST", `/api/admin/catalogue/${listed.data.id}/refresh`, {})).status, 200);

  const c = await learner("Hauwa");
  const p2 = await build(c, "LAW 101 Contract Law", course("LAW 101 Contract Law"));
  const pend = (await offer(c, p2.id)).data;
  assert.equal(pend.status, "pending");
  // The same file as a course already listed is pointed out to the reviewer...
  const q = (await admin.call("GET", "/api/admin/catalogue")).data.pending.find((x) => x.id === pend.id);
  assert.equal(q.similar[0].id, listed.data.id);
  const declined = await admin.call("POST", `/api/admin/catalogue/${pend.id}/review`, { action: "decline", note: "Already in the catalogue." });
  assert.equal(declined.data.status, "declined");
  assert.equal((await c.call("GET", "/api/catalogue")).data.mine[0].note, "Already in the catalogue.");

  // ...and to a learner who uploads that very file: they can just add the finished course.
  const d = await learner("Ife");
  const { data: { id } } = await d.call("POST", "/api/packs", { title: "Contract" });
  const up = await put(d, `/api/packs/${id}/files?name=notes.txt`, course("LAW 101 Contract Law"));
  assert.equal(up.data.catalogue.id, listed.data.id);
  const other = await put(d, `/api/packs/${id}/files?name=other.txt`, course("Something else entirely"));
  assert.equal(other.data.catalogue, null);
});

test("catalogue modes: administrators only, and off", async () => {
  const a = await learner("Jide");
  const admin = await learner("Admin Three", { admin: true });
  const p = await build(a, "ECO 101 Economics");
  assert.equal((await a.call("PUT", "/api/admin/catalogue/mode", { mode: "off" })).status, 403);
  assert.equal((await admin.call("PUT", "/api/admin/catalogue/mode", { mode: "sometimes" })).status, 400);

  assert.equal((await admin.call("PUT", "/api/admin/catalogue/mode", { mode: "admin" })).data.mode, "admin");
  assert.equal((await a.call("GET", `/api/packs/${p.id}`)).data.catalogue.canOffer, false);
  assert.equal((await offer(a, p.id)).status, 403);
  const e = (await admin.call("POST", "/api/admin/catalogue", { packId: p.id })).data;
  assert.equal(e.status, "listed");
  assert.equal((await a.call("GET", "/api/config")).data.catalogue.on, true);

  assert.equal((await admin.call("PUT", "/api/admin/catalogue/mode", { mode: "off" })).data.mode, "off");
  const b = await learner("Kemi");
  assert.equal((await b.call("GET", "/api/config")).data.catalogue.on, false);
  const closed = (await b.call("GET", "/api/catalogue")).data;
  assert.equal(closed.on, false);
  assert.equal(closed.items.length, 0);
  assert.equal((await b.call("POST", `/api/catalogue/${e.id}/add`, {})).status, 404);
  mode("review");
});

test("an owner who withdraws a course the administrator added keeps it private from then on", async () => {
  mode("review");
  const a = await learner("Lami");
  const admin = await learner("Admin Four", { admin: true });
  const p = await build(a, "MTH 101 Algebra");
  const e = (await admin.call("POST", "/api/admin/catalogue", { packId: p.id })).data;
  assert.equal(e.status, "listed");
  const out = await a.call("DELETE", `/api/catalogue/${e.id}`);
  assert.equal(out.data.madePrivate, true);
  assert.equal((await a.call("GET", `/api/packs/${p.id}`)).data.catalogue.private, true);
  assert.equal((await admin.call("GET", "/api/admin/catalogue")).data.eligible.some((x) => x.packId === p.id), false);
  // Her own offer, withdrawn, does not lock the course.
  assert.equal((await a.call("PATCH", `/api/packs/${p.id}`, { private: false })).status, 200);
  const mine = (await offer(a, p.id)).data;
  assert.equal((await a.call("DELETE", `/api/catalogue/${mine.id}`)).data.madePrivate, false);
  assert.equal((await a.call("GET", `/api/packs/${p.id}`)).data.catalogue.private, false);
});

// v0.6.1: the link-preview card (WhatsApp and others) comes in two shapes, each with its own test address.
test("share card: wide by default, a test address per shape, and the administrator can switch", async () => {
  const { readFileSync } = await import("node:fs");
  const tags = async (path) => {
    const html = await (await fetch(base + path)).text();
    const get = (p) => new RegExp(`property="${p}" content="([^"]*)"`).exec(html)?.[1];
    return { image: get("og:image"), w: get("og:image:width"), h: get("og:image:height"), url: get("og:url"), title: get("og:title"), desc: get("og:description"), html };
  };
  const jpegSize = (buf) => { // reads the size from the JPEG's frame header
    for (let i = 2; i < buf.length;) { const m = buf[i + 1]; const len = buf.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; }
  };
  // Both files really are the size the tags claim, are JPEGs, and are far below WhatsApp's 600 KB limit.
  for (const [file, w, h] of [["og-card-1200x630.jpg", 1200, 630], ["og-card-1200x1200.jpg", 1200, 1200], ["og-simrah-chat-1200x630.jpg", 1200, 630], ["og-simrah-chat-1200x1200.jpg", 1200, 1200]]) {
    const res = await fetch(`${base}/brand/${file}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/jpeg");
    const buf = Buffer.from(await res.arrayBuffer());
    assert.deepEqual(jpegSize(buf), [w, h]);
    assert.ok(buf.length < 300 * 1024, `${file} is ${buf.length} bytes`);
    assert.equal(buf.length, readFileSync(new URL(`../public/brand/${file}`, import.meta.url)).length);
  }
  const d = await tags("/");
  assert.match(d.image, /\/brand\/og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);
  assert.deepEqual([d.w, d.h], ["1200", "630"]);
  assert.ok(d.title && d.desc && d.url.endsWith("/"));
  assert.ok(d.html.indexOf("og:image") < 3000, "the tags sit at the very top of the page");
  // Every other page of the app carries the same card.
  assert.match((await tags("/join")).image, /og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);

  const sq = await tags("/?card=square");
  assert.match(sq.image, /\/brand\/og-(card|simrah|simrah-chat)-1200x1200(-v\d+)?\.jpg(\?v=\d+)?$/);
  assert.deepEqual([sq.w, sq.h], ["1200", "1200"]);
  assert.ok(sq.url.endsWith("/?card=square"));
  assert.match((await tags("/?card=wide")).image, /og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);
  assert.match((await tags("/?card=nonsense")).image, /og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);

  const a = await learner("Musa");
  assert.equal((await a.call("PUT", "/api/admin/settings", { shareCard: "square" })).status, 403);
  const admin = await learner("Admin Five", { admin: true });
  assert.equal((await admin.call("PUT", "/api/admin/settings", { shareCard: "tall" })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/settings", { shareCard: "square" })).data.shareCard, "square");
  assert.match((await tags("/")).image, /og-(card|simrah|simrah-chat)-1200x1200(-v\d+)?\.jpg(\?v=\d+)?$/);
  assert.match((await tags("/?card=wide")).image, /og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);
  assert.equal((await admin.call("GET", "/api/admin/settings")).data.shareCard, "square");
  await admin.call("PUT", "/api/admin/settings", { shareCard: "wide" });
  assert.match((await tags("/")).image, /og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg(\?v=\d+)?$/);
});
