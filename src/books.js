import { fixText, isShifted } from "./extract/unshift.js";
import { randomBytes, randomUUID } from "node:crypto";
import { unlimited } from "./access.js";
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { pipeline as streamPipeline } from "node:stream/promises";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { ISLAMIC_TOPICS, listSchoolEntry, resnapshot } from "./catalogue.js";
import { shuffle } from "./engine/text.js";
import { subjectById } from "./school.js";
import { ijmbGrade, ijmbPoints } from "./data/ijmb.js";
import { getSetting, putSetting } from "./settings.js";
import { detectName } from "./engine/naming.js";
import { ACADEMY_NAME } from "../public/js/deen/faculties.js";

/*
 * v1.8 — Islamic books and digital certificates.
 *
 * An Islamic book is a course with kind "islamic" that belongs to the catalogue ("system"): only administrators add
 * the book's file and build it, and it is listed in the catalogue's "Islamic books" section as soon as it is ready.
 * Learners add it to their library, read each chapter with Simrah's explanation beside it, then sit the book exam.
 * A pass earns a digital certificate with its own page that anyone can open to check it.
 *
 * Secondary school learners earn a certificate per subject: every lesson of the subject's WAEC or NECO course
 * finished (the whole SS 1 to 3 curriculum), and the mock WAEC, NECO and JAMB exams for that subject passed.
 *
 * v1.26 the book and subject certificates are retired (those already issued stay valid and can still be checked).
 * In their place, two certificates for secondary school students:
 *   BECE   six subjects, English Studies and Mathematics among them: every JSS 1 to 3 lesson of the subject's BECE
 *          course finished and Simrah's mock BECE passed.
 *   Senior five subjects, English Language and Mathematics among them (the five credits universities ask for): every
 *          SS 1 to 3 lesson finished and the mock WAEC and NECO both passed; and the mock JAMB UTME passed in Use of
 *          English and three other subjects, with the four marks added up out of 400 as JAMB does.
 * They are Simrah's own awards for her mock examinations, and say so: WAEC, NECO and JAMB issue the real ones.
 */

const str = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export const BOOK_PASS = 0.7; // book exams: 70% and every chapter read
export const SCHOOL_PASS = 0.5; // mock WAEC, NECO and JAMB: 50%
export const SCHOOL_TRACKS = ["bece", "waec", "neco", "jamb", "ijmb"];
export const IJMB_PASS = 0.4; // v1.63 mock IJMB: an E (40%) passes, as on the IJMB scale
const TRACK_NAMES = { bece: "BECE", waec: "WAEC", neco: "NECO", jamb: "JAMB UTME", ijmb: "IJMB", promo: "promotion" };
/** Which certificate a school track counts towards. */
const stageOfTrack = (track) => (track === "bece" ? "bece" : track === "ijmb" ? "ijmb" : "senior");
const ATTEMPTS_PER_DAY = 3;
const EXAM_HOURS = 3; // an exam not handed in within this time is closed
const SIZES = { book: [10, 40], school: [20, 50] }; // [fewest questions an exam can have, most it asks]

/* ---------- books ---------- */

export const bookInfo = (pack) => ({ author: "", topic: "", blurb: "", url: "", licence: "", teens: false, ...(parse(pack?.book, null) || {}) });
/** v1.12.3: books marked as suitable for teenagers are listed for secondary school students first. */
const bookAudience = (info) => (info.teens ? "teens" : "all");

