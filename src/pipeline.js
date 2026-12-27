import { freshly } from "./aiCache.js";
import { UNI_PREFIX, ensureOutline } from "./university.js";
import { createHash, randomUUID } from "node:crypto";
import { emitEvent } from "./webhooks.js";
import { readFile, rm } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { aiEnabled, config, webSearchEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { moodBrief } from "./wellbeing.js";
import { blocksToText, extractDocument, textToBlocks } from "./extract/index.js";
import { aiPaused, readImage, readScannedPdf, transcribe } from "./engine/ai.js";
import { packIdf } from "./engine/builtin.js";
import { segment } from "./engine/segment.js";
import { filterTopics } from "./engine/relevance.js";
import { profileBrief } from "./engine/profile.js";
import { teachTopic } from "./engine/teach.js";
import { assignTopic, findPastQuestions, readPaper } from "./engine/past.js";
import { lookupPaper, lookupPast, rememberPaper, rememberPast } from "./answerbank.js";
import { wordCount } from "./engine/text.js";
import { aiLessonsLeft } from "./plans.js";
import { giveBack, giveBackFailed, giveBackPast } from "./quota.js";
import { overBudget } from "./cost.js";
import { nameFromFile, publishIslamicBook } from "./books.js";
import { alertAdmins } from "./notify/alerts.js";
import { composeLesson, lessonKernel } from "./engine/kernel.js";
import { MIN_WORDS, deepenOn, isLongTrack, outlineFor, resectionAll } from "./lessonDepth.js";
import { cachedLesson, curriculumTopic, lessonKey, keepLesson, publishSchoolCourse, publishUniUpload, schoolBrief, syllabusFor, topicMaterial } from "./school.js";
import { refreshEntry, syncSharedPastSet } from "./catalogue.js";

/*
 * Background work, one job at a time:
 *   build    – read new files and write a lesson for every topic
 *   include  – write the lesson for a section that had been set aside
 *   rebuild  – write one lesson again with the AI engine (asked for by the learner)
 *   upgrade  – replace stand-in lessons (built without AI) with AI lessons, a few at a time
 *   past     – turn an uploaded past paper, or a web search, into a bank of past questions
 *   syllabus – write a school course's lessons from the curriculum topic list (no upload)
 *
 * When the AI engine is on, every lesson is written by it. If the AI cannot write one right now (busy, daily
 * limit), the learner gets a stand-in from the built-in engine marked ai_pending, and upgrade jobs keep trying
 * in the background until every lesson is an AI lesson.
 */

let running = false;
let wake = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s) => createHash("sha1").update(s).digest("hex");

function addJob(kind, packId, userId, message, extra = {}) {
  const id = "j_" + randomUUID();
  db.run("INSERT INTO jobs (id, kind, pack_id, topic_id, ref, user_id, status, progress, message, created_at, updated_at) VALUES (?,?,?,?,?,?,'queued',0,?,?,?)",
    id, kind, packId, extra.topicId || null, extra.ref || null, userId, message, now(), now());
  kick();
  return id;
}

/** Is a build of this course already queued or running? */
export const activeBuild = (packId) => db.get("SELECT id FROM jobs WHERE pack_id=? AND kind='build' AND status IN ('queued','running','paused')", packId)?.id || null;

/** `quotaRef` is the weekly-allowance record this build used; it is handed back if the build writes no lesson at all. */
export function enqueueBuild(packId, userId, quotaRef = null) {
  const existing = activeBuild(packId);
  if (existing) return existing;
  db.run("UPDATE packs SET status='processing', error=NULL, updated_at=? WHERE id=?", now(), packId);
  return addJob("build", packId, userId, "Waiting to start…", { ref: quotaRef });
}

/**
 * A build that produced nothing does not count against the week's allowance:
 *   failed    – handed back (a few times a week at most: reading a photo may already have cost an AI call);
 *   stopped   – handed back only if the AI had not been asked for anything yet. Stopping a build once lessons
 *               are being written must not be a way to have them written for free.
 */
