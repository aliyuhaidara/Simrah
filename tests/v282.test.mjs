// v2.82.0: files and media in Messages, the people directory for administrators, pictures and diagrams in chat, realistic simulated data.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v282-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("json") ? await res.json() : await res.text() };
  };
  call.upload = async (path, type, body) => { const res = await fetch(base + path, { method: "PUT", headers: { origin: base, cookie, "content-type": type }, body }); return { status: res.status, data: await res.json().catch(() => null) }; };
  call.fetch = (path) => fetch(base + path, { headers: { cookie } });
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Test Admin", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id };
}

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("messages: pictures and documents are shared only inside the conversation; web pages and scripts are refused; deleting removes the file", async () => {
  const ann = await person(), ben = await person(), eve = await person();
  const benEmail = db.get("SELECT email FROM users WHERE id=?", ben.id).email;
  const t = (await ann.call("POST", "/api/messages/start", { to: benEmail })).data;
  const send = (p, name, type, body, text = "") => p.call.upload(`/api/messages/${t.id}/file?name=${encodeURIComponent(name)}${text ? `&text=${encodeURIComponent(text)}` : ""}`, type, body);
  const pic = await send(ann, "my cell.png", "image/png", png, "My diagram");
  assert.equal(pic.status, 200, JSON.stringify(pic.data));
  const f = pic.data.message.file;
  assert.equal(f.kind, "image"); assert.equal(f.type, "image/png"); assert.equal(f.name, "my cell.png");
  assert.equal(pic.data.message.body, "My diagram");
  // the other person can open it; a stranger can't
  const got = await ben.call.fetch(f.url);
  assert.equal(got.status, 200); assert.equal(got.headers.get("content-type"), "image/png"); assert.match(got.headers.get("x-content-type-options") || "", /nosniff/);
  assert.equal((await eve.call.fetch(f.url)).status, 404);
  // the name can't make a page or a script into a picture: the bytes decide
  assert.equal((await send(ann, "x.png", "image/png", Buffer.from("<html><script>alert(1)</script></html>"))).status, 400);
  assert.equal((await send(ann, "x.svg", "image/svg+xml", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).status, 400);
  assert.equal((await send(ann, "page.html", "text/html", Buffer.from("<b>hi</b>"))).status, 400);
  // a PDF and a Word file are fine; Word is downloaded, not opened in the browser
  assert.equal((await send(ann, "Assignment.pdf", "application/pdf", Buffer.from("%PDF-1.4\n%%EOF\n"))).status, 200);
  const docx = await send(ann, "Notes.docx", "application/octet-stream", Buffer.concat([Buffer.from("504b0304", "hex"), Buffer.alloc(40)]));
  assert.equal(docx.status, 200, JSON.stringify(docx.data));
  assert.match((await ben.call.fetch(docx.data.message.file.url)).headers.get("content-disposition"), /^attachment/);
  // the list shows what was sent
  const list = (await ben.call("GET", "/api/messages")).data;
  assert.match(list.threads.find((x) => x.id === t.id).last, /Notes\.docx/);
  assert.equal(list.files, true);
  // deleting the message removes the file for everyone
  assert.equal((await ann.call("DELETE", `/api/messages/m/${pic.data.message.id}`)).status, 200);
  assert.equal((await ben.call.fetch(f.url)).status, 404);
  // an administrator can switch file sharing off
  const boss = await person({ admin: true });
  await boss.call("PUT", "/api/admin/chats", { files: false });
  assert.equal((await send(ann, "a.png", "image/png", png)).status, 403);
  await boss.call("PUT", "/api/admin/chats", { files: true });
});

test("administrators see everyone on Simrah in Messages and can start a conversation with anyone; others can't list people", async () => {
  const boss = await person({ admin: true }), a = await person(), b = await person();
  db.run("UPDATE users SET name='Zainab Directory' WHERE id=?", b.id);
  const all = await boss.call("GET", "/api/messages/people");
  assert.equal(all.status, 200);
  assert.ok(all.data.total >= 2);
  const found = await boss.call("GET", "/api/messages/people?q=zainab");
  assert.equal(found.data.people.length, 1); assert.equal(found.data.people[0].id, b.id); assert.equal(found.data.people[0].thread, null);
  assert.equal((await a.call("GET", "/api/messages/people")).status, 403, "people can't browse everyone");
  // even someone who closed their inbox can be reached by the Simrah team
  await b.call("PUT", "/api/messages/prefs", { open: false });
  const t = await boss.call("POST", "/api/messages/start", { userId: b.id });
  assert.equal(t.status, 200, JSON.stringify(t.data));
  assert.equal((await boss.call("GET", "/api/messages/people?q=zainab")).data.people[0].thread, t.data.id);
});

test("Simrah is told she can show pictures and draw diagrams in chat, and the app draws them safely", async () => {
  const { VISUALS } = await import("../src/chatVisuals.js");
  assert.match(VISUALS, /never say you can't draw/);
  assert.match(VISUALS, /\[\[picture:/); assert.match(VISUALS, /```svg/);
  assert.match(read("src/routes/chat.js"), /VISUALS, \/\/ v2\.82/);
  assert.equal((read("src/routes/research.js").match(/AGENT_GUIDE \+ "\\n\\n" \+ VISUALS/g) || []).length, 2, "both research chat paths");
  const v = read("public/js/chat/visuals.js");
  for (const bad of ["<script", "foreignObject", "javascript:"]) assert.ok(v.includes(bad), `the SVG check refuses ${bad}`);
  assert.match(v, /data:image\/svg\+xml/, "a diagram is shown as a picture, never put into the page as markup");
  assert.match(read("public/js/views/chat.js"), /placeVisuals\(el, vis\.figs, api\)/);
});

test("simulated data look like field data: skewed money, whole-number counts, questionnaire items with a Cronbach's alpha, a response rate", async () => {
  const S = await import("../src/simulate.js");
  const spec = S.cleanSpec({ n: 300, distributed: 340, unit: "households", inter: 0.25, outcome: "food_security", variables: [
    { name: "income", label: "Monthly income", kind: "numeric", dist: "skewed", mean: 85000, sd: 70000, min: 5000, basis: "NBS household survey" },
    { name: "hh_size", label: "Household size", kind: "numeric", dist: "count", mean: 6, sd: 2.8, min: 1 },
    { name: "gender", label: "Gender", kind: "category", levels: ["Male", "Female"], probs: [0.8, 0.2] },
    { name: "knowledge", label: "Nutrition knowledge", kind: "likert", mean: 3.3, sd: 0.7, items: 6 },
    { name: "food_security", label: "Food security", kind: "likert", mean: 2.9, sd: 0.8, items: 8 }],
    effects: [{ from: "income", strength: 0.35 }, { from: "knowledge", strength: 0.3 }, { from: "hh_size", strength: -0.2 }] });
  const d = S.simulateData(spec, 7), col = (n) => d.rows.map((r) => Number(r[d.header.indexOf(n)]));
  const inc = col("income").sort((x, y) => x - y), mean = inc.reduce((x, y) => x + y) / inc.length;
  assert.ok(inc[150] < mean, "money is right-skewed: the median is below the mean");
  assert.ok(col("hh_size").every((x) => Number.isInteger(x) && x >= 1));
  assert.equal(d.items.knowledge.length, 300); assert.equal(d.items.knowledge[0].length, 6);
  assert.ok(d.items.food_security.flat().every((x) => x >= 1 && x <= 5 && Number.isInteger(x)));
  const it = S.instrumentTables(spec, d);
  assert.match(it.response, /Of 340 households approached, 300 gave usable responses \(a response rate of 88\.2%\)/);
  assert.ok(it.alphas.knowledge > 0.7 && it.alphas.knowledge < 0.97, `alpha ${it.alphas.knowledge}`);
  assert.match(it.reliability, /Cronbach's alpha/);
  // each effect comes out in the direction the hypothesis expects
  const tests = Object.fromEntries(S.statsTables(spec, d).tests.map((t) => [t.variable, t]));
  assert.match(tests.income.stat, /r = 0\.\d/); assert.match(tests.hh_size.stat, /r = -0\.\d/);
  assert.match(S.designTable(spec), /Values based on[\s\S]*NBS household survey/);
  assert.match(S.SPEC_GUIDE, /basis/); assert.match(S.SPEC_GUIDE, /skewed/);
  // the same seed gives the same data
  assert.deepEqual(S.simulateData(spec, 7).rows.slice(0, 5), d.rows.slice(0, 5));
});
