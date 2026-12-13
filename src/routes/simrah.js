import { freshly } from "../aiCache.js";
import { db } from "../db.js";
import { aiPaused, checkModels, missingModelList } from "../engine/ai.js";
import { WORK_PRESETS, workPolicy, workPresetOf } from "../work/policy.js";
import { aiEnabled, config } from "../config.js";
import { FEATURES, featureOn, getFeatures } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { actOnBuilds, cancelAllLessonJobs, getBuild, listBuilds, pauseAll, resumeAll } from "../builds.js";
import { EFFORTS, LENGTHS, TONES, engineDefaults, getCharacter, getEngine, saveCharacter, saveEngine } from "../character.js";
import { AREAS, CUSTOM_ICONS, GROUPS, getCustomHelpers, removeCustomHelper, saveCustomHelper } from "../helpers.js";
import { answer, buildPortrait, forget, knowState, moreQuestions } from "../knowme.js";
import { clearAllHistory, clearHistory, historyOverview, removeHistory } from "../history.js";
import { hear, hearState } from "../hear.js";
import { APP_LANGS, DEFAULT_STYLE, ELEVEN_WIDE, PROVIDERS, activeVoice, arabicClip, cloneVoice, libraryVoices, testElevenKey, listVoices, saveVoiceSettings, speechClip, useLibraryVoice, voiceState, voicesFor } from "../voice.js";

/*
 * v1.21
 *   Administrators
 *   GET    /api/admin/builds                    what the AI is building: running, waiting, paused, recent, latest AI calls
 *   GET    /api/admin/builds/:id                one job
 *   POST   /api/admin/builds/action             { ids, action: pause | resume | cancel | first }
 *   POST   /api/admin/builds/pause-all | resume-all
 *   GET    /api/admin/simrah                    Simrah's character, engine, added features and switches
 *   PUT    /api/admin/simrah/character          { tone, length, emojis, mirrorLanguage, rules, greeting }
 *   PUT    /api/admin/simrah/engine             { model, fastModel, solveModel, reasoningEffort, concurrency, webSearch }
 *   POST   /api/admin/simrah/engine/check       v2.65 { model, fastModel, solveModel, researchModel } → each name tried, nothing saved
 *   POST   /api/admin/simrah/features           a new added feature (a helper Simrah runs from the admin's brief)
 *   PUT    /api/admin/simrah/features/:id       change it (or { on } to switch it)
 *   DELETE /api/admin/simrah/features/:id
 *   PUT    /api/admin/simrah/voice             v1.22 { provider, voice, model, region, style, rate } (empty = server settings)
 *   POST   /api/admin/simrah/voice/test        { text?, provider?, voice?, … } → a sample clip, without saving
 *   GET    /api/admin/simrah/voice/eleven-key  v1.58.1 tests the ElevenLabs key: plan, characters, cloning, what it may do
 *   POST   /api/admin/simrah/voice/clone       v1.58 { name, speaker, files: [{ mime, data, name }], consent, main, hausa } → Simrah's own voice
 *   GET    /api/admin/simrah/voice/library     v1.57 ?lang=ha → Hausa (Yoruba, Igbo…) voices from the ElevenLabs voice library
 *   POST   /api/admin/simrah/voice/library     { owner, id, name, lang } → added to the account and used for that language
 *   Learners
 *   GET    /api/knowme                          the questions, answers and Simrah's portrait
 *   POST   /api/knowme/answer                   { id, answer?, skip? } → Simrah's reply and the next question
 *   POST   /api/knowme/portrait                 Simrah writes (or rewrites) what she understood
 *   POST   /api/knowme/more                     Simrah asks three deeper questions
 *   DELETE /api/knowme/:id | /api/knowme        forget one answer, or everything
 *   GET    /api/history                         ?kind= → what the learner asked, by kind
 *   DELETE /api/history/:kind/:id | /api/history/:kind | /api/history  (?knowme=1 also forgets Get to know me)
 *   POST   /api/voice/say                       v1.22 { text } → one line of narration in Simrah's natural voice (audio)
 *   POST   /api/voice/hear                      v1.56 { audio (base64), mime, lang } → { text }: Hausa speech written down
 */