function refundBuild(job, why = "failed") {
  if (job.kind !== "build" || !job.ref) return;
  if (db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0 AND created_at>=?", job.pack_id, job.created_at)) return;
  if (why === "stopped") {
    if (!db.get("SELECT 1 FROM ai_usage WHERE user_id=? AND created_at>=? LIMIT 1", job.user_id, job.created_at)) giveBack(job.ref);
  } else giveBackFailed(job.ref);
}

function update(jobId, progress, message, stats = null) {
  if (stats) db.run("UPDATE jobs SET progress=?, message=?, stats=?, updated_at=? WHERE id=?", Math.round(progress), message, json(stats), now(), jobId);
  else db.run("UPDATE jobs SET progress=?, message=?, updated_at=? WHERE id=?", Math.round(progress), message, now(), jobId);
}

/** Builds the lesson for a section that was skipped as non-core, because the student asked for it. */
export function enqueueInclude(packId, topicId, userId) {
  const existing = db.get("SELECT id FROM jobs WHERE topic_id=? AND status IN ('queued','running','paused')", topicId);
  return existing ? existing.id : addJob("include", packId, userId, "Preparing this section…", { topicId });
}

/** Rebuilds one already-built lesson with the AI engine. */
export function enqueueRebuild(packId, topicId, userId) {
  const existing = db.get("SELECT id FROM jobs WHERE topic_id=? AND status IN ('queued','running','paused')", topicId);
  return existing ? existing.id : addJob("rebuild", packId, userId, "Preparing to rebuild this lesson…", { topicId });
}

/** Replaces this course's stand-in lessons with AI lessons (a few per job, so other learners' builds get a turn). */
export function enqueueUpgrade(packId, userId) {
  const existing = db.get("SELECT id FROM jobs WHERE pack_id=? AND kind='upgrade' AND status IN ('queued','running','paused')", packId);
  return existing ? existing.id : addJob("upgrade", packId, userId, "Waiting to upgrade lessons…");
}

/** Writes a school course's lessons from the curriculum (lessons another learner already has are copied, not rewritten). */
export function enqueueSyllabus(packId, userId) {
  const existing = db.get("SELECT id FROM jobs WHERE pack_id=? AND kind='syllabus' AND status IN ('queued','running','paused')", packId);
  if (existing) return existing.id;
  db.run("UPDATE packs SET status='processing', error=NULL, updated_at=? WHERE id=?", now(), packId);
  return addJob("syllabus", packId, userId, "Lining up the lessons…");
}

/** Reads an uploaded past paper, or searches the web, and adds the questions to the course. */
export function enqueuePast(packId, setId, userId) {
  return addJob("past", packId, userId, "Waiting to start…", { ref: setId });
}

export function kick() {
  if (wake) wake();
  if (!running) loop();
}

const MAX_ATTEMPTS = 4; // how many times an interrupted build is picked up again before giving up
const UPGRADE_BATCH = 6;
const MAX_UPGRADE_TRIES = 3; // each try is two AI calls, paid for even when the reply is unusable

class Cancelled extends Error {}
class Paused extends Error {}

/**
 * Throws when the student stopped this build or deleted the course, so a cancelled job ends at once. v1.21: also when
 * an administrator paused it; the job then waits, keeping the lessons already written, until it is resumed.
 */
function assertActive(job) {
  const j = db.get("SELECT status FROM jobs WHERE id=?", job.id);
  if (!j || j.status === "cancelled" || !db.get("SELECT 1 FROM packs WHERE id=?", job.pack_id)) throw new Cancelled("Stopped.");
  if (j.status === "paused") throw new Paused("Paused.");
}

/** Files a build was reading go back to "ready to build", so the next run reads them again (finished lessons are kept). */
export function requeueSources(job) {
  if (job.kind !== "build") return;
  db.run("UPDATE sources SET status='uploaded' WHERE pack_id=? AND status IN ('processing','done') AND original_removed=0 AND stored_path<>'' AND (job_id=? OR NOT EXISTS (SELECT 1 FROM topics t WHERE t.source_id=sources.id))", job.pack_id, job.id);
}

/** Stops queued/running builds of a course. The pack goes back to ready (if it has lessons) or draft. */
export function cancelBuilds(packId) {
  for (const job of db.all("SELECT * FROM jobs WHERE pack_id=? AND kind='build' AND status IN ('queued','running','paused')", packId)) refundBuild(job, "stopped");
  db.run("UPDATE jobs SET status='cancelled', message='Stopped', paused_by=NULL, updated_at=? WHERE pack_id=? AND status IN ('queued','running','paused')", now(), packId);
  if (!db.get("SELECT 1 FROM packs WHERE id=?", packId)) return;
  const hasTopics = !!db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", packId);
  // Files the stopped build had read but written no lesson from go back to "ready to build" (otherwise they could
  // neither be built nor removed).
  db.run("UPDATE sources SET status='uploaded' WHERE pack_id=? AND (status='processing' OR (status='done' AND original_removed=0 AND stored_path<>'' AND NOT EXISTS (SELECT 1 FROM topics t WHERE t.source_id=sources.id)))", packId);
  for (const s of db.all("SELECT id FROM past_sets WHERE pack_id=? AND status IN ('queued','working')", packId)) giveBackPast(s.id);
  db.run("UPDATE past_sets SET status='failed', error='Stopped.' WHERE pack_id=? AND status IN ('queued','working')", packId);
  db.run("UPDATE packs SET status=?, error=NULL, updated_at=? WHERE id=?", hasTopics ? "ready" : "draft", now(), packId);
}

/**
 * v1.21: an administrator stops one background job. A course build or a school course stops the way the learner's
 * own Stop does (allowance handed back if nothing was written); a past-questions set is handed back; a lesson upgrade
 * or rebuild just ends, leaving the lesson as it was.
 */
export function cancelJob(jobId, message = "Stopped by an administrator") {
  const job = db.get("SELECT * FROM jobs WHERE id=? AND status IN ('queued','running','paused')", jobId);
  if (!job) return false;
  if (["build", "include", "syllabus"].includes(job.kind)) {
    cancelBuilds(job.pack_id);
    db.run("UPDATE jobs SET message=? WHERE id=?", message, job.id);
  } else {
    db.run("UPDATE jobs SET status='cancelled', message=?, paused_by=NULL, updated_at=? WHERE id=?", message, now(), job.id);
    if (job.kind === "past" && job.ref && db.run("UPDATE past_sets SET status='failed', error='Stopped by an administrator.' WHERE id=? AND status IN ('queued','working')", job.ref).changes) giveBackPast(job.ref);
  }
  return true;
}

/** Pauses jobs that are waiting or running; a running job stops at its next lesson and keeps what it wrote. */
export function pauseJob(jobId, adminId = null) {
  return db.run("UPDATE jobs SET status='paused', paused_by=?, message='Paused by an administrator', updated_at=? WHERE id=? AND status IN ('queued','running')", adminId, now(), jobId).changes > 0;
}

export function resumeJob(jobId) {
  const ok = db.run("UPDATE jobs SET status='queued', paused_by=NULL, message='Carrying on…', updated_at=? WHERE id=? AND status='paused'", now(), jobId).changes > 0;
  if (ok) kick();
  return ok;
}

/** Moves a waiting job to the front of the queue. */
export function prioritiseJob(jobId) {
  const top = db.get("SELECT COALESCE(MAX(priority),0) AS p FROM jobs WHERE status IN ('queued','paused')").p;
  return db.run("UPDATE jobs SET priority=? WHERE id=? AND status IN ('queued','paused')", top + 1, jobId).changes > 0;
}

/** Removes what belongs to one lesson. keepProgress keeps the learner's "done" tick and their quiz history. */
function clearTopicChildren(topicId, { keepProgress = false } = {}) {
  for (const t of keepProgress ? ["cards"] : ["cards", "questions", "topic_progress", "attempts"]) db.run(`DELETE FROM ${t} WHERE topic_id=?`, topicId);
  // Past questions filed under this lesson stay; only the lesson's own questions are replaced.
  if (keepProgress) db.run("DELETE FROM questions WHERE topic_id=? AND origin='lesson'", topicId);
}

export function startWorker() {
  // Jobs that were running when the server restarted are picked up again. A build keeps the lessons it had
  // already written and continues with the rest; after several interrupted tries it is stopped for good.
  for (const job of db.all("SELECT * FROM jobs WHERE status='running'")) {
    if (job.kind === "build") {
      if (job.attempts >= MAX_ATTEMPTS) {
        db.run("UPDATE jobs SET status='failed', message='Stopped: this was taking too long.', updated_at=? WHERE id=?", now(), job.id);
        refundBuild(job);
        const has = !!db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", job.pack_id);
        db.run("UPDATE sources SET status='uploaded' WHERE pack_id=? AND status='processing'", job.pack_id);
        db.run("UPDATE packs SET status=?, error=?, updated_at=? WHERE id=?", has ? "ready" : "failed", "The last build was taking too long and was stopped. Add one course at a time, or try again.", now(), job.pack_id);
        continue;
      }
      // Files this build was reading are read again (their finished lessons are recognised and kept).
      requeueSources(job);
    }
    db.run("UPDATE jobs SET status='queued', message='Resuming after restart…' WHERE id=?", job.id);
  }
  // v2.98.1 files left "done" by an older version when Stop was pressed while they were being read: ready to build again.
  db.run(`UPDATE sources SET status='uploaded' WHERE status='done' AND original_removed=0 AND stored_path<>''
    AND EXISTS (SELECT 1 FROM packs p WHERE p.id=sources.pack_id AND p.status='draft') AND NOT EXISTS (SELECT 1 FROM topics t WHERE t.pack_id=sources.pack_id)
    AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.pack_id=sources.pack_id AND j.status IN ('queued','running','paused'))`);
  db.run("UPDATE past_sets SET status='queued' WHERE status='working'");
  try { const n = resectionAll(); if (n) console.log(`[lessons] ${n} lessons now read section by section`); } catch (e) { console.error("[lessons]", e.message); }
  loop();
  startUpgradeTimer();
}

// v1.44 a lesson the learner asked to rebuild is always written afresh, never from a saved answer.
const RUNNERS = { build: runBuild, include: runInclude, rebuild: (job) => freshly(() => runRebuild(job)), upgrade: runUpgrade, past: runPast, syllabus: runSyllabus };

async function loop() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const job = db.get("SELECT * FROM jobs WHERE status='queued' ORDER BY COALESCE(priority,0) DESC, created_at LIMIT 1");
      if (!job) break;
      db.run("UPDATE jobs SET status='running', attempts=attempts+1, updated_at=? WHERE id=?", now(), job.id);
      try {
        await (RUNNERS[job.kind] || runBuild)(job);
        // A job paused after its last check has nothing left to wait for: it finished.
        db.run("UPDATE jobs SET status='done', progress=100, message='Ready', paused_by=NULL, updated_at=? WHERE id=? AND status IN ('running','paused')", now(), job.id);
        // v1.44 an administrator's university course upload goes into the catalogue once it's fully built.
        try { publishUniUpload(job.pack_id); } catch (e) { console.error("[university] catalogue", e.message); }
      } catch (error) {
        // The stop request already tidied up the pack — whatever the job tripped over on its way out.
        const status = db.get("SELECT status FROM jobs WHERE id=?", job.id)?.status;
        if (error instanceof Cancelled || status === "cancelled") continue;
        if (error instanceof Paused || status === "paused") { requeueSources(job); continue; }
        console.error("[job]", job.id, job.kind, error);
        const message = String(error.message).slice(0, 300);
        db.run("UPDATE jobs SET status='failed', message=?, updated_at=? WHERE id=?", message, now(), job.id);
        refundBuild(job);
        const who = db.get("SELECT p.title, u.name, u.email FROM packs p LEFT JOIN users u ON u.id=p.user_id WHERE p.id=?", job.pack_id);
        alertAdmins("build", { title: `A course build failed${who?.title ? `: ${who.title}` : ""}`, lines: [`${who?.name ? `${who.name}'s` : "A"} ${job.kind === "past" ? "past-questions set" : "course"}${who?.title ? ` "${who.title}"` : ""} could not be built.`, `Reason: ${message}`, "Their allowance was given back. Open Learners' uploads to look at it."], href: "/admin/uploads", key: `build:${job.pack_id}:${job.kind}`, every: 24 * 3_600_000 });
        if (job.kind === "past") { db.run("UPDATE past_sets SET status='failed', error=? WHERE id=?", message, job.ref); giveBackPast(job.ref); }
        else if (job.kind === "build" || job.kind === "include" || job.kind === "syllabus")
          db.run("UPDATE packs SET status=?, error=?, updated_at=? WHERE id=?",
            db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=?", job.pack_id).n ? "ready" : "failed", message, now(), job.pack_id);
      }
    }
  } finally {
    running = false;
  }
}

/** Reads one stored upload into text blocks. `src` needs { stored_path, kind, mime, filename }. */
async function extractSource(src, userId, onProgress) {
  let buf = await readFile(src.stored_path);
  if (src.stored_path.endsWith(".gz")) buf = gunzipSync(buf);
  if (src.kind === "image") {
    if (!aiEnabled()) throw new Error("Photos are read by the AI engine, which isn't switched on yet. Upload a PDF, Word or PowerPoint file instead.");
    return textToBlocks(await readImage(buf, src.mime, userId));
  }
  if (src.kind === "audio") return textToBlocks(await transcribe(buf, src.mime, src.filename, userId));
  if (src.kind === "legacy") throw new Error("Old .doc/.ppt files aren't supported. Open the file and save it as .docx / .pptx or PDF, then upload again.");
  const result = await extractDocument(src.kind, buf, { onProgress });
  if (src.kind === "pdf" && result.scanned) {
    if (!aiEnabled()) throw new Error("This PDF is a scan (pictures of pages, no selectable text). Scanned PDFs need the AI engine, which isn't switched on yet.");
    const admin = userId && db.get("SELECT role FROM users WHERE id=?", userId)?.role === "admin";
    return textToBlocks(await readScannedPdf(buf, result.pages, userId, onProgress, { maxPages: admin ? Infinity : undefined }));
  }
  return result;
}

/**
 * Writes one lesson with the AI, trying again after a pause if the service was busy. Returns the AI lesson, or
 * (when it really could not be written) the built-in stand-in with `aiError` set.
 */
async function teachWithRetry(topic, ctx, opts, job) {
  let lesson;
  for (let attempt = 0; attempt < 2; attempt++) {
    lesson = await teachTopic(topic, ctx, opts);
    if (lesson.engine === "ai") return lesson;
    // A wrong key or a refused request will not get better by asking again.
    if (attempt === 1 || /API error 4(00|01|03|04)/.test(lesson.aiError || "")) break;
    if (job) assertActive(job);
    await sleep(config.ai.retryPauseMs);
  }
  return lesson;
}

async function runBuild(job) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!pack) throw new Error("Study pack no longer exists.");
  const pending = db.all("SELECT * FROM sources WHERE pack_id=? AND status IN ('uploaded','processing') ORDER BY created_at", pack.id);
  const useAi = aiEnabled();

  // 1. Read every new file (0–30%).
  const extracted = [];
  for (const [i, src] of pending.entries()) {
    assertActive(job);
    const base = (i / Math.max(1, pending.length)) * 30;
    update(job.id, base, `Reading ${src.filename}…`);
    db.run("UPDATE sources SET status='processing', job_id=? WHERE id=?", job.id, src.id);
    try {
      const out = await extractSource(src, job.user_id, (f) => update(job.id, base + (f * 30) / Math.max(1, pending.length), `Reading ${src.filename}…`));
      const blocks = out.blocks || [];
      const text = blocksToText(blocks);
      if (wordCount(text) < 30) throw new Error("We couldn't find enough readable text in this file.");
      // v2.98.1 stopped while this file was being read: Stop has already put it back to "ready to build". Marking it done
      // here left a file with no lessons that could neither be built nor removed.
      assertActive(job);
      db.run("UPDATE sources SET status='done', error=NULL, text=?, structure=NULL WHERE id=?", text, src.id);
      extracted.push({ id: src.id, title: src.filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), blocks, text, filename: src.filename });
    } catch (error) {
      if (error instanceof Cancelled || error instanceof Paused) throw error;
      assertActive(job);
      db.run("UPDATE sources SET status='failed', error=? WHERE id=?", String(error.message).slice(0, 300), src.id);
    }
  }
  if (!extracted.length) {
    const errors = db.all("SELECT filename, error FROM sources WHERE pack_id=? AND status='failed'", pack.id);
    if (!db.get("SELECT 1 FROM topics WHERE pack_id=?", pack.id))
      throw new Error(errors.map((e) => `${e.filename}: ${e.error}`).join(" ") || "No readable files.");
    // New files for a course that already has lessons, and none of them could be read: nothing was built, so
    // this upload is handed back, and the course goes back to how it was (with a note about the files).
    refundBuild(job);
    db.run("UPDATE packs SET status='ready', error=?, updated_at=? WHERE id=?", errors.map((e) => `${e.filename}: ${e.error}`).join(" ").slice(0, 300) || null, now(), pack.id);
    return;
  }

  // Nobody typed a name: Simrah names the course (or book) from the first file's opening pages.
  if (pack.title_auto) {
    update(job.id, 31, "Working out what this is called…");
    try { await nameFromFile(pack, extracted[0], { useAi: useAi && !aiPaused() && !overBudget(), userId: job.user_id }); } catch (e) { console.error("[naming]", e.message); }
    Object.assign(pack, db.get("SELECT title FROM packs WHERE id=?", pack.id)); // the lessons are written for the new title
  }

  // 2. Find topics (30–35%) and set aside anything that isn't course content (preface, author bio, contents…).
  update(job.id, 32, "Finding the topics…");
  assertActive(job);
  // Each file is split on its own, so lessons never mix two files and each lesson knows where it came from.
  const found = [];
  const skipped = [];
  for (const e of extracted) {
    const parts = segment([e]);
    const { keep, skipped: late } = filterTopics(parts);
    for (const t of keep) found.push({ ...t, sourceId: e.id });
    for (const t of [...(parts.dropped || []), ...late]) skipped.push({ ...t, sourceId: e.id });
  }
  if (!found.length) throw new Error("We couldn't find enough readable text to build lessons.");

  // A build that was interrupted keeps the lessons it finished: anything already stored for these files is not written again.
  const sourceIds = extracted.map((e) => e.id);
  const marks = sourceIds.map(() => "?").join(",");
  const done = new Set(db.all(`SELECT source_id, source_text FROM topics WHERE pack_id=? AND source_id IN (${marks})`, pack.id, ...sourceIds).map((t) => t.source_id + ":" + sha1(t.source_text)));
  const keyOf = (t) => t.sourceId + ":" + sha1(t.paragraphs.join("\n\n"));
  const ordBase = db.get(`SELECT COALESCE(MAX(ord), -1) AS m FROM topics WHERE pack_id=? AND (source_id IS NULL OR source_id NOT IN (${marks}))`, pack.id, ...sourceIds).m + 1;
  const newTopics = found.map((t, i) => ({ ...t, ord: ordBase + i })).filter((t) => !done.has(keyOf(t)));

  const existing = db.all("SELECT id, title, source_text FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id).map((t) => ({ ...t, paragraphs: t.source_text.split("\n\n") }));
  const idf = packIdf([...existing, ...newTopics]);
  const packTerms = db.all("SELECT terms FROM topics WHERE pack_id=? AND skipped=0", pack.id).flatMap((t) => parse(t.terms, []));
  const book = pack.kind === "islamic";
  const student = book ? BOOK_BRIEF : studentBrief(job.user_id);
  if (!useAi) {
    // Collect terms from all new topics first so questions can use cross-topic distractors.
    const { buildTopic } = await import("./engine/builtin.js");
    for (const t of newTopics) packTerms.push(...buildTopic(t, { idf, packTerms: [] }).terms);
  }

  // 3. Teach each topic (35–100%), a few at a time. With the AI engine on, every lesson is an AI lesson; one
  // the AI cannot write right now gets a stand-in and is upgraded in the background (see runUpgrade).
  let ord = ordBase + found.length;
  let aiStreak = 0;
  let aiOff = false;
  let aiQuota = useAi ? aiLessonsLeft(db.get("SELECT id, role FROM users WHERE id=?", job.user_id) || { id: job.user_id }) : 0;
  let finished = found.length - newTopics.length;
  const startedAt = Date.now();
  const queue = [...newTopics];
  const worker = async () => {
    for (;;) {
      const t = queue.shift();
      if (!t) return;
      assertActive(job);
      if (useAi && !aiOff && config.ai.buildBudgetMs && Date.now() - startedAt > config.ai.buildBudgetMs) aiOff = true;
      const ai = useAi && !aiOff && aiQuota > 0;
      if (ai) aiQuota--;
      update(job.id, 35 + (finished / found.length) * 64, `Writing lesson ${Math.min(finished + 1, found.length)} of ${found.length}…`, { done: finished, total: found.length });
      const opts = { useAi: ai, userId: job.user_id, courseTitle: pack.title, student, book, compact: true };
      const lesson = ai ? await teachWithRetry(t, { idf, packTerms, seed: pack.id + t.title }, opts, job) : await teachTopic(t, { idf, packTerms, seed: pack.id + t.title }, opts);
      if (ai) {
        // Four lessons in a row that the AI could not write: it is down, so stop waiting on it for this build.
        if (lesson.engine !== "ai") { if (++aiStreak >= 4) aiOff = true; } else aiStreak = 0;
      }
      assertActive(job); // right before writing: nothing is saved for a course that was stopped or deleted
      storeLesson(pack, { id: "t_" + randomUUID(), ord: t.ord, title: (lesson.engine === "ai" && lesson.title) || t.title, text: t.paragraphs.join("\n\n"), words: t.words, sourceId: t.sourceId, aiPending: useAi && lesson.engine !== "ai" }, lesson);
      finished++;
      update(job.id, 35 + (finished / found.length) * 64, finished < found.length ? `Writing lesson ${Math.min(finished + 1, found.length)} of ${found.length}…` : "Finishing up…", { done: finished, total: found.length });
    }
  };
  await Promise.all(Array.from({ length: useAi ? config.ai.concurrency : 1 }, worker));
  for (const sk of skipped) {
    const text = sk.paragraphs.join("\n\n");
    if (done.has(sk.sourceId + ":" + sha1(text))) continue;
    db.run(
      "INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, engine, skipped, skip_reason, source_id, created_at) VALUES (?,?,?,?,?,?,?,1,?,?,?)",
      "t_" + randomUUID(), pack.id, ord++, sk.title, text, sk.words, "builtin", sk.reason, sk.sourceId || null, now(),
    );
  }

  // 4. Free the space: the lessons are built from the extracted text, so the original upload is no longer needed.
  // (Done before the course is marked ready, so "ready" really means nothing is still working on it.)
  try {
    await compactSources(extracted.map((e) => e.id));
  } catch (error) {
    console.error("[build] could not remove an original after building", pack.id, error.message); // the lessons are fine; tidy-up can wait
  }
  const failed = db.all("SELECT filename, error FROM sources WHERE pack_id=? AND status='failed'", pack.id);
  finishPack(pack.id, failed.map((f) => `${f.filename}: ${f.error}`));
  // A few lessons missed while the AI was otherwise answering: try them again straight away. If the AI was down
  // for the whole build, the timer tries again later instead of hammering it now.
  if (useAi && !aiOff && db.get("SELECT 1 FROM topics WHERE pack_id=? AND ai_pending=1 AND skipped=0", pack.id)) enqueueUpgrade(pack.id, job.user_id);
}

