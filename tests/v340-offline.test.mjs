// v3.4 Simrah with no internet: changes are kept, shown at once, sent once when it is back, and pages are fetched ahead.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "simrah-offline-")); process.env.DATA_DIR = dir; process.env.NODE_ENV = "test";
const { closeDatabase, db, now, openDatabase } = await import("../src/db.js"); openDatabase();
const once = await import("../src/offlineOnce.js");
after(() => { closeDatabase(); rmSync(dir, { recursive: true, force: true }); });

/* ---------- a small phone: storage, saved copies and a line that can drop ---------- */
const stores = { items: new Map(), ids: new Map() }; let next = 1;
const later = (fn) => queueMicrotask(() => queueMicrotask(fn));
globalThis.indexedDB = { open() { const r = { result: { transaction(name) {
  const m = stores[name], t = { objectStore: () => ({ getAll: () => ({ result: structuredClone([...m.values()]) }), getAllKeys: () => ({ result: [...m.keys()] }), delete: (k) => (m.delete(k), {}), clear: () => (m.clear(), {}),
    put: (v, k) => { const key = k ?? (v.n ??= next++); m.set(key, structuredClone(v)); return { result: key }; } }) }; later(() => t.oncomplete?.()); return t; } } }; later(() => r.onsuccess()); return r; } };
const kv = new Map(); globalThis.localStorage = { getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, String(v)), removeItem: (k) => kv.delete(k) };
const saved = new Map(), abs = (k) => new URL(typeof k === "string" ? k : k.url, "https://simrah.test").href;
globalThis.caches = { open: async () => ({ keys: async () => [...saved.keys()].map((url) => ({ url })), match: async (k) => saved.get(abs(k))?.clone(), put: async (k, r) => void saved.set(abs(k), r), delete: async (k) => saved.delete(abs(k)) }) };
globalThis.window = Object.assign(new EventTarget(), {}); globalThis.CustomEvent ??= class extends Event { constructor(t, o) { super(t); this.detail = o?.detail; } };
const line = { on: true }; Object.defineProperty(globalThis, "navigator", { configurable: true, value: { get onLine() { return line.on; }, userAgent: "test" } });
const copy = (path, data) => saved.set(abs(path), new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } }));
const shown = async (path) => (await saved.get(abs(path)).clone().json());
const O = await import("../public/js/outbox.js");
let calls = []; const server = (answer) => { calls = []; globalThis.fetch = async (path, o = {}) => { calls.push({ path, method: o.method || "GET", id: o.headers?.["x-offline-id"], at: o.headers?.["x-offline-at"], body: o.body && JSON.parse(o.body) }); const [status, data] = (await answer(path, o)) || [200, { ok: true }]; return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } }); }; };

test("a change made offline shows at once, and is sent in order with its real id", async () => {
  copy("/api/chef/shopping", { list: [] });
  const a = await O.keepForLater("POST", "/api/chef/shopping", { items: [{ item: "Rice" }] }), id = a.list[0].id; assert.match(id, /^local-/); assert.equal(a.offline, true);
  await O.keepForLater("PATCH", `/api/chef/shopping/${id}`, { done: true }); assert.equal((await shown("/api/chef/shopping")).list[0].done, true); assert.equal(O.waiting(), 2);
  server((p, o) => (o.method === "POST" ? [200, { list: [{ id: "sh_1", item: "Rice" }] }] : null));
  const r = await O.sendAll(); assert.equal(r.sent, 2); assert.equal(O.waiting(), 0);
  assert.deepEqual(calls.filter((c) => c.method !== "GET").map((c) => [c.method, c.path]), [["POST", "/api/chef/shopping"], ["PATCH", "/api/chef/shopping/sh_1"]]); assert.ok(calls[0].id && calls[0].at);
});
test("a line that drops or a busy server keeps everything; a refusal is kept with its reason", async () => {
  await O.keepForLater("POST", "/api/focus", { minutes: 25 }); await O.keepForLater("POST", "/api/wellbeing/mood", { mood: "okay" });
  globalThis.fetch = async () => { throw new TypeError("no line"); }; assert.equal((await O.sendAll()).stop, "offline"); assert.equal(O.waiting(), 2);
  server(() => [503, {}]); assert.equal((await O.sendAll()).stop, "server"); assert.equal(O.waiting(), 2);
  server(() => [401, {}]); assert.equal((await O.sendAll()).stop, "signin"); assert.equal(O.waiting(), 2, "signed out: they wait for the next sign-in");
  server((p) => (p === "/api/focus" ? [400, { error: "A focus session is between 1 and 120 minutes." }] : null)); await O.sendAll();
  const left = await O.list(); assert.equal(left.length, 1); assert.match(left[0].failed, /between 1 and 120/); assert.equal(O.turned(), 1);
  server(() => null); await O.again(left[0].n); assert.equal(O.waiting(), 0);
});
test("the same setting changed twice is sent once, and something made and removed offline is never sent", async () => {
  copy("/api/career/cgpa", {}); const c = (grade) => ({ cgpa: { scale: "5", semesters: [{ name: "One", courses: [{ code: "MTH101", units: 3, grade }] }] } });
  await O.keepForLater("PUT", "/api/career/cgpa", c("B")); const r = await O.keepForLater("PUT", "/api/career/cgpa", c("A")); assert.equal(r.summary.cgpa, 5); assert.equal(O.waiting(), 1);
  copy("/api/faith/notes", { notes: [] }); const n = await O.keepForLater("POST", "/api/faith/notes", { title: "Sunday", body: "Grace" }); assert.equal(O.waiting(), 2);
  await O.keepForLater("DELETE", `/api/faith/notes/${n.notes?.[0]?.id || n.id}`); assert.equal(O.waiting(), 1); assert.equal((await shown("/api/faith/notes")).notes.length, 0);
  server(() => null); await O.sendAll(); assert.equal(calls.filter((x) => x.method !== "GET").length, 1); assert.equal(calls[0].body.cgpa.semesters[0].courses[0].grade, "A");
});
test("what needs the internet is refused, never pretended", async () => {
  for (const [m, p] of [["POST", "/api/chef/ask"], ["POST", "/api/billing/checkout"], ["POST", "/api/me/password"], ["DELETE", "/api/packs/1"]]) assert.equal(await O.keepForLater(m, p, {}), undefined, p);
  await O.keepForLater("POST", "/api/focus", { minutes: 5 }); await O.clearOutbox(); assert.equal(O.waiting(), 0); assert.equal((await O.list()).length, 0);
});

