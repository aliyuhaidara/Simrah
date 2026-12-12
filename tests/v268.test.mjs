// v2.68: Own image server. Image Studio draws with a self-hosted LocalAI (OpenAI-compatible) or Stable Diffusion
// WebUI (Forge / AUTOMATIC1111) server, is logged as provider "own", and costs the administrator's estimate.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v268-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";

const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { ownImage, ownImageCheck, ownUrlProblem, ownImageSettings, ownVideo, ownImageBusy } = await import("../src/ownImage.js");
const { videoEnabled, saveVideoSettings } = await import("../src/aiVideo.js");
const { callCost } = await import("../src/cost.js");
const { GROUPS } = await import("../src/services.js");

// A 1×1 PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(64)]);
const seen = [];
let fail = false;
const gpu = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  seen.push({ path: req.url, auth: req.headers.authorization || "", body: body ? JSON.parse(body) : null });
  res.setHeader("content-type", "application/json");
  if (fail) { res.statusCode = 500; return res.end(JSON.stringify({ error: { message: "out of memory" } })); }
  if (req.url === "/slow/v1/images/generations") { await new Promise((r) => setTimeout(r, 300)); return res.end(JSON.stringify({ data: [{ b64_json: PNG }] })); }
  if (req.url === "/v1/images/generations") return res.end(JSON.stringify({ data: [{ b64_json: PNG }] }));
  if (req.url === "/link/v1/images/generations") return res.end(JSON.stringify({ data: [{ url: "/generated/a.png" }] }));
  if (req.url === "/generated/a.png") { res.setHeader("content-type", "image/png"); return res.end(Buffer.from(PNG, "base64")); }
  if (req.url === "/video") { res.setHeader("content-type", "video/mp4"); return res.end(MP4); }
  if (req.url === "/json/video") return res.end(JSON.stringify({ data: [{ b64_json: MP4.toString("base64") }] }));
  if (req.url === "/sdapi/v1/txt2img") return res.end(JSON.stringify({ images: [PNG] }));
  res.statusCode = 404; res.end("{}");
});
let server, base, gpuUrl;
before(async () => {
  openDatabase();
  await new Promise((r) => gpu.listen(0, "127.0.0.1", r));
  gpuUrl = `http://127.0.0.1:${gpu.address().port}`;
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); gpu.close(); rmSync(dataDir, { recursive: true, force: true }); for (const k of Object.keys(process.env)) if (k.startsWith("OWN_")) delete process.env[k]; });

const setOwn = (o) => { for (const k of Object.keys(process.env)) if (k.startsWith("OWN_")) delete process.env[k]; Object.assign(process.env, o); };

test("addresses: https anywhere, http only on this machine", () => {
  assert.equal(ownUrlProblem("https://gpu.example.com/v1"), true);
  assert.equal(ownUrlProblem("http://127.0.0.1:8080/v1"), true);
  assert.match(ownUrlProblem("http://10.0.0.5/v1"), /https/);
  assert.match(ownUrlProblem("not a url"), /full address/);
  assert.ok(GROUPS.find((g) => g.id === "own-ai").fields.some((f) => f.key === "OWN_IMAGE_URL"));
});

test("LocalAI (OpenAI-compatible): asks for b64 with the model, size and steps; follows a same-server link", async () => {
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: `${gpuUrl}/v1`, OWN_IMAGE_KEY: "k1", OWN_IMAGE_MODEL: "flux.1-schnell", OWN_IMAGE_SIZE: "512x512" });
  const pic = await ownImage({ prompt: "a mango" });
  assert.match(pic, /^data:image\/png;base64,/);
  const call = seen.at(-1);
  assert.equal(call.path, "/v1/images/generations");
  assert.equal(call.auth, "Bearer k1");
  assert.deepEqual([call.body.model, call.body.size, call.body.response_format, call.body.step], ["flux.1-schnell", "512x512", "b64_json", 4]);
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: `${gpuUrl}/link/v1` });
  assert.match(await ownImage({ prompt: "a mango" }), /^data:image\/png;base64,/);
  assert.equal(seen.at(-1).path, "/generated/a.png");
});

