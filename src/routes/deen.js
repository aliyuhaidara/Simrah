import { aiEnabled, config } from "../config.js";
import { emitEvent } from "../webhooks.js";
import { randomBytes } from "node:crypto";
import { featureOn } from "../control.js";
import { db, json, now, parse } from "../db.js";
import { createReadStream, readFileSync } from "node:fs";
import { HttpError, readJson, securityHeaders } from "../http.js";
import { assertCanAskDeen, canDeenNote, deenLeft } from "../plans.js";
import { readProfile, seesIslamic } from "../engine/profile.js";
import { vapidKeys } from "../notify/webpush.js";
import { sendPush } from "../notify/webpush.js";
import { reminderWords } from "../../public/js/deen/azkar.js";
import {
  markPrayed, markAzkarDone, DEEN_HISTORY, askDeen, confirmKahf, deenAnswerText, deenStats, getDeenAdmin, typedDeenAdmin, hadithNote, hadithToday, verseOfDay, hub, kahfState, logDay,
  previewDay, quranSaveState, readDeen, quranSaved, ramadanState, readTo, saveDeen, saveDeenAdmin, saveLesson, saveWholeQuran, setPreviewDay, surahText,
} from "../deen.js";
import { arabicClip, arabicVoice, speechClip } from "../voice.js";
import { soundById } from "../../public/js/deen/alarmSounds.js";
import { adminSchoolBooks, bookLesson, markBookLesson, saveSchoolBooks } from "../deenSchoolBooks.js";
import { assertStageOpen, graduate, schoolOverview, subjectDetail } from "../deenProgram.js";
import { applyReview, reviewState, startReview } from "../deenReview.js";
import { hadithLesson, markHadithLesson } from "../deenHadithLessons.js";
import { moduleInfo, schoolReport, startModuleExam, submitModuleExam, transcript } from "../deenAcademy.js";
import { buildDeep, deepLesson, startDeepExam, submitDeepExam } from "../deenDeep.js";
import { offlineBatch, offlinePlan } from "../deenSchoolOffline.js";
import { addVideos, adminVideos, deleteVideo, editVideo, listVideos, markWatched, resortVideo, videosFor, watchVideo } from "../deenVideos.js";
import { enrol, enrolStats, knowledgeLesson, knowledgeOverview, markKnowledge, markWelcomed, readEnrol } from "../deenCampus.js";
import { deleteCycle, listCycles, saveCycle } from "../deenCycle.js";

// v1.30 the man's voice for the alarm calls (Azure neural, the same service as the Arabic voice).
const ALARM_VOICE = "ar-SA-HamedNeural";
import { priceStatus, refreshPrices, storedPrices } from "../deenPrices.js";
import { AUDIO_LANGS, MAX_AUDIO, audioIndex, audioMap, audioStats, deleteAudio, readAudio, saveAudio } from "../deenAudio.js";
import { knowledgeById } from "../../public/js/deen/knowledge.js";
import { stageOf } from "../../public/js/deen/faculties.js";
import { ayahFile, reciterById } from "../../public/js/deen/reciters.js";
import { fromGlobal } from "../../public/js/deen/quran.js";