/** Sets a course's totals, engine and the note the learner sees about lessons still waiting for the AI. */
function finishPack(packId, extraNotes = []) {
  const words = db.get("SELECT COALESCE(SUM(word_count),0) AS w FROM topics WHERE pack_id=? AND skipped=0", packId).w;
  const engine = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND engine='ai'", packId).n ? "ai" : "builtin";
  const waiting = aiEnabled() ? db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND ai_pending=1 AND skipped=0", packId).n : 0;
  const notes = [...extraNotes, waiting ? `${waiting} lesson${waiting === 1 ? " is" : "s are"} waiting for the AI tutor, which was busy. ${waiting === 1 ? "It" : "They"} will be upgraded automatically — you can study everything else now.` : ""].filter(Boolean).join(" ");
  db.run("UPDATE packs SET status='ready', word_count=?, engine=?, error=?, updated_at=? WHERE id=?", words, engine, notes || null, now(), packId);
  // v2.45.2 videos an administrator put under this subject or course before its lessons existed find their lessons now
  if (db.get("SELECT 1 FROM packs WHERE id=? AND syllabus IS NOT NULL", packId)) import("./videoHub.js").then((m) => m.queueVideoMapping(15_000)).catch(() => {});
  try { const p = db.get("SELECT p.id, p.title, p.user_id, u.name, u.email FROM packs p LEFT JOIN users u ON u.id=p.user_id WHERE p.id=?", packId); if (p) emitEvent("course.ready", { id: p.id, title: p.title, userId: p.user_id, name: p.name, email: p.email, words, engine }); } catch { /* never hold up a build */ } // v1.34 webhooks
  // A school subject whose lessons are all written goes into the catalogue, so nobody pays to build it again.
  try { publishSchoolCourse(packId); } catch (e) { console.error("[school] catalogue", e.message); }
  // So does an Islamic book an administrator built.
  try { publishIslamicBook(packId); } catch (e) { console.error("[books] catalogue", e.message); }
}

