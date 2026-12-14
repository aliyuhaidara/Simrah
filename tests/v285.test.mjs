// v2.85.0: anchor papers for Master's and PhD projects (Research, the library, and Write my whole thesis).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v285-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db, now } = await import("../src/db.js");
const { hashPassword } = await import("../src/auth.js");
const { anchorCutoff, isGradLevel } = await import("../src/researchAnchors.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// a small literature database: recent articles, one old article, one with no abstract, one not from a journal
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
const abs = (t) => { const idx = {}; `${t} ${"The study examined outcomes among learners using a quasi-experimental design with a validated instrument and reported effects. ".repeat(2)}`.split(" ").forEach((w, i) => { (idx[w] ||= []).push(i); }); return idx; };
const work = (n, date, o = {}) => ({ id: `https://openalex.org/W${100 + n}`, title: o.title || `Mobile learning and pupils' achievement, study ${n}`, display_name: `Study ${n}`, publication_year: Number(date.slice(0, 4)), publication_date: date, doi: `https://doi.org/10.1234/anchor.${n}`, type: "article", cited_by_count: 40 - n, authorships: [{ author: { display_name: `Author ${n}` } }, { author: { display_name: "Co Author" } }], primary_location: { source: { display_name: o.venue ?? "Computers & Education", type: "journal" } }, open_access: { is_oa: true }, abstract_inverted_index: o.noAbstract ? null : abs(`Study ${n} of mobile learning`) });
const DB = [work(1, daysAgo(60)), work(2, daysAgo(200)), work(3, daysAgo(400)), work(4, daysAgo(700)), work(5, daysAgo(900)),
  work(6, daysAgo(1500), { title: "An older study that is more than three years old" }), work(7, daysAgo(30), { noAbstract: true, title: "A recent one with no abstract" }), work(8, daysAgo(80), { venue: "", title: "A recent one with no journal" })];
const asked = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("https://api.openalex.org")) return realFetch(url, init);
  asked.push(String(url));
  // an old paper slips through even when the filter says otherwise, so the server's own check is tested too
  return new Response(JSON.stringify({ results: DB, meta: { count: DB.length } }), { status: 200, headers: { "content-type": "application/json" } });
};

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { globalThis.fetch = realFetch; server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function researcher(email) {
  const id = "u_" + email;
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, email, "Sa'adatu Umar", await hashPassword("Passw0rd!Test"), "learner", now());
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Education" }), id);
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  await call("POST", "/api/auth/login", { email, password: "Passw0rd!Test" });
  return { call, id };
}
const project = async (r, o = {}) => (await r.call("POST", "/api/research/projects", { title: "Mobile learning and pupils' results in Kano", question: "Does mobile learning raise pupils' results?", field: "Education", level: "MSc", mode: "coauthor", ...o })).data.id;

test("anchors: which levels count, and the three-year line", () => {
  for (const l of ["MSc", "masters", "Master's dissertation (M.Sc., M.A., MBA, M.Ed.)", "PhD", "Ph.D.", "Doctoral thesis (Ph.D.)", "doctorate"]) assert.ok(isGradLevel(l), l);
  for (const l of ["BSc", "undergraduate", "Undergraduate project (B.Sc., B.A., HND)", "postgraduate", "", undefined]) assert.ok(!isGradLevel(l), String(l));
  const c = anchorCutoff(new Date("2026-12-14T10:00:00Z")); assert.equal(c, "2023-12-14");
});

test("anchors: Simrah chooses three recent journal articles from the literature database, and they join the library flagged", async () => {
  const r = await researcher("a1@test.dev"), id = await project(r);
  assert.equal((await r.call("GET", `/api/research/projects/${id}/anchors`)).data.eligible, true);
  const before = mock.calls.length;
  const res = await r.call("POST", `/api/research/projects/${id}/anchors`, {});
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const a = res.data.anchors;
  assert.equal(a.length, 3); assert.deepEqual(a.map((x) => x.rank), [1, 2, 3]);
  assert.equal(new Set(a.map((x) => x.title)).size, 3, "three different papers (the duplicate pick is ignored)");
  assert.equal(a[0].role, "Closest to your question"); assert.match(a[0].why, /same intervention/);
  // only real, recent, journal, readable articles: the old one, the one with no abstract and the one with no journal are out
  for (const x of a) { assert.ok(!/older study|no abstract|no journal/.test(x.title), x.title); assert.ok(x.doi && x.venue && x.authors.length, x.title); }
  const cut = anchorCutoff();
  assert.ok(asked.every((u) => u.includes(`from_publication_date:${cut}`) && u.includes("type:article") && u.includes("source.type:journal")), "searched with the date, article and journal filters");
  const items = (await r.call("GET", `/api/research/projects/${id}`)).data.items.filter((i) => i.kind === "source");
  const flagged = items.filter((i) => i.data.anchor);
  assert.equal(flagged.length, 3); assert.ok(flagged.every((i) => i.author === "simrah" && String(i.data.anchor.since) === cut));
  assert.ok(flagged.every((i) => i.data.date >= cut), "published after the cut-off");
  assert.equal(mock.calls.length - before, 1, "one AI question");
  // asking again keeps them; "again" chooses afresh and still leaves exactly three
  const again = await r.call("POST", `/api/research/projects/${id}/anchors`, {});
  assert.equal(again.data.kept, true); assert.equal(mock.calls.length - before, 1, "no second AI call");
  assert.equal((await r.call("POST", `/api/research/projects/${id}/anchors`, { again: true })).status, 200);
  const items2 = (await r.call("GET", `/api/research/projects/${id}`)).data.items.filter((i) => i.kind === "source");
  assert.equal(items2.filter((i) => i.data.anchor).length, 3); assert.equal(items2.length, 3, "re-choosing doesn't duplicate papers");
  // editing a paper's details keeps its anchor
  const it = items2.find((i) => i.data.anchor);
  assert.equal((await r.call("PATCH", `/api/research/items/${it.id}`, { data: { title: it.title, authors: it.data.authors, year: it.data.year } })).status, 200);
  const kept = (await r.call("GET", `/api/research/projects/${id}`)).data.items.find((i) => i.id === it.id);
  assert.equal(kept.data.anchor.rank, it.data.anchor.rank);
});

