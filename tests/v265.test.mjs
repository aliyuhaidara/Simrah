// v2.65: Administration → Reports (what each person did with the AI and what it cost) and Admin access
// (super admin, full admin and administrators limited to chosen areas).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v265-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
delete process.env.SUPER_ADMIN_EMAILS;

const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { setCustomPrice } = await import("../src/cost.js");
const { areaOfApi, areaOfPage, AREAS } = await import("../src/adminAccess.js");
const { reportRange, usageCsv } = await import("../src/usageReport.js");

let server, base;
before(async () => {
  openDatabase();
  server = createHttp(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  return { call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, type, disposition: res.headers.get("content-disposition") || "", data: type.includes("json") ? await res.json() : await res.text() };
  } };
}
let n = 0;
async function user(name, admin = false) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `${name.split(" ")[0].toLowerCase()}${++n}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin', created_at=? WHERE email=?", new Date(Date.now() - (100 - n) * 1000).toISOString(), email);
  c.email = email;
  c.id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return c;
}
const call = (userId, purpose, model, input, output, at, ok = 1) =>
  db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES (?,?,?,?,?,?,?,?)", userId, "test", model, purpose, input, output, ok, at);

let owner, second;
test("every admin API section and admin screen belongs to an area", () => {
  assert.equal(areaOfApi("/api/admin/users/abc"), "people");
  assert.equal(areaOfApi("/api/admin/dev/sql"), "developer");
  assert.equal(areaOfApi("/api/admin/reports/usage"), "monitor");
  assert.equal(areaOfApi("/api/v2/admin/business-ai/spend"), "business");
  assert.equal(areaOfApi("/api/admin/something-new"), "unlisted");
  assert.equal(areaOfPage("/admin/library/law"), "content");
  assert.equal(areaOfPage("/admin"), "always");
  assert.equal(areaOfPage("/admin/code?file=x"), "developer");
  // Every admin section in the code is in an area (a new one must be added to src/adminAccess.js).
  const srcRoot = fileURLToPath(new URL("../src", import.meta.url));
  const found = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(js|mjs)$/.test(entry.name)) for (const m of readFileSync(p, "utf8").matchAll(/"(\/api\/admin\/[a-z0-9-]+)/g)) found.add(m[1]);
    }
  };
  walk(srcRoot);
  const src = [...found].sort();
  assert.ok(src.length > 50);
  assert.deepEqual(src.filter((p) => areaOfApi(p) === "unlisted"), []);
  const all = AREAS.flatMap((a) => a.api);
  assert.equal(all.length, new Set(all).size, "no API section is in two areas");
});

test("installing changes nothing: every administrator is a super admin until access is first saved", async () => {
  owner = await user("Ali Owner", true);
  second = await user("Bola Second", true);
  assert.equal((await owner.call("GET", "/api/me")).data.adminAccess.level, "super");
  assert.equal((await second.call("GET", "/api/me")).data.adminAccess.level, "super");
  assert.equal((await second.call("GET", "/api/admin/dev/traffic")).status, 200);
  assert.equal((await owner.call("GET", "/api/admin/access")).data.configured, false);
});

test("once saved, full admins lose Developer & keys; learners still can't get in", async () => {
  const r = await owner.call("PUT", `/api/admin/access/${second.id}`, { level: "full" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.configured, true);
  assert.equal(r.data.admins.find((a) => a.id === owner.id).level, "super", "the one who saved stays super admin");
  assert.equal((await second.call("GET", "/api/me")).data.adminAccess.level, "full");
  assert.equal((await second.call("GET", "/api/admin/occasions")).status, 200);
  const dev = await second.call("GET", "/api/admin/dev/traffic");
  assert.equal(dev.status, 403);
  assert.match(dev.data.error, /super admin only/);
  assert.equal((await second.call("GET", "/api/admin/access")).status, 403);
  assert.equal((await owner.call("GET", "/api/admin/dev/traffic")).status, 200);
  const learner = await user("Chidi Learner");
  assert.equal((await learner.call("GET", "/api/admin/reports/usage")).status, 403);
});

test("the super admin limits an administrator to chosen areas, and can't remove the last super admin", async () => {
  const list = (await owner.call("GET", "/api/admin/access")).data;
  assert.ok(list.areas.find((a) => a.id === "developer").superOnly);
  assert.deepEqual(list.admins.map((a) => a.level).sort(), ["full", "super"]);
  const bad = await owner.call("PUT", `/api/admin/access/${second.id}`, { level: "areas", areas: [] });
  assert.equal(bad.status, 400);
  const r = await owner.call("PUT", `/api/admin/access/${second.id}`, { level: "areas", areas: ["people", "developer"] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.admins.find((a) => a.id === second.id).areas, ["people"], "super-admin areas can't be given away");
  assert.equal((await second.call("GET", "/api/admin/occasions")).status, 200, "People & support");
  const blocked = await second.call("GET", "/api/admin/research/summary");
  assert.equal(blocked.status, 403);
  assert.match(blocked.data.error, /Research/);
  assert.deepEqual((await second.call("GET", "/api/me")).data.adminAccess.areas, ["people"]);
  // The last super admin stays.
  assert.equal((await owner.call("PUT", `/api/admin/access/${owner.id}`, { level: "full" })).status, 400);
  // Hand over: make the second a super admin, then the owner can step down.
  assert.equal((await owner.call("PUT", `/api/admin/access/${second.id}`, { level: "super" })).status, 200);
  assert.equal((await owner.call("PUT", `/api/admin/access/${owner.id}`, { level: "full" })).status, 200);
  assert.equal((await owner.call("GET", "/api/me")).data.adminAccess.level, "full");
  assert.equal((await second.call("PUT", `/api/admin/access/${owner.id}`, { level: "super" })).status, 200);
});

test("the usage report shows each person's tasks, calls, tokens and cost for the chosen dates", async () => {
  setCustomPrice("report-model", 1, 2); // $1 in, $2 out per million tokens
  const amina = await user("Amina Yusuf");
  const tunde = await user("Tunde Ade");
  const today = new Date().toISOString();
  const old = new Date(Date.now() - 90 * 86_400_000).toISOString();
  call(amina.id, "chat", "report-model", 1_000_000, 500_000, today);
  call(amina.id, "research-review", "report-model", 2_000_000, 1_000_000, today);
  call(amina.id, "chat", "report-model", 10, 10, today, 0);
  call(tunde.id, "solve", "report-model", 100_000, 0, today);
  call(tunde.id, "solve", "report-model", 5_000_000, 0, old); // outside the default 30 days
  // A Business AI call in the separate business database.
  mkdirSync(join(dataDir, "v2"), { recursive: true });
  const v2 = new DatabaseSync(join(dataDir, "v2", "v2.sqlite"));
  v2.exec("CREATE TABLE IF NOT EXISTS v2_business_ai_calls(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,purpose TEXT NOT NULL,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,cost_usd REAL NOT NULL DEFAULT 0,cost_ngn REAL NOT NULL DEFAULT 0,status TEXT NOT NULL,created_at INTEGER NOT NULL)");
  v2.prepare("INSERT INTO v2_business_ai_calls VALUES (?,?,?,?,?,?,?,?,?,?,?)").run("b1", tunde.id, "google", "biz-model", "pitch-deck", 10, 20, 0.5, 800, "ok", Date.now());
  v2.close();

  const r = await owner.call("GET", "/api/admin/reports/usage");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const a = r.data.users.find((u) => u.email === amina.email);
  const t = r.data.users.find((u) => u.email === tunde.email);
  assert.equal(a.calls, 3);
  assert.equal(a.failed, 1);
  assert.equal(a.input, 3_000_010);
  assert.ok(a.usd > 5.99 && a.usd < 6.01, `Amina: $2 for chat + $4 for the review (got ${a.usd})`);
  assert.deepEqual(a.tasks.map((x) => x.task), ["research-review", "chat"], "most expensive task first");
  assert.equal(t.calls, 2, "the 90-day-old call is outside the range; the business call is in");
  assert.equal(t.businessCalls, 1);
  assert.ok(t.tasks.some((x) => x.task === "business-pitch-deck" && x.ngn === 800));
  assert.equal(r.data.users[0].email, t.ngn > a.ngn ? tunde.email : amina.email, "highest cost first");
  assert.ok(!r.data.users.some((u) => u.email === owner.email), "people with no AI use are left out unless asked for");
  assert.ok((await owner.call("GET", "/api/admin/reports/usage?everyone=1")).data.users.some((u) => u.email === owner.email));
  assert.equal(r.data.totals.calls, 5);
  assert.ok(r.data.byTask.find((x) => x.task === "solve").people === 1);

  const wide = await owner.call("GET", `/api/admin/reports/usage?from=${old.slice(0, 10)}&to=${today.slice(0, 10)}&q=tunde`);
  assert.equal(wide.data.users.length, 1);
  assert.equal(wide.data.users[0].calls, 3);

  const csv = await owner.call("GET", "/api/admin/reports/usage.csv");
  assert.equal(csv.status, 200);
  assert.match(csv.type, /text\/csv/);
  assert.match(csv.disposition, /attachment; filename="simrah-usage-/);
  assert.match(csv.data, /Amina Yusuf/);
  assert.match(csv.data, /Simrah AI answers/, "task names in words");

  const one = await owner.call("GET", `/api/admin/reports/usage/user/${amina.id}`);
  assert.equal(one.status, 200);
  assert.equal(one.data.user.name, "Amina Yusuf");
  assert.equal(one.data.daily.length, 1);
  assert.equal(one.data.recent.length, 3);
  assert.ok(one.data.recent.some((c) => !c.ok));
});

test("dates are cleaned and spreadsheet formulas can't be smuggled in", () => {
  const r = reportRange({ from: "2026-02-10", to: "2026-01-01" });
  assert.equal(r.from, "2026-01-01");
  assert.equal(reportRange({ from: "bad" }).to, new Date().toISOString().slice(0, 10));
  assert.ok(Date.parse(reportRange({ from: "2000-01-01", to: "2026-01-01" }).from) >= Date.parse("2024-12-30"), "a year at most");
  const csv = usageCsv({ range: { from: "a", to: "b" }, users: [{ name: "=HYPERLINK(1)", email: "x", tasks: [] }] });
  assert.match(csv, /"'=HYPERLINK\(1\)"/);
});
