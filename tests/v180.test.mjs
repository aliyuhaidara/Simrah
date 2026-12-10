// v1.8: Islamic books (administrators only, straight into the catalogue), book exams, and digital certificates
// (books, and school subjects: the whole curriculum plus the mock WAEC, NECO and JAMB exams).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v180-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { downloadBook } = await import("../src/books.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  return { call: async (method, path, body, raw) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !raw ? { "content-type": "application/json" } : {}), ...(raw ? { "content-type": "application/octet-stream" } : {}) }, body: raw ? body : body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(admin = false, name = "Aisha Bello") {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  c.email = email;
  c.id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return c;
}
const at = () => new Date().toISOString();
/** Tops a course up to `n` tap questions (the mock AI writes only a few per lesson). */
function addQuestions(packId, n) {
  const topics = db.all("SELECT id FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", packId);
  const have = db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND type IN ('mcq','tf')", packId).n;
  for (let i = have; i < n; i++)
    db.run("INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, difficulty, engine, origin, created_at) VALUES (?,?,?,'mcq',?,?,'1','Because.',1,'ai','lesson',?)",
      `q_${packId}_${i}`, topics[i % topics.length].id, packId, `Extra question ${i}?`, JSON.stringify(["No", "Yes", "Maybe"]), at());
}
const BOOK = Buffer.from(`# The Pillars of Islam\n\n${"Islam is built upon five pillars: the testimony of faith, prayer, zakah, fasting in Ramadan and Hajj for whoever is able. ".repeat(30)}\n\n# Prayer\n\n${"Prayer is the second pillar. The Muslim prays five times each day, facing the Qiblah, after making wudu. ".repeat(30)}\n`);

let bookEntry = null;

