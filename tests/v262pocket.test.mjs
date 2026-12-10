// v2.62: Pocket Simrah: the on-phone model's file is kept and served by the app (byte ranges), the download is checked, and the
// phone decides what is a good fit for a small model.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v262-"));
Object.assign(process.env, { DATA_DIR: dataDir });
const P = await import("../src/pocket.js");
const { FEATURES } = await import("../src/control.js");
const { registerPocket } = await import("../src/routes/pocket.js");
const { pocketFits } = await import("../public/js/pocket/fit.js").catch(() => ({ pocketFits: null }));

after(() => rmSync(dataDir, { recursive: true, force: true }));

test("the model switch is off by default and the status says what is on the server", () => {
  assert.equal(FEATURES.pocketAi.off, true);
  assert.equal(P.pocketStatus().ready, false);
  mkdirSync(P.pocketDir(), { recursive: true });
  writeFileSync(P.pocketFile(), Buffer.concat([Buffer.from("GGUF"), Buffer.alloc(100)])); // a real header but far too small
  assert.equal(P.pocketStatus().ready, false, "too small to be a language model");
  writeFileSync(P.pocketFile(), Buffer.concat([Buffer.from("<html>"), Buffer.alloc(P.POCKET_MODEL.minBytes)]));
  assert.equal(P.pocketStatus().ready, false, "not a GGUF file (an error page, say)");
  writeFileSync(P.pocketFile(), Buffer.concat([Buffer.from("GGUF"), Buffer.alloc(P.POCKET_MODEL.minBytes)]));
  const s = P.pocketStatus(); assert.equal(s.ready, true); assert.equal(s.bytes, P.POCKET_MODEL.minBytes + 4);
});

