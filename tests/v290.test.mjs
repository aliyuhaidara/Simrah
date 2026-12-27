import test from "node:test";
import assert from "node:assert/strict";

// a small browser for the phone-side modules
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = globalThis; globalThis.CustomEvent = class { constructor(t) { this.type = t; } }; globalThis.dispatchEvent = () => true;
Object.defineProperty(globalThis, "navigator", { value: { onLine: true, connection: {} }, configurable: true });

test("polishPush: clean titles, no quotes or emoji, kind icons and actions", async () => {
  const { polishPush, pushKind } = await import("../src/notify/pushStyle.js");
  const p = polishPush({ title: "📖 Time for your evening study session, Aliyu", body: "“Even one page tonight, Aliyu.” 💪", url: "/study", tag: "study-evening" });
  assert.equal(p.kind, "study");
  assert.ok(!/[📖💪“”]/u.test(p.title + p.body));
  assert.equal(p.icon, "/notify/simrah-study.png"); assert.equal(p.badge, "/notify/badge.png");
  assert.ok(p.actions.some((a) => a.action === "dismiss"));
  assert.equal(pushKind({ url: "/deen/quran/18", title: "Surat al-Kahf" }), "quran");
  const long = polishPush({ title: "A very long title that goes on and on — and carries a second part that belongs in the body", body: "" });
  assert.ok(long.title.length <= 48 && long.body.length > 0);
});

test("reciters: unique ids, moods, women's voices from the administrator", async () => {
  const R = await import("../public/js/deen/reciters.js"); const RM = await import("../public/js/deen/reciterMoods.js");
  const ids = R.RECITERS.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(R.RECITERS.length >= 90);
  for (const m of RM.MOODS) assert.ok(m.id === "women" || R.RECITERS.some((r) => RM.inMood(r, m.id)), `mood ${m.id} has reciters`);
  assert.ok(R.AYAH_RECITERS.every((r) => r.kind !== "translation"));
  RM.setExtraReciters([{ id: "test", name: "Test Qariah", server: "https://example.org/q/", gender: "f" }]);
  const x = RM.reciterById("x.test"); assert.ok(x && RM.isFemale(x) && RM.inMood(x, "women"));
  RM.setExtraReciters([]);
});

test("cleanExtraReciters keeps only safe https entries", async () => {
  const { cleanExtraReciters } = await import("../src/deen.js");
  const out = cleanExtraReciters([{ id: "a b!", name: "<b>Qariah</b>", server: "https://cdn.example/x/" }, { id: "c", name: "Bad", server: "http://insecure/" }, { id: "d", name: "Script", server: "javascript:alert(1)" }]);
  assert.equal(out.length, 1); assert.ok(out[0].server.startsWith("https://")); assert.ok(!/[<>]/.test(out[0].name));
});

test("encyclopedia: search and local Islamic answers without the AI", async () => {
  const E = await import("../public/js/deen/encyclopedia.js");
  assert.ok(E.ENCYCLOPEDIA_STATS.sciences >= 18 && E.ENCYCLOPEDIA_STATS.entries >= 80);
  assert.ok(E.searchEncyclopedia("zakat").length > 0);
  for (const q of ["What is tawhid?", "how is zakat calculated", "what are the four madhhabs?"]) assert.ok(E.deenLocalAnswer(q), q);
  for (const q of ["what is the capital of France?", "how do I start a business?", "price of rice"]) assert.equal(E.deenLocalAnswer(q), null, q);
});

test("data modes and the saved-answer cache", async () => {
  const D = await import("../public/js/dataMode.js");
  const S = await import("../public/js/chat/saver.js");
  D.setDataPrefs({ saver: "off" }); assert.equal(D.dataMode(), "full"); assert.equal(S.phoneFirst(), false); assert.equal(S.liteAi(), false);
  D.setDataPrefs({ saver: "on" }); assert.equal(D.dataMode(), "saver"); assert.equal(S.liteAi(), true); assert.equal(S.aiOnTap(), false);
  D.setDataPrefs({ saver: "offline" }); assert.equal(D.dataMode(), "offline"); assert.equal(S.aiOnTap(), true);
  assert.equal(S.normQ("What is photosynthesis?"), S.normQ("photosynthesis — what is it"));
  assert.ok(S.remember("u1", "Explain photosynthesis in plants", "Plants make food from light."));
  assert.equal(S.recall("u1", "explain photosynthesis in plants please")?.md, "Plants make food from light.");
  assert.equal(S.remember("u1", "What is my balance today?", "₦500"), false, "personal questions are not reused");
  assert.equal(S.recall("u2", "Explain photosynthesis in plants"), null, "per person");
});