export function registerSimrah(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const wrap = async (fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e.status) throw new HttpError(e.status, e.message);
      if (e.name === "AiError" || /AI|API/i.test(e.message)) throw new HttpError(502, "Simrah couldn't do that just now. Please try again in a moment.", { detail: e.message });
      throw new HttpError(400, e.message);
    }
  };

  /* ---------- what the AI is building ---------- */
  router.get("/api/admin/builds", (ctx) => { requireAdmin(ctx); return listBuilds(); });
  router.get("/api/admin/builds/:id", (ctx) => {
    requireAdmin(ctx);
    const b = getBuild(ctx.params.id);
    if (!b) throw new HttpError(404, "That job isn't there any more.");
    return b;
  });
  router.post("/api/admin/builds/action", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const changed = await wrap(() => actOnBuilds(b.ids, String(b.action || ""), admin));
    adminLog(admin, `build-${b.action}`, (Array.isArray(b.ids) ? b.ids : [b.ids]).slice(0, 5).join(","), `${changed} job${changed === 1 ? "" : "s"}`);
    return { changed, ...listBuilds() };
  });
  router.post("/api/admin/builds/pause-all", (ctx) => {
    const admin = requireAdmin(ctx);
    const changed = pauseAll(admin);
    adminLog(admin, "build-pause-all", "", `${changed} jobs`);
    return { changed, ...listBuilds() };
  });
  // v2.45.1 cancel every pending lesson build (and stop stand-in lessons waiting for the AI).
  router.post("/api/admin/builds/cancel-all", (ctx) => {
    const admin = requireAdmin(ctx);
    const r = cancelAllLessonJobs();
    adminLog(admin, "build-cancel-all", "", `${r.changed} jobs, ${r.lessons} lessons`);
    return { ...r, ...listBuilds() };
  });
  router.post("/api/admin/builds/resume-all", (ctx) => {
    const admin = requireAdmin(ctx);
    const changed = resumeAll();
    adminLog(admin, "build-resume-all", "", `${changed} jobs`);
    return { changed, ...listBuilds() };
  });

  /* ---------- Simrah's settings ---------- */
  const simrahState = () => ({
    ai: aiEnabled(),
    character: getCharacter(), tones: Object.keys(TONES), lengths: Object.keys(LENGTHS),
    engine: getEngine(), defaults: engineDefaults(), efforts: EFFORTS,
    custom: getCustomHelpers(), areas: [...AREAS.map((a) => ({ id: a.id, name: a.name })), { id: "more", name: "More from Simrah" }], groups: GROUPS, icons: CUSTOM_ICONS,
    voice: { ...voiceState(), hear: hearState() },
    features: getFeatures(), featureInfo: Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, { label: v.label, note: v.note }])),
    status: aiStatus(), agent: agentState(),
  });
  /** v2.65 the Overview tab: is the AI working, on what, and how today went. */
  const aiStatus = () => {
    const since = new Date().toISOString().slice(0, 10);
    const today = db.get("SELECT COUNT(*) AS calls, COALESCE(SUM(1-ok),0) AS failures FROM ai_usage WHERE created_at>=? AND purpose<>'test'", since) || { calls: 0, failures: 0 };
    const last = db.get("SELECT error, created_at FROM ai_usage WHERE ok=0 AND purpose<>'test' ORDER BY id DESC LIMIT 1");
    return {
      enabled: aiEnabled(), provider: config.ai.provider || null, paused: aiPaused() || null, missing: missingModelList(),
      models: { model: config.ai.model || "", fastModel: config.ai.fastModel || "", solveModel: config.ai.solveModel || "", researchModel: config.ai.researchModel || "" },
      today: { calls: today.calls || 0, failures: today.failures || 0 }, lastError: last ? { error: String(last.error || "").slice(0, 200), at: last.created_at } : null,
    };
  };
  /** v2.65 the Agent tab: Simrah Work's switches, its settings and the ready-made presets. */
  const agentState = () => {
    const f = getFeatures(), policy = workPolicy();
    return { everyone: { work: !!f.work, unrestrictedChat: !!f.unrestrictedChat, pocketAi: !!f.pocketAi }, policy, preset: workPresetOf(policy), presets: WORK_PRESETS };
  };
  router.get("/api/admin/simrah", (ctx) => { requireAdmin(ctx); return simrahState(); });
  router.put("/api/admin/simrah/character", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    await wrap(() => saveCharacter(b));
    adminLog(admin, "simrah-character", "", Object.keys(b).join(", "));
    return simrahState();
  });
  router.put("/api/admin/simrah/engine", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const e = await wrap(() => saveEngine(b));
    adminLog(admin, "simrah-engine", "", [e.model, e.fastModel, e.solveModel, e.reasoningEffort].filter(Boolean).join(" · ") || "server settings");
    return simrahState();
  });
  router.post("/api/admin/simrah/engine/check", async (ctx) => {
    requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const pick = (k) => (typeof b[k] === "string" ? b[k].trim().slice(0, 120) : "");
    // An empty box means "the server's setting", so that is what gets tried for it.
    const def = engineDefaults();
    const models = { main: pick("model") || def.model, fast: pick("fastModel"), solve: pick("solveModel"), research: pick("researchModel") };
    return checkModels(models);
  });
  router.post("/api/admin/simrah/features", async (ctx) => {
    const admin = requireAdmin(ctx);
    const x = await wrap(async () => saveCustomHelper(await readJson(ctx.req)));
    adminLog(admin, "simrah-feature-add", x.id, x.name);
    return { added: x, ...simrahState() };
  });
  router.put("/api/admin/simrah/features/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const x = await wrap(async () => saveCustomHelper(await readJson(ctx.req), ctx.params.id));
    adminLog(admin, "simrah-feature-change", x.id, `${x.name}${x.on ? "" : " (off)"}`);
    return simrahState();
  });
  router.delete("/api/admin/simrah/features/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!removeCustomHelper(ctx.params.id)) throw new HttpError(404, "That feature isn't there any more.");
    adminLog(admin, "simrah-feature-remove", ctx.params.id, "");
    return simrahState();
  });

  /* ---------- Simrah's voice (v1.22) ---------- */
  const sendClip = (ctx, c) => {
    ctx.res.writeHead(200, { "Content-Type": c.type, "Content-Length": c.buf.length, "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff", "X-Voice-Cached": c.cached ? "1" : "0" });
    ctx.res.end(c.buf);
  };
  const voiceFail = (e) => { throw new HttpError(e.status || 502, e.status === 429 || e.status === 409 || e.status === 400 ? e.message : "Simrah's natural voice isn't answering just now.", { detail: e.message }); };
  router.put("/api/admin/simrah/voice", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    await wrap(() => saveVoiceSettings(b));
    const v = activeVoice();
    adminLog(admin, "simrah-voice", "", [PROVIDERS[v.provider].name, v.voice].filter(Boolean).join(" · "));
    return simrahState();
  });
  // v1.44 every voice the speech key offers, in every language, and the ones that suit each of the app's languages.
  router.get("/api/admin/simrah/voice/list", async (ctx) => {
    requireAdmin(ctx);
    const provider = String(ctx.url.searchParams.get("provider") || activeVoice().provider);
    let voices;
    try { voices = await listVoices(provider, String(ctx.url.searchParams.get("region") || "").slice(0, 40)); } catch (e) { throw new HttpError(e.status === 400 || e.status === 409 ? e.status : 502, e.message); }
    const langs = [...new Map(voices.map((v) => [v.lang, v.langName])).entries()].map(([id, name]) => ({ id, name, count: voices.filter((v) => v.lang === id).length }));
    // v1.57.1 with ElevenLabs every voice speaks Hausa, Yoruba, Igbo and Fulfulde (through Eleven v4)
    return { provider, voices, langs, suits: Object.fromEntries(APP_LANGS.map(([id]) => [id, (provider === "elevenlabs" && ELEVEN_WIDE.includes(id) ? voices : voicesFor(voices, id)).map((v) => v.id)])) };
  });
  router.get("/api/admin/simrah/voice/eleven-key", async (ctx) => { requireAdmin(ctx); return testElevenKey(); }); // v1.58.1 Test key
  router.post("/api/admin/simrah/voice/clone", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req, 60 * 1048576);
    let r;
    try { r = await cloneVoice(b, admin); } catch (e) { throw new HttpError(e.status === 409 || e.status === 400 ? e.status : 502, e.message); }
    adminLog(admin, "simrah-voice-clone", r.id, `${String(b.speaker || "").slice(0, 60)} · consent confirmed`);
    return { ...r, ...simrahState() };
  });
  router.get("/api/admin/simrah/voice/library", async (ctx) => {
    requireAdmin(ctx);
    try { return { voices: await libraryVoices(String(ctx.url.searchParams.get("lang") || "ha").slice(0, 4)) }; } catch (e) { throw new HttpError(e.status === 409 ? 409 : 502, e.message); }
  });
  router.post("/api/admin/simrah/voice/library", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let id;
    try { id = await useLibraryVoice({ owner: b.owner, id: b.id, name: b.name, lang: String(b.lang || "ha"), pasted: !!b.pasted }); } catch (e) { throw new HttpError(e.status === 409 || e.status === 400 ? e.status : 502, e.message); }
    adminLog(admin, "simrah-voice-library", String(b.lang || "ha"), `${String(b.name || "").slice(0, 40)} (${id})`);
    return { id, ...simrahState() };
  });
  router.post("/api/admin/simrah/voice/test", async (ctx) => {
    requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (b.arabic) {
      let c;
      try { c = await arabicClip(String(b.text || "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ"), {}); } catch (e) { throw new HttpError(e.status === 409 || e.status === 400 ? e.status : 502, e.message); }
      return sendClip(ctx, c);
    }
    const v = { ...activeVoice() };
    if (b.provider && Object.hasOwn(PROVIDERS, b.provider)) {
      if (b.provider !== v.provider) Object.assign(v, { provider: b.provider, voice: PROVIDERS[b.provider].voices[0] || "", model: PROVIDERS[b.provider].model });
      for (const k of ["voice", "model", "region"]) if (typeof b[k] === "string" && b[k].trim()) v[k] = b[k].trim().slice(0, 80);
      if (typeof b.style === "string") v.style = b.style.trim().slice(0, 400) || DEFAULT_STYLE;
      if (Number.isFinite(Number(b.rate))) v.rate = Math.max(-20, Math.min(20, Math.round(Number(b.rate))));
    }
    else if (typeof b.voice === "string" && b.voice.trim()) v.voice = b.voice.trim().slice(0, 80); // v1.44 hear any voice from the list
    if (v.provider === "device") throw new HttpError(400, "The phone's own voice plays on the phone: choose a voice service to try it here.");
    const text = String(b.text || `Hello! I'm ${config.assistantName}. Let's learn how plants make their own food. First, the leaves catch sunlight. Then, water and carbon dioxide are turned into sugar, and oxygen is released.`);
    let c;
    try { c = await speechClip(text, { voice: v, lang: typeof b.lang === "string" ? b.lang.slice(0, 4) : "" }); } catch (e) { throw new HttpError(e.status === 409 ? 409 : 502, e.message); }
    sendClip(ctx, c);
  });
  router.post("/api/voice/say", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    let c;
    try { c = await speechClip(String(b.text || ""), { user, lang: typeof b.lang === "string" ? b.lang.slice(0, 4) : "" }); } catch (e) { voiceFail(e); }
    sendClip(ctx, c);
  });

  router.post("/api/voice/hear", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req, 6 * 1048576);
    try { return await hear(user, { audio: b.audio, mime: b.mime, lang: b.lang }); } catch (e) { throw new HttpError(e.status || 502, e.message); }
  });

  /* ---------- Get to know me ---------- */
  const knowUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("knowMe", user)) throw new HttpError(403, "Get to know me is switched off at the moment.");
    return user;
  };
  router.get("/api/knowme", (ctx) => ({ ai: aiEnabled(), ...knowState(knowUser(ctx)) }));
  router.post("/api/knowme/answer", async (ctx) => {
    const user = knowUser(ctx);
    const b = await readJson(ctx.req);
    return wrap(() => answer(user, String(b.id || ""), b.answer, { skip: !!b.skip }));
  });
  router.post("/api/knowme/portrait", async (ctx) => {
    const user = knowUser(ctx);
    const useAi = aiEnabled();
    if (useAi) { assertCanAsk(user); assertBudget(); }
    let r;
    try { r = await buildPortrait(user, { useAi }); } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      r = await wrap(() => buildPortrait(user, { useAi: false })); // the AI had a hiccup: the plain portrait instead
    }
    if (useAi && r.portrait?.engine === "ai") quota.noteAsk(user.id);
    return r;
  });
  router.post("/api/knowme/more", async (ctx) => {
    const user = knowUser(ctx);
    if (!aiEnabled()) throw new HttpError(400, "More questions come from the AI, which isn't switched on yet.");
    assertCanAsk(user); assertBudget();
    const r = await wrap(() => freshly(() => moreQuestions(user))); // v1.44 new questions each time, never a saved answer
    quota.noteAsk(user.id);
    return r;
  });
  router.delete("/api/knowme/:id", (ctx) => forget(knowUser(ctx), ctx.params.id));
  router.delete("/api/knowme", (ctx) => forget(requireUser(ctx)));

  /* ---------- My history ---------- */
  router.get("/api/history", (ctx) => historyOverview(requireUser(ctx).id, { kind: ctx.url.searchParams.get("kind") || "" }));
  router.delete("/api/history/:kind/:id", async (ctx) => {
    const user = requireUser(ctx);
    const n = await wrap(() => removeHistory(user.id, ctx.params.kind, decodeURIComponent(ctx.params.id)));
    if (!n) throw new HttpError(404, "That's already gone.");
    return { removed: n };
  });
  router.delete("/api/history/:kind", async (ctx) => {
    const user = requireUser(ctx);
    return { removed: await wrap(() => clearHistory(user.id, ctx.params.kind)) };
  });
  router.delete("/api/history", (ctx) => {
    const user = requireUser(ctx);
    return { removed: clearAllHistory(user.id, { knowMe: ctx.url.searchParams.get("knowme") === "1" }) };
  });
}
