// v2.93 Professional Center: a course is built from the syllabus and scheme, learners study, practise and sit mocks, and readiness adds up.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const asked = []; let reply = () => ({});
const fake = createServer(async (q, r) => { const c = []; for await (const x of q) c.push(x); const text = Buffer.concat(c).toString(); asked.push(text); const out = reply(text); r.writeHead(out === null ? 500 : 200, { "content-type": "application/json" }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }], usageMetadata: {} })); });
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
const dataDir = mkdtempSync(join(tmpdir(), "simrah-293-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "m", AI_API_KEY: "k", AI_BASE_URL: `http://127.0.0.1:${fake.address().port}`, AI_RETRY_PAUSE_MS: "0", REQUIRE_INVITE: "false" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), R = await import("../public/js/pro/readiness.js"), B = await import("../src/pro/build.js"), L = await import("../src/pro/learn.js"), { SKILL_COURSES } = await import("../src/data/proSkills.js");
let server, base, n = 0; before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); fake.close(); rmSync(dataDir, { recursive: true, force: true }); });
async function person(role = "professional", { admin = false } = {}) {
  db.run("DELETE FROM auth_attempts"); const email = `p${++n}@example.com`, r = await fetch(`${base}/api/auth/signup`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, name: "Ada Obi", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  assert.ok(r.ok, await r.clone().text()); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); db.run("UPDATE users SET role=?, profile=? WHERE email=?", admin ? "admin" : "student", JSON.stringify({ role, jobTitle: "Accountant", goal: "g", onboarded: true }), email);
  const call = async (method, path, body, raw) => { const x = await fetch(base + path, { method, headers: { "content-type": raw ? "application/octet-stream" : "application/json", origin: base, cookie }, body: raw || (body ? JSON.stringify(body) : undefined) }); return { status: x.status, data: x.headers.get("content-type")?.includes("json") ? await x.json() : await x.text() }; };
  return { id: db.get("SELECT id FROM users WHERE email=?", email).id, get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b), put: (p, b) => call("PUT", p, b), patch: (p, b) => call("PATCH", p, b), del: (p) => call("DELETE", p), file: (p, buf) => call("PUT", p, null, buf) };
}
const idle = async (cid) => { for (let i = 0; i < 400; i++) { const p = B.progress(cid); if (!p.waiting && !p.working) return p; await new Promise((r) => setTimeout(r, 15)); } throw new Error("still building"); };
let qn = 0; const builder = (t) => {
  if (t.includes("List the papers, levels or modules")) return { papers: [{ code: "F1", name: "Reporting", minutes: 60, pass: 50, mcq: 10, written: 1, format: "Ten objective and one essay" }, { code: "F2", name: "Taxation", minutes: null, pass: null }], note: "2025 syllabus" };
  if (t.includes("Split this paper into its syllabus areas")) return { topics: [{ title: "Framework", weight: 60, outcomes: ["Explain assets"], lessons: ["Assets", "Liabilities"] }, { title: "Leases", weight: 40, outcomes: ["Record a lease"], lessons: ["What a lease is"] }] };
  if (t.includes("You are writing one lesson")) return { why: "w", steps: [{ h: "a", t: "one" }, { h: "b", t: "two" }], example: { h: "e", t: "ex" }, terms: [{ w: "Asset", m: "a thing" }], remember: ["r"], traps: ["t"], exam: "x", check: [{ q: "Q1?", options: ["a", "b", "c"], a: 1, why: "y" }, { q: "Q2?", options: ["a", "b", "c"], a: 0, why: "y" }] };
  if (t.includes("Set practice questions for")) return { mcq: Array.from({ length: 10 }, (_, i) => ({ q: `Question number ${++qn} about it?`, options: ["w", "x", "y", "z"], a: i % 4, why: "because" })), written: t.includes("Then write 3 written") ? [{ q: `Explain an asset number ${++qn}. (4 marks)`, scheme: [{ p: "Controlled by the entity", m: 2 }, { p: "Future benefits", m: 2 }], why: "model" }] : [] };
  if (t.includes("Copy every complete question")) return { questions: [{ kind: "mcq", q: "Which is an asset under the framework?", options: ["Cash", "Loan", "Tax", "Overdraft"], a: 0, why: "", topic: 0, given: true }, { kind: "mcq", q: "Who is the lessee in a lease?", options: ["User", "Owner"], a: 0, topic: 1, given: false }, { kind: "mcq", q: "Broken", options: ["same", "same"], a: 0, topic: 0, given: true }] };
  if (t.includes("Mark this answer strictly")) return { points: [{ i: 0, marks: 2, say: "yes" }, { i: 1, marks: 9, say: "part" }], verdict: "Good", better: "More" };
  return {};
};