/*
 * v1.23 My Deen (see src/deen.js).
 *   GET  /api/deen                    the hub: settings, today's times and tracker, the week, streaks
 *   PUT  /api/deen/settings           { place, method, asr, adjust, hijriAdjust, madhhab, notify, excused, qada, quranGoal, h24, setup }
 *   POST /api/deen/log                { day, prayers?, azkar?, ayahs?, fast?, tasbih?, excused? }
 *   GET  /api/deen/quran/:n           one surah: Arabic, English and Hausa meanings
 *   POST /api/deen/quran/read         { surah, ayah, day } → bookmark, khatm progress, ayahs read today
 *   POST /api/deen/ask                { question, history? } → Simrah's answer with the evidence
 *   POST /api/deen/test-notify        sends this learner's next azkar notification now
 *   GET  /api/admin/deen              settings and numbers;  PUT to save;  POST /api/admin/deen/quran keeps the Qur'an
 * v1.24:
 *   POST /api/deen/say                { text } → one Arabic line in the female Arabic voice (audio); Arabic text only
 *   GET  /api/deen/ramadan            Ramadan: where we are in the year, today's tracker, the month so far, qada and fidya
 *   POST /api/deen/ramadan/preview    { day } administrators: see Ramadan mode on a given day (0 = the real date)
 *   POST /api/deen/prayed/:id/:day    v1.25 "I've prayed" (from the prayer alarm's button); GET /cal/deen/<token>.ics the prayer times as a calendar
 *   POST /api/deen/kahf               "I've recited Surah al-Kahf" (also from the notification's button)
 *   GET  /api/deen/hadith             today's hadith, and Simrah's note if already written;  POST /api/deen/hadith/note writes it
 *   POST /api/deen/school/:id         { score } a Deen Academy lesson finished
 *   GET  /api/deen/audio/:key/:lang   an administrator's recording;  POST (raw body) and DELETE /api/admin/deen/audio/:key/:lang
 *   POST /api/deen/school/enrol       v1.30 enrolling in Deen Academy; POST /api/deen/school/welcomed after the welcome
 *   GET  /api/deen/knowledge          v1.30 the Knowledge Library; GET /api/deen/knowledge/:id one lesson (written once, shared);
 *                                     POST /api/deen/knowledge/:id/done { score }; POST /api/admin/deen/knowledge/:id/rewrite
 *   GET  /api/deen/school/hadith/:col/:n  v1.51 a book of al-Bukhari or Muslim as a lesson; POST …/done { score }
 *   GET  /api/deen/school/exam/:id    v1.51 a module (subject at a stage); POST …/start a fresh paper; POST /api/deen/school/paper/:sid { answers }
 *   GET  /api/deen/school/transcript  v1.51 every module's grade, the stages and the overall result
 *   GET  /api/deen/school/report      v1.58 every lesson passed, each subject, the academies, and a summary
 *   GET  /api/deen/school/offline     v1.64 what the phone can keep (?lang=); POST { paths } a batch of those lessons
 *   GET  /api/deen/deep/:id           v1.53 the full lesson (or { status: writing|off|later|failed }); POST …/exam a paper; POST /api/deen/deep/paper/:sid { answers }
 *   GET  /api/deen/videos?subject=&q=  v1.51 Islamic videos; GET /api/deen/videos/:id one with related; POST …/watched
 *   GET|POST /api/admin/deen/videos   { links, subject?, note? }; PUT|DELETE /api/admin/deen/videos/:id; POST …/sort (Simrah again)
 *   GET|POST /api/deen/cycles, PUT|DELETE /api/deen/cycles/:id   v1.30 the period and purity guide (sisters only)
 *   GET  /api/deen/alarm-sound/:id    v1.30 an alarm call (Hayya 'ala as-salah...): the admin's recording, else the male Arabic voice
 */
