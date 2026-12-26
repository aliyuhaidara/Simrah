import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { studentBrief } from "../pipeline.js";
import { mistakesOf } from "./insight.js";
import { LESSON_LANGS, cachedLanguage, explainInLanguage } from "../languages.js";
import { FOCUS_LENGTHS, MOODS, REFLECTIONS, examKit, focusSummary, logFocus, moodToday, saveMood, saveReflection } from "../wellbeing.js";

/*
 * v1.32 Simrah for everyone.
 *   POST /api/topics/:id/language   { lang: ha|yo|ig|pcm } → { markdown, cached } the lesson in that language
 *   GET  /api/wellbeing             today's mood, focus minutes, the moods and focus lengths
 *   POST /api/wellbeing/mood        { mood, lighter? } → today's mood
 *   POST /api/focus                 { minutes, packId?, startedAt? } → the session kept, and the totals
 *   GET  /api/exam-kit              the Exam Day Kit for the nearest exam
 *   POST /api/exam-kit/reflect      { how: well|unsure|hard, note? }
 */
export function registerWellbeing(router, { requireUser, ownTopic, assertBudget }) {
  const need = (user, key, what) => { if (!featureOn(key, user)) throw new HttpError(403, `${what} is switched off at the moment.`); };

  router.post("/api/topics/:id/language", async (ctx) => {
    const user = requireUser(ctx);
    need(user, "myLanguage", "Lessons in Nigerian languages");
    const t = ownTopic(user, ctx.params.id);
    const b = await readJson(ctx.req);
    const lang = String(b.lang || "");
    if (!LESSON_LANGS[lang]) throw new HttpError(400, "Choose Hausa, Yoruba, Igbo, Fulfulde, Igala or Pidgin.");
    // Someone already had this lesson in this language: it's free.
    const kept = cachedLanguage(t, lang);
    if (kept) return { markdown: kept, cached: true, lang };
    if (!aiEnabled()) throw new HttpError(400, "Lessons in other languages need the AI engine, which isn't switched on yet.");
    assertCanAsk(user); // the first time, it is a question to Simrah and counts as one
    assertBudget();
    try {
      const r = await explainInLanguage(t, lang, user.id, studentBrief(user.id));
      quota.noteAsk(user.id);
      return { ...r, lang };
    } catch (error) {
      throw new HttpError(502, "Simrah couldn't write it in that language just now. Please try again in a minute.", { detail: error.message });
    }
  });

  router.get("/api/wellbeing", (ctx) => {
    const user = requireUser(ctx);
    return {
      mood: moodToday(user.id),
      moods: Object.entries(MOODS).map(([id, m]) => ({ id, label: m.label })),
      focus: focusSummary(user.id),
      lengths: FOCUS_LENGTHS,
    };
  });

  router.post("/api/wellbeing/mood", async (ctx) => {
    const user = requireUser(ctx);
    need(user, "checkIn", "The daily check-in");
    const b = await readJson(ctx.req);
    try {
      return { mood: saveMood(user.id, String(b.mood || ""), b.lighter === undefined ? null : !!b.lighter, ctx.doneAt) };
    } catch (e) { throw new HttpError(400, e.message); }
  });

  router.post("/api/focus", async (ctx) => {
    const user = requireUser(ctx);
    need(user, "focus", "Focus sessions");
    const b = await readJson(ctx.req);
    try {
      const s = logFocus(user.id, { minutes: b.minutes, packId: b.packId || null, startedAt: b.startedAt || null, at: ctx.doneAt });
      return { session: s, focus: focusSummary(user.id) };
    } catch (e) { throw new HttpError(400, e.message); }
  });

  router.get("/api/exam-kit", (ctx) => {
    const user = requireUser(ctx);
    need(user, "examKit", "The Exam Day Kit");
    return { ...examKit(user, { mistakes: mistakesOf(user.id).items }), reflections: REFLECTIONS };
  });

  router.post("/api/exam-kit/reflect", async (ctx) => {
    const user = requireUser(ctx);
    need(user, "examKit", "The Exam Day Kit");
    const b = await readJson(ctx.req);
    try { return { reflection: saveReflection(user, String(b.how || ""), b.note, ctx.doneAt) }; } catch (e) { throw new HttpError(400, e.message); }
  });
}