test("the career skills are complete, and the right answer is not always first", async () => {
  const u = await person(), hub = await u.get("/api/pro"); assert.equal(hub.status, 200); assert.equal(hub.data.skills.length, SKILL_COURSES.length); const spots = new Set();
  for (const s of SKILL_COURSES) { const c = (await u.get(`/api/pro/courses/${s.id}`)).data; assert.equal(c.papers[0].topics.length, 4); for (const t of c.papers[0].topics) for (const l of t.lessons) { const x = (await u.get(`/api/pro/lessons/${l.id}`)).data, src = s.lessons.find((y) => y.title === x.title); x.body.check.forEach((k, i) => { assert.equal(k.options[k.a], src.check[i][1]); spots.add(k.a); }); } }
  assert.equal(spots.size, 3); const lid = "skill-pay-l1"; let r = await u.post(`/api/pro/lessons/${lid}/done`, { score: 100 }); assert.equal(r.status, 200); assert.ok(r.data.ready > 0); assert.equal(r.data.next.id, "skill-pay-l2");
  assert.equal((await person("secondary").then((p) => p.get("/api/pro"))).status, 403);
});

test("readiness follows the syllabus weights, fades with time, and nobody is ready without a mock", () => {
  const at = "2026-06-01T00:00:00.000Z", good = (k, when = at, score = 1) => Array.from({ length: k }, (_, i) => ({ question: `q${i}`, score, at: when }));
  assert.equal(R.mastery(good(8), at), 1); assert.equal(R.mastery(good(4), at), 0.5); assert.equal(R.mastery([...good(8, "2026-05-01T00:00:00.000Z", 0), ...good(8)], at), 1, "the latest try counts");
  assert.equal(R.topicReady({ lessons: 4, done: 2, answers: [] }, at), 0.125); assert.deepEqual(R.shares([{ weight: 0 }, { weight: 0 }]), [0.5, 0.5]);
  assert.equal(R.paperReady([{ weight: 80, ready: 1 }, { weight: 20, ready: 0 }], null, at), 80); assert.equal(R.paperReady([{ weight: 1, ready: 1 }], { percent: 40, at }, at), 79);
  assert.equal(R.level(95, null, 50)[0], "close"); assert.equal(R.level(80, { percent: 60 }, 50)[0], "ready"); assert.equal(R.level(80, { percent: 52 }, 50)[0], "close"); assert.equal(R.level(0, null, 50, false)[0], "new");
});

test("a past paper is split between questions, and the right part of a long syllabus is found", () => {
  const text = Array.from({ length: 40 }, (_, i) => `${i + 1}. ${"word ".repeat(60)}`).join("\n"), ps = B.pieces(text, 3000); assert.ok(ps.length > 3); assert.ok(ps.every((p) => /^\d+\. /.test(p))); assert.equal(ps.join("\n").match(/^\d+\. /gm).length, 40);
  const doc = `${"Marketing plans and prices. ".repeat(80)}\n\nLeases: record the lease liability.\n\n${"Human resources and staff. ".repeat(80)}`; assert.match(B.relevant(doc, "lease liability", 500), /record the lease/);
});