test("Forge / AUTOMATIC1111: txt2img with size and steps", async () => {
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: gpuUrl, OWN_IMAGE_KIND: "a1111", OWN_IMAGE_STEPS: "20", OWN_IMAGE_SIZE: "768x768" });
  assert.match(await ownImage({ prompt: "a mango" }), /^data:image\/png;base64,/);
  const call = seen.at(-1);
  assert.equal(call.path, "/sdapi/v1/txt2img");
  assert.deepEqual([call.body.width, call.body.height, call.body.steps], [768, 768, 20]);
  assert.equal(call.auth, "");
});

test("the admin Test draws a picture, and explains a failure", async () => {
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: `${gpuUrl}/v1` });
  const ok = await ownImageCheck();
  assert.equal(ok.ok, true);
  assert.match(ok.image, /^data:image\/png/);
  fail = true;
  const bad = await ownImageCheck();
  fail = false;
  assert.equal(bad.ok, false);
  assert.match(bad.message, /out of memory/);
});

test("Image Studio uses the own server with no paid AI at all; logged as own, costed at the estimate", async () => {
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: `${gpuUrl}/v1`, OWN_IMAGE_MODEL: "flux.1-schnell", OWN_IMAGE_USD: "0.002" });
  let cookie = "";
  const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email: "a@example.com", name: "Ada", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  cookie = r.headers.get("set-cookie").split(";")[0];
  const res = await fetch(base + "/api/image-studio/create", { method: "POST", headers: { origin: base, cookie, "content-type": "application/json" }, body: JSON.stringify({ prompt: "a mango on a table" }) });
  const out = await res.json();
  assert.equal(res.status, 200, JSON.stringify(out));
  assert.match(out.imageDataUrl, /^data:image\/png;base64,/);
  assert.equal(out.model, "own:flux.1-schnell");
  const row = db.get("SELECT provider, model, image_count, ok FROM ai_usage ORDER BY rowid DESC LIMIT 1");
  assert.deepEqual({ ...row }, { provider: "own", model: "own:flux.1-schnell", image_count: 1, ok: 1 });
  const c = callCost({ model: row.model, image_count: 1 });
  assert.equal(c.priced, true);
  assert.ok(Math.abs(c.usd - 0.002) < 1e-9, JSON.stringify(c));
  assert.equal(ownImageSettings().usd, 0.002);
});

test("own video server: a raw MP4 or a base64 clip; switches AI video on without a Google key, still capped", async () => {
  setOwn({ OWN_VIDEOS: "1", OWN_VIDEO_URL: `${gpuUrl}/video`, OWN_VIDEO_MODEL: "wan2.2-ti2v-5b", OWN_IMAGE_KEY: "k2" });
  const clip = await ownVideo({ prompt: "a boat on a river", aspect: "9:16" });
  assert.equal(clip.subarray(4, 8).toString(), "ftyp");
  const call = seen.at(-1);
  assert.deepEqual([call.body.model, call.body.width, call.body.height, call.auth], ["wan2.2-ti2v-5b", 480, 832, "Bearer k2"]);
  setOwn({ OWN_VIDEOS: "1", OWN_VIDEO_URL: `${gpuUrl}/json/video` });
  assert.equal((await ownVideo({ prompt: "a boat" })).subarray(4, 8).toString(), "ftyp");
  assert.equal(videoEnabled(), false); // the administrator still has to switch AI video on
  saveVideoSettings({ on: true });
  assert.equal(videoEnabled(), true);
  setOwn({});
  assert.equal(videoEnabled(), !!process.env.GOOGLE_AI_API_KEY);
});

test("a small server draws one picture at a time; a second request is turned away while it works", async () => {
  setOwn({ OWN_IMAGES: "1", OWN_IMAGE_URL: `${gpuUrl}/slow/v1` });
  assert.equal(ownImageBusy(), false);
  const first = ownImage({ prompt: "a mango" });
  assert.equal(ownImageBusy(), true);
  await first;
  assert.equal(ownImageBusy(), false);
  process.env.OWN_IMAGE_PARALLEL = "2";
  const a = ownImage({ prompt: "a" });
  assert.equal(ownImageBusy(), false);
  await a;
});
