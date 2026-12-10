// v1.5: five kinds of learner, the secondary school hub (WAEC, NECO, JAMB, BECE), certification suggestions,
// help and support, course rename, long scanned PDFs, and no more streaks, points or badges.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v150-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { learnerType, isWorking, cleanProfile } = await import("../src/engine/profile.js");
const { syllabusFor, schoolOptions } = await import("../src/school.js");
const { suggestCredentials } = await import("../src/data/certifications.js");
const { readScannedPdf, SCAN_BATCH_PAGES } = await import("../src/engine/ai.js");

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
  return { call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(admin = false) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Aisha Bello", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  c.email = email;
  return c;
}
async function ready(c, id) {
  for (let i = 0; i < 200; i++) {
    const p = (await c.call("GET", `/api/packs/${id}`)).data;
    if (p.status !== "processing") return p;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("course never finished");
}

test("five kinds of learner, with the old 'student' read as university", () => {
  assert.equal(learnerType({ role: "student" }), "university");
  for (const r of ["secondary", "university", "tertiary", "professional", "both"]) assert.equal(learnerType({ role: r }), r);
  assert.equal(isWorking({ role: "both" }), true);
  assert.equal(isWorking({ role: "professional" }), true);
  assert.equal(isWorking({ role: "secondary" }), false);
  const p = cleanProfile({ role: "secondary", schoolClass: "SS 2", subjects: ["physics", "chemistry"], exams: ["WAEC", "JAMB"], dreamCourse: "Medicine and Surgery" }, {});
  assert.equal(p.schoolClass, "SS 2");
  assert.deepEqual(p.subjects, ["physics", "chemistry"]);
});

test("a learner who works and studies keeps both their programme and their job", async () => {
  const c = await user();
  const r = await c.call("PATCH", "/api/me", { profile: { role: "both", institution: "University of Lagos", programme: "MBA", level: "Master's", employer: "Access Bank", jobTitle: "Relationship manager", qualification: "Bachelor's degree" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const car = (await c.call("GET", "/api/career")).data;
  assert.deepEqual(car.missing, []);
  assert.ok(car.suggestions.some((s) => /CIBN|Bankers/.test(s.name + s.body)), "banking credential suggested");
});

test("certification suggestions follow the workplace, role and qualifications", () => {
  const nurse = suggestCredentials({ employer: "Lagos University Teaching Hospital", jobTitle: "Nurse", qualification: "BNSc" }, { limit: 5 });
  assert.match(nurse[0].body, /Nursing and Midwifery/);
  const dev = suggestCredentials({ jobTitle: "Software engineer", employer: "Paystack" }, { limit: 8 });
  assert.equal(dev.some((s) => /COREN/.test(s.body)), false, "no engineering licence for software engineers");
  assert.ok(suggestCredentials({}, { limit: 5 }).length > 0, "something useful with an empty profile");
});

test("the curriculum covers JSS and SS subjects with exam tracks", () => {
  const o = schoolOptions();
  assert.ok(o.subjects.length >= 20);
  assert.ok(["WAEC", "NECO", "JAMB", "BECE"].every((x) => o.exams.some((e) => e.name === x || e.id === x.toLowerCase())));
  const waec = syllabusFor("biology", "waec");
  assert.ok(waec.topics.length > 10);
  assert.ok(waec.topics.every((t) => /^SS/.test(t.cls)));
  assert.equal(syllabusFor("mathematics", "jamb").topics[0].cls, "JAMB");
  assert.throws(() => syllabusFor("nonsense", "waec"));
});

test("starting a school subject builds a course, and the next learner reuses the lessons", async () => {
  const a = await user();
  const subj = (await a.call("GET", "/api/school/subjects/basic-science")).data;
  const cls = Object.keys(subj.topics).find((k) => subj.topics[k].length);
  const r = await a.call("POST", "/api/school/start", { subject: "basic-science", track: "class", cls });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const p = await ready(a, r.data.packId);
  assert.equal(p.status, "ready", JSON.stringify(p).slice(0, 300));
  assert.ok(p.topics.length >= subj.topics[cls].length); // JSS1-3 and SS1-3 share one BECE or WAEC and NECO course (2.14.1)
  assert.equal(p.school.subject, "basic-science");
  // Asking again opens the same course.
  const again = await a.call("POST", "/api/school/start", { subject: "basic-science", track: "class", cls });
  assert.equal(again.data.packId, r.data.packId);
  assert.equal(again.data.already, true);
  // A second learner gets the same lessons with no AI calls.
  const before = mock.calls.length;
  const b = await user();
  const r2 = await b.call("POST", "/api/school/start", { subject: "basic-science", track: "class", cls });
  assert.equal((await ready(b, r2.data.packId)).status, "ready");
  assert.equal(mock.calls.length, before, "cached lessons reused");
  const hub = (await b.call("GET", "/api/school")).data;
  assert.ok(JSON.stringify(hub).includes(r2.data.packId));
});

test("a course can be renamed", async () => {
  const c = await user();
  const r = await c.call("POST", "/api/school/start", { subject: "mathematics", track: "jamb" });
  await ready(c, r.data.packId);
  assert.equal((await c.call("PATCH", `/api/packs/${r.data.packId}`, { title: "My JAMB maths" })).status, 200);
  assert.equal((await c.call("GET", `/api/packs/${r.data.packId}`)).data.title, "My JAMB maths");
  assert.equal((await c.call("PATCH", `/api/packs/${r.data.packId}`, { title: "  " })).status, 400);
});

test("support requests reach administrators and their reply reaches the learner", async () => {
  const l = await user();
  assert.equal((await l.call("POST", "/api/support", { topic: "A course didn't build", message: "x" })).status, 400);
  const s = await l.call("POST", "/api/support", { topic: "A course didn't build", message: "My Blood phy.pdf would not build into a course.", page: "/upload" });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await l.call("GET", "/api/admin/support")).status, 403);
  const a = await user(true);
  const list = (await a.call("GET", "/api/admin/support")).data;
  const t = list.tickets.find((x) => /Blood phy/.test(x.message));
  assert.ok(t);
  assert.ok((await a.call("GET", "/api/admin/support/count")).data.open >= 1);
  assert.equal((await a.call("POST", `/api/admin/support/${t.id}`, { reply: "Fixed now, please try again.", status: "closed" })).status, 200);
  const mine = (await l.call("GET", "/api/support")).data.tickets;
  assert.equal(mine[0].reply, "Fixed now, please try again.");
  const notes = (await l.call("GET", "/api/notifications")).data;
  assert.match(JSON.stringify(notes), /Fixed now/);
  // The help page is open to visitors too.
  assert.equal((await client().call("GET", "/api/support")).status, 200);
});

test("streaks, points and badges are gone", async () => {
  const c = await user();
  assert.equal((await c.call("GET", "/api/badges")).data.on, false);
  const d = (await c.call("GET", "/api/dashboard")).data;
  assert.equal(d.badges, null);
});

test("long scanned PDFs are read in batches of pages", async () => {
  const before = mock.calls.length;
  const seen = [];
  const text = await readScannedPdf(Buffer.from("%PDF-1.4 fake"), 48, null, (f) => seen.push(f));
  const calls = mock.calls.slice(before);
  assert.equal(calls.length, Math.ceil(48 / SCAN_BATCH_PAGES));
  assert.match(calls.at(-1).body, /Transcribe ONLY pages 37 to 48/);
  assert.ok(text.length > 0);
  assert.equal(seen.at(-1), 1);
  await assert.rejects(readScannedPdf(Buffer.from("x"), 151, null), /has 151 pages\. Scanned PDFs up to 150 pages/);
  // Administrators have no page limit (the 500-page scan goes on to be read).
  const n = mock.calls.length;
  await readScannedPdf(Buffer.from("%PDF-1.4 fake"), 500, null, null, { maxPages: Infinity });
  assert.equal(mock.calls.length - n, Math.ceil(500 / SCAN_BATCH_PAGES));
});