test("a course is built from the syllabus, checked, published and asked-for learners are told", async () => {
  reply = builder; const a = await person("professional", { admin: true }), u = await person(); await u.post("/api/pro/want", { name: "Test Chartered Accountant" }); assert.equal((await u.get("/api/admin/pro")).status, 403);
  let r = await a.post("/api/admin/pro", { name: "Test Chartered Accountant", body: "TCA Board", url: "https://tca.example.org" }); assert.equal(r.status, 200); const id = r.data.id, at = `/api/admin/pro/${id}`;
  assert.equal((await a.patch(at, { status: "live" })).status, 400, "an empty course can't be published"); assert.equal((await u.get(`/api/pro/courses/${id}`)).status, 404, "drafts are hidden");
  r = await a.file(`${at}/file?as=syllabus&name=s.txt`, Buffer.from(`F1 Reporting. Framework 60%, leases 40%.\n\n${"The syllabus text. ".repeat(20)}`)); assert.equal(r.status, 200, JSON.stringify(r.data)); await a.patch(at, { scheme: "Award two marks for control and two for benefits.", ondemand: false });
  r = await a.post(`${at}/map`, { auto: true }); assert.equal(r.status, 200); const p = await idle(id); assert.deepEqual(p.failed, []);
  const c = (await a.get(at)).data; assert.equal(c.basis, "official"); assert.equal(c.papers.length, 2); assert.equal(c.papers[0].exam.est, false); assert.equal(c.papers[1].exam.est, true, "figures the source didn't give are marked as estimates"); assert.ok(c.papers.every((x) => x.topics.length === 2 && x.topics.every((t) => t.questions >= 10 && t.lessons.every((l) => l.ready))));
  assert.ok(asked.some((t) => t.includes("Set practice questions") && t.includes("Award two marks for control")), "the marking scheme guides the questions"); assert.ok(asked.some((t) => t.includes("You are writing one lesson") && t.includes("Explain assets")));
  // editing keeps lessons; removing a topic removes its questions
  const papers = structuredClone(c.papers); papers[0].topics[0].title = "The framework"; const gone = papers[1].topics.pop(); r = await a.put(`${at}/outline`, { papers }); assert.equal(r.data.papers[0].topics[0].title, "The framework"); assert.ok(r.data.papers[0].topics[0].lessons.every((l) => l.ready)); assert.equal(db.get("SELECT COUNT(*) AS n FROM pro_questions WHERE topic_id=?", gone.id).n, 0);
  // past questions: given answers go live, worked-out answers wait, broken ones are dropped
  r = await a.post(`${at}/past`, { text: "1. Which is an asset under the framework? A Cash B Loan C Tax D Overdraft\n2. Who is the lessee in a lease? A User B Owner", source: "TCA", year: "2024", paper: c.papers[0].id }); assert.equal(r.status, 200); await idle(id);
  const past = (await a.get(`${at}/questions?origin=past`)).data; assert.equal(past.total, 2); const draft = past.questions.find((q) => q.status === "draft"); assert.match(draft.q, /lessee/);
  r = await a.put(`${at}/questions/${draft.id}`, { ...draft, status: "live" }); assert.equal(r.data.status, "live"); assert.equal(r.data.origin, "past"); assert.equal((await a.post(`${at}/questions`, { ...draft, origin: "past" })).status, 400, "no repeats");
  assert.equal((await a.patch(at, { status: "live" })).data.status, "live"); await new Promise((x) => setTimeout(x, 60)); assert.ok(db.get("SELECT 1 AS x FROM notifications WHERE user_id=? AND url=?", u.id, `/pro/c/${id}`)); assert.equal((await a.get("/api/admin/pro")).data.wanted.length, 0);

  // the learner: a starting check, practice, a written answer marked by the scheme, a mock and readiness
  let h = (await u.get(`/api/pro/courses/${id}`)).data; assert.equal(h.level, "new"); assert.equal(h.plan.today[0].id, "check"); assert.equal(h.past[0].year, "2024"); assert.match(h.basis, /own syllabus/);
  const day = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10); h = (await u.post(`/api/pro/courses/${id}/join`, { examDate: day, papers: [c.papers[0].id], minutes: 45 })).data; assert.equal(h.daysLeft, 60); assert.ok(h.plan.perWeek >= 1); assert.equal(h.papers.filter((x) => x.sitting).length, 1);
  let q = (await u.get(`/api/pro/courses/${id}/practice?mode=check`)).data.questions; assert.equal(q.length, 12); assert.ok(q.every((x) => x.a === undefined && x.paper === c.papers[0].id)); assert.equal(new Set(q.map((x) => x.topic)).size, 2);
  const key = (x) => db.get("SELECT a FROM pro_questions WHERE id=?", x).a; for (const [i, x] of q.entries()) { r = await u.post("/api/pro/answers", { question: x.id, given: i < 4 ? (key(x.id) + 1) % x.options.length : key(x.id), mode: "check" }); assert.equal(r.data.right, i >= 4); }
  assert.equal((await u.get(`/api/pro/courses/${id}/practice?mode=missed`)).data.questions.length, 4);
  const w = (await u.get(`/api/pro/courses/${id}/practice?mode=written`)).data.questions[0]; assert.equal(w.scheme, undefined); r = await u.post("/api/pro/mark", { question: w.id, text: "An asset is a resource controlled by the entity with benefits" }); assert.equal(r.status, 200); assert.deepEqual(r.data.marks, [2, 2], "never more than the point carries"); assert.equal(r.data.got, 4);
  r = await u.post(`/api/pro/courses/${id}/mock`, { paper: c.papers[0].id }); const m = r.data; assert.equal(m.questions.length, 11); assert.equal(m.minutes, 60); assert.ok(m.questions.every((x) => x.a === undefined && x.scheme === undefined)); assert.equal((await u.get(`/api/pro/courses/${id}`)).data.plan.today[0].id, "open");
  const given = {}; for (const x of m.questions) given[x.id] = x.kind === "mcq" ? key(x.id) : "The entity controls the asset and expects benefits from it"; assert.equal((await u.put(`/api/pro/mocks/${m.id}`, { answers: given })).data.ok, true); assert.deepEqual((await u.get(`/api/pro/mocks/${m.id}`)).data.saved, given);
  const other = await person(); assert.equal((await other.get(`/api/pro/mocks/${m.id}`)).status, 404); r = await u.post(`/api/pro/mocks/${m.id}`, { answers: given }); assert.equal(r.data.finished, true); for (let i = 0; i < 100 && (r = await u.get(`/api/pro/mocks/${m.id}`)).data.marking; i++) await new Promise((x) => setTimeout(x, 20)); assert.equal(r.data.percent, 100); assert.equal(r.data.passed, true);
  h = (await u.get(`/api/pro/courses/${id}`)).data; assert.ok(h.ready > 50); assert.ok(h.certificate.left > 0); assert.ok(!h.certificate.id);
  for (const t of h.papers[0].topics) for (const l of t.lessons) await u.post(`/api/pro/lessons/${l.id}/done`, { score: 100 }); h = (await u.get(`/api/pro/courses/${id}`)).data; assert.ok(h.certificate.id); const cert = await (await fetch(`${base}/api/cert/${h.certificate.id}`)).json().catch(() => ({})); assert.match(JSON.stringify(cert.certificate || cert), /not a certificate, licence or membership of TCA Board/);
  const seen = (await a.get(`${at}/people`)).data.people; assert.equal(seen.length, 1); assert.equal(seen[0].mock, 100); r = await u.post("/api/pro/report", { kind: "question", ref: w.id, note: "wrong mark" }); assert.equal(r.status, 200); assert.equal((await a.get("/api/admin/pro")).data.reports[0].note, "wrong mark");
  // a late paper keeps only what was saved in time
  const late = (await u.post(`/api/pro/courses/${id}/mock`, { paper: c.papers[0].id })).data, one = late.questions.find((x) => x.kind === "mcq"); await u.put(`/api/pro/mocks/${late.id}`, { answers: { [one.id]: key(one.id) } }); db.run("UPDATE pro_mocks SET started_at=? WHERE id=?", new Date(Date.now() - 90 * 60_000).toISOString(), late.id); r = (await u.post(`/api/pro/mocks/${late.id}`, { answers: given })).data; assert.equal(r.questions.filter((x) => x.given != null).length, 1);
  // files
  r = await a.file(`${at}/file?as=resource&name=guide.txt&title=Guide`, Buffer.from("A guide to the exam")); assert.equal(r.data.resources.length, 1); assert.equal((await u.get(`/api/pro/resources/${r.data.resources[0].id}/file`)).data, "A guide to the exam"); const vs = (await a.get("/api/admin/videos?scope=cert")).data; assert.ok(vs.subjects.some((s) => s.id === `prog-${id}`));
  assert.equal((await a.del(at)).status, 200); assert.equal((await u.get(`/api/pro/courses/${id}`)).status, 404); assert.equal(db.get("SELECT COUNT(*) AS n FROM pro_answers WHERE course_id=?", id).n, 0);
});