/** Islamic books are written for any reader, not for one learner's profile. */
const BOOK_BRIEF = "Reader: a Muslim learner (any age from secondary school up) studying this book to understand it well, in clear simple English.";

export function studentBrief(userId) {
  const user = db.get("SELECT * FROM users WHERE id=?", userId);
  const weak = db.all(
    `SELECT t.title FROM topics t JOIN attempts a ON a.topic_id=t.id WHERE a.user_id=? AND t.skipped=0 GROUP BY t.id HAVING COUNT(*)>=4 AND AVG(a.correct)<0.6 ORDER BY AVG(a.correct) LIMIT 5`, userId,
  ).map((r) => r.title);
  const mood = moodBrief(userId); // v1.32 gentler on a hard day
  return profileBrief(user, { weakTopics: weak }) + (mood ? `\n${mood}` : "");
}

function insertQuestion(packId, topicId, q, engine, { origin = "lesson", meta = null } = {}) {
  const id = "q_" + randomUUID();
  db.run(
    "INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, source_quote, difficulty, engine, origin, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, topicId, packId, q.type, q.prompt, q.options ? json(q.options) : null, q.answer, q.explanation || null, q.source || null, q.difficulty || 2, engine, origin, meta ? json(meta) : null, now(),
  );
  return id;
}

