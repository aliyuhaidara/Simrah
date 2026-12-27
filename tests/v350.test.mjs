// v3.5: Simcut as an app inside Simrah: its switch, its optional AI (off until an administrator allows it), and working with no internet.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* a stand-in for the AI: it answers what the test tells it to, and keeps what it was asked */
const ASKED = []; let ANSWER = "{}";
const ai = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { ASKED.push(b); r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: ANSWER }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20 } })); }); });
await new Promise((ok) => ai.listen(0, "127.0.0.1", ok));
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v350-")), O = "https://study.example.com", root = new URL("..", import.meta.url).pathname, read = (p) => readFileSync(join(root, p), "utf8");
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: `http://127.0.0.1:${ai.address().port}`, AI_RETRY_PAUSE_MS: "0", APP_ORIGIN: O });
const { handle } = await import("../src/app.js"), { openDatabase, closeDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), { featureOn, saveFeatures } = await import("../src/control.js"), { ORDERS, SIMCUT_DAILY, cleanPlan } = await import("../src/simcut.js");
let srv, base, ada, bola;
async function person(email, name) {
  db.run("DELETE FROM auth_attempts"); const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  assert.equal(r.status, 200, await r.clone().text()); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), id = db.get("SELECT id FROM users WHERE email=?", email).id; db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "professional", onboarded: true }), id);
  return { id, row: () => db.get("SELECT * FROM users WHERE id=?", id), call: async (path, body) => { const x = await fetch(base + path, { method: body ? "POST" : "GET", headers: { cookie, origin: O, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: x.status, d: await x.json().catch(() => null) }; } };
}
before(async () => { openDatabase(); srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`; ada = await person("ada@example.com", "Ada Obi"); bola = await person("bola@example.com", "Bola Ade"); });
after(() => { srv.close(); srv.closeAllConnections?.(); ai.close(); ai.closeAllConnections?.(); closeDatabase(); rmSync(dataDir, { recursive: true, force: true }); });

test("Simcut is on for everyone and its AI is off: nothing is asked of the AI until an administrator allows it", async () => {
  const c = (await ada.call("/api/config")).d; assert.notEqual(c.features.simcut, false); assert.equal(c.features.simcutAi, false); assert.deepEqual(c.simcut, { hear: false, plan: false, words: false, read: false });
  for (const [p, b] of [["plan", { text: "make it nice" }], ["translate", { to: "ha", lines: ["Hello"] }], ["hear", { audio: "AAAA", mime: "audio/wav", lang: "en" }]]) { const r = await ada.call("/api/simcut/" + p, b); assert.equal(r.s, 403, p); assert.match(r.d.error || r.d.message || JSON.stringify(r.d), /works without it/); }
  assert.equal(ASKED.length, 0); assert.equal((await fetch(`${base}/api/simcut/plan`, { method: "POST", headers: { origin: O, "content-type": "application/json" }, body: "{}" })).status, 401);
  // given to one person from their own page
  db.run("UPDATE users SET access=? WHERE id=?", JSON.stringify({ features: { simcutAi: true } }), bola.id); assert.deepEqual((await bola.call("/api/config")).d.simcut, { hear: true, plan: true, words: true, read: false }); assert.equal((await ada.call("/api/config")).d.simcut.plan, false); db.run("UPDATE users SET access=NULL WHERE id=?", bola.id);
});
test("an order the AI works out holds only edits Simcut has, with values inside their bounds", async () => {
  saveFeatures({ simcutAi: true });
  ANSWER = JSON.stringify({ list: [{ do: "music", name: "calm" }, { do: "speed", k: 900 }, { do: "wipePhone" }, { do: "title", text: "" }, { do: "ratio", ratio: "2:7" }, { do: "range", a: 9, b: 4 }, { do: "trimend", s: "3", by: "x" }, { do: "constructor" }], lost: ["paint the sky", ""] });
  const r = await ada.call("/api/simcut/plan", { text: "Sa kida mai sanyi, sannan ka fenti sama", about: { seconds: 20, at: 3, clips: 2, chosen: "video", captions: 0, shape: "9:16", secret: "x" } }); assert.equal(r.s, 200, JSON.stringify(r.d));
  assert.deepEqual(r.d, { list: [{ do: "music", name: "calm" }, { do: "speed", k: 16 }, { do: "trimend", s: 3 }], lost: ["paint the sky"] });
  assert.match(ASKED.at(-1), /Sa kida mai sanyi/); assert.doesNotMatch(ASKED.at(-1), /secret|ada@example/i); assert.deepEqual(cleanPlan(null), { list: [], lost: [] });
  const acts = ["acts", "panels", "studio"].map((f) => read(`public/js/cut/${f}.js`)).join("\n"); for (const k of Object.keys(ORDERS)) assert.ok(new RegExp(`(^|[\\s{,.])["']?${k}["']?\\s*(:|=|\\()`, "m").test(acts), `Simcut can do "${k}"`);
  assert.equal((await ada.call("/api/simcut/plan", { text: "  " })).s, 400);
});
test("captions come back in the chosen language, line for line, or not at all", async () => {
  ANSWER = JSON.stringify({ lines: ["1. Barka da zuwa", "Kira mu yau"] }); const r = await ada.call("/api/simcut/translate", { to: "ha", lines: ["Welcome", "Call us today"] }); assert.deepEqual(r.d, { lines: ["Barka da zuwa", "Kira mu yau"] }); assert.match(ASKED.at(-1), /Hausa/);
  ANSWER = JSON.stringify({ lines: ["Barka"] }); assert.equal((await ada.call("/api/simcut/translate", { to: "yo", lines: ["Welcome you", "Call us now"] })).s, 502);
  assert.equal((await ada.call("/api/simcut/translate", { to: "xx", lines: ["Hi"] })).s, 400); assert.equal((await ada.call("/api/simcut/translate", { to: "ha", lines: [] })).s, 400);
});
test("speech is written down in the language that was chosen, Arabic, French, Swahili and Urdu too", async () => {
  ANSWER = "Bonjour à tous"; const audio = Buffer.alloc(4000, 7).toString("base64"); for (const [lang, name] of [["fr", "French"], ["ar", "Arabic"], ["sw", "Swahili"], ["ur", "Urdu"], ["yo", "Yoruba"], ["en", "English"]]) { const r = await ada.call("/api/simcut/hear", { audio, mime: "audio/webm", lang }); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.text, "Bonjour à tous"); assert.match(ASKED.at(-1), new RegExp(`The speaker talks ${name}`), lang); }
  assert.equal((await ada.call("/api/simcut/hear", { audio, mime: "video/mp4", lang: "en" })).s, 415, "no picture is taken");
});
test("a person has a daily share, and the switch closes the app and its AI together", async () => {
  const at = new Date().toISOString(), cols = db.all("PRAGMA table_info(ai_usage)").filter((c) => c.notnull && c.dflt_value === null && !c.pk).map((c) => c.name); for (let i = 0; i < SIMCUT_DAILY; i++) { const v = Object.fromEntries(cols.map((c) => [c, 0])); Object.assign(v, { user_id: bola.id, purpose: "simcut", created_at: at }); if ("model" in v) v.model = "x"; if ("provider" in v) v.provider = "x"; db.run(`INSERT INTO ai_usage (${Object.keys(v).join()}) VALUES (${Object.keys(v).map(() => "?").join()})`, ...Object.values(v)); }
  assert.equal((await bola.call("/api/simcut/plan", { text: "make it nice" })).s, 429);
  saveFeatures({ simcut: false }); assert.equal(featureOn("simcut", ada.row()), false); assert.equal((await ada.call("/api/simcut/plan", { text: "make it nice" })).s, 403); assert.deepEqual((await ada.call("/api/config")).d.simcut, { hear: false, plan: false, words: false, read: false }); saveFeatures({ simcut: true, simcutAi: false });
});
test("Simcut is listed wherever a person looks for an app, behind its own switch", async () => {
  const { switchFor } = await import("../public/js/appSwitches.js"), { SIMRAH_APPS } = await import("../public/js/simrahFeatures.js"), { route } = await import("../public/js/chat/intents.js");
  assert.equal(switchFor("/simcut"), "simcut"); assert.equal(switchFor("/simcut/edit/p1"), "simcut"); assert.ok(SIMRAH_APPS.some((a) => a.id === "simcut" && a.flag === "simcut"));
  assert.match(read("public/js/views/apps.js"), /\["simcut", "Simcut"/); assert.equal((read("public/js/views/homeHub.js").match(/"simcut"/g) || []).length >= 6, true); assert.match(read("public/js/views/adminFeatures.js"), /simcutAi/);
  for (const t of ["edit my video", "open simcut", "trim a video", "add music to my wedding video", "join two clips"]) assert.equal(route(t, { attachments: [] })?.kind, "open", t); for (const t of ["make a video about photosynthesis", "cut the budget"]) assert.notEqual(route(t, { attachments: [] })?.href, "/simcut", t);
  const page = await fetch(base + "/features/simcut"); assert.equal(page.status, 200); assert.match(await page.text(), /no watermark/);
});
test("the editor is not part of the first download, is kept once used, and comes along with an update", async () => {
  const m = await (await fetch(base + "/asset-manifest.json")).json(), mine = Object.keys(m.hashes).filter((f) => f.startsWith("/js/cut/")); assert.ok(mine.length >= 25); assert.deepEqual(m.files.filter((f) => f.startsWith("/js/cut/")).map((f) => f.slice(8)).sort(), ["caps.js", "dsp.js", "icons.js", "media.js", "model.js"], "only what Simrah Player needs (v3.6)"); for (const f of mine) assert.equal((await fetch(base + f)).status, 200, f);
  assert.match(read("public/sw.js"), /what this phone already had is\s*\n\s*\/\/ brought along/); assert.match(read("public/sw.js"), /mediapipe\|mediabunny/);
  const csp = (await fetch(base + "/")).headers.get("content-security-policy"); assert.match(csp, /worker-src[^;]*blob:/); assert.match(csp, /media-src[^;]*blob:/); assert.match((await fetch(base + "/vendor/mediabunny/mediabunny.min.mjs")).headers.get("content-type"), /javascript/);
});