function cleanBook(b, prev = {}) {
  const topic = ISLAMIC_TOPICS.includes(b.topic) ? b.topic : prev.topic || "";
  if (!topic) throw new HttpError(400, `Choose the book's topic: ${ISLAMIC_TOPICS.join(", ")}.`);
  const url = str(b.url ?? prev.url, 500);
  if (url && !/^https?:\/\//i.test(url)) throw new HttpError(400, "The link must start with https://");
  return {
    author: str(b.author ?? prev.author, 120),
    topic,
    blurb: str(b.blurb ?? prev.blurb, 400),
    url,
    licence: str(b.licence ?? prev.licence, 160),
    teens: b.teens !== undefined ? b.teens === true || b.teens === "true" || b.teens === "1" : !!prev.teens,
  };
}

/**
 * Names a course or book from its file when nobody typed a name (called by the build, once). Books also get their
 * author and topic when those were left for Simrah to work out.
 */
export async function nameFromFile(pack, file, { useAi, userId }) {
  if (!pack.title_auto || !file) return;
  const book = pack.kind === "islamic";
  const info = book ? bookInfo(pack) : null;
  const found = await detectName({ blocks: file.blocks, text: file.text, filename: file.filename, book, topics: ISLAMIC_TOPICS, useAi, userId });
  let title = found.title || pack.title;
  if (book && title !== pack.title && db.get("SELECT 1 FROM packs WHERE user_id='system' AND kind='islamic' AND id<>? AND lower(title)=lower(?)", pack.id, title)) title = `${title} (${(found.author || info.author || "copy").split(" ")[0]})`.slice(0, 100);
  db.run("UPDATE packs SET title=?, title_auto=0, updated_at=? WHERE id=?", title, now(), pack.id);
  if (book) {
    const next = { ...info, author: info.author || found.author || "", topic: info.topicAuto && found.topic ? found.topic : info.topic };
    delete next.topicAuto;
    db.run("UPDATE packs SET book=? WHERE id=?", json(next), pack.id);
  }
}

/** A new, empty book (an administrator adds its file next, then builds it). Title, author and topic can be left for Simrah. */
export function createBook(input) {
  const typed = str(input.title, 100);
  const title = typed || str(String(input.filename || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), 100) || "New book";
  const auto = !typed;
  const info = cleanBook({ ...input, topic: ISLAMIC_TOPICS.includes(input.topic) ? input.topic : "Islam basics" });
  if (!ISLAMIC_TOPICS.includes(input.topic)) info.topicAuto = true;
  // Trying again after a failed download or upload: carry on with the book already made, rather than refusing the title.
  const same = !auto && db.get("SELECT * FROM packs WHERE user_id='system' AND kind='islamic' AND lower(title)=lower(?)", title);
  if (same) {
    const built = db.get("SELECT 1 FROM topics WHERE pack_id=?", same.id) || same.status === "processing";
    if (built) throw new HttpError(409, "There is already a book with that title. Find it under Your books.");
    db.run("UPDATE packs SET book=?, error=NULL, updated_at=? WHERE id=?", json(info), now(), same.id);
    return { id: same.id };
  }
  const id = "p_" + randomUUID();
  const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id='system'").n % 6;
  db.run("INSERT INTO packs (id, user_id, title, status, color, kind, book, title_auto, created_at, updated_at) VALUES (?,'system',?,'draft',?,'islamic',?,?,?,?)", id, title, color, json(info), auto ? 1 : 0, now(), now());
  return { id };
}

export function editBook(pack, input) {
  const info = cleanBook(input, bookInfo(pack));
  const title = input.title !== undefined ? str(input.title, 100) : pack.title;
  if (!title) throw new HttpError(400, "Enter the book's title.");
  db.run(`UPDATE packs SET title=?, book=?, updated_at=?${input.title !== undefined && title !== pack.title ? ", title_auto=0" : ""} WHERE id=?`, title, json(info), now(), pack.id);
  // The catalogue entry carries the same details.
  db.run("UPDATE catalogue SET title=?, blurb=?, institution=?, level=?, audience=?, updated_at=? WHERE pack_id=? AND kind='islamic'", title, entryBlurb(pack, info), info.author || null, info.topic, bookAudience(info), now(), pack.id);
}

export const bookPack = (id) => db.get("SELECT * FROM packs WHERE id=? AND user_id='system' AND kind='islamic'", id);

const entryBlurb = (pack, info) => {
  const chapters = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  return (info.blurb || `${pack.title}${info.author ? ` by ${info.author}` : ""}, explained chapter by chapter.`).slice(0, 300) + ` ${chapters} chapters. Read and understand it with Simrah, chapter by chapter.`;
};

/** Lists a finished book in the catalogue (called when a book finishes building or upgrading). */
export function publishIslamicBook(packId) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", packId);
  if (!pack || pack.kind !== "islamic" || pack.user_id !== "system" || pack.status !== "ready") return null;
  // Already listed: v1.32.1 takes its snapshot again after each build or upgrade, so learners' copies catch up
  // (sharedCopies.js) instead of each learner having chapters written again.
  const listed = db.get("SELECT * FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", pack.id);
  if (listed) { try { resnapshot(listed, pack); } catch (e) { console.error("[books] snapshot", e.message); } return null; }
  const info = bookInfo(pack);
  return listSchoolEntry(pack, null, { title: pack.title, blurb: entryBlurb(pack, info), category: "humanities", institution: info.author || null, level: info.topic || null, kind: "islamic", audience: bookAudience(info) });
}

const bookTexts = (packId) => db.all("SELECT source_text FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord LIMIT 8", packId).map((t) => t.source_text || "");

/**
 * v1.32.2 "Finish the book": puts right a book whose text came out shifted (a PDF font with no character map, see
 * extract/unshift.js), has every chapter written from unreadable text written again, and every basic chapter written
 * in full, once, for everyone. The catalogue copy is refreshed at once, so readers see readable text straight away.
 */
export function finishBook(pack, { enqueueUpgrade, aiOn }) {
  const topics = db.all("SELECT id, title, source_text, engine FROM topics WHERE pack_id=? AND skipped=0", pack.id);
  const shifted = isShifted(topics.slice(0, 8).map((t) => t.source_text || "").join("\n"));
  let repaired = 0;
  db.tx(() => {
    for (const t of topics) {
      const text = shifted ? fixText(t.source_text, true) : t.source_text;
      const title = shifted ? fixText(t.title, true) : t.title;
      if (text !== t.source_text || title !== t.title) { db.run("UPDATE topics SET source_text=?, title=? WHERE id=?", text, title, t.id); repaired++; }
      // A chapter written from unreadable text is written again; a basic one is written in full.
      if (text !== t.source_text || t.engine !== "ai") db.run("UPDATE topics SET ai_pending=1, ai_tries=0 WHERE id=?", t.id);
    }
  });
  const waiting = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND ai_pending=1", pack.id).n;
  const busy = db.get("SELECT 1 FROM jobs WHERE pack_id=? AND status IN ('queued','running','paused')", pack.id);
  if (waiting && aiOn && !busy) enqueueUpgrade(pack.id, "system");
  const listed = db.get("SELECT * FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", pack.id);
  if (listed && repaired) resnapshot(listed, db.get("SELECT * FROM packs WHERE id=?", pack.id));
  return { repaired, waiting, writing: !!(waiting && aiOn) };
}

/** Every book for the administration page: where it is in building and in the catalogue. */
export function adminBooks() {
  return db.all("SELECT * FROM packs WHERE user_id='system' AND kind='islamic' ORDER BY created_at DESC").map((p) => {
    const job = db.get("SELECT status, progress, message FROM jobs WHERE pack_id=? AND kind IN ('build','upgrade') ORDER BY created_at DESC LIMIT 1", p.id);
    const entry = db.get("SELECT id, status, adds FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", p.id);
    return {
      id: p.id, title: p.title, status: p.status, error: p.error, ...bookInfo(p),
      chapters: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", p.id).n,
      waiting: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND ai_pending=1", p.id).n,
      basic: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai'", p.id).n, // v1.32.2
      unreadable: isShifted(bookTexts(p.id).join("\n")), // v1.32.2 its text came out shifted
      files: db.all("SELECT id, filename, kind, size, status, error FROM sources WHERE pack_id=? ORDER BY created_at", p.id),
      job: job ? { status: job.status, progress: job.progress, message: job.message } : null,
      entry: entry ? { id: entry.id, status: entry.status, adds: entry.adds } : null,
      certificates: entry ? db.get("SELECT COUNT(*) AS n FROM certificates WHERE kind='book' AND ref=? AND revoked=0", entry.id).n : 0,
    };
  });
}

/** Hosts a link may not point at: this server, the local network. (Only administrators can fetch, but still.) */
function privateHost(host) {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (!isIP(h)) return false;
  return /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
}