function storeLesson(pack, t, lesson) {
  const readingText = [lesson.summary, lesson.explanation, lesson.analogy, lesson.example, lesson.deep?.realWorld?.scenario, lesson.deep?.beyond?.body].filter(Boolean).join(" ");
  const readingWords = readingText.split(/\s+/).filter(Boolean).length || t.words || 0;
  db.tx(() => {
    db.run(
      `INSERT OR REPLACE INTO topics (id, pack_id, ord, title, source_text, word_count, summary, explanation, key_points, terms, analogy, example, bites, deep, engine, skipped, skip_reason, source_id, ai_pending, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,NULL,?,?,?)`,
      t.id, pack.id, t.ord, t.title, t.text, readingWords, lesson.summary, lesson.explanation,
      json(lesson.keyPoints), json(lesson.terms), lesson.analogy, lesson.example, null, json(lesson.deep || null), lesson.engine, t.sourceId || null, t.aiPending ? 1 : 0, t.created || now(),
    );
    const qIds = lesson.questions.map((q) => insertQuestion(pack.id, t.id, q, lesson.engine));
    // Steps reference questions by index; store the real ids.
    const withQ = (b) => (b.type === "check" || b.type === "apply" ? { type: b.type, questionId: qIds[b.question] } : b);
    const bites = lesson.bites.map(withQ).filter((b) => (b.type !== "check" && b.type !== "apply") || b.questionId);
    db.run("UPDATE topics SET bites=? WHERE id=?", json(bites), t.id);
    for (const c of lesson.cards)
      db.run("INSERT INTO cards (id, topic_id, pack_id, user_id, kind, front, back, created_at) VALUES (?,?,?,?,?,?,?,?)", "c_" + randomUUID(), t.id, pack.id, pack.user_id, c.kind, c.front, c.back, now());
  });
}

/** What a lesson is taught from: this course's vocabulary and the other lessons' terms. */
function lessonContext(pack, t) {
  const paragraphs = t.source_text.split("\n\n");
  const topics = db.all("SELECT source_text FROM topics WHERE pack_id=? AND skipped=0 AND id<>?", pack.id, t.id).map((x) => ({ paragraphs: x.source_text.split("\n\n") }));
  return {
    topic: { title: t.title, paragraphs, words: t.word_count },
    ctx: { idf: packIdf([...topics, { paragraphs }]), packTerms: db.all("SELECT terms FROM topics WHERE pack_id=? AND skipped=0 AND id<>?", pack.id, t.id).flatMap((x) => parse(x.terms, [])), seed: pack.id + t.title },
  };
}

async function runInclude(job) {
  const t = db.get("SELECT * FROM topics WHERE id=?", job.topic_id);
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!t || !pack) throw new Error("Section no longer exists.");
  update(job.id, 20, `Preparing: ${t.title}`);
  const { topic, ctx } = lessonContext(pack, t);
  const useAi = aiEnabled();
  const book = pack.kind === "islamic";
  const opts = { useAi, userId: job.user_id, courseTitle: pack.title, student: book ? BOOK_BRIEF : studentBrief(job.user_id), book, compact: true };
  const lesson = useAi ? await teachWithRetry(topic, ctx, opts, job) : await teachTopic(topic, ctx, opts);
  const ord = db.get("SELECT COALESCE(MAX(ord),-1)+1 AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  storeLesson(pack, { id: t.id, ord, title: (lesson.engine === "ai" && lesson.title) || t.title, text: t.source_text, words: t.word_count, created: t.created_at, sourceId: t.source_id, aiPending: useAi && lesson.engine !== "ai" }, lesson);
  finishPack(pack.id);
}

/** v2.15 Lessons being written right now, by lesson key: WAEC and NECO (or any two courses) never write the same one twice. */
const writing = new Map();
async function waitIfWriting(subjectId, t) {
  const p = writing.get(lessonKey(subjectId, t));
  if (p) await p.catch(() => {});
}
function markWriting(subjectId, t) {
  const k = lessonKey(subjectId, t);
  let done;
  writing.set(k, new Promise((r) => (done = r)));
  return () => { writing.delete(k); done(); };
}

/** Puts a freshly written AI lesson in place of the old one, keeping the learner's progress on it. */
function replaceLesson(pack, t, lesson) {
  const learned = !!db.get("SELECT 1 FROM topic_progress WHERE topic_id=? AND learned_at IS NOT NULL", t.id);
  db.tx(() => {
    clearTopicChildren(t.id, { keepProgress: true });
    storeLesson(pack, { id: t.id, ord: t.ord, title: lesson.title || t.title, text: t.source_text, words: t.word_count, created: t.created_at, sourceId: t.source_id, aiPending: false }, lesson);
    // The steps changed, so "where I got to" restarts — but a finished lesson stays finished.
    const steps = parse(db.get("SELECT bites FROM topics WHERE id=?", t.id).bites, []).length;
    db.run("UPDATE topic_progress SET bites_done=? WHERE topic_id=?", learned ? steps : 0, t.id);
  });
}

/** Rebuilds one lesson that already exists, forcing the AI engine (the learner asked for it on the lesson page). */
async function runRebuild(job) {
  const t = db.get("SELECT * FROM topics WHERE id=?", job.topic_id);
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!t || !pack) throw new Error("Lesson no longer exists.");
  if (t.skipped) throw new Error("This section hasn't been included in the course yet.");
  if (!aiEnabled()) throw new Error("The AI engine isn't switched on, so this lesson can't be rebuilt with it.");
  update(job.id, 20, `Rebuilding with AI: ${t.title}`);
  const { topic, ctx } = lessonContext(pack, t);
  assertActive(job);
  // A school or IJMB lesson is rebuilt the long way: written for the class, from a detailed outline, 15+ minutes.
  const info = pack.syllabus ? parse(pack.syllabus, null) : null;
  const cur = info && curriculumTopic(pack, t);
  const long = !!cur && isLongTrack(info.track);
  const outline = long ? await outlineFor(cur.subject, cur.t, { level: cur.t.cls, userId: job.user_id }) : "";
  const student = long ? schoolBrief(cur.subject, { cls: info.track === "jamb" ? "JAMB" : info.track === "ijmb" ? "IJMB" : cur.t.cls || info.cls || "SS 3" }, info.track === "class" ? "" : info.track.toUpperCase()) : pack.kind === "islamic" ? BOOK_BRIEF : studentBrief(job.user_id);
  const lesson = await teachWithRetry(topic, { ...ctx, seed: ctx.seed + "#" + now() }, { useAi: true, outline, userId: job.user_id, courseTitle: pack.title, student, book: pack.kind === "islamic", longForm: long ? (info.track === "ijmb" ? "ijmb" : true) : false }, job);
  if (long && lesson.engine === "ai") keepLesson(cur.subject.id, cur.t, lesson);
  if (lesson.engine !== "ai") throw new Error(lesson.aiError || "The AI tutor could not write this lesson just now. Please try again in a few minutes.");
  assertActive(job);
  replaceLesson(pack, t, lesson);
  finishPack(pack.id);
}

/**
 * A school course: one lesson per curriculum topic, in order. A lesson someone else already has is copied from the
 * shared store; the rest are written by the AI (for the class, not the person) and kept for the next learner.
 * Lessons appear in the course as soon as each is ready, so the learner can start while the rest are written.
 */
