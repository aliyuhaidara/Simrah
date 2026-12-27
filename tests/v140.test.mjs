// v1.4: Simrah's wider knowledge — study methods, Nigerian exams, admin notes, and the questions she couldn't answer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v140-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", PORT: "0", HOST: "127.0.0.1" });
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
  return c;
}


const ask = async (c, message) => (await c.call("POST", "/api/assistant", { message })).data.content;

test("she answers study-method and Nigerian-exam questions with no AI", async () => {
  const c = await user();
  assert.match(await ask(c, "What is the best way to remember things? Is active recall good"), /Testing yourself|recall/i);
  assert.match(await ask(c, "How does JAMB UTME work and what is the score out of"), /400/);
  assert.match(await ask(c, "what do A1 to C6 mean in WAEC credit"), /credit/i);
  assert.match(await ask(c, "I get so nervous and anxious before exams"), /breathe|nervous/i);
});

test("troubleshooting answers cover payment trouble", async () => {
  const c = await user();
  assert.match(await ask(c, "I paid on paystack but my plan did not change"), /Paystack/);
});

test("an administrator's notes are used, and can be switched off", async () => {
  const a = await user(true);
  const put = await a.call("PUT", "/api/admin/settings", { knowledge: [{ title: "Saturday tutorial classes", keywords: "lessons weekend", text: "We hold free tutorials every Saturday at 10am in the Ikeja hall." }] });
  assert.equal(put.status, 200);
  const l = await user();
  assert.match(await ask(l, "do you have saturday tutorial classes"), /Ikeja hall/);
  await a.call("PUT", "/api/admin/settings", { knowledge: [{ title: "Saturday tutorial classes", text: "We hold free tutorials every Saturday at 10am in the Ikeja hall.", on: false }] });
  assert.doesNotMatch(await ask(l, "do you have saturday tutorial classes"), /Ikeja hall/);
});

test("questions she could not answer are logged without names, and can be dismissed", async () => {
  const l = await user();
  await ask(l, "does the zebrafish library offer quantum orchestras");
  await ask(l, "does the zebrafish library offer quantum orchestras?");
  await ask(l, "how do I upload my lecture notes to make a course"); // a question the help notes do answer is not a gap
  const a = await user(true);
  const d = (await a.call("GET", "/api/admin/settings")).data;
  const g = d.gaps.find((x) => /zebrafish/.test(x.question));
  assert.ok(g, "logged");
  assert.equal(g.n, 2);
  assert.equal(d.gaps.some((x) => /lecture notes/.test(x.question)), false);
  assert.equal(JSON.stringify(g).includes("@"), false);
  const r = await a.call("POST", "/api/admin/assistant-gaps/resolve", { key: g.key });
  assert.equal(r.data.gaps.some((x) => /zebrafish/.test(x.question)), false);
  assert.equal((await l.call("GET", "/api/admin/settings")).status, 403);
});
