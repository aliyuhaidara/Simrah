// v2.73: the Simrah template (her portrait and name, no S symbol) for Word, PDF and PowerPoint; usage, cost & activity
// reports with each person's photo; "Use a tool" in chat (Simrah answers AS the tool); the premium design layer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v273-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { PERSONAS, PERSONA_GROUPS, personaLine, personaById } = await import("../public/js/chat/personas.js");
const { coverXml, footerXml, drawingXml, brandStyles } = await import("../public/js/docs/brand.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person(admin) {
  let cookie = "";
  const call = async (method, path, body, raw = false) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    if (raw) return res;
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `t${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Zainab Musa", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return Object.assign(call, { id, email });
}

test("the Simrah template has her portrait and the word Simrah, and no S symbol or SIMRAH band", () => {
  const cover = coverXml("My report", { forWhom: "Zainab", portraitRid: "rId9" });
  assert.match(cover, /r:embed="rId9"/); assert.match(cover, /prst="ellipse"/);
  assert.match(cover, />Simrah</); assert.match(cover, /Prepared for Zainab/); assert.match(cover, /C9A24A/);
  assert.doesNotMatch(cover, /SIMRAH/);
  assert.doesNotMatch(coverXml("No picture"), /w:drawing/); // offline: the cover still works without the picture
  assert.match(footerXml, /Simrah/); assert.match(footerXml, /PAGE/);
  assert.match(drawingXml("rId3"), /wp:inline/);
  assert.match(brandStyles('<w:rPr><w:b/><w:i/><w:sz w:val="24"/></w:rPr> Times New Roman'), /0B7A8F[\s\S]*Calibri/);
  const png = statSync("public/brand/simrah-portrait-doc.png"); assert.ok(png.size > 20_000 && png.size < 400_000);
  const mark = readFileSync("public/brand/mark.svg", "utf8"); assert.match(mark, /data:image\/png;base64/); // the mark is her portrait now
});

test("Word, PDF and PowerPoint exports are wired to the portrait template", () => {
  const docx = readFileSync("public/js/research/docx.js", "utf8"), io = readFileSync("public/js/docs/officeio.js", "utf8"), img = readFileSync("public/js/docs/imaging.js", "utf8"), out = readFileSync("public/js/chat/docOut.js", "utf8");
  assert.match(docx, /brandPackage\(/); assert.match(readFileSync("public/js/docs/brand.js", "utf8"), /media\/brand-simrah\.png/); // v2.81 the portrait sits in the header band
  assert.match(io, /portraitBytes/); assert.match(io, /ppt\/media\/simrah\.png/); assert.match(io, /bp\.files/);
  assert.match(img, /drawPortrait\(px, portrait/); assert.doesNotMatch(img, /"SIMRAH"/);
  assert.match(out, /portraitImage\(\)/); assert.match(out, /deckToPptx\(flatDeck\(f\.data\), theme, \{ portrait(, badge)? \}\)/);
});

test("every tool Simrah can become has a name, starters and a role; unknown tools add nothing", () => {
  assert.ok(PERSONAS.length >= 25);
  assert.equal(new Set(PERSONAS.map((p) => p.id)).size, PERSONAS.length);
  for (const p of PERSONAS) { assert.ok(PERSONA_GROUPS.includes(p.group), p.id); assert.ok(p.starters.length >= 1); assert.ok(p.prompt.length > 60); }
  for (const g of PERSONA_GROUPS) assert.ok(PERSONAS.some((p) => p.group === g), g);
  for (const id of ["gaps", "viva", "stats", "invoice", "exam", "cv"]) assert.ok(personaById(id), id);
  const line = personaLine("gaps");
  assert.match(line, /You ARE this tool/); assert.match(line, /Gap Finder/); assert.match(line, /Never tell them to open another screen/);
  assert.equal(personaLine("nope"), ""); assert.equal(personaLine(""), "");
});

test("the chat sends the picked tool and the server puts it in Simrah's instructions, never a shared saved answer", () => {
  const chat = readFileSync("src/routes/chat.js", "utf8"), view = readFileSync("public/js/views/chat.js", "utf8");
  assert.match(chat, /const persona = personaLine\(clip\(b\.persona, 30\)\)/);
  assert.match(chat, /generic = !persona &&/); assert.match(chat, /b\.fresh \|\| b\.persona/);
  assert.match(chat, /extra: \[personaLine\(clip\(b\.persona, 30\)\)/); // research workspace too
  assert.match(view, /persona: c\.persona/); assert.match(view, /"Use a tool"/); assert.match(view, /Simrah is acting as/);
});

test("usage reports carry activity and the photo flag; the photo route is admins only", async () => {
  const admin = await person(true), learner = await person(false);
  const at = new Date().toISOString();
  for (let i = 0; i < 3; i++) db.run("INSERT INTO ai_usage (user_id,purpose,provider,model,ok,input_tokens,output_tokens,created_at) VALUES (?,?,?,?,?,?,?,?)", learner.id, "chat", "anthropic", "test-model", 1, 1000, 400, at);
  db.run("UPDATE users SET avatar=?, avatar_at=? WHERE id=?", Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"), at, learner.id);
  const all = await admin("GET", "/api/admin/reports/usage");
  assert.equal(all.status, 200);
  const row = all.data.users.find((u) => u.id === learner.id); assert.ok(row); assert.equal(row.avatar, true);
  const one = await admin("GET", `/api/admin/reports/usage/user/${learner.id}`);
  assert.equal(one.status, 200); assert.equal(one.data.user.avatar, true);
  assert.equal(one.data.activity.activeDays, 1); assert.equal(one.data.activity.hours.length, 24);
  assert.ok(one.data.activity.hours.reduce((s, n) => s + n, 0) >= 3); assert.ok(one.data.activity.signIns >= 1);
  const pic = await admin("GET", `/api/admin/reports/avatar/${learner.id}`, null, true);
  assert.equal(pic.status, 200); assert.equal(pic.headers.get("content-type"), "image/jpeg");
  assert.equal((await learner("GET", `/api/admin/reports/avatar/${learner.id}`)).status, 403);
  assert.equal((await admin("GET", `/api/admin/reports/avatar/${admin.id}`)).status, 404);
});

test("the report page offers the Simrah report (PDF with photos, or Word) and the premium layer is in place", () => {
  const view = readFileSync("public/js/views/adminReports.js", "utf8"), rep = readFileSync("public/js/reportPdf.js", "utf8"), css = readFileSync("public/css/app.css", "utf8");
  assert.match(view, /Simrah report/); assert.match(view, /Their report/);
  assert.match(rep, /\/api\/admin\/reports\/avatar\//); assert.match(rep, /USAGE, COST & ACTIVITY REPORT/); assert.match(rep, /When they use Simrah/);
  assert.match(css, /v2\.73 Simrah premium pass/); assert.match(css, /\.page-title::after/);
  assert.ok(JSON.parse(readFileSync("package.json", "utf8")).version >= "2.73.0");
});