test("without a syllabus the course says it is provisional, and a failed job is shown and retried", async () => {
  const a = await person("professional", { admin: true }), id = (await a.post("/api/admin/pro", { name: "Quiet Licence", body: "Quiet Board" })).data.id; reply = () => null; await a.post(`/api/admin/pro/${id}/map`); let p = await idle(id); assert.equal(p.failed.length, 1); assert.equal(p.failed[0].kind, "map");
  reply = builder; await a.post(`/api/admin/pro/${id}/map`); p = await idle(id); assert.equal(p.failed.length, 0); const c = (await a.get(`/api/admin/pro/${id}`)).data; assert.notEqual(c.basis, "official"); assert.equal(c.papers[0].topics.length, 2); assert.equal(c.papers[0].topics[0].lessons[0].ready, false, "nothing more is written until asked");
});

test("the career map keeps only courses that exist, and licences remind once", async () => {
  const u = await person(); reply = () => ({ truth: "t", carry: [{ skill: "s", how: "h" }], gaps: [{ skill: "SQL", why: "w", level: "must" }], steps: [{ title: "A", do: "d", show: "s", weeks: 2, course: "skill-data", free: "sqlbolt" }, { title: "B", do: "d", weeks: 99, course: "made-up" }, { title: "C", do: "d" }], meanwhile: "" });
  let r = await u.post("/api/pro/map", { from: "Teller", to: "Data analyst", hours: 5 }); assert.equal(r.status, 200, JSON.stringify(r.data)); const s = r.data.map.steps; assert.equal(s[0].course, "skill-data"); assert.match(s[0].free.url, /^https/); assert.equal(s[1].course, ""); assert.equal(s[1].weeks, 52); r = await u.patch("/api/pro/map", { step: 0, done: true }); assert.ok(r.data.map.steps[0].done); assert.equal((await u.get("/api/pro")).data.map.done, 1);
  const soon = new Date(Date.now() + 25 * 864e5).toISOString().slice(0, 10); r = await u.post("/api/pro/licences", { name: "Practising licence", body: "NMCN", expires: soon, target: 10 }); const l = r.data.licences[0]; assert.equal(l.daysLeft, 25); r = await u.patch(`/api/pro/licences/${l.id}`, { add: { what: "Workshop", n: 4 } }); assert.equal(r.data.licences[0].done, 4); assert.equal((await person().then((o) => o.patch(`/api/pro/licences/${l.id}`, { name: "x" }))).status, 404);
  assert.equal((await L.runProReminders()).sent, 1); assert.equal((await L.runProReminders()).sent, 0); r = await u.patch(`/api/pro/licences/${l.id}`, { expires: "2099-01-01", renewed: true }); assert.equal(r.data.licences[0].done, 0);
});

