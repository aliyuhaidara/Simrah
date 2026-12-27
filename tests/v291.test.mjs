// v2.91: Simrah's voice survives a busy speech service, the scanner's page finding, languages, gist and better translations.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let aiCalls = [], ttsCalls = [], ttsFails = 0, aiReply = () => ({});
const readBody = async (q) => { const c = []; for await (const x of q) c.push(x); return Buffer.concat(c).toString(); };
const fake = createServer(async (q, r) => {
  const body = await readBody(q);
  if (q.url.includes("/text-to-speech/")) {
    const b = JSON.parse(body); ttsCalls.push(b);
    if (b.language_code === "ig") { r.writeHead(400, { "content-type": "application/json" }); return r.end(JSON.stringify({ detail: { status: "unsupported_language", message: "Model does not support language_code 'ig'." } })); }
    if (ttsFails > 0) { ttsFails--; r.writeHead(503); return r.end("busy"); }
    await new Promise((ok) => setTimeout(ok, 30)); r.writeHead(200, { "content-type": "audio/mpeg" }); return r.end(Buffer.alloc(400, 1));
  }
  aiCalls.push(body); r.writeHead(200, { "content-type": "application/json" });
  r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiReply(body)) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 5 } }));
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r)); const url = `http://127.0.0.1:${fake.address().port}`;
const dataDir = mkdtempSync(join(tmpdir(), "simrah-291-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "m", AI_API_KEY: "k", AI_BASE_URL: url, AI_RETRY_PAUSE_MS: "0", TTS_BASE_URL: url, ELEVENLABS_API_KEY: "x".repeat(32), HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js"); const { openDatabase, db } = await import("../src/db.js"); const { createInvite } = await import("../src/auth.js");
const V = await import("../src/voice.js"), L = await import("../src/learnLanguages.js"), T = await import("../src/translate.js"), P = await import("../public/js/learn/phrases.js");
let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; V.saveVoiceSettings({ provider: "elevenlabs", voice: "abcdef123456" }); });
after(() => { server.close(); fake.close(); rmSync(dataDir, { recursive: true, force: true }); });
async function learner() {
  let cookie = ""; const call = async (method, path, body) => { const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); const s = res.headers.get("set-cookie"); if (s) cookie = s.split(";")[0]; return { status: res.status, data: (res.headers.get("content-type") || "").includes("json") ? await res.json() : null }; };
  db.run("DELETE FROM auth_attempts"); const email = `u${Math.random().toString(16).slice(2)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Ada Obi", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  return { call, id: db.get("SELECT id FROM users WHERE email=?", email).id };
}

test("voice: Igbo is read without the code the service refuses; a busy moment is tried again; one line is made once", async () => {
  ttsCalls = []; const c = await V.speechClip("Kedu ka ị mere? Daalụ, nnọọ.", { lang: "ig" }); assert.ok(c); assert.equal(ttsCalls.length, 1); assert.equal(ttsCalls[0].model_id, "eleven_v4"); assert.equal(ttsCalls[0].language_code, undefined);
  ttsCalls = []; ttsFails = 2; assert.ok(await V.speechClip("Ina kwana lafiya?", { lang: "ha" })); assert.equal(ttsCalls.length, 3); assert.equal(ttsCalls[2].language_code, "ha");
  ttsCalls = []; await Promise.all([1, 2, 3].map(() => V.speechClip("The same line for three people."))); assert.equal(ttsCalls.length, 1);
  ttsFails = 9; await assert.rejects(V.speechClip("This one never comes.")); ttsFails = 0;
});
test("voice on the phone: rests briefly instead of switching off, and starts with a short piece", async () => {
  const C = await import("../public/js/voice.js");
  assert.equal(C.restFor(502, 1), 0); assert.equal(C.restFor(undefined, 2), 0); assert.ok(C.restFor(502, 3) <= 30000); assert.ok(C.restFor(429, 1) > 60000);
  const text = "Osmosis is the movement of water across a membrane. ".repeat(20), p = C.pieces(text); assert.ok(p[0].length <= 210, String(p[0].length)); assert.ok(p.length > 2); assert.equal(p.join(" ").replace(/\s+/g, " ").trim(), text.trim());
});
test("scanner: the outline is moved onto the paper's real edges", async () => {
  const { detectPage, refineQuad } = await import("../public/js/docs/detect.js"); const w = 300, h = 400, real = [[61.5, 52], [244, 60], [236, 351], [50, 339]];
  const inside = (x, y) => real.every(([ax, ay], i) => { const [bx, by] = real[(i + 1) % 4]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0; });
  const g = new Float32Array(w * h), rgba = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = inside(x, y) ? 225 - x * 0.1 : 70 + ((x * 7 + y * 13) % 9), i = y * w + x; g[i] = v; rgba.set([v, v, v, 255], i * 4); }
  const off = (q) => Math.max(...q.map((p, i) => Math.hypot(p[0] - real[i][0], p[1] - real[i][1])));
  const rough = real.map(([x, y], i) => [x + [5, -4, 4, -5][i], y + [4, 5, -4, -5][i]]); assert.ok(off(refineQuad(g, w, h, rough)) < 1.8, String(off(refineQuad(g, w, h, rough)))); assert.equal(refineQuad(g, w, h, rough).sure, true); assert.ok(off(detectPage(rgba, w, h).quad) < 8);
  const flat = new Float32Array(w * h).fill(120); const same = refineQuad(flat, w, h, rough); assert.deepEqual([...same], rough); assert.ok(!same.sure);
});
test("languages: every built-in lesson is complete, and known phrases come back at once", () => {
  for (const code of Object.keys(P.LANGS)) { assert.ok(P.LANGS[code].proverbs.length >= 4); for (const u of P.UNITS) { const items = P.unitItems(code, u.id); assert.ok(items.length >= 8, `${code} ${u.id}`); assert.ok(items.every((x) => x.e && x.t)); assert.equal(new Set(items.map((x) => x.t)).size, items.length, `${code} ${u.id}`); if (code !== "pcm") assert.equal(items.length, u.en.length); } }
  for (const c of P.COURSES) assert.ok(T.LANGUAGES.some(([x]) => x === c.code), c.code);
  assert.equal(P.instant("good morning!", "yo").t, "Ẹ káàárọ̀"); assert.equal(P.instant("na gode", "en").t, "Thank you"); assert.equal(P.instant("the moon is big", "ha"), null); assert.equal(P.instant("thank you", "ig", "fr"), null);
  assert.equal(P.alike("e kaaro", "Ẹ káàárọ̀") > 0.8, true); assert.ok(P.alike("biko", "Daalụ") < 0.4);
});
test("progress from two phones is joined, and nonsense is dropped", async () => {
  const m = L.mergeProgress({ xp: 50, units: { greet: 2, food: 1 }, days: { "2026-01-01": 20 }, weak: ["Yes"] }, { xp: 30, units: { greet: 3, hack: 3 }, days: { "2026-01-02": 9, x: 5 }, weak: ["No", 4] });
  assert.deepEqual(m, { xp: 50, units: { greet: 3, food: 1 }, days: { "2026-01-01": 20, "2026-01-02": 9 }, weak: ["No"] });
  const u = await learner(); assert.equal((await u.call("PUT", "/api/translate/learn/yo", { xp: 12, units: { greet: 2 } })).data.xp, 12); assert.equal((await u.call("GET", "/api/translate/learn")).data.progress.yo.units.greet, 2); assert.equal((await u.call("PUT", "/api/translate/learn/zz", {})).status, 400);
});
test("a lesson in another language is written once for everyone; gist answers, corrects and has a daily limit", async () => {
  const a = await learner(), b = await learner(), unit = P.UNITS[0]; aiCalls = []; aiReply = () => ({ items: unit.en.map((e, i) => ({ t: `bonjour ${i}`, say: "bon-zhoor", note: "" })) });
  const [x, y] = await Promise.all([a, b].map((u) => u.call("POST", "/api/translate/unit", { lang: "fr", unit: "greet" }))); assert.equal(x.data.items.length, 8); assert.equal(y.status, 200); assert.equal(aiCalls.length, 1);
  assert.equal((await a.call("POST", "/api/translate/unit", { lang: "ha", unit: "greet" })).status, 400);
  aiReply = () => ({ reply: "Lafiya lau! Me ka ci yau?", meaning: "I'm fine! What did you eat today?", better: "Ina kwana", why: "That is the morning greeting.", suggest: [{ t: "Na ci shinkafa", e: "I ate rice" }] });
  const g = await a.call("POST", "/api/translate/gist", { lang: "ha", topic: "free", level: "new", messages: [{ role: "user", content: "good morning" }] }); assert.equal(g.status, 200); assert.equal(g.data.better, "Ina kwana"); assert.equal(g.data.suggest[0].e, "I ate rice"); assert.equal(typeof g.data.left, "number");
  for (let i = 0; i < g.data.left; i++) db.run("INSERT INTO language_gist (user_id, lang, created_at) VALUES (?,?,?)", a.id, "ha", new Date().toISOString());
  assert.equal((await a.call("POST", "/api/translate/gist", { lang: "ha", messages: [] })).status, 402);
});
test("translate: respect is asked for, other ways and words come back, and Yoruba without its marks is asked for again", async () => {
  const u = await learner(); aiCalls = []; let n = 0;
  aiReply = () => ({ detected: "English", original: "x", translation: n++ ? "Ẹ jọ̀wọ́, ẹ jẹ́ kí a pàdé ní ọjà ní ọ̀la ní aago mẹ́wàá" : "E jowo, e je ki a pade ni oja ni ola ni aago mewaa", others: [{ t: "Ẹ jẹ́ ká pàdé", when: "shorter" }], words: [["ọjà", "market"], ["bad"]] });
  const r = await u.call("POST", "/api/translate", { text: "Please let us meet at the market tomorrow at ten", to: "yo", style: "polite" }); assert.match(r.data.translation, /jọ̀wọ́/); assert.equal(aiCalls.length, 2); assert.match(aiCalls[0], /elder/); assert.deepEqual(r.data.words, [["ọjà", "market"]]); assert.equal(r.data.others.length, 1);
  assert.equal((await u.call("POST", "/api/translate", { text: "Please let us meet at the market tomorrow at ten", to: "yo", style: "polite" })).data.cached, true); assert.equal(aiCalls.length, 2);
  assert.equal(T.bare("short", "yo"), false); assert.equal(T.bare("a long enough english looking sentence with no marks at all", "ha"), false);
});
