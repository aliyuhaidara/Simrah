// v2.60: real-time AI usage for the administrator, and Simrah's research notes filed section by section.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2600-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const live = await import("../src/aiLive.js");
const F = await import("../src/researchFiling.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person({ admin = true } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, type, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Aliyu Haidara", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, cookie: () => cookie };
}
const lines = (text) => text.trim().split("\n").map((l) => JSON.parse(l));

/* ================================================================ live AI usage */

test("live hub: a call is in flight until it ends, and ending twice is safe", () => {
  const before = live.liveSnapshot().length;
  const seen = [];
  const off = live.subscribeLive((e) => seen.push(e.t));
  const a = live.beginLive({ userId: "u1", task: "chat-work-task", model: "m" });
  assert.equal(live.liveSnapshot().length, before + 1);
  a.end(); a.end();
  assert.equal(live.liveSnapshot().length, before);
  assert.deepEqual(seen, ["start", "stop"]);
  off();
  assert.equal(live.liveListeners(), 0);
});

test("admin sees AI usage by person and by task, and only an admin can", async () => {
  const admin = await person(), learner = await person({ admin: false });
  assert.equal((await learner.call("GET", "/api/admin/ai-live")).status, 403);
  assert.equal((await learner.call("GET", "/api/admin/ai-live/stream")).status, 403);
  // a real AI call by the learner, through the app
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true }), learner.id);
  const r = await learner.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "My name is Aliyu and I run a fabric shop. Hello!" }] });
  assert.equal(r.status, 200);
  const rep = (await admin.call("GET", "/api/admin/ai-live?window=1h")).data;
  assert.ok(rep.totals.calls >= 1, JSON.stringify(rep.totals));
  const me = rep.byUser.find((u) => u.userId === learner.id);
  assert.ok(me, "the learner is listed");
  assert.ok(me.tasks.length >= 1 && me.tasks.every((t) => t.task && t.calls >= 1), "with the tasks they used");
  assert.ok(rep.byTask.some((t) => me.tasks.some((x) => x.task === t.task)), "and the same tasks appear by task");
  assert.ok(rep.recent.some((c) => c.userId === learner.id && c.user?.name === "Aliyu Haidara"), "recent calls carry a name");
  assert.ok(Array.isArray(rep.inflight) && Array.isArray(rep.series));
  assert.equal(rep.inflight.length, 0, "nothing is left stuck in flight after the call");
  // one person only
  const one = (await admin.call("GET", `/api/admin/ai-live?window=1h&user=${learner.id}`)).data;
  assert.ok(one.byUser.every((u) => u.userId === learner.id));
});

test("the live stream tells the admin when a call starts and finishes", async () => {
  const admin = await person();
  const ctl = new AbortController();
  const res = await fetch(base + "/api/admin/ai-live/stream", { headers: { cookie: admin.cookie(), origin: base }, signal: ctl.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /ndjson/);
  const got = []; const dec = new TextDecoder(); let buf = "";
  const reader = res.body.getReader();
  const pump = (async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) got.push(JSON.parse(l)); } } } catch { /* closed */ } })();
  const until = async (fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 30)); };
  await until(() => got.some((e) => e.t === "hello"));
  assert.ok(got.some((e) => e.t === "hello"));
  const c = live.beginLive({ userId: admin.id, task: "research-review", model: "m" });
  await until(() => got.some((e) => e.t === "start"));
  const st = got.find((e) => e.t === "start");
  assert.equal(st.call.user.name, "Aliyu Haidara");
  c.end();
  await until(() => got.some((e) => e.t === "stop"));
  live.recordLive({ userId: admin.id, model: "m", task: "research-review", input: 1000, output: 200, ok: true, ms: 800 });
  await until(() => got.some((e) => e.t === "call"));
  const fin = got.find((e) => e.t === "call");
  assert.equal(fin.call.task, "research-review");
  assert.equal(fin.call.ok, true);
  await until(() => live.liveListeners() >= 1);
  ctl.abort(); await pump;
  await until(() => live.liveListeners() === 0);
  assert.equal(live.liveListeners(), 0, "a closed page stops listening");
});

/* ================================================================ research notes: the filing rules */

test("a text already in a place is left out; a fuller version replaces it; only new paragraphs are added", () => {
  const a = "Use stratified sampling across the six zones so every zone is counted fairly.";
  assert.equal(F.mergeText("", a).how, "new");
  assert.equal(F.mergeText(a, a).how, "same");
  assert.equal(F.mergeText(a + " Extra.", a).how, "same");
  const fuller = `${a} Then draw a random sample inside each zone using the school register.`;
  const r = F.mergeText(a, fuller);
  assert.equal(r.how, "replaced");
  assert.equal(r.body, fuller);
  const b = "Record every interview and store the files on an encrypted drive until the thesis is examined and passed.";
  const two = F.mergeText(`${a}\n\n${b}`, `${a}\n\nCheck that each zone has at least thirty respondents before analysis begins and report any gaps.`);
  assert.equal(two.how, "appended");
  assert.equal(two.dropped, 1);
  assert.equal((two.body.match(/stratified sampling/g) || []).length, 1, "the repeated paragraph is not added twice");
  assert.match(two.body, /encrypted drive[\s\S]*thirty respondents/);
});