async function runSyllabus(job) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!pack) throw new Error("This course no longer exists.");
  const info = parse(pack.syllabus, {});
  // v1.44 a university course first finds its outline on the web (once; it's kept for everyone after).
  if (String(info.subject || "").startsWith(UNI_PREFIX)) {
    update(job.id, 3, "Finding the course outline on the web…");
    const outline = await ensureOutline(info.subject.slice(UNI_PREFIX.length), job.user_id, { expand: !!info.expandOutline });
    if (info.count !== outline.length || info.expandOutline) {
      const next = { ...info, count: outline.length }; delete next.expandOutline;
      db.run("UPDATE packs SET syllabus=? WHERE id=?", json(next), pack.id);
    }
  }
  const { subject, exams, topics } = syllabusFor(info.subject, info.track, info.cls);
  const have = new Set(db.all("SELECT title, source_text FROM topics WHERE pack_id=?", pack.id).map((t) => t.source_text));
  const useAi = aiEnabled() && !overBudget();
  const user = db.get("SELECT id, role FROM users WHERE id=?", job.user_id) || { id: job.user_id };
  let finished = 0;
  let written = 0;
  let aiStreak = 0;
  let aiOff = !useAi;
  const queue = topics.map((t, ord) => ({ t, ord, text: topicMaterial(subject, t, exams) })).filter((x) => !have.has(x.text));
  finished = topics.length - queue.length;
  const worker = async () => {
    for (;;) {
      const item = queue.shift();
      if (!item) return;
      assertActive(job);
      update(job.id, 5 + (finished / topics.length) * 94, `Preparing lesson ${Math.min(finished + 1, topics.length)} of ${topics.length}: ${item.t.t}`, { done: finished, total: topics.length });
      const long = isLongTrack(info.track) && !subject.uni && !subject.promo;
      let lesson = cachedLesson(subject.id, item.t, { minWords: long ? MIN_WORDS - 100 : 0 });
      if (!lesson && long) { await waitIfWriting(subject.id, item.t); lesson = cachedLesson(subject.id, item.t, { minWords: MIN_WORDS - 100 }); }
      const release = !lesson && long ? markWriting(subject.id, item.t) : () => {};
      try {
      let viaKernel = false;
      if (!lesson) {
        const topic = { title: item.t.t, paragraphs: item.text.split("\n\n"), words: wordCount(item.text) };
        const ctx = { idf: packIdf([topic]), packTerms: [], seed: subject.id + item.t.t };
        const ai = !aiOff && aiLessonsLeft(user) > 0;
        update(job.id, 5 + (finished / topics.length) * 94, `Planning lesson ${Math.min(finished + 1, topics.length)} of ${topics.length}: ${item.t.t}`, { done: finished, total: topics.length });
        // v2.43 university, certification and licence lessons come from a small shared kernel (see engine/kernel.js).
        // v2.44 promotion exam papers too (they are not long-form school lessons).
        if (subject.uni || subject.promo) {
          lesson = await uniKernelLesson(subject, item, topics, { ai, userId: job.user_id, brief: schoolBrief(subject, item.t, exams), ctx, topic });
          if (lesson.engine === "ai") { aiStreak = 0; if (!lesson.fromStore) written++; if (subject.promo) keepLesson(subject.id, item.t, lesson); } else if (ai && ++aiStreak >= 3) aiOff = true;
          viaKernel = true;
        }
        if (!viaKernel) {
        const outline = ai && long ? await outlineFor(subject, item.t, { level: item.t.cls, userId: job.user_id }) : "";
        lesson = await teachTopic(topic, ctx, { useAi: ai, outline, userId: job.user_id, courseTitle: `${subject.name} (${subject.uni ? `${subject.level} ${subject.programme}, ${subject.institution}` : subject.promo ? "Nigerian promotion exams" : item.t.cls === "IJMB" ? "IJMB A-Level" : "Nigerian secondary school"})`, student: schoolBrief(subject, item.t, exams), longForm: long ? (info.track === "ijmb" ? "ijmb" : true) : false });
        if (ai && lesson.engine !== "ai") { if (++aiStreak >= 3) aiOff = true; } else if (lesson.engine === "ai") { aiStreak = 0; written++; keepLesson(subject.id, item.t, lesson); }
        }
      }
      } finally { release(); }
      assertActive(job);
      storeLesson(pack, { id: "t_" + randomUUID(), ord: item.ord, title: lesson.engine === "ai" && lesson.title ? lesson.title : item.t.t, text: item.text, words: wordCount(item.text), aiPending: aiEnabled() && lesson.engine !== "ai" }, lesson);
      finished++;
    }
  };
  await Promise.all(Array.from({ length: useAi ? config.ai.concurrency : 1 }, worker));
  finishPack(pack.id);
  if (written) console.log(`[syllabus] ${subject.id}: ${written} new lesson${written === 1 ? "" : "s"} written and kept`);
}

/**
 * v2.43 One university / certification / licence lesson from its kernel: the nationwide store first (free), then one
 * small AI call (kept for every later learner), then the built-in engine while the AI is unavailable.
 */
async function uniKernelLesson(subject, item, topics, { ai, userId, brief, ctx, topic }) {
  const i = topics.indexOf(item.t);
  const neighbours = [topics[i - 1]?.t, topics[i + 1]?.t].filter(Boolean);
  try {
    const { kernel, cached } = await lessonKernel({ course: subject.name, topic: item.t.t, desc: item.t.d || "", brief, neighbours, userId, aiAllowed: ai });
    return { ...composeLesson(kernel, item.t.t), title: item.t.t, fromStore: cached }; // the outline's own topic title
  } catch (e) {
    const built = await teachTopic(topic, ctx, { useAi: false });
    return { ...built, aiError: e.message };
  }
}