export function registerDeen(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const deenUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("myDeen", user)) throw new HttpError(403, "My Deen is switched off at the moment.");
    if (!seesIslamic(readProfile(user), user.role)) throw new HttpError(403, "My Deen is for learners who chose Islam in their profile. You can change it in Me → Edit profile.");
    return user;
  };
  // v1.25 the learner's own prayer-times calendar address (the same private token as the study timetable's).
  const prayerCalendar = (ctx, user) => {
    if (!user.cal_token) db.run("UPDATE users SET cal_token=? WHERE id=?", (user.cal_token = randomBytes(16).toString("hex")), user.id);
    const origin = config.origin || `https://${ctx.req.headers.host || "localhost"}`;
    return { path: `/cal/deen/${user.cal_token}.ics`, url: `${origin}/cal/deen/${user.cal_token}.ics` };
  };
  const fail = (e) => { throw e.status ? new HttpError(e.status, e.message) : e; };

  // Home-screen daily faith cards are opt-in admin settings and are always scoped to Islamic learner profiles.
  router.get("/api/deen/home-daily-content", async (ctx) => {
    const user = requireUser(ctx);
    if (user.role === "admin" || readProfile(user).religion !== "islam") return { visible: false };
    const settings = typedDeenAdmin();
    const result = { visible: true, verseEnabled: !!settings.showDailyVerseOnHome, hadithEnabled: !!settings.showDailyHadithOnHome };
    if (result.hadithEnabled) result.hadith = hadithToday(user).hadith;
    if (result.verseEnabled) {
      try { result.verse = await verseOfDay(user); }
      catch (e) { result.verseError = e.message || "Today's verse is temporarily unavailable."; }
    }
    return result;
  });

  router.get("/api/deen", (ctx) => {
    const user = deenUser(ctx);
    const subscribed = db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", user.id).n;
    const a = getDeenAdmin();
    return { ...hub(user), ai: aiEnabled(), pushKey: vapidKeys().publicKey, subscribed, recent: recent(user.id), asksLeft: deenLeft(user), note: { plan: canDeenNote(user), on: a.hadithNote && aiEnabled() }, audio: audioMap(), arabicVoice: !arabicVoice().problem, prayerCal: prayerCalendar(ctx, user) };
  });

  router.put("/api/deen/settings", async (ctx) => {
    const user = deenUser(ctx);
    const settings = saveDeen(user, await readJson(ctx.req));
    return { settings };
  });

  router.post("/api/deen/log", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req);
    try { return { day: b.day, log: logDay(user, String(b.day || ""), b) }; } catch (e) { return fail(e); }
  });

  router.get("/api/deen/quran/:n", async (ctx) => {
    deenUser(ctx);
    try {
      return await surahText(ctx.params.n);
    } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      throw new HttpError(503, "The Qur'an text couldn't be fetched just now. Check the connection and try again.");
    }
  });

  // Same-origin audio proxy for story-video generation. The recitation CDN supports playback but blocks browser fetches.
  router.get("/api/deen/quran-audio/:g", async (ctx) => {
    const user = deenUser(ctx);
    if (!featureOn("deenStories", user)) throw new HttpError(403, "Qur'an and hadith story videos are switched off at the moment.");
    const g = Number(ctx.params.g);
    if (!Number.isInteger(g) || g < 1 || g > 6236) throw new HttpError(400, "Choose a valid Qur'an ayah.");
    // v2.22 the reader's own reciter when it is an ayah-by-ayah one (?r=), else the administrator's.
    const asked = reciterById(ctx.url.searchParams.get("r") || "");
    const reciter = asked.mode === "ayah" && ctx.url.searchParams.get("r") ? asked : reciterById(getDeenAdmin().reciter);
    const place = fromGlobal(g);
    const urls = [...new Set([ayahFile(reciter, { g, ...place }), ayahFile(reciter, { g, ...place, light: true })])];
    let response = null;
    for (const url of urls) {
      try {
        response = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (response.ok) break;
        response = null;
      } catch { response = null; }
    }
    if (!response?.ok) throw new HttpError(503, "The recitation couldn't be reached just now. Try again in a moment.");
    const audio = Buffer.from(await response.arrayBuffer());
    if (!audio.length || audio.length > 2 * 1024 * 1024) throw new HttpError(502, "The recitation file couldn't be prepared.");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "audio/mpeg", "Content-Length": audio.length, "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(audio);
  });

  router.post("/api/deen/quran/read", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req);
    let r;
    try { r = readTo(user, { surah: Number(b.surah), ayah: Number(b.ayah), day: String(b.day || "") }); } catch (e) { return fail(e); }
    // Reaching the end of Surah al-Kahf on a Friday counts as reciting it.
    if (Number(b.surah) === 18 && Number(b.ayah) === 110) { try { r.kahf = confirmKahf(user); } catch { /* not Friday */ } }
    return r;
  });

  /* ---------- v1.24 ---------- */
  router.get("/api/deen/ramadan", (ctx) => {
    const user = deenUser(ctx);
    return ramadanState(user, new Date(), { preview: user.role === "admin" ? previewDay(user) : 0 });
  });
  router.post("/api/deen/ramadan/preview", async (ctx) => {
    const user = deenUser(ctx);
    if (user.role !== "admin") throw new HttpError(403, "Only administrators can preview Ramadan.");
    const b = await readJson(ctx.req);
    return { preview: setPreviewDay(user, Number(b.day) || 0) };
  });
  // v1.25 "I've prayed" from a prayer alarm or a missed-prayer notification.
  // v2.89 "I've done it" on an azkar reminder: ticks that session for today.
  router.post("/api/deen/azkar/:id/done", (ctx) => {
    const user = deenUser(ctx);
    try { return { log: markAzkarDone(user, ctx.params.id) }; } catch (e) { return fail(e); }
  });
  router.post("/api/deen/prayed/:id/:day", (ctx) => {
    const user = deenUser(ctx);
    try { return { log: markPrayed(user, ctx.params.id, ctx.params.day) }; } catch (e) { return fail(e); }
  });
  router.post("/api/deen/kahf", async (ctx) => {
    const user = deenUser(ctx);
    try { return { ...confirmKahf(user), kahf: kahfState(user) }; } catch (e) { return fail(e); }
  });
  router.get("/api/deen/hadith", (ctx) => {
    const user = deenUser(ctx);
    const { day, hadith } = hadithToday(user);
    const row = db.get("SELECT hadith_id, note FROM deen_notes WHERE user_id=? AND day=?", user.id, day);
    return { day, hadith, note: row && row.hadith_id === hadith.id ? parse(row.note, null) : null, plan: canDeenNote(user), on: getDeenAdmin().hadithNote && aiEnabled() };
  });
  router.get("/api/deen/verse-of-day", async (ctx) => {
    const user = deenUser(ctx);
    try { return await verseOfDay(user); }
    catch (e) { throw new HttpError(503, e.message || "Today's Qur'an verse couldn't be loaded just now."); }
  });
  router.post("/api/deen/hadith/note", async (ctx) => {
    const user = deenUser(ctx);
    if (!getDeenAdmin().hadithNote || !aiEnabled()) throw new HttpError(503, "Simrah's notes are switched off at the moment. The hadith and its meaning are still here.");
    if (!canDeenNote(user)) throw new HttpError(402, "Simrah's personal note on the daily hadith comes with Plus and the plans above. The hadith and its meaning are free for everyone.", { upgrade: true });
    const cached = await hadithNote(user, new Date(), { create: false });
    if (cached) return { note: cached };
    assertBudget();
    try { return { note: await hadithNote(user) }; } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      throw new HttpError(503, "Simrah couldn't write today's note just now. Try again in a moment.");
    }
  });
  // v1.30 enrolling (before the lesson route below, which would otherwise take these addresses).
  router.post("/api/deen/school/enrol", async (ctx) => {
    const user = deenUser(ctx);
    const out = enrol(user, await readJson(ctx.req));
    if (out?.fresh) emitEvent("deen.enrolled", { id: user.id, name: user.name, email: user.email, number: out.enrol?.no || "" }); // v1.34 webhooks
    return out;
  });
  router.post("/api/deen/school/welcomed", (ctx) => ({ enrol: markWelcomed(deenUser(ctx)) }));
  // v1.48 the school by subject, with no timeline; books are taught chapter by chapter.
  router.get("/api/deen/school/subjects", (ctx) => schoolOverview(deenUser(ctx)));
  router.get("/api/deen/school/subjects/:id", (ctx) => {
    const user = deenUser(ctx);
    const s = subjectDetail(user, ctx.params.id);
    if (!s) throw new HttpError(404, "That subject isn't in Deen Academy.");
    s.videos = videosFor(user, s.id); // v1.51
    if (s.id === "hadith") s.hadithReady = s.hadith.length > 0;
    return s;
  });
  router.get("/api/deen/school/book/:book/:topic", (ctx) => { const user = enrolled(ctx); assertStageOpen(user, 3); return bookLesson(user, ctx.params.book, ctx.params.topic); });
  router.post("/api/deen/school/book/:book/:topic/done", async (ctx) => {
    const user = enrolled(ctx);
    assertStageOpen(user, 3);
    const b = await readJson(ctx.req);
    markBookLesson(user, ctx.params.book, ctx.params.topic, b.score);
    const certificate = graduate(user);
    return { ...schoolOverview(user), certificate: certificate || null };
  });
  // v1.51 the academy: the two Sahihs book by book, module exams (marked here) and the transcript.
  router.get("/api/deen/school/hadith/:col/:n", (ctx) => { const user = enrolled(ctx); assertStageOpen(user, 3); return hadithLesson(user, ctx.params.col, ctx.params.n); });
  router.post("/api/deen/school/hadith/:col/:n/done", async (ctx) => {
    const user = enrolled(ctx);
    assertStageOpen(user, 3);
    const b = await readJson(ctx.req);
    markHadithLesson(user, ctx.params.col, ctx.params.n, b.score);
    const certificate = graduate(user);
    return { ...schoolOverview(user), certificate: certificate || null };
  });
  router.get("/api/deen/school/exam/:id", (ctx) => moduleInfo(enrolled(ctx), ctx.params.id));
  router.post("/api/deen/school/exam/:id/start", (ctx) => startModuleExam(enrolled(ctx), ctx.params.id));
  router.post("/api/deen/school/paper/:sid", async (ctx) => {
    const user = enrolled(ctx);
    const b = await readJson(ctx.req);
    return submitModuleExam(user, ctx.params.sid, b.answers);
  });
  router.get("/api/deen/school/transcript", (ctx) => transcript(enrolled(ctx)));
  router.get("/api/deen/school/report", (ctx) => schoolReport(enrolled(ctx)));
  // v1.64 Deen Academy kept on the phone: the plan, then the lessons in batches.
  router.get("/api/deen/school/offline", (ctx) => offlinePlan(enrolled(ctx), ctx.url.searchParams.get("lang") || ""));
  router.post("/api/deen/school/offline", async (ctx) => { const user = enrolled(ctx); const b = await readJson(ctx.req).catch(() => ({})); return offlineBatch(user, b.paths); });
  // v1.51 Islamic videos: added by the administrator, sorted by Simrah.
  router.get("/api/deen/videos", (ctx) => listVideos(deenUser(ctx), { subject: ctx.url.searchParams.get("subject") || "", q: ctx.url.searchParams.get("q") || "" }));
  router.get("/api/deen/videos/:id", (ctx) => watchVideo(deenUser(ctx), ctx.params.id));
  router.post("/api/deen/videos/:id/watched", (ctx) => markWatched(deenUser(ctx), ctx.params.id));
  router.get("/api/admin/deen/videos", (ctx) => { requireAdmin(ctx); return adminVideos(); });
  router.post("/api/admin/deen/videos", async (ctx) => {
    const admin = requireAdmin(ctx);
    const out = addVideos(admin, await readJson(ctx.req));
    adminLog(admin, "deen-videos", "", `${out.added} video${out.added === 1 ? "" : "s"} added`);
    return out;
  });
  router.put("/api/admin/deen/videos/:id", async (ctx) => { requireAdmin(ctx); return { video: editVideo(ctx.params.id, await readJson(ctx.req)) }; });
  router.post("/api/admin/deen/videos/:id/sort", async (ctx) => ({ video: await resortVideo(ctx.params.id, requireAdmin(ctx)) }));
  router.delete("/api/admin/deen/videos/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    deleteVideo(ctx.params.id);
    adminLog(admin, "deen-videos", ctx.params.id, "Video removed");
    return { ok: true };
  });
  router.post("/api/deen/school/:id", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req);
    try { return saveLesson(user, ctx.params.id, Number(b.score) || 0); } catch (e) { return fail(e); }
  });
  // v1.24.1 a female Arabic voice (Azure neural) for the fixed Arabic of My Deen until the administrator's recordings are there.
  router.post("/api/deen/say", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req);
    let c;
    try { c = await arabicClip(String(b.text || ""), { user }); } catch (e) {
      throw new HttpError(e.status === 400 || e.status === 409 || e.status === 429 ? e.status : 502, e.status === 400 || e.status === 409 || e.status === 429 ? e.message : "The Arabic voice isn't answering just now.", { detail: e.message });
    }
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": c.type, "Content-Length": c.buf.length, "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(c.buf);
  });
  // v1.90 voice narration for a hadith story video; this has its own admin switch.
  router.post("/api/deen/story-voice", async (ctx) => {
    const user = deenUser(ctx);
    if (!featureOn("deenStories", user)) throw new HttpError(403, "Qur'an and hadith story videos are switched off at the moment.");
    const b = await readJson(ctx.req, 32 * 1024);
    const text = String(b.text || "").trim().slice(0, 2800);
    if (!text) throw new HttpError(400, "Add a hadith passage to narrate.");
    let c;
    try { c = await speechClip(text, { user, lang: "en" }); } catch (e) {
      throw new HttpError(e.status === 400 || e.status === 409 || e.status === 429 ? e.status : 502, e.message);
    }
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": c.type, "Content-Length": c.buf.length, "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(c.buf);
  });
  /* ---------- v1.30 Deen Academy: enrolment and the Knowledge Library ---------- */
  const enrolled = (ctx) => {
    const user = deenUser(ctx);
    if (!readEnrol(user) && user.role !== "admin") throw new HttpError(409, "Enrol in Deen Academy first.");
    return user;
  };
  router.get("/api/deen/knowledge", (ctx) => knowledgeOverview(enrolled(ctx)));
  router.get("/api/deen/knowledge/:id", async (ctx) => {
    const user = enrolled(ctx), lesson = knowledgeById(ctx.params.id);
    if (lesson) assertStageOpen(user, stageOf("library", lesson.subject));
    return knowledgeLesson(user, ctx.params.id, { assertBudget });
  });
  router.post("/api/deen/knowledge/:id/done", async (ctx) => {
    const user = enrolled(ctx);
    const lesson = knowledgeById(ctx.params.id);
    if (lesson) assertStageOpen(user, stageOf("library", lesson.subject));
    const b = await readJson(ctx.req);
    const out = markKnowledge(user, ctx.params.id, b.score);
    const certificate = graduate(user);
    let program = null;
    try { program = schoolOverview(user); } catch { /* the lesson is saved */ }
    return { ...out, program, ...(certificate ? { certificate } : {}) };
  });
  // v1.53 the full lessons of Deen Academy, written once for everyone, and their mandatory exam marked here.
  // v1.54 ?lang=ha|yo|ff: the lesson (and its exam) in Hausa, Yoruba or Fulfulde, translated once for everyone.
  router.get("/api/deen/deep/:id", (ctx) => deepLesson(enrolled(ctx), ctx.params.id, { assertBudget, lang: ctx.url.searchParams.get("lang") || "" }));
  router.post("/api/deen/deep/:id/exam", async (ctx) => { const user = enrolled(ctx); const b = await readJson(ctx.req).catch(() => ({})); return startDeepExam(user, ctx.params.id, { lang: String(b.lang || "") }); });
  router.post("/api/deen/deep/paper/:sid", async (ctx) => {
    const user = enrolled(ctx);
    const b = await readJson(ctx.req);
    return submitDeepExam(user, ctx.params.sid, b.answers);
  });
  router.post("/api/admin/deen/deep/:id/rewrite", async (ctx) => {
    const admin = requireAdmin(ctx);
    assertBudget?.();
    adminLog(admin, "deen", "deep", `Rewrite the full lesson ${ctx.params.id}`);
    try { await buildDeep(admin, ctx.params.id, { rewrite: true }); } catch (e) { throw e instanceof HttpError ? e : new HttpError(502, "Simrah couldn't write the full lesson just now. Please try again.", { detail: e.message }); }
    return deepLesson(admin, ctx.params.id);
  });
  router.post("/api/admin/deen/knowledge/:id/rewrite", async (ctx) => {
    const admin = requireAdmin(ctx);
    adminLog(admin, "deen", "knowledge", `Rewrite ${ctx.params.id}`);
    return knowledgeLesson(admin, ctx.params.id, { assertBudget, rewrite: true });
  });

  /* ---------- v1.30 the period and purity guide (sisters) ---------- */
  router.get("/api/deen/cycles", (ctx) => ({ cycles: listCycles(deenUser(ctx)) }));
  router.post("/api/deen/cycles", async (ctx) => ({ cycles: saveCycle(deenUser(ctx), await readJson(ctx.req)) }));
  router.put("/api/deen/cycles/:id", async (ctx) => ({ cycles: saveCycle(deenUser(ctx), await readJson(ctx.req), ctx.params.id) }));
  router.delete("/api/deen/cycles/:id", (ctx) => ({ cycles: deleteCycle(deenUser(ctx), ctx.params.id) }));

  // v1.30 an alarm call: the administrator's recording if there is one, else the male Arabic voice (made once, kept).
  router.get("/api/deen/alarm-sound/:id", async (ctx) => {
    requireUser(ctx);
    const snd = soundById(ctx.params.id);
    if (!snd || snd.kind !== "voice") throw new HttpError(404, "There's no such sound.");
    const rec = readAudio(`alarm:${snd.id}`, "ar");
    let buf, type;
    if (rec) { buf = readFileSync(rec.file); type = rec.type; } else {
      const a = arabicVoice();
      if (a.problem) throw new HttpError(409, "The Arabic voice isn't set up, so the phone's own voice says it.");
      try { const c = await speechClip(snd.ar, { voice: { ...a.voice, voice: ALARM_VOICE, rate: -4 } }); buf = c.buf; type = c.type; } catch (e) {
        throw new HttpError(502, "The Arabic voice isn't answering just now.", { detail: e.message });
      }
    }
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": type, "Content-Length": buf.length, "Cache-Control": `private, max-age=${rec ? 86400 : 2592000}`, "X-Content-Type-Options": "nosniff" });
    ctx.res.end(buf);
  });
  router.get("/api/deen/audio/:key/:lang", (ctx) => {
    requireUser(ctx);
    const a = readAudio(ctx.params.key, ctx.params.lang);
    if (!a) throw new HttpError(404, "There's no recording for this yet.");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": a.type, "Content-Length": a.size, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
    if (ctx.req.method === "HEAD") return ctx.res.end();
    createReadStream(a.file).pipe(ctx.res);
  });
  router.post("/api/admin/deen/audio/:key/:lang", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (Number(ctx.req.headers["content-length"] || 0) > MAX_AUDIO) throw new HttpError(413, "That recording is too long (limit 2 MB).");
    const chunks = [];
    let size = 0;
    for await (const c of ctx.req) { size += c.length; if (size > MAX_AUDIO) throw new HttpError(413, "That recording is too long (limit 2 MB)."); chunks.push(c); }
    let meta;
    try { meta = saveAudio(ctx.params.key, ctx.params.lang, Buffer.concat(chunks), { secs: Number(ctx.url.searchParams.get("secs")) || 0, by: admin.name }); } catch (e) { return fail(e); }
    adminLog(admin, "deen-audio", ctx.params.key, `${AUDIO_LANGS[ctx.params.lang]} · ${Math.round(meta.bytes / 1024)} KB`);
    return { saved: meta, audio: audioMap() };
  });
  router.delete("/api/admin/deen/audio/:key/:lang", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!deleteAudio(ctx.params.key, ctx.params.lang)) throw new HttpError(404, "There's no recording to remove.");
    adminLog(admin, "deen-audio-delete", ctx.params.key, AUDIO_LANGS[ctx.params.lang] || "");
    return { audio: audioMap() };
  });
  router.get("/api/admin/deen/audio", (ctx) => {
    requireAdmin(ctx);
    return { index: audioIndex(), stats: audioStats() };
  });

  const recent = (userId) => {
    const rows = db.all("SELECT id, role, content, citations, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 10", userId, DEEN_HISTORY).reverse();
    const out = [];
    for (const m of rows) {
      if (m.role === "user") out.push({ id: m.id, question: m.content, at: m.created_at, answer: null });
      else if (out.length) out[out.length - 1].answer = parse(m.citations, null);
    }
    return out.filter((x) => x.answer).reverse().slice(0, 5);
  };

  router.post("/api/deen/ask", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req);
    const question = String(b.question || "").trim().slice(0, 1200);
    if (question.length < 6) throw new HttpError(400, "Ask Simrah a little more: what would you like to know?");
    if (!aiEnabled()) throw new HttpError(503, "Simrah's answers need the AI, which isn't switched on. The azkar, duas, Qur'an and everything else in My Deen still work.");
    assertCanAskDeen(user);
    assertBudget();
    const history = (Array.isArray(b.history) ? b.history : []).slice(-3).map((h) => ({ q: String(h?.q || "").slice(0, 400), a: String(h?.a || "").slice(0, 600) }));
    let r;
    try { r = await askDeen(user, { question, history }); } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      throw new HttpError(503, "Simrah couldn't answer just now. Please try again in a moment.");
    }
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, DEEN_HISTORY, "user", question, now());
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, DEEN_HISTORY, "assistant", deenAnswerText(r), json(r), now());
    return { ...r, asksLeft: deenLeft(user) };
  });

  router.post("/api/deen/test-notify", async (ctx) => {
    const user = deenUser(ctx);
    const b = await readJson(ctx.req).catch(() => ({}));
    // v1.30 "prayer" tests the prayer alarm with the learner's chosen sound and buzz.
    const first = String(user.name || "").split(" ")[0];
    const choice = readDeen(user).sounds;
    const snd = soundById(b.kind === "prayer" ? choice.prayer : choice.azkar);
    const words = b.kind === "prayer"
      ? { title: "🕌 Prayer alarm (test)", body: `This is how your prayer alarm sounds and buzzes${first ? `, ${first}` : ""}. With the app open you hear "${snd?.name || "your sound"}".`, requireInteraction: false,
        actions: [{ action: "done", title: "I've prayed ✓" }, { action: "open", title: "Open My Deen" }], done: "/api/deen/test-done", doneMsg: { title: "The tick works", body: "This was a test, so nothing was ticked in My Deen." } }
      : reminderWords(["morning", "afternoon", "evening", "night"].includes(b.kind) ? b.kind : "morning", first);
    let sent = 0;
    for (const s of db.all("SELECT * FROM push_subs WHERE user_id=?", user.id)) {
      try {
        const r = await sendPush(s, { ...words, tag: "deen-test", ...(snd ? { sound: snd.id, vibrate: snd.buzz } : {}) }, { urgency: "high" });
        if (r === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
        else sent++;
      } catch { /* try the next phone */ }
    }
    if (!sent) throw new HttpError(400, "No phone is set up for notifications yet. Turn them on first.");
    return { sent };
  });

  // The tick on the test alarm: it answers, and marks nothing.
  router.post("/api/deen/test-done", (ctx) => { deenUser(ctx); return { ok: true }; });

  /* ---------- administrators ---------- */
  // v1.47 Islamic books from the catalogue placed in Deen Academy.
  router.get("/api/admin/deen/school-books", (ctx) => { requireAdmin(ctx); return adminSchoolBooks(); });
  // v1.50 Simrah reviews the school: duplicate lessons and untidy titles, applied by the administrator.
  router.get("/api/admin/deen/review", (ctx) => { requireAdmin(ctx); return reviewState(); });
  router.post("/api/admin/deen/review", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (b.useAi !== false) assertBudget?.();
    adminLog(admin, "deen-review", "", b.useAi === false ? "Matched lessons by title" : "Simrah reviews Deen Academy");
    startReview(admin, { useAi: b.useAi !== false });
    return reviewState();
  });
  router.put("/api/admin/deen/review", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = applyReview(b);
    adminLog(admin, "deen-review", "", b.undo ? `Undid a merge (${b.undo})` : b.discard ? "Discarded the review" : `Applied ${(b.merges || []).length} merges`);
    return out;
  });
  router.put("/api/admin/deen/school-books", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = saveSchoolBooks(b);
    adminLog(admin, "deen-school-books", "", `${out.chosen.length} books in Deen Academy`);
    return out;
  });
  router.get("/api/admin/deen", (ctx) => {
    requireAdmin(ctx);
    return { settings: typedDeenAdmin(), prices: { stored: storedPrices(), using: getDeenAdmin().pricesAuto, ...priceStatus() }, stats: deenStats(), school: enrolStats(), quran: { saved: quranSaved(), saving: quranSaveState() }, audio: { index: audioIndex(), stats: audioStats() } };
  });
  router.put("/api/admin/deen", async (ctx) => {
    const admin = requireAdmin(ctx);
    const settings = saveDeenAdmin(await readJson(ctx.req));
    adminLog(admin, "deen", "settings", `Hijri ${settings.hijriAdjust >= 0 ? "+" : ""}${settings.hijriAdjust} · ${settings.method} · gold ₦${settings.goldPerGram}/g`);
    return { settings };
  });
  router.post("/api/admin/deen/prices", async (ctx) => {
    const admin = requireAdmin(ctx);
    const stored = await refreshPrices({ force: true });
    adminLog(admin, "deen", "prices", "Refresh the gold and silver prices");
    if (!stored || Date.now() - Date.parse(stored.at) > 120_000) throw new HttpError(502, `Couldn't reach the price services${priceStatus().lastError ? ` (${priceStatus().lastError})` : ""}. The last prices stay in use.`);
    return { prices: { stored, using: getDeenAdmin().pricesAuto, ...priceStatus() } };
  });
  router.post("/api/admin/deen/quran", (ctx) => {
    const admin = requireAdmin(ctx);
    adminLog(admin, "deen", "quran", "Keep the whole Qur'an on the server");
    return { saving: saveWholeQuran(), saved: quranSaved() };
  });
}