test("a note belongs to one place: its section, its tool, or general notes", () => {
  assert.equal(F.noteTarget({ section: "Methodology" }).key, "n:methodology");
  assert.equal(F.noteTarget({ section: "methodology" }).title, "Notes on Methodology");
  assert.equal(F.noteTarget({ section: "Intro" }).key, "n:introduction");
  assert.equal(F.noteTarget({ section: "Lit review" }).key, "n:literature");
  assert.equal(F.noteTarget({ title: "Chapter 3 ideas" }).key, "n:methodology");
  assert.equal(F.noteTarget({ task: "strategy", taskLabel: "Search strategy" }).key, "t:strategy");
  assert.equal(F.noteTarget({ task: "strategy", taskLabel: "Search strategy" }).title, "Search strategy");
  assert.equal(F.noteTarget({ title: "Something else entirely" }).key, "n:general");
  assert.equal(F.noteTarget({}).title, "General notes");
});

test("a note's text loses a repeated title and a Note: lead-in", () => {
  assert.equal(F.cleanNoteBody("Notes on Methodology", "## Notes on Methodology\nUse a survey."), "Use a survey.");
  assert.equal(F.cleanNoteBody("General notes", "Note: remember the ethics form."), "remember the ethics form.");
  assert.equal(F.cleanNoteBody("x", "a\n\n\n\nb"), "a\n\nb");
});

test("older notes are placed from their title or saved data", () => {
  assert.equal(F.legacyNoteKey({ title: "Note from Simrah", data: "{}" }), "n:general");
  assert.equal(F.legacyNoteKey({ title: "From chat: sampling", data: {} }), "n:general");
  assert.equal(F.legacyNoteKey({ title: "Build my research plan", data: {} }, { "build my research plan": "plan" }), "t:plan");
  assert.equal(F.legacyNoteKey({ title: "x", data: { key: "n:results" } }), "n:results");
  assert.equal(F.legacyNoteKey({ title: "Notes on Results", data: {} }), "n:results");
});

test("a text with several sections is split section by section; one section with sub-headings is not", () => {
  const s = F.splitSections("# Introduction\nIntro text here.\n\n# Methodology\nMethod text.\n\n## Population\nAll students.\n\n# Results\nResult text.");
  assert.deepEqual(s.map((x) => x.slot), ["introduction", "methodology", "results"]);
  assert.match(s[1].body, /Population/, "a sub-heading stays inside its section");
  assert.deepEqual(F.splitSections("## Population\nAll students.\n\n## Sampling\nRandom."), []);
  assert.deepEqual(F.splitSections("Just a paragraph."), []);
  assert.deepEqual(F.splitSections("# Discussion\nA.\n\n# Discussion\nB."), [], "two headings in one slot are one section");
});

test("Intro and Introduction are the same section; a tool's section goes where its task belongs", () => {
  assert.equal(F.sectionSlot("Intro"), "introduction");
  assert.equal(F.sectionTitle("introduction", "Intro"), "Introduction");
  assert.equal(F.sectionSlot("Build my paper", "method"), "methodology");
  assert.equal(F.sectionTitle("", "My own chapter"), "My own chapter");
});

/* ================================================================ research notes: in the app */

async function researcher() {
  const c = await person({ admin: true });
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true, role: "researcher" }), c.id);
  const p = await c.call("POST", "/api/research/projects", { title: "Mobile learning in Kano", question: "Does mobile learning raise results?" });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  return { ...c, pid: p.data.id };
}
const items = (pid, kind) => db.all("SELECT * FROM research_items WHERE project_id=? AND kind=? ORDER BY position", pid, kind);

