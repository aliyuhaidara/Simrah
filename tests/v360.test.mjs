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

/* ---------- Simrah Player and its editor ---------- */
test("the editor's cuts: taken out, brought back, quiet parts, joined files and own shapes", async () => {
  const E = await import("../public/js/player/cuts.js"), d = E.begin({ id: "m1", kind: "video", dur: 60, w: 1920, h: 1080, name: "Talk", fps: 25 }), of = { m1: { w: 1920, h: 1080, fps: 25, audio: true }, m2: { w: 1080, h: 1920, audio: true } };
  assert.ok(E.untouched(d)); E.cut(d, 10, 20); assert.deepEqual(d.keep, [[0, 10], [20, 60]]); assert.equal(E.total(d), 50); assert.ok(E.untouched(d), "only cut: it can be copied exactly");
  assert.equal(E.toDone(d, 25), 15); assert.equal(E.toLine(d, 15), 25); assert.deepEqual(E.gone(d), [[10, 20]]); E.back(d, 10, 20); assert.deepEqual(d.keep, [[0, 60]]);
  E.loud(d, 5, 8, 0); assert.equal(E.pieces(d).length, 3); assert.ok(!E.untouched(d)); E.loud(d, 5, 8, 1); assert.equal(d.gain.length, 0);
  E.join(d, { id: "m2", dur: 10, w: 1080, h: 1920, name: "B" }); assert.equal(E.whole(d), 70); d.speed = 2; const p = E.build(d, of); assert.equal(p.main[0].dur, 30, "twice as fast is half as long"); assert.equal(p.ratio, "1920:1080"); d.turn = 90; assert.equal(E.shapeOf(d), "1080:1920");
});
test("the equaliser lifts only its own band, and the singer in the middle can be taken down", async () => {
  const { shape, centre } = await import("../public/js/cut/dsp.js"), n = 48000, tone = (f) => Float32Array.from({ length: n }, (_, i) => 0.2 * Math.sin((2 * Math.PI * f * i) / 48000));
  const power = (x, f) => { let a = 0, b = 0; for (let i = 9600; i < n - 9600; i++) { a += x[i] * Math.cos((2 * Math.PI * f * i) / 48000); b += x[i] * Math.sin((2 * Math.PI * f * i) / 48000); } return (2 * Math.hypot(a, b)) / (n - 19200); };
  const mid = tone(1000), low = tone(60); assert.ok(power(shape(mid, [0, 0, 12, 0, 0]), 1000) > 0.5); assert.ok(Math.abs(power(shape(low, [0, 0, 12, 0, 0]), 60) - 0.2) < 0.03);
  const voice = tone(440), guitar = tone(1200), piano = tone(1900), [L, R] = centre(voice.map((v, i) => v + guitar[i]), voice.map((v, i) => v + piano[i]), 1); assert.ok(power(L, 440) < 0.05 && power(R, 440) < 0.05, "the singer"); assert.ok(power(L, 1200) > 0.15 && power(R, 1900) > 0.15, "the instruments");
});
test("the Player: gestures, tools, two sound paths, and kept with the app for use with no internet", () => {
  const stage = rd("public/js/player/stage.js"), core = rd("public/js/player/core.js"), css = rd("public/css/player.css"); for (const k of ["speed", "sound", "subs", "part", "marks", "picture", "sleep", "quality", "info"]) assert.match(stage, new RegExp(`\\n    ${k}: \\[`), k);
  assert.match(core, /use\(item\.local \? "own" : "air"\)/, "a live station never goes through the equaliser"); assert.match(css, /prefers-reduced-motion/); assert.doesNotMatch(css, /\.pl-title/, "that name belongs to Research");
  const made = new Set([...`${stage}${rd("public/js/player/library.js")}`.matchAll(/class: [`"]([^`"$]*)/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => /^pl-[a-z0-9]+$/.test(c))); for (const c of made) if (!["pl-play"].includes(c)) assert.ok(css.includes(`.${c}`), `a style for ${c}`);
  assert.match(rd("src/app.v1.99.14.js"), /player\\\/\(edit\|cuts\|strip\|save\|copy\)/); for (const f of ["edit", "cuts", "strip", "save", "copy"]) assert.ok(existsSync(new URL(`../public/js/player/${f}.js`, import.meta.url)));
});

/* ---------- the new designs ---------- */
test("notices say how it went: a tick, a warning or neither", async () => {
  const { kindOfNotice, pullPast } = await import("../public/js/fine.js"); for (const [m, k, want] of [["Saved", "", "good"], ["Link copied", "", "good"], ["Couldn't save", "bad", "bad"], ["Done", "good", "good"], ["Your turn", "", ""], ["Choose a file first.", "", ""], ["Not saved yet, still sending", "", ""]]) assert.equal(kindOfNotice(m, k), want, m); assert.ok(pullPast > 60);
  const src = rd("public/js/fine.js"); assert.doesNotMatch(src, /^import /m, "other apps use the file as it is"); assert.doesNotMatch(src, /innerHTML/, "words from people are never read as a page");
});
test("the command bar, the folded menu and Home's own parts are wired in, with nothing moving for those who ask", () => {
  const css = rd("public/css/fine.css"), bar = rd("public/js/searchPop.js"), main = rd("public/js/main.js"), dock = rd("public/js/dock.js"), home = rd("public/js/homeToday.js"); assert.match(rd("public/index.html"), /css\/fine\.css\?v=/);
  assert.match(css, /prefers-reduced-motion/); for (const w of ["New chat", "Sign out", "Sign-in and devices", "Make it yours"]) assert.ok(bar.includes(w), w); assert.match(bar, /canSeeAdmin\(href\)/, "an administrator finds only the pages they may open"); assert.match(bar, /!flag \|\| on\(flag\)/, "a part that is off is not offered");
  assert.match(main, /side-folded/); assert.match(dock, /Used lately/); assert.match(home, /hrefOn\(x\.href/, "work from an app that is off is not shown"); assert.match(home, /seesIslamic/);
  assert.match(main, /textarea, \[contenteditable=true\]/, "a page being written on is never loaded again by a pull");
});