test("only administrators add Islamic books; a built book goes straight into the catalogue's Islamic books", async () => {
  const learner = await user();
  assert.equal((await learner.call("POST", "/api/admin/books", { title: "X", topic: "Fiqh" })).status, 403);

  const admin = await user(true);
  const r = await admin.call("POST", "/api/admin/books", { title: "The Pillars Explained", author: "A. Scholar", topic: "Islam basics", licence: "Free distribution" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = r.data.id;
  const pack = db.get("SELECT * FROM packs WHERE id=?", id);
  assert.equal(pack.user_id, "system");
  assert.equal(pack.kind, "islamic");
  // It is not in the administrator's own library, and a learner can't add files to it or build it.
  assert.ok(!(await admin.call("GET", "/api/packs")).data.some((p) => p.id === id));
  assert.equal((await learner.call("PUT", `/api/packs/${id}/files?name=book.txt`, BOOK, true)).status, 404);
  assert.equal((await learner.call("POST", `/api/packs/${id}/build`, {})).status, 404);

  const up = await admin.call("PUT", `/api/packs/${id}/files?name=pillars.txt`, BOOK, true);
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.equal((await admin.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  let b;
  for (let i = 0; i < 300; i++) {
    b = (await admin.call("GET", "/api/admin/books")).data.books.find((x) => x.id === id);
    if (b.entry) break;
    await new Promise((res) => setTimeout(res, 50));
  }
  assert.ok(b.entry, `the book should be listed: ${JSON.stringify(b)}`);
  assert.equal(b.entry.status, "listed");
  // The lessons were written in book mode: faithful, no extras beyond the book.
  assert.ok(mock.calls.some((c) => { const s = JSON.stringify(c.body); return /Book: The Pillars Explained/.test(s) && /faithfully and respectfully/.test(s); }));
  assert.ok(!db.get("SELECT 1 FROM topics WHERE pack_id=? AND deep LIKE '%beyond%' AND deep NOT LIKE '%\"beyond\":null%'", id));

  const cat = (await learner.call("GET", "/api/catalogue?section=islamic")).data;
  const e = cat.items.find((x) => x.title === "The Pillars Explained");
  assert.ok(e, "learners see the book in the Islamic books section");
  assert.equal(e.section, "islamic");
  assert.equal(e.kind, "islamic");
  assert.equal(e.level, "Islam basics");
  assert.equal(e.institution, "A. Scholar");
  assert.ok(cat.sections.find((s) => s.id === "islamic").count >= 1);
  bookEntry = e;

  // Switched off: learners no longer see the section.
  db.run("INSERT INTO settings (key, value) VALUES ('features', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify({ islamicBooks: false }));
  const off = (await learner.call("GET", "/api/catalogue?section=islamic")).data;
  assert.ok(!off.items.some((x) => x.kind === "islamic"));
  assert.ok(!off.sections.some((s) => s.id === "islamic"));
  db.run("DELETE FROM settings WHERE key='features'");
});

test("a learner reads every chapter, passes the book exam and gets a certificate anyone can check", async () => {
  assert.ok(bookEntry, "needs the book from the previous test");
  const a = await user(false, "Zainab Musa");
  const add = await a.call("POST", `/api/catalogue/${bookEntry.id}/add`, {});
  assert.equal(add.status, 200);
  const pid = add.data.packId;
  const p = (await a.call("GET", `/api/packs/${pid}`)).data;
  assert.equal(p.kind, "islamic");
  const t = (await a.call("GET", `/api/topics/${p.topics[0].id}`)).data;
  assert.equal(t.book, true);
  assert.equal(t.index, 0);
  assert.equal(t.count, p.topics.length);

  addQuestions(pid, 24);
  let st = (await a.call("GET", `/api/packs/${pid}/certificate`)).data;
  assert.equal(st.kind, "book");
  assert.equal(st.passMark, 70);
  assert.equal(st.canStart, false);
  assert.match(st.blocker, /Read every chapter/);
  assert.equal((await a.call("POST", `/api/packs/${pid}/certificate/start`, {})).status, 409);

  for (const x of p.topics) assert.equal((await a.call("POST", `/api/topics/${x.id}/read`, {})).status, 200);
  st = (await a.call("GET", `/api/packs/${pid}/certificate`)).data;
  assert.equal(st.chapters.done, st.chapters.total);
  assert.equal(st.canStart, true);
  assert.equal(st.questions, 24);

  // A failed try: the answers are never sent with the paper.
  const paper = (await a.call("POST", `/api/packs/${pid}/certificate/start`, {})).data;
  assert.equal(paper.questions.length, 24);
  assert.ok(paper.questions.every((q) => !("answer" in q)));
  const answer = (q) => Number(db.get("SELECT answer FROM questions WHERE id=?", q.id).answer);
  const fail = (await a.call("POST", `/api/packs/${pid}/certificate/submit`, { attemptId: paper.attemptId, answers: Object.fromEntries(paper.questions.slice(0, 10).map((q) => [q.id, answer(q)])) })).data;
  assert.equal(fail.passed, false);
  assert.equal(fail.certificate, null);
  assert.ok(fail.revise.length >= 1);
  assert.equal((await a.call("POST", `/api/packs/${pid}/certificate/submit`, { attemptId: paper.attemptId, answers: {} })).status, 409, "handed in once only");

  const paper2 = (await a.call("POST", `/api/packs/${pid}/certificate/start`, {})).data;
  const pass = (await a.call("POST", `/api/packs/${pid}/certificate/submit`, { attemptId: paper2.attemptId, answers: Object.fromEntries(paper2.questions.map((q) => [q.id, answer(q)])) })).data;
  assert.equal(pass.passed, true);
  assert.equal(pass.percent, 100);
  assert.ok(pass.certificate?.id);
  assert.equal(pass.certificate.fresh, true);

  // Anyone with the link can check it, without signing in.
  const pub = await client().call("GET", `/api/cert/${pass.certificate.id}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.name, "Zainab Musa");
  assert.equal(pub.data.title, "The Pillars Explained");
  assert.equal(pub.data.author, "A. Scholar");
  assert.equal(pub.data.mine, false);
  const page = await client().call("GET", `/cert/${pass.certificate.id}`);
  assert.match(page.data, /Zainab Musa: certificate for The Pillars Explained/);
  assert.equal((await client().call("GET", "/api/cert/NOSUCHCODE1")).status, 404);

  const mine = (await a.call("GET", "/api/certificates")).data;
  assert.equal(mine.certificates.length, 1);
  assert.equal(mine.certificates[0].kind, "book");

  // A third try is allowed today; a fourth is not.
  const paper3 = (await a.call("POST", `/api/packs/${pid}/certificate/start`, {})).data;
  await a.call("POST", `/api/packs/${pid}/certificate/submit`, { attemptId: paper3.attemptId, answers: {} });
  const st4 = (await a.call("GET", `/api/packs/${pid}/certificate`)).data;
  assert.equal(st4.canStart, false);
  assert.match(st4.blocker, /tries today/);
  assert.equal((await a.call("GET", `/api/packs/${pid}/certificate`)).data.certificate.id, pass.certificate.id, "the certificate stays");

  // An administrator can withdraw it; the page then says so.
  const admin = await user(true);
  assert.equal((await admin.call("POST", `/api/admin/certificates/${pass.certificate.id}/revoke`, {})).status, 200);
  assert.equal((await client().call("GET", `/api/cert/${pass.certificate.id}`)).data.revoked, true);
});

test("school learners earn a subject certificate: the whole curriculum, plus the mock WAEC, NECO and JAMB exams", async () => {
  const a = await user(false, "Chidi Okeke");
  const packs = {};
  for (const track of ["waec", "neco", "jamb"]) {
    const pid = `p_${track}_${Math.random().toString(16).slice(2, 8)}`;
    db.run("INSERT INTO packs (id, user_id, title, status, engine, syllabus, created_at, updated_at) VALUES (?,?,?,'ready','ai',?,?,?)", pid, a.id, `Mathematics · ${track}`, JSON.stringify({ subject: "mathematics", track, cls: null, count: 3 }), at(), at());
    for (let i = 0; i < 3; i++)
      db.run("INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, explanation, key_points, terms, bites, engine, skipped, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'ai',0,?)", `t_${pid}_${i}`, pid, i, `Topic ${i}`, "x", 300, "Explained.", "[]", "[]", "[]", at());
    addQuestions(pid, 30);
    packs[track] = pid;
  }
  let st = (await a.call("GET", `/api/packs/${packs.waec}/certificate`)).data;
  assert.equal(st.kind, "school");
  assert.equal(st.passMark, 50);
  assert.equal(st.canStart, true, "the mock exam does not wait for the lessons");
  assert.equal(st.school.complete, false);
  assert.equal(st.school.exams.length, 3);

  const answer = (q) => Number(db.get("SELECT answer FROM questions WHERE id=?", q.id).answer);
  const sit = async (track) => {
    const paper = (await a.call("POST", `/api/packs/${packs[track]}/certificate/start`, {})).data;
    return (await a.call("POST", `/api/packs/${packs[track]}/certificate/submit`, { attemptId: paper.attemptId, answers: Object.fromEntries(paper.questions.map((q) => [q.id, answer(q)])) })).data;
  };
  for (const track of ["waec", "neco", "jamb"]) {
    const r = await sit(track);
    assert.equal(r.passed, true);
    assert.equal(r.certificate, null, "no certificate while the curriculum isn't finished");
  }
  st = (await a.call("GET", "/api/school/certificate/mathematics")).data;
  assert.ok(st.exams.every((e) => e.passed));
  assert.equal(st.curriculum.complete, false);

  // Finish every SS 1 to 3 lesson (the WAEC course); the next pass issues the certificate.
  for (let i = 0; i < 3; i++) db.run("INSERT INTO topic_progress (user_id, topic_id, pack_id, learned_at, last_seen_at) VALUES (?,?,?,?,?)", a.id, `t_${packs.waec}_${i}`, packs.waec, at(), at());
  const r = await sit("jamb");
  assert.ok(r.certificate?.id);
  const c = (await client().call("GET", `/api/cert/${r.certificate.id}`)).data;
  assert.equal(c.kind, "school");
  assert.equal(c.subject, "Mathematics");
  assert.deepEqual(Object.keys(c.marks).sort(), ["jamb", "neco", "waec"]);
  const mine = (await a.call("GET", "/api/certificates")).data;
  assert.equal(mine.school[0].complete, true);
  assert.equal(mine.school[0].certificate.id, r.certificate.id);
});

test("books can only be fetched from public https links", async () => {
  const path = join(dataDir, "dl-test");
  await assert.rejects(downloadBook("http://example.com/book.pdf", path, 1e6), /Only https/);
  await assert.rejects(downloadBook("https://127.0.0.1/book.pdf", path, 1e6), /private address/);
  await assert.rejects(downloadBook("https://localhost/book.pdf", path, 1e6), /private address/);
  await assert.rejects(downloadBook("not a link", path, 1e6), /full link/);
});

test("adding a book again after a failed download carries on with the same book", async () => {
  const admin = await user(true);
  const first = await admin.call("POST", "/api/admin/books", { title: "Fortress of the Muslim", topic: "Duas and remembrance", url: "https://127.0.0.1/x.pdf", fetch: true });
  assert.equal(first.status, 200);
  assert.match(first.data.fetchError, /private address/);
  const b = (await admin.call("GET", "/api/admin/books")).data.books.find((x) => x.id === first.data.id);
  assert.match(b.error, /Download failed/);
  const again = await admin.call("POST", "/api/admin/books", { title: "fortress of the muslim", topic: "Duas and remembrance" });
  assert.equal(again.status, 200);
  assert.equal(again.data.id, first.data.id);
  const up = await admin.call("PUT", `/api/packs/${first.data.id}/files?name=fortress.txt`, BOOK, true);
  assert.equal(up.status, 200);
  assert.equal(db.get("SELECT error FROM packs WHERE id=?", first.data.id).error, null);
});

test("administrators preview and edit the certificate design; certificates show it", async () => {
  const learner = await user();
  assert.equal((await learner.call("GET", "/api/admin/certificates")).status, 403);
  assert.equal((await learner.call("PUT", "/api/admin/certificates/design", { book: { kicker: "x" } })).status, 403);
  const admin = await user(true);
  const d = (await admin.call("GET", "/api/admin/certificates")).data;
  assert.equal(d.design.book.kicker, "Certificate of completion");
  assert.equal(d.samples.book.kind, "book");
  assert.equal(d.samples.school.kind, "school");
  assert.ok(Array.isArray(d.issued));
  const r = (await admin.call("PUT", "/api/admin/certificates/design", { book: { kicker: "Shahadah of completion", colour: "maroon", showScore: false, signName: "", note: "Issued by {app}" } })).data;
  assert.equal(r.design.book.kicker, "Shahadah of completion");
  assert.equal(r.design.book.colour, "maroon");
  assert.equal(r.design.book.showScore, false);
  assert.equal(r.design.book.signName, "Simrah", "a required line left empty keeps the original");
  assert.equal(r.design.school.kicker, "Certificate of achievement", "the school design is unchanged");
  const code = db.get("SELECT id FROM certificates WHERE kind='book' LIMIT 1")?.id;
  if (code) assert.equal((await client().call("GET", `/api/cert/${code}`)).data.design.kicker, "Shahadah of completion");
  const back = (await admin.call("PUT", "/api/admin/certificates/design", { book: { reset: true } })).data;
  assert.equal(back.design.book.kicker, "Certificate of completion");
});

test("Simrah names a course or book from its file when no name was typed", async () => {
  const a = await user();
  const NOTES = Buffer.from(`# Principles of Accounting\n\n${"The accounting equation says assets equal liabilities plus equity. Every transaction affects two accounts. ".repeat(40)}\n`);
  const waitReady = async (id) => { for (let i = 0; i < 300; i++) { const p = db.get("SELECT * FROM packs WHERE id=?", id); if (p.status === "ready") return p; await new Promise((r) => setTimeout(r, 50)); } throw new Error("never built"); };
  // No name typed: the AI reads the opening pages.
  const auto = (await a.call("POST", "/api/packs", { title: "scan_0042", auto: true })).data.id;
  await a.call("PUT", `/api/packs/${auto}/files?name=scan_0042.txt`, NOTES, true);
  await a.call("POST", `/api/packs/${auto}/build`, {});
  const p1 = await waitReady(auto);
  assert.equal(p1.title, "ACC 101: Principles of Accounting");
  assert.equal(p1.title_auto, 0, "named once");
  // A typed name is kept.
  const typed = (await a.call("POST", "/api/packs", { title: "My accounting notes" })).data.id;
  await a.call("PUT", `/api/packs/${typed}/files?name=notes.txt`, Buffer.concat([NOTES, Buffer.from("More. ")]), true);
  await a.call("POST", `/api/packs/${typed}/build`, {});
  assert.equal((await waitReady(typed)).title, "My accounting notes");
  // Without the AI, the first real heading is used.
  const { headingTitle, genericName } = await import("../src/engine/naming.js");
  assert.equal(genericName("scan_0042.pdf"), true);
  assert.equal(genericName("Biology.txt"), false);
  assert.equal(headingTitle([{ kind: "h", text: "Chapter 1: Cells" }]), "");
  assert.equal(headingTitle([{ kind: "h", text: "Table of Contents" }, { kind: "p", text: "x" }, { kind: "h", text: "Introduction to Fiqh" }]), "Introduction to Fiqh");

  // A book with no title, author or topic typed.
  const admin = await user(true);
  const b = (await admin.call("POST", "/api/admin/books", { filename: "ih_book_77.pdf" })).data.id;
  assert.equal(db.get("SELECT title FROM packs WHERE id=?", b).title, "ih book 77");
  await admin.call("PUT", `/api/packs/${b}/files?name=ih_book_77.txt`, Buffer.concat([BOOK, Buffer.from("Extra. ")]), true);
  await admin.call("POST", `/api/packs/${b}/build`, {});
  const book = await waitReady(b);
  assert.equal(book.title, "The Pillars of Islam Explained");
  const info = JSON.parse(book.book);
  assert.equal(info.author, "Shaykh Abdullah Musa");
  assert.equal(info.topic, "Fiqh");
  assert.ok(!("topicAuto" in info));
  for (let i = 0; i < 100 && !db.get("SELECT 1 FROM catalogue WHERE pack_id=?", b); i++) await new Promise((r) => setTimeout(r, 50));
  const e = db.get("SELECT * FROM catalogue WHERE pack_id=?", b);
  assert.equal(e.title, "The Pillars of Islam Explained");
  assert.equal(e.institution, "Shaykh Abdullah Musa");
  assert.equal(e.level, "Fiqh");
});

test("a book whose file failed to read can be built again with the same file", async () => {
  const admin = await user(true);
  const id = (await admin.call("POST", "/api/admin/books", { title: "Retry Book", topic: "Seerah" })).data.id;
  await admin.call("PUT", `/api/packs/${id}/files?name=retry.txt`, Buffer.concat([BOOK, Buffer.from("Retry. ")]), true);
  db.run("UPDATE sources SET status='failed', error='This PDF is scanned' WHERE pack_id=?", id);
  db.run("UPDATE packs SET status='failed' WHERE id=?", id);
  assert.equal((await admin.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  for (let i = 0; i < 300 && db.get("SELECT status FROM packs WHERE id=?", id).status !== "ready"; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(db.get("SELECT status FROM packs WHERE id=?", id).status, "ready");
});
