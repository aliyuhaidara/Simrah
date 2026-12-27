// v3.4: user IDs in the order people joined, alerts that open in the app, the link card an administrator chooses, smaller files,
// switches that show when they are on, and the packages the phone needs.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v340-")), O = "https://study.example.com", root = new URL("..", import.meta.url).pathname, read = (p) => readFileSync(join(root, p), "utf8");
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", APP_ORIGIN: O });
const { handle } = await import("../src/app.js"), { openDatabase, closeDatabase, db, memberId, memberNoOf } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), { alertAdmins } = await import("../src/notify/alerts.js"), { openIncident, closeIncident } = await import("../src/notify/incidents.js");
let srv, base, admin, ada; const F = join(dataDir, "studyloop.sqlite");
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
async function person(email, name) {
  db.run("DELETE FROM auth_attempts"); const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({ maxUses: 1 }), accept: true }) });
  assert.equal(r.status, 200, await r.clone().text()); return jar(r);
}
const call = async (who, m, p, body) => { const r = await fetch(base + p, { method: m, headers: { cookie: who || "", origin: O, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json().catch(() => null) }; };
before(async () => {
  // a site from before 3.4: accounts saved out of order, one of them deleted since
  openDatabase(); for (const [id, at] of [["u-c", "2026-03-01T10:00:00.000Z"], ["u-a", "2025-01-05T08:30:00.000Z"], ["u-b", "2025-01-05T08:31:00.000Z"]]) db.run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)", id, id + "@example.com", id, "x", at);
  db.run("DROP TRIGGER users_member_no"); db.run("DROP INDEX users_member_no"); db.run("ALTER TABLE users DROP COLUMN member_no"); db.run("DROP TABLE member_count"); closeDatabase(); openDatabase();
  srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`;
  admin = await person("admin@example.com", "Musa Admin"); db.run("UPDATE users SET role='admin' WHERE email='admin@example.com'"); ada = await person("ada@example.com", "Ada Obi");
});
after(() => { srv.close(); srv.closeAllConnections?.(); closeDatabase(); rmSync(dataDir, { recursive: true, force: true }); });

test("user IDs follow the date and time people registered, and a number is never used twice", async () => {
  const no = (id) => db.get("SELECT member_no n FROM users WHERE id=?", id).n; assert.deepEqual(["u-a", "u-b", "u-c"].map(no), [1, 2, 3]);
  const me = (await call(ada, "GET", "/api/me")).d; assert.equal((me.user || me).userId, "SIM-00005"); assert.equal(db.get("SELECT member_no n FROM users WHERE email='admin@example.com'").n, 4);
  db.run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u-z','z@example.com','Z','x','2026-12-27T00:00:00.000Z')"); assert.equal(no("u-z"), 6); db.run("DELETE FROM users WHERE id='u-z'");
  db.run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u-y','y@example.com','Y','x','2026-12-27T00:01:00.000Z')"); assert.equal(no("u-y"), 7);
  closeDatabase(); openDatabase(); assert.deepEqual(["u-a", "u-b", "u-c", "u-y"].map(no), [1, 2, 3, 7], "starting again changes nothing");
  assert.equal(memberId(42), "SIM-00042"); assert.equal(memberId(123456), "SIM-123456"); assert.deepEqual(["SIM-00042", "sim 42", "42", "Musa"].map(memberNoOf), [42, 42, 42, -1]);
  const found = (await call(admin, "GET", "/api/admin/emails/people?q=SIM-00005")).d; assert.ok(JSON.stringify(found).includes("ada@example.com"));
});
test("an administrator opens an alert in the app and sees all of it; nobody else can", async () => {
  await alertAdmins("error", { title: "A server error", lines: ["GET /api/packs/12 failed: something was undefined", { list: ["first thing", "second thing"] }], facts: [["Where", "The lesson page"], ["Times", "3"]] });
  const l = (await call(admin, "GET", "/api/admin/alerts?show=all")).d, a = l.alerts.find((x) => x.title === "A server error"); assert.ok(a);
  const one = await call(admin, "GET", "/api/admin/alerts/" + a.id); assert.equal(one.s, 200); assert.match(JSON.stringify(one.d.lines), /packs\/12[\s\S]*second thing/); assert.deepEqual(one.d.facts, [["Where", "The lesson page"], ["Times", "3"]]);
  assert.equal((await call(ada, "GET", "/api/admin/alerts/" + a.id)).s, 403); assert.equal((await call("", "GET", "/api/admin/alerts/" + a.id)).s, 401);
  const bell = db.get("SELECT n.url FROM notifications n JOIN users u ON u.id=n.user_id WHERE u.email='admin@example.com' AND n.title LIKE '%server error%'"); assert.equal(bell.url, "/admin/alerts/" + a.id, "the bell opens the alert itself");
  await openIncident("mail", { title: "Email isn't going out", detail: "535 authentication failed", href: "/admin/emails" }); const now1 = (await call(admin, "GET", "/api/admin/alerts?show=now")).d.alerts.find((x) => /Email isn't/.test(x.title)); assert.ok(now1);
  assert.match(JSON.stringify((await call(admin, "GET", "/api/admin/alerts/" + now1.id)).d), /535 authentication failed/);
  await call(admin, "POST", "/api/admin/alerts/" + now1.id, { done: true }); assert.ok(!(await call(admin, "GET", "/api/admin/alerts?show=now")).d.alerts.some((x) => x.id === now1.id)); await closeIncident("mail");
});
test("the link card an administrator chooses is the one a shared link shows", async () => {
  const page = async () => /<meta property="og:image" content="([^"]+)"/.exec(await (await fetch(base + "/", { headers: { "user-agent": "WhatsApp/2.23" } })).text())[1];
  const v = (await call(admin, "GET", "/api/admin/link-card")).d; assert.ok(v.cards.length >= 5); for (const c of v.cards) assert.ok(existsSync(join(root, "public", c.path.split("?")[0])), c.path);
  assert.match(await page(), /apps-v340\.jpg/); assert.equal((await call(admin, "PUT", "/api/admin/link-card", { use: "work", title: "Run your office" })).s, 200); assert.match(await page(), /work-v340\.jpg/);
  assert.match(await (await fetch(base + "/")).text(), /og:title" content="[^"]*Run your office/);
  assert.equal((await call(admin, "PUT", "/api/admin/link-card", { use: "nothing" })).s, 400); assert.equal((await call(ada, "PUT", "/api/admin/link-card", { use: "wide" })).s, 403); assert.equal((await call(admin, "POST", "/api/admin/link-card/picture", { image: "data:text/html;base64,PGI+" })).s, 400);
  await call(admin, "PUT", "/api/admin/link-card", { use: "wide", title: "" });
});
test("smaller files: a ZIP made here opens as it was", async () => {
  await import("../public/js/docs/squeeze.js"); const Z = globalThis.HSQ, txt = "Kano ₦5,000 ƙ ".repeat(2000), z = await Z.zip([{ name: "a.txt", data: new TextEncoder().encode(txt) }, { name: "b.txt", data: new TextEncoder().encode("second") }]);
  const file = z instanceof Blob ? z : new Blob([z]); assert.ok(file.size < txt.length / 10); const L = await Z.open(file); assert.deepEqual(L.map((x) => x.name), ["a.txt", "b.txt"]); assert.equal(await (await L[0].blob()).text(), txt);
});
test("a switch that is on is lit, and every new page is on the map of the app", () => {
  const css = read("public/css/craft.css"); for (const x of [".switch input:checked", ".af-sw:checked", ".ar-sw.on", ".sw-plain:checked"]) assert.ok(css.includes(x), x);
  const main = read("public/js/main.js"); for (const p of ["/admin/alerts", "/admin/mind", "/admin/storage"]) assert.ok(main.includes(`"${p}"`), p); assert.match(read("public/js/views/docs.js"), /\/docs\/compress/);
  const man = read("public/index.html"); assert.match(man, /v340\.css/);
});