test("2.93.1 the directory: Nigerian bodies come first for Nigerian jobs, and every entry is complete", async () => {
  const { CREDENTIALS, SECTORS, suggestCredentials } = await import("../src/data/certifications.js"); const known = new Set(SECTORS.map((s) => s.id));
  assert.equal(new Set(CREDENTIALS.map((c) => c.id)).size, CREDENTIALS.length); for (const c of CREDENTIALS) { assert.ok(c.name && c.body && c.why && c.path && /^https:/.test(c.url), c.id); assert.ok(c.sectors.every((s) => known.has(s)), c.id); }
  const first = (jobTitle) => suggestCredentials({ jobTitle }, { limit: 1 })[0]?.id; assert.equal(first("Tax officer"), "citn"); assert.equal(first("Librarian"), "lrcn"); assert.equal(first("Safety officer"), "ispon-safety"); assert.equal(first("Social worker"), "cisowp"); assert.equal(first("Registered nurse"), "nmcn");
});

test("2.93.2 every file the app needs is saved with the code, so no package can leave one out", async (t) => {
  const { execFileSync } = await import("node:child_process"); const root = new URL("..", import.meta.url).pathname; let out;
  try { out = execFileSync("git", ["-C", root, "ls-files", "--others", "--", "src", "public", "server.js"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return t.skip("not a git checkout"); }
  assert.equal(out.trim(), "");
});

test("2.93.3 editing a profile: a shared or missing number never blocks other changes, and nothing is half saved", async () => {
  const a = await person(), b = await person(), c = await person("secondary"), tel = "+2348035550101", prof = (u) => JSON.parse(db.get("SELECT profile FROM users WHERE id=?", u.id).profile);
  assert.equal((await a.patch("/api/me", { profile: { phone: tel } })).status, 200);
  db.run("UPDATE users SET profile=json_set(profile,'$.phone',?) WHERE id=?", tel, b.id); // from before 2.89: two accounts, one number
  let r = await b.patch("/api/me", { name: "Bola Ade", profile: { phone: tel, jobTitle: "Auditor" } }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(prof(b).jobTitle, "Auditor"); assert.equal(r.data.name, "Bola Ade");
  r = await c.patch("/api/me", { name: "Chi Obi", profile: { phoneShare: "admin" } }); assert.equal(r.status, 200); assert.equal(r.data.name, "Chi Obi");
  r = await c.patch("/api/me", { name: "Half Saved", profile: { phone: tel } }); assert.equal(r.status, 409); assert.equal(db.get("SELECT name FROM users WHERE id=?", c.id).name, "Chi Obi");
  assert.equal((await a.patch("/api/me", { profile: { phone: "0803 555 0202" } })).status, 200); // the first owner lets the number go
  assert.equal((await b.patch("/api/me", { profile: { phone: tel } })).status, 200); assert.equal(db.get("SELECT phone_key FROM users WHERE id=?", b.id).phone_key, tel);
  assert.equal((await b.patch("/api/me", { profile: { role: "researcher" } })).status, 403, "moving environment still needs approval");
});