/**
 * Downloads a book from a direct link into `path`, at most `maxBytes`. Returns the file name and size. A link that
 * opens a web page (a library's book page rather than its PDF) is refused with a hint to copy the download link.
 */
export async function downloadBook(link, path, maxBytes) {
  let url;
  try { url = new URL(String(link || "").trim()); } catch { throw new HttpError(400, "Paste the full link to the book's PDF, starting with https://"); }
  if (url.protocol !== "https:") throw new HttpError(400, "Only https:// links can be fetched.");
  if (privateHost(url.hostname)) throw new HttpError(400, "That link points to a private address.");
  let res;
  try {
    // Some libraries refuse requests that don't look like a browser.
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(180_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; LearnWithSimrah/1.8; book import)", Accept: "application/pdf,application/octet-stream,*/*" } });
  } catch (e) { throw new HttpError(502, `Couldn't download the book: ${e.name === "TimeoutError" ? "the site took too long" : e.message}.`); }
  if (!res.ok) throw new HttpError(502, `Couldn't download the book: the site answered ${res.status}.`);
  if (privateHost(new URL(res.url || url).hostname)) throw new HttpError(400, "That link points to a private address.");
  const type = (res.headers.get("content-type") || "").toLowerCase();
  if (type.includes("text/html")) throw new HttpError(415, "That link opens a web page, not the book file. On the book's page, copy the link of the PDF download button and paste that.");
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new HttpError(413, `The book is ${Math.round(declared / 1048576)} MB; files must be under ${Math.round(maxBytes / 1048576)} MB.`);
  let size = 0;
  const limit = new TransformStream({ transform(chunk, ctl) { size += chunk.byteLength; if (size > maxBytes) ctl.error(new HttpError(413, `The book is over ${Math.round(maxBytes / 1048576)} MB.`)); else ctl.enqueue(chunk); } });
  try {
    await streamPipeline(Readable.fromWeb(res.body.pipeThrough(limit)), createWriteStream(path, { mode: 0o600 }));
  } catch (e) {
    await rm(path, { force: true });
    throw e instanceof HttpError ? e : new HttpError(502, `Couldn't download the book: ${e.message}.`);
  }
  const fromHeader = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(res.headers.get("content-disposition") || "")?.[1];
  let name = decodeURIComponent(fromHeader || new URL(res.url || url).pathname.split("/").pop() || "book");
  name = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 180) || "book";
  if (!/\.[a-z0-9]{2,4}$/i.test(name)) name += type.includes("pdf") ? ".pdf" : type.includes("wordprocessingml") ? ".docx" : type.includes("text/plain") ? ".txt" : "";
  return { filename: name, size };
}

/* ---------- certificate exams ---------- */

/** What kind of certificate exam a learner's course leads to: a book exam, a mock school exam, or none. */
export function examKind(pack) {
  // v1.26 Islamic books no longer end in an exam for a certificate: each chapter keeps its own questions.
  const s = parse(pack.syllabus, null);
  if (s?.subject && SCHOOL_TRACKS.includes(s.track)) return { kind: "school", track: s.track, subject: s.subject, pass: s.track === "ijmb" ? IJMB_PASS : SCHOOL_PASS, size: SIZES.school };
  // v1.27 a promotion exam paper has its own mock exam, with no certificate.
  if (s?.subject && s.track === "promo") return { kind: "promo", track: "promo", subject: s.subject, pass: SCHOOL_PASS, size: SIZES.school };
  return null;
}

const examPool = (packId) => db.all("SELECT id, topic_id, type, prompt, options, answer FROM questions WHERE pack_id=? AND type IN ('mcq','tf')", packId)
  .map((q) => ({ ...q, options: parse(q.options, []) }))
  .filter((q) => Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(Number(q.answer)) && Number(q.answer) < q.options.length);

const chapterCounts = (userId, packId) => ({
  total: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", packId).n,
  done: db.get("SELECT COUNT(*) AS n FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id WHERE tp.user_id=? AND tp.pack_id=? AND t.skipped=0 AND tp.learned_at IS NOT NULL", userId, packId).n,
});


/** Where the learner stands with this course's certificate exam (and the certificate itself). */
export function examStatus(user, pack) {
  const k = examKind(pack);
  if (!k) return { available: false };
  const pool = examPool(pack.id).length;
  const size = Math.min(k.size[1], pool);
  const chapters = chapterCounts(user.id, pack.id);
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const tries = db.get("SELECT COUNT(*) AS n FROM cert_attempts WHERE user_id=? AND pack_id=? AND started_at>=?", user.id, pack.id, since).n;
  const best = db.get("SELECT score, total, passed, finished_at FROM cert_attempts WHERE user_id=? AND pack_id=? AND finished_at IS NOT NULL ORDER BY passed DESC, (score * 1.0 / total) DESC LIMIT 1", user.id, pack.id);
  const open = db.get("SELECT id FROM cert_attempts WHERE user_id=? AND pack_id=? AND finished_at IS NULL AND started_at>=? ORDER BY started_at DESC LIMIT 1", user.id, pack.id, new Date(Date.now() - EXAM_HOURS * 3_600_000).toISOString());
  const cert = k.kind === "book" ? db.get("SELECT id, issued_at FROM certificates WHERE user_id=? AND kind='book' AND ref=? AND revoked=0", user.id, pack.catalogue_id) : null;
  let blocker = "";
  if (k.kind === "book" && chapters.done < chapters.total) blocker = `Read every chapter first: ${chapters.done} of ${chapters.total} read.`;
  else if (pool < k.size[0]) blocker = "This course doesn't have enough questions for an exam yet.";
  else if (tries >= ATTEMPTS_PER_DAY && !open && !unlimited(user)) blocker = `That's ${ATTEMPTS_PER_DAY} tries today. Revise the chapters you found hard and try again tomorrow.`;
  return {
    available: true, kind: k.kind, track: k.track || null, trackName: k.track ? TRACK_NAMES[k.track] : null, subject: k.subject || null,
    passMark: Math.round(k.pass * 100), questions: size, minutes: Math.max(10, Math.round(size * (k.kind === "book" ? 1 : 0.9))),
    chapters, triesLeft: Math.max(0, ATTEMPTS_PER_DAY - tries), canStart: !blocker, blocker, open: open?.id || null,
    best: best ? { score: best.score, total: best.total, percent: Math.round((best.score / best.total) * 100), passed: !!best.passed, at: best.finished_at } : null,
    certificate: cert ? { id: cert.id, issuedAt: cert.issued_at } : null,
    school: k.kind === "school" ? stageProgress(user, stageOfTrack(k.track)) : null,
  };
}

/** Starts an exam: questions drawn across every chapter, without their answers. */
export function startExam(user, pack) {
  const st = examStatus(user, pack);
  if (!st.available) throw new HttpError(400, "This course has no certificate exam.");
  if (st.open) return examPaper(user, pack, st.open);
  if (!st.canStart) throw new HttpError(409, st.blocker);
  // Even coverage: one question from each chapter in turn, until the exam is full.
  const byTopic = new Map();
  for (const q of shuffle(examPool(pack.id))) (byTopic.get(q.topic_id) || byTopic.set(q.topic_id, []).get(q.topic_id)).push(q);
  const lists = shuffle([...byTopic.values()]);
  const picked = [];
  while (picked.length < st.questions && lists.some((l) => l.length)) for (const l of lists) if (l.length && picked.length < st.questions) picked.push(l.shift());
  const id = "ce_" + randomUUID();
  db.run("INSERT INTO cert_attempts (id, user_id, pack_id, questions, total, started_at) VALUES (?,?,?,?,?,?)", id, user.id, pack.id, json(shuffle(picked).map((q) => q.id)), picked.length, now());
  return examPaper(user, pack, id);
}

function examPaper(user, pack, attemptId) {
  const a = db.get("SELECT * FROM cert_attempts WHERE id=? AND user_id=?", attemptId, user.id);
  const ids = parse(a.questions, []);
  const rows = new Map(db.all(`SELECT id, type, prompt, options FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids).map((q) => [q.id, q]));
  const k = examKind(pack);
  return {
    attemptId: a.id, title: pack.title, kind: k.kind, trackName: k.track ? TRACK_NAMES[k.track] : null, passMark: Math.round(k.pass * 100),
    startedAt: a.started_at, endsAt: new Date(Date.parse(a.started_at) + EXAM_HOURS * 3_600_000).toISOString(),
    questions: ids.map((id) => rows.get(id)).filter(Boolean).map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: parse(q.options, []) })),
  };
}

/** Marks an exam. A pass counts towards the BECE certificate, or the WAEC, NECO and JAMB one (v1.26). */
export function submitExam(user, pack, attemptId, answers = {}) {
  const a = db.get("SELECT * FROM cert_attempts WHERE id=? AND user_id=? AND pack_id=?", attemptId, user.id, pack.id);
  if (!a) throw new HttpError(404, "Exam not found.");
  if (a.finished_at) throw new HttpError(409, "This exam was already handed in.");
  if (Date.now() - Date.parse(a.started_at) > (EXAM_HOURS + 0.25) * 3_600_000) {
    db.run("UPDATE cert_attempts SET score=0, finished_at=? WHERE id=?", now(), a.id);
    throw new HttpError(409, `The ${EXAM_HOURS}-hour limit for this exam has passed. Start a new one.`);
  }
  const k = examKind(pack);
  const ids = parse(a.questions, []);
  const rows = new Map(db.all(`SELECT * FROM questions WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids).map((q) => [q.id, q]));
  const results = ids.map((id) => rows.get(id)).filter(Boolean).map((q) => {
    const given = answers?.[q.id];
    const correct = given !== undefined && given !== null && String(given) === String(q.answer);
    return { id: q.id, prompt: q.prompt, options: parse(q.options, []), answer: Number(q.answer), given: given ?? null, correct, explanation: q.explanation || "", topicId: q.topic_id };
  });
  const score = results.filter((r) => r.correct).length;
  const passed = score >= Math.ceil(a.total * k.pass);
  db.run("UPDATE cert_attempts SET score=?, passed=?, finished_at=? WHERE id=?", score, passed ? 1 : 0, now(), a.id);
  let certificate = null;
  if (passed && k.kind === "school") certificate = issueExamCertificates(user).find((c) => c.fresh) || null;
  // The chapters behind the questions missed, so the learner knows what to revise.
  const weak = new Map();
  for (const r of results) if (!r.correct) weak.set(r.topicId, (weak.get(r.topicId) || 0) + 1);
  const titles = new Map(db.all("SELECT id, title FROM topics WHERE pack_id=?", pack.id).map((t) => [t.id, t.title]));
  return {
    score, total: a.total, percent: Math.round((score / a.total) * 100), passed, passMark: Math.round(k.pass * 100),
    results: results.map(({ topicId, ...r }) => r),
    revise: [...weak.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([id, n]) => ({ id, title: titles.get(id) || "", missed: n })),
    certificate,
    school: k.kind === "school" ? stageProgress(user, stageOfTrack(k.track)) : null,
  };
}

/* ---------- certificates ---------- */

/**
 * The certificate's wording and look, set by an administrator (Administration → Certificates). One design for book
 * certificates and one for school subject certificates. Placeholders in the wording are filled in when shown.
 */
export const CERT_COLOURS = ["green", "navy", "maroon", "gold", "teal", "black"];
export const CERT_DEFAULTS = {
  book: { kicker: "Certificate of completion", presented: "This certifies that", body: "has read, understood and passed the book exam on", signName: "Simrah", signRole: "{app} study companion", note: "", colour: "green", showScore: true, showAuthor: true },
  school: { kicker: "Certificate of achievement", presented: "This certifies that", body: "has completed the senior secondary curriculum and passed the mock WAEC, NECO and JAMB examinations in", signName: "Simrah", signRole: "{app} study companion", note: "", colour: "navy", showScore: true, showAuthor: false },
  // v1.26 the BECE (junior) and the WAEC, NECO and JAMB (senior) certificates. Their looks are fixed: Nigerian green
  // and gold for the BECE, royal navy and gold for the senior one.
  bece: { kicker: "Certificate of achievement", presented: "This certifies that", body: "has completed the junior secondary curriculum, JSS 1 to JSS 3, and passed {app}'s mock BECE in these subjects:", signName: "Simrah", signRole: "{app} study companion", note: "Well done! Onward to senior secondary.", colour: "green", showScore: true, showAuthor: false },
  ssce: { kicker: "Certificate of achievement", presented: "This certifies that", body: "has completed the senior secondary curriculum, SS 1 to SS 3, and passed {app}'s mock WAEC, NECO and JAMB UTME examinations.", signName: "Simrah", signRole: "{app} study companion", note: "Ready for university, and for the world.", colour: "navy", showScore: true, showAuthor: false },
  // v1.63 the IJMB A-Level certificate. Its look is fixed: deep maroon and gold.
  ijmb: { kicker: "Certificate of achievement", presented: "This certifies that", body: "has completed the IJMB A-Level syllabus in three subjects and passed {app}'s mock IJMB examinations, graded on the IJMB points scale.", signName: "Simrah", signRole: "{app} study companion", note: "Onward to 200 level.", colour: "maroon", showScore: true, showAuthor: false },
  // v1.24.1 Deen Academy (v1.48 every subject, with no timeline). Its look is fixed (emerald and gold).
  deen: { kicker: `Diploma of ${ACADEMY_NAME}`, presented: "This certifies that", body: `has passed every subject of ${ACADEMY_NAME} at the Foundation, Intermediate and Advanced stages, with every module exam: 'aqidah, the Qur'an with tajweed and tafsir, hadith with Sahih al-Bukhari and Sahih Muslim, fiqh, the family, the seerah and our history, the heart and character, Arabic, and the classic books.`, signName: "Simrah", signRole: "{app} study companion", note: "May Allah increase you in beneficial knowledge.", colour: "green", showScore: true, showAuthor: false },
  // v1.25 a year of Nikah (a couple) and of Usrah (a family). Their looks are fixed: rose and gold, and midnight and gold.
  nikah: { kicker: "Certificate of a year together", presented: "With love and gratitude to Allah, this certifies that", body: "have completed a full year of Nikah: Mawaddah wa Rahmah, fifty-two sessions of learning the deen together as husband and wife.", signName: "Simrah", signRole: "{app} study companion", note: "May Allah bless you both, shower blessings upon you, and unite you in goodness.", colour: "maroon", showScore: false, showAuthor: false },
  // v1.55 the diplomas of the Nikah and Usrah Academies (the same looks as the year certificates).
  nikahdip: { kicker: "Diploma of the Nikah Academy", presented: "With love and gratitude to Allah, this certifies that", body: "have completed the Nikah Academy: every subject of Islam for husband and wife, each lesson studied together and its exam passed.", signName: "Simrah", signRole: "{app} study companion", note: "May Allah bless you both, and unite you in goodness.", colour: "maroon", showScore: true, showAuthor: false },
  usrahdip: { kicker: "Diploma of the Usrah Academy", presented: "This certifies that the family", body: "has completed the Usrah Academy: every subject of Islam for the home, each lesson studied together as a family and its exam passed.", signName: "Simrah", signRole: "{app} study companion", note: "May Allah join this family together in Jannat al-Firdaws.", colour: "navy", showScore: true, showAuthor: false },
  usrah: { kicker: "Certificate of a family year", presented: "This certifies that the family", body: "has completed a full year of Usrah: fifty-two family sessions of learning, worship and good character together.", signName: "Simrah", signRole: "{app} study companion", note: "May Allah join this family together in Jannat al-Firdaws.", colour: "navy", showScore: false, showAuthor: false },
};
const LIMITS = { kicker: 60, presented: 80, body: 200, signName: 60, signRole: 80, note: 200 };

export function certDesign() {
  const saved = getSetting("certDesign", {}) || {};
  return Object.fromEntries(Object.entries(CERT_DEFAULTS).map(([k, d]) => [k, { ...d, ...(saved[k] || {}) }]));
}

export function saveCertDesign(input = {}) {
  const next = certDesign();
  for (const kind of Object.keys(CERT_DEFAULTS)) {
    const v = input[kind];
    if (!v || typeof v !== "object") continue;
    if (v.reset) { next[kind] = { ...CERT_DEFAULTS[kind] }; continue; }
    for (const [f, max] of Object.entries(LIMITS)) if (typeof v[f] === "string") next[kind][f] = str(v[f], max);
    for (const f of ["kicker", "presented", "body", "signName"]) if (!next[kind][f]) next[kind][f] = CERT_DEFAULTS[kind][f];
    if (CERT_COLOURS.includes(v.colour)) next[kind].colour = v.colour;
    for (const f of ["showScore", "showAuthor"]) if (typeof v[f] === "boolean") next[kind][f] = v[f];
  }
  putSetting("certDesign", next);
  return next;
}

/** Made-up certificates for the administrator's preview. */
export const certSamples = () => ({
  book: { id: "SAMPLE0001", kind: "book", title: "The Three Fundamental Principles", name: "Maryam Umar Abdulhamid", score: 86, issuedAt: now(), revoked: false, author: "Muhammad ibn Abdul-Wahhab", topic: "Aqeedah", chapters: 12, sample: true },
  school: { id: "SAMPLE0002", kind: "school", title: "Mathematics: Senior Secondary", name: "Maryam Umar Abdulhamid", score: 71, issuedAt: now(), revoked: false, subject: "Mathematics", lessons: 96, marks: { waec: 74, neco: 70, jamb: 68 }, sample: true },
  nikah: { id: "SAMPLE0004", kind: "nikah", title: "Nikah: a year of Mawaddah wa Rahmah", name: "Maryam Haidar", score: null, issuedAt: now(), revoked: false, circle: "Haidar & Maryam", sessions: 52, since: new Date(Date.now() - 370 * 86400000).toISOString(), members: [{ name: "Haidar Yakubu", role: "husband" }, { name: "Maryam Haidar", role: "wife" }], sample: true },
  usrah: { id: "SAMPLE0005", kind: "usrah", title: "Usrah: a year as the Yakubu family", name: "Haidar Yakubu", score: null, issuedAt: now(), revoked: false, circle: "The Yakubu family", sessions: 52, since: new Date(Date.now() - 370 * 86400000).toISOString(), members: [{ name: "Haidar Yakubu", role: "father" }, { name: "Maryam Haidar", role: "mother" }, { name: "Abdullahi Haidar", role: "son" }, { name: "Khadijah Haidar", role: "daughter" }, { name: "Hajiya Aisha Yakubu", role: "grandmother" }], sample: true },
  nikahdip: { id: "SAMPLE0008", kind: "nikahdip", title: "Diploma of the Nikah Academy", name: "Maryam Haidar", score: 84, issuedAt: now(), revoked: false, circle: "Haidar & Maryam", lessons: 72, faculties: 9, academy: "Nikah Academy", since: new Date(Date.now() - 300 * 86400000).toISOString(), members: [{ name: "Haidar Yakubu", role: "husband" }, { name: "Maryam Haidar", role: "wife" }], sample: true },
  usrahdip: { id: "SAMPLE0009", kind: "usrahdip", title: "Diploma of the Usrah Academy", name: "Haidar Yakubu", score: 81, issuedAt: now(), revoked: false, circle: "The Yakubu family", lessons: 72, faculties: 9, academy: "Usrah Academy", since: new Date(Date.now() - 300 * 86400000).toISOString(), members: [{ name: "Haidar Yakubu", role: "father" }, { name: "Maryam Haidar", role: "mother" }, { name: "Abdullahi Haidar", role: "son" }, { name: "Khadijah Haidar", role: "daughter" }], sample: true },
  bece: { id: "SAMPLE0006", kind: "bece", title: "BECE: Junior Secondary", name: "Khadijah Haidar", score: 74, issuedAt: now(), revoked: false, stage: "bece", lessons: 412,
    subjects: [["English Studies", 78], ["Mathematics", 81], ["Intermediate Science (Basic Science)", 72], ["Social and Citizenship Studies (Social Studies)", 69], ["Business Studies", 66], ["Islamic Studies (IRS)", 88], ["Digital Technologies (Computer Studies)", 74]].map(([name, percent]) => ({ name, percent, grade: gradeFor(percent, "bece") })), sample: true },
  ssce: { id: "SAMPLE0007", kind: "ssce", title: "WAEC, NECO and JAMB: Senior Secondary", name: "Abdullahi Haidar", score: 71, issuedAt: now(), revoked: false, stage: "senior", lessons: 486,
    subjects: [["English Language", 72, 70], ["Mathematics", 81, 77], ["Physics", 68, 71], ["Chemistry", 74, 69], ["Biology", 77, 80], ["Civic Education", 66, 63]].map(([name, waec, neco]) => ({ name, waec, neco, grades: [gradeFor(waec), gradeFor(neco)] })),
    jamb: { subjects: [{ name: "Use of English", percent: 71 }, { name: "Mathematics", percent: 76 }, { name: "Physics", percent: 68 }, { name: "Chemistry", percent: 70 }], total: 285 }, sample: true },
  ijmb: { id: "SAMPLE0010", kind: "ijmb", title: "IJMB: A-Level", name: "Abdullahi Haidar", score: 64, issuedAt: now(), revoked: false, stage: "ijmb", lessons: 74, points: 13,
    subjects: [["Biology", 72], ["Chemistry", 63], ["Physics", 58]].map(([name, percent]) => ({ name, percent, grade: ijmbGrade(percent).grade, points: ijmbGrade(percent).points })), sample: true },
  deen: { id: "SAMPLE0003", kind: "deen", title: ACADEMY_NAME, name: "Maryam Umar Abdulhamid", score: 88, issuedAt: now(), revoked: false, lessons: 680, faculties: 9, books: 2, modules: 18, grade: "A", sample: true },
});

/** Every certificate issued, newest first, for Administration. */
export const allCertificates = (limit = 200) => db.all("SELECT c.id, c.kind, c.title, c.name, c.score, c.issued_at, c.revoked, u.email FROM certificates c LEFT JOIN users u ON u.id=c.user_id ORDER BY c.issued_at DESC LIMIT ?", limit)
  .map((c) => ({ id: c.id, kind: c.kind, title: c.title, name: c.name, email: c.email || "", score: c.score, issuedAt: c.issued_at, revoked: !!c.revoked }));

const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => [...randomBytes(10)].map((b) => CODE[b % CODE.length]).join("");

export function issue(user, kind, ref, title, detail, score) {
  const have = db.get("SELECT * FROM certificates WHERE user_id=? AND kind=? AND ref=?", user.id, kind, ref);
  if (have && !have.revoked) {
    if (score > (have.score || 0)) db.run("UPDATE certificates SET score=? WHERE id=?", score, have.id);
    return { id: have.id, fresh: false };
  }
  if (have) return null; // an administrator revoked it; it is not issued again by itself
  const id = newCode();
  const name = str(db.get("SELECT name FROM users WHERE id=?", user.id)?.name, 80) || "Learner";
  db.run("INSERT INTO certificates (id, user_id, kind, ref, title, name, detail, score, issued_at) VALUES (?,?,?,?,?,?,?,?,?)", id, user.id, kind, ref, title, name, json(detail), score, now());
  return { id, fresh: true };
}

/* ---------- v1.26 the BECE and the WAEC, NECO and JAMB certificates ---------- */

export const STAGE_RULES = {
  bece: { subjects: 6, must: ["english-studies", "mathematics"] },
  senior: { subjects: 5, must: ["english-language", "mathematics"], jamb: 4, jambMust: "english-language" },
  ijmb: { subjects: 3, must: [] }, // v1.63 three A-Level subjects, as IJMB takes
};
/** The grade a mock mark would usually earn: WAEC's scale for the senior exams, BECE's bands for the junior one. */
export function gradeFor(percent, stage) {
  if (percent == null) return "";
  if (stage === "bece") return percent >= 70 ? "Distinction" : percent >= 50 ? "Credit" : percent >= 40 ? "Pass" : "Fail";
  return percent >= 75 ? "A1" : percent >= 70 ? "B2" : percent >= 65 ? "B3" : percent >= 60 ? "C4" : percent >= 55 ? "C5" : percent >= 50 ? "C6" : percent >= 45 ? "D7" : percent >= 40 ? "E8" : "F9";
}

/** A learner's school courses by subject and track. */
function schoolPacks(userId) {
  const by = new Map();
  for (const p of db.all("SELECT id, title, syllabus FROM packs WHERE user_id=? AND syllabus IS NOT NULL", userId)) {
    const sy = parse(p.syllabus, {}) || {};
    if (!sy.subject || !SCHOOL_TRACKS.includes(sy.track)) continue;
    const m = by.get(sy.subject) || by.set(sy.subject, {}).get(sy.subject);
    (m[sy.track] ||= []).push(p.id);
  }
  return by;
}
/** The best mock exam on any of these courses. */
function bestMock(userId, ids) {
  if (!ids?.length) return null;
  const b = db.get(`SELECT score, total, passed FROM cert_attempts WHERE user_id=? AND pack_id IN (${ids.map(() => "?").join(",")}) AND finished_at IS NOT NULL ORDER BY passed DESC, (score * 1.0 / total) DESC LIMIT 1`, userId, ...ids);
  return b ? { passed: !!b.passed, percent: Math.round((b.score / b.total) * 100) } : null;
}
/** The most finished of these courses: its lessons done and in all. */
function bestLessons(userId, ids) {
  return (ids || []).map((id) => ({ id, ...chapterCounts(userId, id) })).sort((x, y) => y.done / (y.total || 1) - x.done / (x.total || 1))[0] || null;
}

/**
 * How far a learner is towards the BECE certificate ("bece") or the WAEC, NECO and JAMB certificate ("senior"):
 * each subject they have started, what it still needs, and whether the whole certificate is earned.
 */
export function stageProgress(user, stage) {
  const rule = STAGE_RULES[stage];
  const packs = schoolPacks(user.id);
  if (stage === "ijmb") return ijmbProgress(user, packs, rule);
  const subjects = [];
  for (const [id, tracks] of packs) {
    const sub = subjectById(id);
    if (!sub) continue;
    if (stage === "bece") {
      if (!tracks.bece) continue;
      const lessons = bestLessons(user.id, tracks.bece);
      const mock = bestMock(user.id, tracks.bece);
      const lessonsDone = !!lessons && lessons.total > 0 && lessons.done >= lessons.total;
      subjects.push({ id, name: sub.name, packId: lessons?.id || tracks.bece[0], lessons: { done: lessons?.done || 0, total: lessons?.total || 0, complete: lessonsDone },
        exams: [{ track: "bece", name: "BECE", packId: tracks.bece[0], passed: !!mock?.passed, percent: mock?.percent ?? null }],
        complete: lessonsDone && !!mock?.passed, grade: mock?.passed ? gradeFor(mock.percent, "bece") : "" });
    } else {
      if (!tracks.waec && !tracks.neco && !tracks.jamb) continue;
      const lessons = bestLessons(user.id, [...(tracks.waec || []), ...(tracks.neco || [])]);
      const lessonsDone = !!lessons && lessons.total > 0 && lessons.done >= lessons.total;
      const exams = ["waec", "neco", "jamb"].map((t) => { const m = bestMock(user.id, tracks[t]); return { track: t, name: TRACK_NAMES[t], packId: tracks[t]?.[0] || null, passed: !!m?.passed, percent: m?.percent ?? null }; });
      const [waec, neco, jamb] = exams;
      subjects.push({ id, name: sub.name, packId: lessons?.id || tracks.waec?.[0] || tracks.neco?.[0] || tracks.jamb?.[0], lessons: { done: lessons?.done || 0, total: lessons?.total || 0, complete: lessonsDone },
        exams, credit: lessonsDone && waec.passed && neco.passed, jambPassed: jamb.passed,
        complete: lessonsDone && waec.passed && neco.passed, grade: lessonsDone && waec.passed ? gradeFor(waec.percent) : "" });
    }
  }
  const done = subjects.filter((x) => x.complete);
  const avg = (list) => (list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : null);
  let complete, counted, jamb = null, need;
  if (stage === "bece") {
    counted = [...rule.must.map((m) => done.find((x) => x.id === m)).filter(Boolean), ...done.filter((x) => !rule.must.includes(x.id)).sort((a, b) => b.exams[0].percent - a.exams[0].percent)].slice(0, Math.max(rule.subjects, done.length));
    complete = rule.must.every((m) => done.some((x) => x.id === m)) && done.length >= rule.subjects;
    need = { subjects: rule.subjects, done: done.length, must: rule.must.map((m) => ({ id: m, name: subjectById(m)?.name || m, done: done.some((x) => x.id === m) })) };
  } else {
    counted = done;
    const jambDone = subjects.filter((x) => x.jambPassed).sort((a, b) => b.exams[2].percent - a.exams[2].percent);
    const english = jambDone.find((x) => x.id === rule.jambMust);
    const four = english ? [english, ...jambDone.filter((x) => x !== english).slice(0, rule.jamb - 1)] : [];
    jamb = { subjects: four.map((x) => ({ id: x.id, name: x.id === rule.jambMust ? "Use of English" : x.name, percent: x.exams[2].percent })), passed: jambDone.length, needed: rule.jamb, english: !!english, total: four.length >= rule.jamb ? four.reduce((n, x) => n + x.exams[2].percent, 0) : null };
    complete = rule.must.every((m) => done.some((x) => x.id === m)) && done.length >= rule.subjects && four.length >= rule.jamb;
    need = { subjects: rule.subjects, done: done.length, must: rule.must.map((m) => ({ id: m, name: subjectById(m)?.name || m, done: done.some((x) => x.id === m) })), jamb: rule.jamb };
  }
  const kind = stage === "bece" ? "bece" : "ssce";
  const cert = db.get("SELECT id, issued_at FROM certificates WHERE user_id=? AND kind=? AND revoked=0", user.id, kind);
  const marks = counted.flatMap((x) => (stage === "bece" ? [x.exams[0].percent] : [x.exams[0].percent, x.exams[1].percent]));
  return { stage, kind, name: stage === "bece" ? "BECE certificate" : "WAEC, NECO and JAMB certificate", subjects, need, jamb, complete, average: avg(marks.filter((x) => x != null)), counted: counted.map((x) => x.id),
    certificate: cert ? { id: cert.id, issuedAt: cert.issued_at } : null };
}

/**
 * v1.63 the IJMB certificate: three A-Level subjects, each with every lesson of its IJMB course finished and the mock
 * IJMB passed (E, 40%, or better). The best three count, graded A to E with IJMB's points, plus the bonus point.
 */
function ijmbProgress(user, packs, rule) {
  const subjects = [];
  for (const [id, tracks] of packs) {
    if (!tracks.ijmb) continue;
    const sub = subjectById(id);
    if (!sub) continue;
    const lessons = bestLessons(user.id, tracks.ijmb);
    const mock = bestMock(user.id, tracks.ijmb);
    const lessonsDone = !!lessons && lessons.total > 0 && lessons.done >= lessons.total;
    const g = mock ? ijmbGrade(mock.percent) : null;
    subjects.push({ id, name: sub.name, packId: lessons?.id || tracks.ijmb[0], lessons: { done: lessons?.done || 0, total: lessons?.total || 0, complete: lessonsDone },
      exams: [{ track: "ijmb", name: "IJMB", packId: tracks.ijmb[0], passed: !!mock?.passed, percent: mock?.percent ?? null }],
      complete: lessonsDone && !!mock?.passed, grade: mock?.passed ? g.grade : "", points: mock?.passed ? g.points : 0 });
  }
  const counted = subjects.filter((x) => x.complete).sort((a, b) => b.exams[0].percent - a.exams[0].percent).slice(0, rule.subjects);
  const complete = counted.length >= rule.subjects;
  const pts = complete ? ijmbPoints(counted.map((x) => x.exams[0].percent)) : null;
  const cert = db.get("SELECT id, issued_at FROM certificates WHERE user_id=? AND kind='ijmb' AND revoked=0", user.id);
  const marks = counted.map((x) => x.exams[0].percent).filter((x) => x != null);
  return { stage: "ijmb", kind: "ijmb", name: "IJMB certificate", subjects, need: { subjects: rule.subjects, done: subjects.filter((x) => x.complete).length, must: [] }, jamb: null, complete,
    average: marks.length ? Math.round(marks.reduce((n, x) => n + x, 0) / marks.length) : null, counted: counted.map((x) => x.id), points: pts ? pts.points : null,
    certificate: cert ? { id: cert.id, issuedAt: cert.issued_at } : null };
}

/** Issues whichever of the certificates the learner has now earned (each once). */
export function issueExamCertificates(user) {
  const out = [];
  for (const stage of ["bece", "senior", "ijmb"]) {
    const p = stageProgress(user, stage);
    if (!p.complete || p.certificate) continue;
    const list = p.subjects.filter((x) => p.counted.includes(x.id));
    const lessons = list.reduce((n, x) => n + x.lessons.total, 0);
    const r = stage === "ijmb"
      ? issue(user, "ijmb", "ijmb", "IJMB: A-Level", { stage, lessons, points: p.points, subjects: list.map((x) => ({ name: x.name, percent: x.exams[0].percent, grade: x.grade, points: x.points })) }, p.average)
      : stage === "bece"
      ? issue(user, "bece", "bece", "BECE: Junior Secondary", { stage, lessons, subjects: list.map((x) => ({ name: x.name, percent: x.exams[0].percent, grade: gradeFor(x.exams[0].percent, "bece") })) }, p.average)
      : issue(user, "ssce", "ssce", "WAEC, NECO and JAMB: Senior Secondary", { stage, lessons, subjects: list.map((x) => ({ name: x.name, waec: x.exams[0].percent, neco: x.exams[1].percent, grades: [gradeFor(x.exams[0].percent), gradeFor(x.exams[1].percent)] })), jamb: p.jamb }, p.average);
    if (r) out.push({ ...r, kind: p.kind });
  }
  return out;
}

/** A certificate as its public page shows it (anyone with the code can check it). */
export function publicCertificate(code) {
  const c = db.get("SELECT * FROM certificates WHERE id=?", String(code || "").toUpperCase());
  if (!c) return null;
  const d = parse(c.detail, {}) || {};
  return {
    id: c.id, kind: c.kind, title: c.title, name: c.name, score: c.score, issuedAt: c.issued_at, revoked: !!c.revoked,
    author: d.author || null, topic: d.topic || null, chapters: d.chapters || null,
    subject: d.subject || null, lessons: d.lessons || null, marks: d.marks || null, months: d.months || null, quran: d.quran || null, faculties: typeof d.subjects === "number" ? d.subjects : null, books: d.books ?? null, modules: d.modules || null, grade: d.grade || null,
    stage: d.stage || null, subjects: Array.isArray(d.subjects) ? d.subjects : null, jamb: d.jamb || null, points: d.points ?? null, // v1.63 IJMB points
    circle: d.circle || null, members: Array.isArray(d.members) ? d.members.map((m) => ({ name: m.name, role: m.role })) : null, sessions: d.sessions || null, since: d.since || null,
    academy: d.academy || null, transcript: Array.isArray(d.transcript) ? d.transcript.map((t) => ({ title: t.title, score: t.score })) : null, // v1.55 the Nikah and Usrah diplomas
    programName: d.programName || null, organization: d.organization || null, issuer: d.issuer || null,
    certificateBody: d.certificateBody || null, certificateColour: d.certificateColour || null, certificateKicker: d.certificateKicker || null, certificatePresented: d.certificatePresented || null, certificateSignName: d.certificateSignName || null, certificateSignRole: d.certificateSignRole || null, certificateNote: d.certificateNote || null, logo: d.logo || null, courseCount: d.courseCount || null,
  };
}

export const myCertificates = (userId) => db.all("SELECT id, kind, title, score, issued_at FROM certificates WHERE user_id=? AND revoked=0 ORDER BY issued_at DESC", userId)
  .map((c) => ({ id: c.id, kind: c.kind, title: c.title, score: c.score, issuedAt: c.issued_at }));
