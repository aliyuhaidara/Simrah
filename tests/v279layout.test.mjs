// v2.69: a whole thesis (Chapters 1–5 with a real experiment and appendices) and research written in Arabic.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v279l-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db, now } = await import("../src/db.js");
const { hashPassword } = await import("../src/auth.js");
const { buildDocx } = await import("../public/js/research/docx.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function user(email, role, profile) {
  const id = "u_" + email;
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, email, "Sa'adatu Umar", await hashPassword("Passw0rd!Test"), role, now());
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify(profile), id);
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  await call("POST", "/api/auth/login", { email, password: "Passw0rd!Test" });
  return { call, id };
}
const { cleanLayout } = await import("../src/researchLayout.js");
const { buildExport, paperCss } = await import("../public/js/research/export.js");
const { isPlain, hasCover, EMPTY } = await import("../public/js/research/layoutModel.js");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PROFILE = { role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Education" };

test("the layout is cleaned before it is stored", () => {
  const l = cleanLayout({ logo: PNG, logoW: 400, logoH: 200, institution: "  Bayero University, Kano ", titleLogo: "diagonal", headerLogo: true, headerAlign: "sideways", watermark: "logo", watermarkStrength: "neon", pageNumbers: false });
  assert.equal(l.institution, "Bayero University, Kano");
  assert.equal(l.titleLogo, "center", "an unknown position falls back");
  assert.equal(l.headerAlign, "center");
  assert.equal(l.watermarkStrength, "light");
  assert.equal(l.pageNumbers, false);
  assert.equal(l.watermark, "logo");
  assert.equal(cleanLayout({ watermark: "logo" }).watermark, "none", "no logo, no logo watermark");
  assert.equal(cleanLayout({ headerLogo: true }).headerLogo, false, "no logo, no header logo");
  assert.throws(() => cleanLayout({ logo: "data:text/html;base64,PGI+" }), /PNG or JPG/);
  assert.throws(() => cleanLayout({ logo: "data:image/png;base64," + "A".repeat(400000) }), /too large/);
  assert.throws(() => cleanLayout({ logo: "javascript:alert(1)" }), /PNG or JPG/);
});

test("the layout is saved per paper, remembered as the next paper's start, and removed with the paper", async () => {
  const u = await user("lay1@example.com", "learner", PROFILE);
  const mk = async (t) => (await u.call("POST", "/api/research/projects", { title: t, question: "Q?" })).data.project?.id || (await u.call("POST", "/api/research/projects", { title: t })).data.id;
  const a = await mk("First paper");
  assert.ok(a, "project made");
  const empty = (await u.call("GET", `/api/research/projects/${a}/layout`)).data;
  assert.equal(empty.layout.logo, "");
  assert.equal(empty.inherited, false);
  const bad = await u.call("PUT", `/api/research/projects/${a}/layout`, { logo: "data:text/plain;base64,QUJD" });
  assert.equal(bad.status, 400);
  const saved = await u.call("PUT", `/api/research/projects/${a}/layout`, { logo: PNG, logoW: 1, logoH: 1, institution: "Bayero University, Kano", headerText: "Short title", watermark: "text", watermarkText: "DRAFT" });
  assert.equal(saved.status, 200);
  assert.equal((await u.call("GET", `/api/research/projects/${a}/layout`)).data.layout.institution, "Bayero University, Kano");
  const b = await mk("Second paper");
  const next = (await u.call("GET", `/api/research/projects/${b}/layout`)).data;
  assert.equal(next.inherited, true, "a new paper starts from the last layout");
  assert.equal(next.layout.logo, PNG);
  const other = await user("lay2@example.com", "learner", PROFILE);
  assert.equal((await other.call("GET", `/api/research/projects/${a}/layout`)).status, 404, "another person cannot read it");
  assert.equal((await other.call("PUT", `/api/research/projects/${a}/layout`, { institution: "x" })).status, 404);
  assert.equal((await u.call("DELETE", `/api/research/projects/${a}/layout`)).status, 200);
  const cleared = (await u.call("GET", `/api/research/projects/${a}/layout`)).data;
  assert.equal(cleared.layout.institution, "", "a cleared paper stays clear");
  assert.equal(cleared.inherited, false);
  const c = await mk("Third paper");
  assert.equal((await u.call("GET", `/api/research/projects/${c}/layout`)).data.layout.institution, "Bayero University, Kano", "a new paper still starts from the last layout");
  await u.call("DELETE", `/api/research/projects/${b}`);
  assert.equal(db.get("SELECT COUNT(*) n FROM research_layout WHERE project_id=?", b).n, 0, "deleted with the paper");
});

test("a paper with no layout exports exactly as before", () => {
  assert.equal(isPlain(null), true);
  assert.equal(isPlain({ ...EMPTY }), true);
  assert.equal(isPlain({ ...EMPTY, headerText: "x" }), false);
  assert.equal(isPlain({ ...EMPTY, pageNumberAlign: "right" }), false);
  const items = [{ kind: "section", title: "Introduction", body: "Real text for the introduction of this study.", author: "learner" }];
  const plain = buildExport({ project: { title: "T" }, items, layout: { ...EMPTY } }).html;
  assert.ok(!plain.includes("data-layout") && !plain.includes('class="cover'));
});

test("the Word file carries the logo, the header, the footer, the page number and the watermark", async () => {
  const layout = cleanLayout({ logo: PNG, logoW: 400, logoH: 400, institution: "Bayero University, Kano", department: "Education", headerLogo: true, headerText: "Short title", headerAlign: "right", footerText: "BUK", footerAlign: "left", pageNumbers: true, pageNumberAlign: "right", watermark: "text", watermarkText: "CONFIDENTIAL" });
  const docx = Buffer.from(await buildDocx({ title: "T", author: "A", sections: [{ title: "Introduction", md: "Text." }], layout }).arrayBuffer()).toString("latin1");
  for (const part of ["word/header1.xml", "word/header2.xml", "word/footer1.xml", "word/footer2.xml", "word/media/logo.png", "word/_rels/header1.xml.rels"]) assert.ok(docx.includes(part), part);
  assert.match(docx, /<w:titlePg\/>/, "no header on the title page");
  assert.match(docx, /string="CONFIDENTIAL"/);
  assert.match(docx, /BAYERO UNIVERSITY, KANO/);
  assert.match(docx, /Short title/);
  assert.match(docx, / PAGE /);
  const keep = Buffer.from(await buildDocx({ title: "T", sections: [], layout: { ...layout, skipTitlePage: false, watermark: "logo" } }).arrayBuffer()).toString("latin1");
  assert.ok(!/<w:titlePg\/>/.test(keep) && keep.includes("WordPictureWatermark"));
  const none = Buffer.from(await buildDocx({ title: "T", sections: [] }).arrayBuffer()).toString("latin1");
  assert.ok(!none.includes("header1.xml") && !none.includes("logo.png"), "a plain paper has no header parts");
});

test("the PDF carries the header and footer as page margin boxes, and none on the title page", () => {
  const l = cleanLayout({ institution: "BUK", headerText: "Running title", headerAlign: "right", footerText: "Dept", footerAlign: "left", pageNumbers: true, pageNumberAlign: "right" });
  const css = paperCss(l);
  assert.match(css, /@top-right\{content:"Running title"/);
  assert.match(css, /@bottom-left\{content:"Dept"/);
  assert.match(css, /@bottom-right\{content:counter\(page\)/);
  assert.match(css, /@page cover\{@top-left\{content:none/, "the title page is left clear");
  assert.ok(!paperCss({ ...l, skipTitlePage: false }).includes("@page cover"));
  const nasty = paperCss(cleanLayout({ headerText: 'a"b\\c</style><script>x</script>', institution: "X" }));
  assert.ok(!/<\/style/i.test(nasty) && !nasty.includes("<script"), "nothing in the header text can close the style element");
  assert.ok(nasty.includes('a\\"b\\\\c'), "quotes and backslashes are escaped");
  const html = buildExport({ project: { title: "My <b>Paper</b>" }, items: [], user: "U", layout: { ...l, headerText: "<img src=x onerror=alert(1)>" } }).html;
  assert.ok(!html.includes("<img src=x onerror"), "words typed into the layout never become markup");
});