test("Simrah's notes and sections in the chat go to one place each, with nothing repeated", async () => {
  const c = await researcher();
  const r = await c.call("POST", "/api/chat/research/stream", { messages: [{ role: "user", content: "@@NOTES file these" }], projectId: c.pid });
  assert.equal(r.status, 200);
  const end = lines(r.data).find((e) => e.t === "end");
  assert.ok(end, r.data.slice(0, 400));
  const notes = items(c.pid, "note");
  assert.deepEqual(notes.map((n) => n.title).sort(), ["Notes on Introduction", "Notes on Methodology"], "two places, not three notes");
  const m = notes.find((n) => n.title === "Notes on Methodology");
  assert.equal((m.body.match(/stratified sampling/g) || []).length, 1, "the repeated note was left out");
  assert.match(m.body, /^\*\*Sampling idea\*\*/, "what the entry is about stays at its top");
  const secs = items(c.pid, "section");
  assert.deepEqual(secs.map((x) => x.title), ["Introduction", "Methodology", "Results"], "Intro and Introduction are one section; the long text is filed section by section");
  assert.match(secs[1].body, /survey of 400/);
  assert.ok(!/# Results/.test(secs[1].body), "no section holds another");
  assert.ok(end.did.some((d) => /already has this/.test(d)), JSON.stringify(end.did));
  assert.ok(end.did.some((d) => /Filed 2 sections/.test(d)), JSON.stringify(end.did));
});

test("saving from the screen merges into the place's one note; the researcher's own notes keep their title", async () => {
  const c = await researcher();
  const a = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "From chat: sampling", body: "Use quota sampling for the market traders.", author: "simrah" });
  assert.equal(a.status, 200); assert.equal(a.data.merged, false); assert.equal(a.data.title, "General notes");
  const b = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "From chat: ethics", body: "Get consent from every trader before the interview.", author: "simrah" });
  assert.equal(b.data.merged, true); assert.equal(b.data.id, a.data.id);
  const again = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "From chat: ethics", body: "Get consent from every trader before the interview.", author: "simrah" });
  assert.equal(again.data.how, "same");
  assert.equal(items(c.pid, "note").length, 1);
  assert.match(items(c.pid, "note")[0].body, /quota sampling[\s\S]*---[\s\S]*consent/);
  // a tool's output is its own note; running it again replaces it
  const t1 = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "Search strategy", body: "Keywords: mobile learning; m-learning.", author: "simrah", data: { task: "strategy" } });
  const t2 = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "Search strategy", body: "Keywords: mobile learning; m-learning; smartphone education.", author: "simrah", data: { task: "strategy" } });
  assert.equal(t2.data.id, t1.data.id);
  assert.equal(items(c.pid, "note").length, 2);
  assert.match(items(c.pid, "note").find((n) => n.id === t1.data.id).body, /smartphone/);
  // their own note
  const mine = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "Meeting with supervisor", body: "Bring chapter one.", author: "learner" });
  assert.equal(mine.data.title, "Meeting with supervisor");
  assert.equal(items(c.pid, "note").length, 3);
});

test("Move to Write moves the note into its section (merged, never copied); Tidy folds old overlapping notes", async () => {
  const c = await researcher();
  // the section already exists
  await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "section", title: "Methodology", body: "We survey 400 students.", author: "learner" });
  const n = await c.call("POST", `/api/research/projects/${c.pid}/items`, { kind: "note", title: "x", body: "Also sample the teachers in each school.", author: "simrah", data: { section: "methodology" } });
  assert.equal(n.data.title, "Notes on Methodology");
  const mv = await c.call("POST", `/api/research/items/${n.data.id}/to-write`, {});
  assert.equal(mv.status, 200, JSON.stringify(mv.data));
  assert.equal(items(c.pid, "note").length, 0, "the note is gone: no copy is left to overlap");
  const secs = items(c.pid, "section");
  assert.equal(secs.length, 1, "no second Methodology");
  assert.match(secs[0].body, /survey 400 students[\s\S]*sample the teachers/);

  // notes made before v2.60: ten "Note from Simrah", one repeated
  const old = (title, body, author = "simrah") => db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", "ri_" + Math.random().toString(16).slice(2), c.pid, c.id, "note", title, body, "{}", author, 100 + Math.floor(Math.random() * 1e6), new Date().toISOString(), new Date().toISOString());
  old("Note from Simrah", "Interview the head teachers first.");
  old("Note from Simrah", "Interview the head teachers first.");
  old("Note from Simrah", "Pilot the questionnaire in two schools.");
  old("Notes on Results", "Report effect sizes with confidence intervals.");
  old("Meeting notes", "Supervisor wants a shorter abstract.", "learner");
  const t = await c.call("POST", `/api/research/projects/${c.pid}/notes/tidy`, {});
  assert.equal(t.status, 200);
  assert.ok(t.data.removed >= 2, JSON.stringify({ m: t.data.merged, r: t.data.removed }));
  const left = items(c.pid, "note");
  assert.deepEqual(left.map((x) => x.title).sort(), ["General notes", "Meeting notes", "Notes on Results"]);
  const g = left.find((x) => x.title === "General notes");
  assert.equal((g.body.match(/head teachers/g) || []).length, 1);
  assert.match(g.body, /Pilot the questionnaire/);
  assert.equal(left.find((x) => x.title === "Meeting notes").body, "Supervisor wants a shorter abstract.", "the researcher's own note is untouched");
  const again = await c.call("POST", `/api/research/projects/${c.pid}/notes/tidy`, {});
  assert.equal(again.data.merged + again.data.removed, 0, "tidying twice changes nothing");
});