/* ---------- the server's side ---------- */
test("the server applies a repeated change once, and dates it when it was made", async () => {
  const req = (id, at, method = "POST") => ({ method, headers: { "x-offline-id": id, "x-offline-at": at } }), id = "a".repeat(32), two = new Date(Date.now() - 2 * 864e5).toISOString();
  assert.equal(once.offlineId(req(id, two)), id); assert.equal(once.offlineId(req("short", two)), null); assert.equal(once.offlineId(req(id, two, "GET")), null);
  assert.equal(once.doneAt(req(id, two)), two); assert.equal(once.doneAt(req(id, "2020-01-01")), null); assert.equal(once.doneAt(req(id, new Date(Date.now() + 864e5).toISOString())), null); assert.equal(once.doneAt({ method: "POST", headers: {} }), null);
  assert.equal(once.answered("u1", id), null); once.remember("u1", id, { list: [1] }); once.remember("u1", id, { list: [2] }); assert.deepEqual(once.answered("u1", id), { answer: { list: [1] } }); assert.equal(once.answered("u2", id), null, "another person's id is their own");
  db.run("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ('u1','u1@example.test','Test','x','learner',?)", now());
  const W = await import("../src/wellbeing.js"), { localDay } = await import("../src/study.js");
  W.saveMood("u1", "tired", null, two); assert.equal(db.get("SELECT day FROM moods WHERE user_id='u1'").day, localDay(new Date(two))); assert.equal(W.moodToday("u1"), null);
  W.logFocus("u1", { minutes: 25, at: two }); const f = db.get("SELECT started_at, created_at FROM focus_sessions WHERE user_id='u1'"); assert.equal(f.created_at, two); assert.equal(Date.parse(two) - Date.parse(f.started_at), 25 * 60_000);
});
test("every page fetched ahead only reads: a GET route exists for each, and the worker sends with Simrah closed", () => {
  const ready = readFileSync("public/js/offlineReady.js", "utf8"), list = [...new Set([...ready.matchAll(/["`](\/api\/[^"`$?]+)/g)].map((m) => m[1].replace(/\/$/, "")))]; assert.ok(list.length > 45, String(list.length));
  const routes = ["src", "src/routes"].flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => readFileSync(`${d}/${f}`, "utf8"))).join("\n");
  for (const p of list) assert.ok(/^\/api\/(pro|faith)\b/.test(p) /* their routes are made by a helper */ || routes.includes(`.get("${p}"`) || routes.includes(`.get("${p}/:`), p);
  const sw = readFileSync("public/sw.js", "utf8"); assert.match(sw, /importScripts\("\/js\/outboxSend\.js\?v=" \+ VERSION\)/); assert.match(sw, /addEventListener\("sync"/);
});
