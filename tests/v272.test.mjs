// v2.72: Simrah Next as a daily habit (the Today card with a streak, a word a day in Nigerian languages) and the + menu's
// tools answering as cards in the chat; the new Research and Business link preview cards.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v272-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { wordOfDay, WORDS } = await import("../src/nextDaily.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person(admin) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `n${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Hauwa Trader", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  return call;
}

test("the word of the day is the same all day, has three choices and one right answer", () => {
  for (const lang of Object.keys(WORDS)) {
    const w = wordOfDay(lang, "2026-12-12");
    assert.equal(w.choices.length, 3); assert.equal(new Set(w.choices).size, 3);
    assert.equal(w.choices[w.answer], w.meaning);
    assert.deepEqual(wordOfDay(lang, "2026-12-12"), w);
  }
  assert.equal(wordOfDay("xx", "2026-12-12").lang, "ha", "an unknown language falls back to Hausa");
});

test("the Today card counts a streak, and the word answer is counted once a day", async () => {
  const call = await person(true);
  const t = await call("GET", "/api/next/today?tz=Africa/Lagos");
  assert.equal(t.status, 200, JSON.stringify(t.data));
  assert.equal(t.data.streak, 1);
  assert.ok(t.data.word?.word && t.data.book);
  const right = t.data.word.answer;
  const a1 = await call("POST", "/api/next/word", { choice: right, tz: "Africa/Lagos" });
  assert.equal(a1.data.right, true); assert.equal(a1.data.words, 1);
  const a2 = await call("POST", "/api/next/word", { choice: right, tz: "Africa/Lagos" });
  assert.equal(a2.data.words, 1, "only the first right answer of the day counts");
});

test("My book, Word of the day and My routines answer as cards in the chat", async () => {
  const call = await person(true);
  await call("POST", "/api/next/ask", { text: "sold 3 bags of rice for 45k" });
  const book = await call("POST", "/api/next/ask", { text: "My book" });
  assert.equal(book.data.answer.card.type, "book");
  assert.ok(book.data.answer.card.rows.some(([k, v]) => /Today · sales/.test(k) && /45,000/.test(v)));
  assert.equal((await call("POST", "/api/next/ask", { text: "Word of the day" })).data.answer.card.type, "word");
  await call("POST", "/api/next/ask", { text: "remind me every day at 7am to read" });
  const r = await call("POST", "/api/next/ask", { text: "my routines" });
  assert.equal(r.data.answer.card.type, "routines"); assert.equal(r.data.answer.card.items[0].text, "read");
});

test("before Simrah Next is live, learners get none of it", async () => {
  const call = await person(false);
  assert.equal((await call("GET", "/api/next/today")).status, 404);
  assert.equal((await call("POST", "/api/next/ask", { text: "My book" })).data.answer, null);
});

test("the chat sends reminders to Simrah routines and the + menu posts results into the chat", () => {
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(chat, /W\.mayBeWhen\(text\) && !\(await N\.claimsRoutine\(text\)\)/);
  assert.match(chat, /N\.todayEl\(/);
  const next = readFileSync(new URL("../public/js/next/chat.js", import.meta.url), "utf8");
  assert.match(next, /send\("My book"\)/); assert.match(next, /send\("My routines"\)/); assert.match(next, /send\("Word of the day"\)/);
});

test("the Research and Business preview cards are new, use the name Simrah, and are cache-busted", () => {
  for (const k of ["research", "business"]) assert.ok(statSync(new URL(`../public/brand/og-${k}-1200x630.jpg`, import.meta.url)).size > 40_000);
  assert.match(readFileSync(new URL("../src/sharePreviews.js", import.meta.url), "utf8"), /1200x630\.jpg\?v=2720/);
  assert.match(readFileSync(new URL("../public/js/envLinks.js", import.meta.url), "utf8"), /\?v=2720/);
});