test("only https downloads of a model file from a real host are accepted", () => {
  assert.match(P.safeModelUrl(P.POCKET_MODEL.url), /^https:\/\/huggingface\.co\//);
  assert.ok(P.safeModelUrl("https://example.com/models/tiny.gguf"));
  for (const bad of ["http://example.com/a.gguf", "https://example.com/readme.html", "https://127.0.0.1/a.gguf", "https://localhost/a.gguf", "https://10.0.0.5/a.gguf", "https://intranet.internal/a.gguf", "file:///etc/passwd", "not a url"]) assert.throws(() => P.safeModelUrl(bad), undefined, bad);
});

/* the routes, with a stand-in for the sign-in and the feature switch */
let server, base, on = true;
before(async () => {
  const handlers = new Map(), router = { get: (p, f) => handlers.set(`GET ${p}`, f), post: (p, f) => handlers.set(`POST ${p}`, f), delete: (p, f) => handlers.set(`DELETE ${p}`, f), put: () => {} };
  registerPocket(router, { requireUser: () => ({ id: "u1", role: "learner" }), requireAdmin: () => ({ id: "a1" }), adminLog: () => {} });
  server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const key = /^\/api\/pocket\/small\/[^/]+\/model\.gguf$/.test(url.pathname) ? "GET /api/pocket/small/:v/model.gguf" : url.pathname.match(/^\/api\/pocket\/[^/]+\/model\.gguf$/) ? "GET /api/pocket/:v/model.gguf" : `${req.method} ${url.pathname}`;
    const f = handlers.get(key);
    try { const out = await f({ req, res, url, params: { v: "1" } }); if (!res.writableEnded && out !== undefined) { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(out)); } }
    catch (e) { res.writeHead(e.status || 500, { "content-type": "application/json" }); res.end(JSON.stringify({ error: e.message })); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("the learner's status never says ready while the feature is off for them; the admin sees the file", async () => {
  const st = await (await fetch(`${base}/api/pocket/status`)).json();
  assert.equal(st.on, false, "off by default: nobody has it until an administrator switches it on");
  assert.equal(st.ready, false);
  const forbidden = await fetch(`${base}/api/pocket/7/model.gguf`);
  assert.equal(forbidden.status, 403); assert.match((await forbidden.json()).error, /isn't switched on/);
  const admin = await (await fetch(`${base}/api/admin/pocket`)).json();
  assert.equal(admin.ready, true); assert.equal(admin.licence, "Apache-2.0");
});

test("the phone can ask for the file in pieces and carry on after a cut-off", async () => {
  // switch the feature on for everyone through the real switch
  const { saveFeatures } = await import("../src/control.js").then((m) => ({ saveFeatures: m.saveFeatures }));
  const { openDatabase } = await import("../src/db.js"); openDatabase(); saveFeatures({ pocketAi: true });
  const st = await (await fetch(`${base}/api/pocket/status`)).json();
  assert.equal(st.on, true); assert.equal(st.ready, true);
  const head = await fetch(`${base}/api/pocket/7/model.gguf`, { headers: { range: "bytes=0-3" } });
  assert.equal(head.status, 206); assert.equal(Buffer.from(await head.arrayBuffer()).toString("latin1"), "GGUF");
  assert.match(head.headers.get("content-range"), /^bytes 0-3\/\d+$/);
  assert.match(head.headers.get("cache-control"), /max-age=31536000/);
  const tail = await fetch(`${base}/api/pocket/7/model.gguf`, { headers: { range: `bytes=${P.POCKET_MODEL.minBytes}-` } });
  assert.equal(tail.status, 206); assert.equal((await tail.arrayBuffer()).byteLength, 4);
  const miss = await fetch(`${base}/api/pocket/7/model.gguf`, { headers: { range: "bytes=99999999999-" } });
  assert.equal(miss.status, 416);
});

test("v2.63.5 the lighter model is a separate file with its own status and address", async () => {
  assert.equal(P.pocketStatus().models.small.ready, false);
  const r0 = await fetch(`${base}/api/pocket/small/7/model.gguf`); assert.equal(r0.status, 404, await r0.text());
  writeFileSync(P.pocketFileFor("small"), Buffer.concat([Buffer.from("GGUF"), Buffer.alloc(P.POCKET_MODELS.small.minBytes)]));
  const st = await (await fetch(`${base}/api/pocket/status`)).json();
  assert.equal(st.models.small.ready, true); assert.equal(st.models.big.ready, true); assert.equal(st.models.small.mb, 145);
  const head = await fetch(`${base}/api/pocket/small/7/model.gguf`, { headers: { range: "bytes=0-3" } });
  assert.equal(head.status, 206); assert.equal(Buffer.from(await head.arrayBuffer()).toString("latin1"), "GGUF");
  const bad = await fetch(`${base}/api/admin/pocket`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: "small", url: "http://example.com/a.gguf" }) });
  assert.equal(bad.status, 400);
  P.removePocket("small");
  assert.equal(P.pocketStatus().models.small.ready, false); assert.equal(P.pocketStatus().models.big.ready, true, "removing one keeps the other");
});

test("removing the model, and refusing a bad download address", async () => {
  const bad = await fetch(`${base}/api/admin/pocket`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: "http://example.com/a.gguf" }) });
  assert.equal(bad.status, 400);
  const gone = await (await fetch(`${base}/api/admin/pocket`, { method: "DELETE" })).json();
  assert.equal(gone.ready, false);
  const none = await fetch(`${base}/api/pocket/7/model.gguf`); assert.equal(none.status, 404);
});

test("the phone sends short, simple messages to the small model and keeps the rest for the AI", () => {
  assert.ok(pocketFits, "the engine loads without a browser");
  for (const t of ["explain inflation in two lines", "rewrite this politely: please send the notes", "what does ROI mean?", "give me a study tip"]) assert.equal(pocketFits(t), true, t);
  for (const t of ["write a detailed report on climate", "what is the latest news", "make slides about trade", "x".repeat(400), "solve this step by step"]) assert.equal(pocketFits(t), false, t);
  assert.equal(pocketFits("explain inflation", { files: 1 }), false); assert.equal(pocketFits("explain inflation", { web: true }), false);
});
