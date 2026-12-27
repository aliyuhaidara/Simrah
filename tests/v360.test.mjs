// v3.6 One chat (no Chat/Work choice), a stronger sign-in, the Player's editing tools, and one badge on each page.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "v360-")); process.env.DATA_DIR = dir; process.env.NODE_ENV = "test";
const rd = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
after(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* the system clears it */ } });
const { db } = await import("../src/db.js"); const S = await import("../src/settings.js"), C = await import("../src/control.js");

/* ---------- one chat ---------- */
const { severalJobs } = await import("../public/js/work/planner.js");
test("a message counts as several jobs only when it clearly is", () => {
  const n = (t) => severalJobs(t).length;
  assert.equal(n("1. Convert 5 km to miles\n2. Count the words in my essay\n3. Write a letter to my landlord"), 3);
  assert.equal(n("what is 15% of 2400\nhow many days until 1 January 2027"), 2);
  assert.equal(n("Make slides on climate change and write an essay on malaria"), 2);
  assert.equal(n("Write a memo to staff; make a budget for 2 million naira; translate good morning into Yoruba"), 3);
  for (const one of ["What is osmosis? How does it differ from diffusion?", "I have a headache. What should I take?", "Explain photosynthesis and give examples", "My stock:\n1. Rice\n2. Beans\n3. Oil\nWhich sells best?",
    "Compare rice and beans, then write a report about it", "Dear Sir,\nI write to apply for the job.\nThank you.", "Who is the governor of Kano State and what is the capital?", "", "hello"]) assert.equal(n(one), 0, one);
});
test("an app that saved Work as off gets both skills once, and an administrator's later choice stays", () => {
  db.get("SELECT 1"); S.putSetting("features", { ...C.getFeatures(), work: false, analystInChat: false, news: false }); S.putSetting("oneChat", 0);
  C.oneChat(); let f = C.getFeatures(); assert.equal(f.work, true); assert.equal(f.analystInChat, true);
  C.saveFeatures({ work: false }); C.oneChat(); f = C.getFeatures(); assert.equal(f.work, false); assert.equal(f.analystInChat, true);
});
test("there is no Work mode left to choose, and the server's splitter is the phone's", () => {
  const chat = rd("public/js/views/chat.js"); assert.doesNotMatch(chat, /workOn|prefs\.work|"Simrah mode"/); assert.match(chat, /severalJobs\(text\)/); assert.match(chat, /phoneJobs\(jobs/);
  assert.match(rd("src/work/planner.js"), /public\/js\/work\/planner\.js/);
  for (const f of ["public/js/views/admin.js", "public/js/views/adminWork.js", "public/js/views/landing.js", "public/js/views/adminFeatures.js"]) assert.doesNotMatch(rd(f), /"Simrah Work/, f);
});

/* ---------- one badge ---------- */
test("a page shows the company badge once, and it opens lit", () => {
  assert.doesNotMatch(rd("public/js/views/simcut.js"), /productOf\(/); assert.match(rd("public/css/app.css"), /\.main:has\(\.product-of\) ~ \.app-foot \{ display: none; \}/);
  assert.equal(rd("public/js/views/landing.js").match(/productOf\(state/g).length, 1);
  const svg = rd("public/brand/live/haidar.svg"); assert.match(svg, /dur="14s" begin="-6\.3s"/); assert.ok(existsSync(new URL("../public/brand/live/haidar-dark.svg", import.meta.url)));
});

/* ---------- the sign-in page ---------- */
test("the sign-in form is there from the first moment, with every way in, and nothing hides it", () => {
  const auth = rd("public/js/views/auth.js"), shell = rd("public/js/signin/shell.js"), css = rd("public/css/signin.css");
  assert.doesNotMatch(auth + shell, /inert|is-lit|Quick sign in/); assert.match(auth, /username webauthn/); assert.match(shell, /one-time-code/); assert.match(css, /prefers-reduced-motion/);
  for (const gone of ["public/js/lamp.js", "public/css/lamp.css", "public/css/auth-v3.css"]) assert.equal(existsSync(new URL(`../${gone}`, import.meta.url)), false);
  assert.match(rd("public/js/main.js"), /\/me\/signin/); assert.match(rd("public/js/main.js"), /removeItem\("simrah\.who"\)/, "signing out forgets the name");
});
test("a slip in an email address is noticed, a good one is left alone", async () => {
  const src = rd("public/js/signin/shell.js"), cut = src.slice(src.indexOf("const COMMON"), src.indexOf("const WHO")); const { emailSlip } = await import(`data:text/javascript,${encodeURIComponent(cut)}`);
  for (const [a, b] of [["ada@gmial.com", "ada@gmail.com"], ["ada@gmail.co", "ada@gmail.com"], ["ada@yaho.com", "ada@yahoo.com"], ["ada@hotmial.com", "ada@hotmail.com"], ["ada@outlok.com", "ada@outlook.com"]]) assert.equal(emailSlip(a), b, a);
  for (const ok of ["ada@gmail.com", "ada@haidar.com.ng", "ada@mail.com", "ada@fud.edu.ng", "ada", "ada@", ""]) assert.equal(emailSlip(ok), "", ok);
});