/** Upgrades a few of a course's stand-in lessons to AI lessons, then queues itself again if more remain. */
async function runUpgrade(job) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!pack) return;
  // "system" owns the catalogue's school subjects (built by an administrator): no monthly lesson cap applies.
  const user = pack.user_id === "system" ? { id: "system", role: "admin" } : db.get("SELECT id, role FROM users WHERE id=?", pack.user_id) || { id: pack.user_id };
  const waiting = () => db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND ai_pending=1 AND skipped=0", pack.id).n;
  const total = waiting();
  // Over the month's AI budget: leave the waiting lessons exactly as they are (no failed tries counted against them).
  if (!aiEnabled() || !total || overBudget()) return;
  const batch = db.all("SELECT * FROM topics WHERE pack_id=? AND ai_pending=1 AND skipped=0 ORDER BY ord LIMIT ?", pack.id, UPGRADE_BATCH);
  const info = pack.syllabus ? parse(pack.syllabus, null) : null;
  // School subjects are shared through the catalogue, so they are written for the class, not for one learner.
  const student = info ? schoolBrief(syllabusFor(info.subject, info.track, info.cls).subject, { cls: info.track === "jamb" ? "JAMB" : info.track === "ijmb" ? "IJMB" : info.cls || "SS 3" }, info.track === "class" ? "" : info.track.toUpperCase()) : pack.kind === "islamic" ? BOOK_BRIEF : studentBrief(pack.user_id);
  let done = 0;
  let fails = 0;
  const queue = [...batch];
  const worker = async () => {
    for (;;) {
      const t = queue.shift();
      if (!t || fails >= 3) return;
      assertActive(job);
      if (aiLessonsLeft(user) <= 0) { fails = 99; return; } // this month's AI lessons are used up; try again later
      update(job.id, (done / batch.length) * 100, `Upgrading lessons with the AI tutor (${total - waiting()} of ${total} done): ${t.title}`);
      // A school lesson another course already has costs nothing; one written now is kept for the next course.
      const cur = info && curriculumTopic(pack, t);
      const long = !!info && isLongTrack(info.track);
      let shared = cur && cachedLesson(cur.subject.id, cur.t, { minWords: long ? MIN_WORDS - 100 : 0 });
      if (!shared && cur && long) { await waitIfWriting(cur.subject.id, cur.t); shared = cachedLesson(cur.subject.id, cur.t, { minWords: MIN_WORDS - 100 }); }
      const release = !shared && cur && long ? markWriting(cur.subject.id, cur.t) : () => {};
      let lesson;
      try {
      const { topic, ctx } = lessonContext(pack, t);
      const outline = !shared && long && cur ? await outlineFor(cur.subject, cur.t, { level: cur.t.cls, userId: pack.user_id }) : "";
      // v2.43 university / credential lessons and the learner's own uploads are upgraded from a small kernel (one
      // ~3k-token call instead of two calls of up to 17k); school long-track lessons keep their full form.
      if (!shared && (cur?.subject.uni || cur?.subject.promo)) {
        const plan = syllabusFor(info.subject, info.track, info.cls);
        shared = await uniKernelLesson(cur.subject, { t: cur.t }, plan.topics, { ai: true, userId: pack.user_id, brief: student, ctx, topic });
        if (cur.subject.promo && shared.engine === "ai") keepLesson(cur.subject.id, cur.t, shared);
      } else if (!shared && !info && pack.kind !== "islamic") {
        shared = await teachTopic(topic, ctx, { useAi: true, compact: true, userId: pack.user_id, courseTitle: pack.title, student });
      }
      lesson = shared || await teachTopic(topic, ctx, { useAi: true, outline, userId: pack.user_id, courseTitle: pack.title, student, book: pack.kind === "islamic", longForm: long ? (info.track === "ijmb" ? "ijmb" : true) : false });
      if (cur && !shared && !cur.subject.uni) keepLesson(cur.subject.id, cur.t, lesson);
      } finally { release(); }
      if (lesson.engine !== "ai") {
        fails++;
        // A busy or rate-limited service is not the lesson's fault: it is simply tried again later. A lesson the AI
        // itself keeps failing on (refused, cut off, unusable reply) stops being retried after a few goes — the
        // learner can still ask for it by hand.
        if (!/API error (40[1234]|429|5\d\d)|AI paused|took too long|fetch failed|network|ECONN|ETIMEDOUT|EAI_AGAIN|AI budget/i.test(lesson.aiError || ""))
          db.run("UPDATE topics SET ai_tries=ai_tries+1, ai_pending=CASE WHEN ai_tries+1>=? THEN 0 ELSE 1 END WHERE id=?", MAX_UPGRADE_TRIES, t.id);
        continue;
      }
      assertActive(job);
      if (!db.get("SELECT 1 FROM topics WHERE id=? AND ai_pending=1", t.id)) continue; // rebuilt or removed meanwhile
      replaceLesson(pack, t, lesson);
      done++;
    }
  };
  await Promise.all(Array.from({ length: config.ai.concurrency }, worker));
  finishPack(pack.id, db.all("SELECT filename, error FROM sources WHERE pack_id=? AND status='failed'", pack.id).map((f) => `${f.filename}: ${f.error}`));
  // More to do and the AI is answering: go to the back of the queue and carry on. Otherwise the timer tries later.
  if (done && fails < 3 && waiting()) {
    db.run("UPDATE jobs SET status='done', progress=100, message='Ready', updated_at=? WHERE id=?", now(), job.id);
    enqueueUpgrade(pack.id, pack.user_id);
  }
}

/** Courses with stand-in lessons get an upgrade job whenever nothing else is waiting. */
/**
 * v2.16 One set of lessons per exam. A school class course for SS 1-3 repeats the WAEC course (and NECO shares it), and
 * JSS 1-3 repeat BECE. Older libraries still hold those class and NECO courses, and the upgrade queue was writing every
 * one of them again, so the same lesson was paid for up to five times. The WAEC or BECE course is now the only one the AI
 * rewrites; its finished lessons are copied, by topic title, into the repeats (questions included).
 */
