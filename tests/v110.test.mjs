// v1.1: the look a learner chooses (skin, wallpaper, layout) follows their account; the administrator sets the starting look;
// anything invalid is dropped rather than stored.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v110-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const look = await import("../public/js/look.js");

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
  return c;
}

test("cleanLook keeps only valid choices and always returns a safe look", () => {
  const l = look.cleanLook({ skin: "forest", wall: "dots", corners: "round", cards: "glass", density: "compact", text: "large", font: "classic", scrim: 400, c1: "#ABCDEF", a: "red", at: 12.9, evil: "<script>" });
  assert.deepEqual([l.skin, l.wall, l.corners, l.cards, l.density, l.text, l.font, l.scrim, l.c1, l.a, l.at], ["forest", "dots", "round", "glass", "compact", "large", "classic", 90, "#abcdef", "", 12]);
  assert.equal("evil" in l, false);
  assert.deepEqual(look.cleanLook({ skin: "nope", wall: "x", corners: "triangle" }), { ...look.DEFAULT_LOOK });
  assert.equal(look.cleanLook({ skin: "custom" }).skin, "ocean", "a custom skin needs its colour");
  assert.equal(look.cleanLook(null).skin, "ocean");
  const c = look.skinColours({ skin: "custom", c1: "#ffff00", a: "" });
  assert.ok(c.c1 !== "#ffff00", "a pale colour is darkened so white text stays readable");
});

test("a learner's look is saved to the account, cleaned, and comes back with them", async () => {
  const u = await user();
  const set = await u.call("PATCH", "/api/me", { profile: { look: { skin: "royal", wall: "aurora", cards: "glass", font: "friendly", at: 5, junk: 1, c1: "javascript:alert(1)" } } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  const cfg = (await u.call("GET", "/api/config")).data;
  const l = cfg.user.profile.look;
  assert.deepEqual([l.skin, l.wall, l.cards, l.font, l.c1], ["royal", "aurora", "glass", "friendly", ""]);
  assert.equal("junk" in l, false);
  // changing something else on the profile keeps the look
  await u.call("PATCH", "/api/me", { profile: { about: "I like maths" } });
  assert.equal((await u.call("GET", "/api/config")).data.user.profile.look.skin, "royal");
  // a bad look is dropped to defaults, never stored raw
  await u.call("PATCH", "/api/me", { profile: { look: { skin: "<b>", wall: 5 } } });
  assert.equal((await u.call("GET", "/api/config")).data.user.profile.look.skin, "ocean");
});

test("the administrator sets the starting look; visitors get it in the config; invalid choices are refused safely", async () => {
  const admin = await user(true);
  assert.equal((await client().call("GET", "/api/config")).data.look.skin, "ocean");
  const r = await admin.call("PUT", "/api/admin/control", { look: { skin: "forest", wall: "dots", corners: "round", cards: "glass", density: "cozy", font: "friendly" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const visitor = (await client().call("GET", "/api/config")).data.look;
  assert.deepEqual([visitor.skin, visitor.wall, visitor.corners, visitor.cards, visitor.font], ["forest", "dots", "round", "glass", "friendly"]);
  await admin.call("PUT", "/api/admin/control", { look: { skin: "unknown", wall: "photo" } });
  const after = (await client().call("GET", "/api/config")).data.look;
  assert.equal(after.skin, "ocean", "an unknown skin falls back");
  assert.equal(after.wall, "none", "a photo wallpaper can't be a default (it lives on one device)");
  const learner = await user();
  assert.equal((await learner.call("PUT", "/api/admin/control", { look: { skin: "rose" } })).status, 403);
});