test("anchors: not for undergraduate projects; and if the model can't decide, the ranking chooses", async () => {
  const r = await researcher("a2@test.dev");
  const ug = await project(r, { level: "Undergraduate" });
  assert.equal((await r.call("GET", `/api/research/projects/${ug}/anchors`)).data.eligible, false);
  assert.equal((await r.call("POST", `/api/research/projects/${ug}/anchors`, {})).status, 400);
  const id = await project(r, { title: "ANCHOR-JUNK mobile learning in Kano", level: "PhD" });
  const res = await r.call("POST", `/api/research/projects/${id}/anchors`, {});
  assert.equal(res.status, 200, JSON.stringify(res.data)); assert.equal(res.data.anchors.length, 3);
  assert.ok(res.data.anchors.every((x) => x.why), "each has a reason even without the model");
});

test("anchors: Write my whole thesis chooses them for a Master's or PhD, and the chapters are told to use them", async () => {
  const r = await researcher("a3@test.dev"), id = await project(r);
  const set = await r.call("PUT", `/api/research/projects/${id}/writer/settings`, { level: "masters", depth: "concise", quality: "standard", sources: { mode: "library+search", maxNew: 6, perSection: 4 }, data: { mode: "shell" } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.equal(set.data.settings.level, "masters");
  assert.equal((await r.call("POST", `/api/research/projects/${id}/writer/start`, {})).status, 200);
  let v; for (let i = 0; i < 200; i++) { v = (await r.call("GET", `/api/research/projects/${id}/writer`)).data; if (v.run.status !== "running") break; await new Promise((x) => setTimeout(x, 100)); }
  assert.equal(v.run.status, "done", JSON.stringify(v.run));
  assert.equal(v.run.report.anchors.length, 3);
  const items = (await r.call("GET", `/api/research/projects/${id}`)).data.items.filter((i) => i.kind === "source");
  assert.equal(items.filter((i) => i.data.anchor).length, 3);
  assert.ok(mock.calls.some((c) => /ANCHOR PAPERS \(three recent journal articles/.test(c.body) && /Why it anchors this study/.test(c.body)), "chapters are written with the anchors in front of them");
});

test("anchors: shown highlighted in Research, in the library list and on the Whole paper tab", () => {
  const ui = read("public/js/research/anchors.js"), pj = read("public/js/views/researchProject.js"), css = read("public/css/apps.css");
  for (const s of ["Anchor papers", "Choose my 3 anchor papers", "Choose again", "last 3 years"]) assert.ok(ui.includes(s), s);
  assert.match(pj, /anchorCard\(/); assert.match(pj, /is-anchor/); assert.match(pj, /rs-anchor-tag/);
  assert.match(pj, /drawWriter\(\) \{ content\.replaceChildren\(\.\.\.\[anchors\(/, "also on the Whole paper tab");
  assert.match(pj, /h\("div", \{ class: "rs-stack" \}, anchors\(\), power/, "at the top of the library");
  assert.match(css, /\.rs-anchors \{[^}]*#c9a227/); assert.match(css, /\.rs-src-card\.is-anchor/);
});

test("search: a repeated paper search is answered from the cache with the same results (it used to come back empty)", async () => {
  const r = await researcher("a4@test.dev");
  const a = await r.call("GET", "/api/research/search?q=" + encodeURIComponent("mobile learning repeat check"));
  const b = await r.call("GET", "/api/research/search?q=" + encodeURIComponent("mobile learning repeat check"));
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.ok((a.data.works || a.data.results || []).length > 0, JSON.stringify(a.data).slice(0, 200));
  assert.equal((b.data.works || b.data.results || []).length, (a.data.works || a.data.results || []).length);
});