const normT = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function shadowPacks() {
  const rows = db.all("SELECT id, syllabus, status FROM packs WHERE user_id='system' AND syllabus IS NOT NULL");
  const masters = new Map(), out = [];
  const info = rows.map((r) => { const sy = parse(r.syllabus, null); return sy && sy.subject ? { id: r.id, status: r.status, sy } : null; }).filter(Boolean);
  for (const r of info) if (r.sy.track === "waec" || r.sy.track === "bece") masters.set(`${r.sy.subject}|${r.sy.track}`, r.id);
  for (const r of info) {
    const { subject, track, cls } = r.sy;
    const want = track === "neco" ? "waec" : track === "class" && /^JSS/.test(cls || "") ? "bece" : track === "class" && /^SS/.test(cls || "") ? "waec" : null;
    const master = want && masters.get(`${subject}|${want}`);
    if (master && master !== r.id) out.push({ id: r.id, master, status: r.status });
  }
  return out;
}
const LESSON_COLS = ["summary", "explanation", "key_points", "terms", "analogy", "example", "bites", "deep"];
/** Copies each finished master lesson into the matching repeat topic. Returns how many lessons were copied. */
export function syncShadows() {
  let copied = 0;
  for (const sh of shadowPacks()) {
    const good = new Map();
    for (const t of db.all("SELECT * FROM topics WHERE pack_id=? AND skipped=0 AND engine='ai' AND ai_pending=0", sh.master)) good.set(normT(t.title), t);
    if (!good.size) continue;
    for (const t of db.all("SELECT id, title, engine, word_count FROM topics WHERE pack_id=? AND skipped=0 AND (engine<>'ai' OR ai_pending=1)", sh.id)) {
      const src = good.get(normT(t.title)); if (!src) continue;
      db.tx(() => {
        const qs = db.all("SELECT * FROM questions WHERE topic_id=?", src.id), ids = new Map(qs.map((q) => [q.id, "q_" + randomUUID()]));
        const bites = (parse(src.bites, []) || []).map((b) => (b && b.questionId ? { ...b, questionId: ids.get(b.questionId) } : b));
        db.run("UPDATE topics SET summary=?, explanation=?, key_points=?, terms=?, analogy=?, example=?, bites=?, deep=?, engine='ai', ai_pending=0 WHERE id=?",
          src.summary, src.explanation, src.key_points, src.terms, src.analogy, src.example, json(bites), src.deep, t.id);
        db.run("DELETE FROM questions WHERE topic_id=? AND id NOT IN (SELECT question_id FROM attempts WHERE topic_id=?)", t.id, t.id);
        for (const q of qs) db.run("INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, source_quote, difficulty, engine, origin, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          ids.get(q.id), t.id, sh.id, q.type, q.prompt, q.options, q.answer, q.explanation, q.source_quote, q.difficulty || 2, q.engine || "builtin", q.origin || "lesson", q.meta, now());
      });
      copied++;
    }
  }
  return copied;
}
/** Stops the repeats from ever being queued for the AI, and clears any that already were (running jobs finish). */
function holdShadows() {
  const ids = shadowPacks().map((x) => x.id); if (!ids.length) return ids;
  const q = ids.map(() => "?").join(",");
  db.run(`UPDATE topics SET ai_pending=0 WHERE ai_pending=1 AND pack_id IN (${q})`, ...ids);
  db.run(`UPDATE jobs SET status='cancelled', message='Not needed: this course shares its lessons with the WAEC or BECE course.', updated_at=? WHERE kind='upgrade' AND status IN ('queued','paused') AND pack_id IN (${q})`, now(), ...ids);
  return ids;
}

export function queueUpgrades() {
  try { syncShadows(); holdShadows(); } catch (e) { console.error("[shadow]", e.message); }
  if (!aiEnabled() || !config.ai.autoUpgrade || overBudget() || aiPaused()) return 0;
  // Lessons from before the AI engine was switched on (or from older versions) count as stand-ins too.
  // Copies added from the catalogue are left alone: rewriting each learner's copy would spend the AI calls the catalogue saves.
  db.run("UPDATE topics SET ai_pending=1 WHERE engine='builtin' AND skipped=0 AND ai_pending=0 AND ai_tries<? AND pack_id IN (SELECT id FROM packs WHERE status='ready' AND catalogue_id IS NULL)", MAX_UPGRADE_TRIES);
  // v2.13 school and IJMB lessons shorter than about 12 minutes are written again, long. Each lesson is tried at most three times.
  if (deepenOn()) db.run("UPDATE topics SET ai_pending=1 WHERE engine='ai' AND skipped=0 AND ai_pending=0 AND word_count<? AND ai_tries<? AND pack_id IN (SELECT id FROM packs WHERE status='ready' AND syllabus IS NOT NULL AND syllabus NOT LIKE '%\"track\":\"uni\"%' AND user_id='system')", MIN_WORDS - 300, MAX_UPGRADE_TRIES);
  holdShadows();
  if (db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')")) return 0;
  const packs = db.all("SELECT DISTINCT p.id, p.user_id FROM packs p JOIN topics t ON t.pack_id=p.id WHERE p.status='ready' AND t.ai_pending=1 AND t.skipped=0 LIMIT 20");
  for (const p of packs) enqueueUpgrade(p.id, p.user_id);
  return packs.length;
}

/**
 * v2.45.1 Cancel every pending lesson build: course builds, school courses, lesson upgrades and rewrites, waiting or
 * running. Stand-in lessons stop waiting for the AI (and are not picked up again by the 5-minute sweep), so nothing is
 * spent until a learner or an administrator asks for a lesson again. Finished lessons are kept.
 */
export function cancelAllLessonJobs(message = "Cancelled by an administrator") {
  let changed = 0;
  for (const j of db.all("SELECT id FROM jobs WHERE status IN ('queued','running','paused') AND kind IN ('build','include','syllabus','upgrade','rebuild','deepen','lesson')")) if (cancelJob(j.id, message)) changed++;
  const lessons = db.run("UPDATE topics SET ai_pending=0, ai_tries=? WHERE ai_pending=1", MAX_UPGRADE_TRIES).changes;
  db.run("UPDATE topics SET ai_tries=? WHERE engine='builtin' AND skipped=0 AND ai_tries<?", MAX_UPGRADE_TRIES, MAX_UPGRADE_TRIES);
  return { changed, lessons: Number(lessons) };
}

/** v2.45.1, again in v2.47: once, on the first start of the version, the queue of old lesson builds is cleared. */
function cancelPendingOnce() {
  try {
    if (db.get("SELECT 1 FROM meta WHERE key='v247_cancel_lessons'")) return;
    const r = cancelAllLessonJobs("Cancelled: old lesson writing was cleared in v2.47");
    db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('v247_cancel_lessons', ?)", now());
    if (r.changed || r.lessons) console.log(`[upgrade] cleared ${r.changed} pending lesson jobs and ${r.lessons} waiting lessons`);
  } catch (e) { console.error("[upgrade] clearing pending lessons", e.message); }
}

let upgradeTimer = null;
function startUpgradeTimer() {
  if (upgradeTimer) return;
  cancelPendingOnce();
  const tick = () => { try { queueUpgrades(); } catch (e) { console.error("[upgrade]", e); } };
  upgradeTimer = setInterval(tick, 5 * 60_000); // lessons waiting for the AI are tried again every 5 minutes
  upgradeTimer.unref?.();
  setTimeout(tick, 30_000).unref?.();
}

/* ---------- past questions ---------- */

async function runPast(job) {
  const set = db.get("SELECT * FROM past_sets WHERE id=?", job.ref);
  const pack = db.get("SELECT * FROM packs WHERE id=?", job.pack_id);
  if (!set || !pack) return;
  // v2.44 uploaded papers are read by Simrah's own engine first, so they work with the AI off too.
  if (!aiEnabled() && set.kind !== "upload") throw new Error("Searching the web for past questions needs the AI engine, which isn't switched on.");
  db.run("UPDATE past_sets SET status='working', error=NULL WHERE id=?", set.id);
  const topics = db.all("SELECT id, title, source_text FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id).map((t) => ({ ...t, paragraphs: t.source_text.split("\n\n") }));
  if (!topics.length) throw new Error("Build this course's lessons first, then add past questions.");
  let result;
  try {
    if (set.kind === "upload") {
      update(job.id, 10, `Reading ${set.filename}…`);
      const out = await extractSource({ stored_path: set.stored_path, kind: set.file_kind, mime: set.mime, filename: set.filename }, job.user_id, (f) => update(job.id, 10 + f * 20, `Reading ${set.filename}…`));
      const text = blocksToText(out.blocks || []);
      if (wordCount(text) < 20) throw new Error("We couldn't read any questions in this file.");
      // The same paper uploaded before (by anyone): its questions and answers are reused, free.
      result = lookupPaper(text);
      if (!result) {
        update(job.id, 35, "Reading the questions with Simrah's own engine…");
        result = await readPaper({ text, courseTitle: pack.title, filename: set.filename, userId: job.user_id, topics, useAi: aiEnabled(), onProgress: (f) => update(job.id, 40 + f * 50, "Adding the answers the paper doesn't give…") });
        rememberPaper(text, result);
      }
    } else {
      // Another learner with the same course and exam may already have had these found: reuse them, no AI needed.
      result = lookupPast(pack.title, set.hint);
      if (!result) {
        if (!webSearchEnabled()) throw new Error("Searching the web for past questions needs the Gemini, Anthropic or Meta AI engine.");
        update(job.id, 20, "Searching the web for past papers…");
        const practicalBank = /practical|alternative\s+to\s+practical|laboratory|lab questions/i.test(set.hint || "");
        result = await findPastQuestions({ courseTitle: pack.title, hint: set.hint, topicTitles: topics.map((t) => t.title), student: studentBrief(job.user_id), userId: job.user_id, count: practicalBank ? 24 : 15 });
        rememberPast(pack.title, set.hint, result);
      }
    }
  } finally {
    if (set.stored_path) await rm(set.stored_path, { force: true });
  }
  if (!db.get("SELECT 1 FROM past_sets WHERE id=?", set.id)) return; // removed while we worked
  update(job.id, 94, "Saving…");
  db.tx(() => {
    for (const q of result.questions)
      insertQuestion(pack.id, assignTopic(q, topics), q, "ai", { origin: set.kind === "upload" ? "past" : "web", meta: { setId: set.id, year: q.year || null, basis: q.basis || "" } });
    const title = set.kind === "upload" ? result.title || set.title : result.exam ? `Past-paper practice: ${result.exam}` : set.title;
    db.run("UPDATE past_sets SET status='ready', error=NULL, stored_path=NULL, title=?, note=?, sources=?, count=? WHERE id=?",
      String(title).slice(0, 140), set.kind === "web" ? (result.found ? result.note : result.note || "No past papers for this exact course were found online, so these follow the published syllabus and usual exam format.") : null,
      json(result.sources || []), result.questions.length, set.id);
  });
  try {
    const entry = db.get("SELECT * FROM catalogue WHERE pack_id=? AND status='listed' ORDER BY created_at DESC LIMIT 1", pack.id);
    if (entry) {
      const updated = refreshEntry(entry);
      const copied = syncSharedPastSet(set.id);
      console.info(`[past] refreshed ${updated.title}; shared to ${copied} existing Library learner${copied === 1 ? "" : "s"}`);
    }
  } catch (e) { console.warn(`[past] couldn't refresh the shared Library course for ${pack.title}: ${e.message}`); }
}

/** Deletes finished originals (unless KEEP_ORIGINALS=1, which keeps a compressed copy) so storage stays small. */
export async function compactSources(ids) {
  for (const id of ids) {
    const s = db.get("SELECT * FROM sources WHERE id=?", id);
    if (!s || s.original_removed || !s.stored_path) continue;
    if (config.keepOriginals) continue; // already stored compressed at upload time
    await rm(s.stored_path, { force: true });
    db.run("UPDATE sources SET original_removed=1, stored_path='', stored_size=0 WHERE id=?", id);
  }
}
