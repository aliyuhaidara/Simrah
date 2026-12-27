// v1.6: school subjects shared through the catalogue, admins building subjects, the Secondary School plan.
// help and support, course rename, long scanned PDFs, and no more streaks, points or badges.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v160-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");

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
const { config } = await import("../src/config.js");

test("a finished school subject joins the catalogue, and the next learner gets it at once with no AI", async () => {
  const a = await user();
  const r = await a.call("POST", "/api/school/start", { subject: "biology", track: "class", cls: "SS 2" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await ready(a, r.data.packId)).status, "ready");
  const entry = db.get("SELECT * FROM catalogue WHERE school_key='biology|waec|'");
  assert.ok(entry, "listed in the catalogue");
  assert.equal(entry.status, "listed");
  assert.equal(entry.owner_id, "system");
  assert.match(entry.title, /Biology · WAEC/);

  const calls = mock.calls.length;
  const b = await user();
  const r2 = await b.call("POST", "/api/school/start", { subject: "biology", track: "class", cls: "SS 2" });
  assert.equal(r2.data.ready, true);
  const p = (await b.call("GET", `/api/packs/${r2.data.packId}`)).data;
  assert.equal(p.status, "ready");
  assert.equal(p.topics.length, entry.lessons);
  assert.equal(p.school.subject, "biology", "the copy is still a school course");
  assert.equal(mock.calls.length, calls, "no AI calls");
  // Starting it again opens the same copy; the hub sees it.
  assert.equal((await b.call("POST", "/api/school/start", { subject: "biology", track: "class", cls: "SS 2" })).data.packId, r2.data.packId);
  assert.ok((await b.call("GET", "/api/school/subjects/biology")).data.instant.includes("waec|"));
  // The learner who built it doesn't see it as "shared by you".
  assert.equal((await a.call("GET", "/api/catalogue")).data.mine.length, 0);
});

test("the catalogue is grouped into sections, with school entries labelled by subject and class", async () => {
  const c = await user();
  const d = (await c.call("GET", "/api/catalogue?section=school")).data;
  assert.deepEqual(d.sections.map((s) => s.id), ["school", "higher", "professional", "islamic"]);
  assert.ok(d.sections[0].count >= 1);
  const e = d.items.find((x) => x.school?.subject === "biology");
  assert.equal(e.section, "school");
  assert.equal(e.school.label, "WAEC prep"); // v2.15 SS 1 to 3 are one WAEC course
  assert.equal(e.school.groupName, "Sciences");
  assert.equal((await c.call("GET", "/api/catalogue?section=professional")).data.items.some((x) => x.section === "school"), false);
  // Adding from the catalogue makes a school course too.
  const add = await c.call("POST", `/api/catalogue/${e.id}/add`, {});
  assert.equal(add.status, 200, JSON.stringify(add.data));
  assert.equal((await c.call("GET", `/api/packs/${add.data.packId}`)).data.school.track, "waec");
});

test("administrators build subjects from the command centre; each lands in the catalogue", async () => {
  const learner = await user();
  assert.equal((await learner.call("GET", "/api/admin/school")).status, 403);
  const a = await user(true);
  const before = (await a.call("GET", "/api/admin/school")).data;
  const chem = before.subjects.find((s) => s.id === "chemistry");
  const opt = chem.options.find((o) => o.track === "waec");
  assert.equal(opt.state, "none");
  assert.ok(before.subjects.find((s) => s.id === "biology").options.find((o) => o.track === "waec").state === "listed");
  const r = await a.call("POST", "/api/admin/school/build", { items: [{ subject: "chemistry", track: "class", cls: "SS 1" }, { subject: "biology", track: "class", cls: "SS 2" }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.started, 1);
  assert.equal(r.data.skipped, 1, "biology SS 2 is already there");
  for (let i = 0; i < 200 && !db.get("SELECT 1 FROM catalogue WHERE school_key='chemistry|waec|'"); i++) await new Promise((res) => setTimeout(res, 50));
  assert.ok(db.get("SELECT 1 FROM catalogue WHERE school_key='chemistry|waec|' AND status='listed'"));
  // It went to the catalogue, not into the administrator's own library.
  const src = db.get("SELECT p.user_id FROM packs p JOIN catalogue c ON c.pack_id=p.id WHERE c.school_key='chemistry|waec|'");
  assert.equal(src.user_id, "system");
  const mine = (await a.call("GET", "/api/packs")).data;
  assert.ok(!JSON.stringify(mine).includes("Chemistry"), "not in the admin's library");
  // Asking again does not build it a second time.
  const again = await a.call("POST", "/api/admin/school/build", { items: [{ subject: "chemistry", track: "class", cls: "SS 1" }] });
  assert.equal(again.data.started, 0);
});

test("the Secondary School plan costs ₦5,000 a month and covers school subjects; Starter allows one", async () => {
  const pub = (await client().call("GET", "/api/plans")).data;
  const s = pub.plans.find((p) => p.id === "school");
  assert.equal(s.price, 5000);
  assert.ok(s.features[0].includes("school subjects a month"));
  const c = await user();
  await c.call("PATCH", "/api/me", { profile: { role: "secondary", schoolClass: "SS 1" } });
  assert.equal((await c.call("GET", "/api/plans")).data.recommended, "school");
  config.billing.enabled = true;
  try {
    assert.equal((await c.call("POST", "/api/school/start", { subject: "physics", track: "class", cls: "SS 1" })).status, 200);
    // v2.97 a subject that is already written opens free; one the AI must write counts.
    assert.equal((await c.call("POST", "/api/school/start", { subject: "biology", track: "class", cls: "SS 2" })).data.ready, true);
    const second = await c.call("POST", "/api/school/start", { subject: "geography", track: "class", cls: "SS 2" });
    assert.equal(second.status, 402);
    assert.match(second.data.error, /A Learn pass opens more now/);
    db.run("UPDATE users SET plan='school', plan_until=? WHERE email=?", new Date(Date.now() + 86_400_000 * 30).toISOString(), c.email);
    assert.equal((await c.call("POST", "/api/school/start", { subject: "geography", track: "class", cls: "SS 2" })).status, 200);
  } finally { config.billing.enabled = false; }
});