test("v2.90.1: new features come from new files, so a phone holding older saved files can't break a screen", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const rd = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const reader = rd("public/js/views/quranReader.js"), dataUse = rd("public/js/views/dataUse.js");
  assert.doesNotMatch(reader, /import \{[^}]*\b(dataMode|MOODS|inMood|isFemale|allReciters|setExtraReciters)\b[^}]*\} from "\.\.\/(datameter|deen\/reciters)\.js"/);
  assert.doesNotMatch(dataUse, /import \{[^}]*\bDATA_MODES\b[^}]*\} from "\.\.\/datameter\.js"/);
  assert.doesNotMatch(rd("public/js/deen/reciters.js"), /export (const|function) (MOODS|inMood|isFemale|allReciters|setExtraReciters)\b/);
  // every kind has Simrah's portrait icon
  const { PUSH_KINDS } = await import("../src/notify/pushStyle.js");
  for (const k of Object.keys(PUSH_KINDS)) assert.ok(existsSync(new URL(`../public/notify/simrah-${k}.png`, import.meta.url)), k);
});

test("v2.90.2: one sound at a time, and the full player's reciter line says how they play once", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  assert.match(rd("public/js/main.js"), /import "\.\/oneAudio\.js";/);
  const guard = rd("public/js/oneAudio.js");
  assert.match(guard, /HTMLMediaElement\.prototype\.play/);
  assert.match(guard, /el\.muted/, "muted loaders are left alone");
  assert.match(guard, /srcObject/, "call streams are never paused");
  const { recNote } = await import("../public/js/views/quranReader.js").catch(() => ({}));
  if (recNote) {
    assert.equal(recNote({ note: "Makkah-trained · full surahs", mode: "surah" }), "Makkah-trained · full surahs");
    assert.equal(recNote({ note: "Kuwait", mode: "ayah" }), "Kuwait · ayah by ayah");
  }
  const css = rd("public/css/quran265.css");
  assert.match(css, /\.qp-full \{[^}]*display: flex; flex-direction: column/);
  assert.match(css, /\.qp-cur::-webkit-scrollbar \{ display: none; \}/);
});

test("v2.90.3: ayahs line up with a recording that counts them another way", async () => {
  const { alignTiming, letters } = await import("../public/js/deen/alignTiming.js");
  // 10 ayahs of varying length, spoken at a steady pace with a short pause after each
  const chars = [40, 12, 90, 33, 60, 25, 150, 45, 18, 70], ms = 90, pause = 400;
  let t = 5000; const truth = chars.map((c) => { const s = t, e = s + c * ms; t = e + pause; return { s, e }; });
  assert.deepEqual(alignTiming(truth, chars).map((x) => x.a), chars.map((_, i) => i + 1), "same count: taken as it is");
  // the recording joins ayahs 3 and 4 into one
  const merged = [...truth.slice(0, 2), { s: truth[2].s, e: truth[3].e }, ...truth.slice(4)];
  const a = alignTiming(merged, chars);
  assert.equal(a.length, 10);
  for (const i of [0, 1, 2, 4, 5, 6, 7, 8, 9]) assert.ok(Math.abs(a[i].s - truth[i].s) < 600, `ayah ${i + 1} starts about where it really does`);
  assert.ok(a[3].s > a[2].s && a[3].s < truth[3].s + 200, "the joined recording is shared out by length");
  // the recording splits ayah 7 in two
  const split = [...truth.slice(0, 6), { s: truth[6].s, e: truth[6].s + 70 * ms }, { s: truth[6].s + 70 * ms + 200, e: truth[6].e }, ...truth.slice(7)];
  const b = alignTiming(split, chars);
  assert.equal(b.length, 10); assert.ok(Math.abs(b[7].s - truth[7].s) < 600 && Math.abs(b[9].s - truth[9].s) < 600, "ayahs after a split are still right");
  assert.equal(alignTiming([], chars), null);
  assert.ok(letters("بِسْمِ ٱللَّهِ") === letters("بسم الله"), "vowel marks are not counted");
});

test("v2.90.3: the word light moves forward with the recitation and costs nothing to look up", async () => {
  const { wordEnds, wordIndex } = await import("../public/js/deen/followWords.js");
  const ends = wordEnds(["الحمد", "لله", "رب", "العالمين"]);
  assert.equal(ends.at(-1), 1);
  let prev = -1; for (let p = 0; p <= 1.0001; p += 0.02) { const i = wordIndex(ends, p); assert.ok(i >= prev && i < 4); prev = i; }
  assert.equal(wordIndex(ends, 0), 0); assert.equal(wordIndex(ends, 1), 3);
});

test("v2.90.3: the home, the player and sheets are wired up", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const reader = rd("public/js/views/quranReader.js"), home = rd("public/js/views/deenQuran.js");
  assert.match(reader, /alignTiming\(/); assert.match(reader, /requestAnimationFrame\(loop\)/); assert.match(reader, /segAt\(/);
  assert.match(reader, /createFollower\(\)/); assert.match(reader, /qp-stage/);
  assert.match(home, /qh-hero/); assert.match(home, /qh-medal/); assert.match(home, /\/deen\/quran\/\$\{n\}/);
  assert.match(rd("public/js/ui.js"), /visualViewport/); assert.match(rd("public/css/app.css"), /html\.kb-open \.modal-back/);
  assert.doesNotMatch(rd("public/css/quran265.css"), /\.qp-art\b/, "the big picture is gone from the full player");
});
