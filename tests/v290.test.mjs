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
  assert.equal(p.icon, "/notify/study.png"); assert.equal(p.badge, "/notify/badge.png");
  assert.ok(p.actions.some((a) => a.action === "dismiss"));
  assert.equal(pushKind({ url: "/deen/quran/18", title: "Surat al-Kahf" }), "quran");
  const long = polishPush({ title: "A very long title that goes on and on — and carries a second part that belongs in the body", body: "" });
  assert.ok(long.title.length <= 48 && long.body.length > 0);
});

test("reciters: unique ids, moods, women's voices from the administrator", async () => {
  const R = await import("../public/js/deen/reciters.js");
  const ids = R.RECITERS.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(R.RECITERS.length >= 90);
  for (const m of R.MOODS) assert.ok(m.id === "women" || R.RECITERS.some((r) => R.inMood(r, m.id)), `mood ${m.id} has reciters`);
  assert.ok(R.AYAH_RECITERS.every((r) => r.kind !== "translation"));
  R.setExtraReciters([{ id: "test", name: "Test Qariah", server: "https://example.org/q/", gender: "f" }]);
  const x = R.reciterById("x.test"); assert.ok(x && R.isFemale(x) && R.inMood(x, "women"));
  R.setExtraReciters([]);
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
