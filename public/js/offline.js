// Offline study. Once a course has been built, the whole of it is saved on this device: lessons, the
// original text, questions with their answers, and flashcards. With no connection the app keeps working —
// lessons, quizzes, mock exams and flashcards are marked here — and what was done is sent when the
// connection is back.
//
// Two stores:
//   Cache Storage "lwm-data-v1"  – saved copies of the app's data requests (the service worker also writes here)
//   localStorage "lwm-outbox"    – what the learner did offline, waiting to be sent

import { lowData, onWifi } from "./datameter.js";
import { clearDeenOffline, offlineDeenAnswer } from "./deenOffline.js";
import { clearOutbox, keepForLater, sendAll, waiting } from "./outbox.js"; // v3.4 everything else that can be changed offline

const DATA = "lwm-data-v1";
const OUTBOX = "lwm-outbox";
const OWNER = "lwm-owner";
const hasCaches = () => "caches" in window;

export const online = () => navigator.onLine !== false;

/* ---------- saved courses ---------- */

const jsonResponse = (data) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json; charset=utf-8", "x-saved-at": new Date().toISOString() } });

/** A saved request, if this device has one. */
export async function cached(path) {
  if (!hasCaches()) return null;
  try {
    // v1.64 "?fresh" asks the server for a new copy; offline, the saved one (kept under the plain address) answers.
    const url = new URL(path, location.origin);
    if (url.searchParams.has("fresh")) path = url.pathname;
    const res = await (await caches.open(DATA)).match(path);
    return res ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Keeps a copy of an answer the page just fetched. The service worker normally does this, but on the very
 * first visit it is not in charge of the page yet — and that first visit must be enough to open the app offline.
 */
export function keep(path, data) {
  if (!hasCaches() || /^\/api\/(admin|cron|push|notify|record\.csv)/.test(path)) return;
  const url = new URL(path, location.origin);
  const key = url.searchParams.has("fresh") ? url.pathname : url.pathname + url.search;
  caches.open(DATA).then((c) => c.put(key, jsonResponse(data))).catch(() => {});
}

export const getBundle = (packId) => cached(`/api/packs/${packId}/offline`);

/** Downloads one course and files every lesson where the app will look for it when offline. */
export async function saveBundle(packId) {
  if (!hasCaches()) return null;
  const res = await fetch(`/api/packs/${packId}/offline`, { credentials: "same-origin" });
  if (!res.ok) throw new Error("Couldn't save this course for offline use.");
  const bundle = await res.json();
  const cache = await caches.open(DATA);
  await cache.put(`/api/packs/${packId}/offline`, jsonResponse(bundle));
  await cache.put(`/api/packs/${packId}`, jsonResponse(bundle.pack));
  await Promise.all(Object.entries(bundle.topics).flatMap(([id, t]) => [
    cache.put(`/api/topics/${id}`, jsonResponse(t)),
    cache.put(`/api/topics/${id}/source`, jsonResponse(bundle.sources[id] || { title: t.title, text: "" })),
  ]));
  // The fresh copy has the real review dates, so the ones noted while offline are no longer needed.
  const due = readDue();
  for (const c of bundle.cards) delete due[c.id];
  writeDue(due);
  return bundle;
}

/** Saves one plain-text Library book and its table of contents for offline reading on this device. */
export async function saveReaderBook(bookId) {
  if (!hasCaches() || !online()) throw new Error("Connect once to save this book for offline reading.");
  const base = `/api/library/books/${encodeURIComponent(bookId)}`;
  const get = async (path) => {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) throw new Error("Couldn't save this book. Please try again.");
    return res.json();
  };
  const detail = await get(base);
  const cache = await caches.open(DATA);
  await cache.put(base, jsonResponse(detail));
  for (const section of detail.book.sections || []) {
    const path = `${base}/sections/${encodeURIComponent(section.id)}`;
    const data = await get(path);
    await cache.put(path, jsonResponse(data));
  }
  // Include the shelf catalogue so its books remain visible while offline.
  const shelf = await get("/api/library/books").catch(() => null);
  if (shelf) await cache.put("/api/library/books", jsonResponse(shelf));
  return detail.book;
}

export async function savedReaderBooks() {
  const out = new Map();
  if (!hasCaches()) return out;
  try {
    const cache = await caches.open(DATA);
    for (const req of await cache.keys()) {
      const m = /\/api\/library\/books\/([^/]+)$/.exec(new URL(req.url).pathname);
      if (!m) continue;
      const data = await (await cache.match(req)).json();
      if (data?.book) out.set(decodeURIComponent(m[1]), data.book);
    }
  } catch { /* storage may be unavailable */ }
  return out;
}

/** Reads a complete text book from this device's explicit offline copy for a full-book PDF export. */
export async function savedReaderBookText(bookId) {
  if (!hasCaches()) return null;
  try {
    const cache = await caches.open(DATA);
    const base = `/api/library/books/${encodeURIComponent(bookId)}`;
    const detailResponse = await cache.match(base);
    const detail = detailResponse ? await detailResponse.json() : null;
    if (!detail?.book || detail.book.externalOnly || detail.book.hasPdf || !detail.book.sections?.length) return null;
    const sections = [];
    for (const item of detail.book.sections) {
      const response = await cache.match(`${base}/sections/${encodeURIComponent(item.id)}`);
      if (!response) return null;
      const data = await response.json();
      if (!data?.section?.text) return null;
      sections.push(data.section);
    }
    return { book: detail.book, sections };
  } catch { return null; }
}

/** Changes a saved copy in place (e.g. how far through a lesson the learner got while offline). */
async function patchCached(path, change) {
  const data = await cached(path);
  if (!data) return;
  change(data);
  await (await caches.open(DATA)).put(path, jsonResponse(data));
}

// Review dates for flashcards graded offline, so the same cards are not shown again and again before the next sync.
const DUE = "lwm-card-due";
const readDue = () => { try { return JSON.parse(localStorage.getItem(DUE) || "{}"); } catch { return {}; } };
const writeDue = (d) => { try { localStorage.setItem(DUE, JSON.stringify(d)); } catch { /* ignore */ } };

/** Which courses are saved on this device: Map(packId → { savedAt, updatedAt }). */
export async function savedCourses() {
  const out = new Map();
  if (!hasCaches()) return out;
  try {
    const cache = await caches.open(DATA);
    for (const req of await cache.keys()) {
      const m = /\/api\/packs\/([^/]+)\/offline$/.exec(new URL(req.url).pathname);
      if (!m) continue;
      const b = await (await cache.match(req)).json();
      out.set(m[1], { savedAt: b.savedAt, updatedAt: b.updatedAt });
    }
  } catch { /* storage unavailable */ }
  return out;
}

let syncing = null;
/**
 * Keeps the saved copies current: any ready course that is new or has changed is downloaded again.
 * `packs` is the list from /api/packs. Quietly does nothing offline, or when the phone asks to save data.
 */
export function syncCourses(packs, { force = false } = {}) {
  if (!hasCaches() || !online()) return Promise.resolve(0);
  return (syncing ??= (async () => {
    let n = 0;
    try {
      const have = await savedCourses();
      const cache = await caches.open(DATA);
      await cache.put("/api/packs", jsonResponse(packs)); // the course list itself, for the Library screen offline
      const ids = new Set(packs.map((p) => p.id));
      // A course that was deleted leaves this device too.
      for (const id of have.keys()) if (!ids.has(id)) await removeBundle(id, cache);
      for (const p of packs) {
        if (p.status !== "ready" || !p.topicCount) continue;
        const had = have.get(p.id);
        if (!force && had?.updatedAt === p.updatedAt) continue;
        // v1.28 the data saver: on mobile data, a course already on the phone is refreshed at most once a day
        // (it still works offline as it is), and new courses are saved two at a time.
        if (!force && lowData() && !onWifi()) {
          if (had && Date.now() - new Date(had.savedAt || 0).getTime() < 86_400_000) continue;
          if (n >= 2) break;
        }
        try { await saveBundle(p.id); n++; } catch { /* try again next time */ }
      }
    } finally {
      syncing = null;
    }
    if (n) window.dispatchEvent(new CustomEvent("offline-saved", { detail: n }));
    return n;
  })());
}

async function removeBundle(packId, cache) {
  const b = await getBundle(packId);
  await cache.delete(`/api/packs/${packId}/offline`);
  await cache.delete(`/api/packs/${packId}`);
  for (const id of Object.keys(b?.topics || {})) {
    await cache.delete(`/api/topics/${id}`);
    await cache.delete(`/api/topics/${id}/source`);
  }
}

/** Signing out (or a different person signing in) removes everything saved on this device. */
export async function clearOffline({ keepWaiting = false } = {}) {
  // v3.4 when a sign-in simply runs out, what was done offline waits for the same person to sign in again (claimDevice removes it for anyone else).
  try { if (!keepWaiting) { localStorage.removeItem(OUTBOX); localStorage.removeItem(OWNER); } localStorage.removeItem("simrah-ready"); localStorage.removeItem(DUE); for (const k of Object.keys(localStorage)) if (k.startsWith("simrah.safe.") || k.startsWith("simrah.power.") || (k.startsWith("simrah.field.") && !/\.(out|bad)$/.test(k))) localStorage.removeItem(k); } catch { /* ignore */ }
  const removeCache = async (name) => { try { if (hasCaches()) await caches.delete(name); } catch { /* storage may be unavailable */ } };
  await Promise.all([import("./everyday/book.js").then((m) => m.clearBooks()).catch(() => {}), removeCache(DATA), clearDeenOffline().catch(() => {}), keepWaiting ? null : clearOutbox().catch(() => {})]);
}

/** Call with the signed-in user's id: if someone else's data is saved here, it is removed first. */
export async function claimDevice(userId) {
  try {
    const owner = localStorage.getItem(OWNER);
    if (owner && owner !== userId) await clearOffline();
    if (userId) localStorage.setItem(OWNER, userId);
  } catch { /* ignore */ }
}

/* ---------- marking on the device ---------- */

const STOP = new Set("a an and are as at be by for from has have in is it its of on or that the this to was were will with which what when how why not but can may their there they you your".split(" "));
const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
const stem = (w) => w.replace(/(ies)$/, "y").replace(/(sses)$/, "ss").replace(/([^s])s$/, "$1").replace(/(ing|ed|ly)$/, "");
const keywords = (s) => norm(s).split(" ").filter((w) => w.length > 2 && !STOP.has(w)).map(stem);

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const fillMatches = (given, expected) => {
  const g = norm(given);
  return String(expected).split("|").map(norm).filter(Boolean).some((e) => g === e || (e.length >= 5 && levenshtein(g, e) <= Math.floor(e.length * 0.2)));
};
const covers = (answer, point) => {
  const have = new Set(keywords(answer));
  const want = [...new Set(keywords(point))];
  return want.length ? want.filter((w) => have.has(w)).length / want.length >= 0.5 : false;
};

export const WRITTEN = ["short", "scenario", "essay"];

/** Marks an answer with the saved answer key. Same result shape as the server's marking. */
export function gradeLocal(q, answer) {
  const key = q.key;
  const base = { correctAnswer: key.correctAnswer, correctText: key.correctText, explanation: key.explanation, source: key.source, offline: true, xp: 0 };
  if (WRITTEN.includes(q.type)) {
    const marks = key.marks || 1;
    const points = key.points?.length ? key.points : [key.correctText];
    const got = points.filter((p) => covers(answer, p));
    const awarded = String(answer || "").trim().split(/\s+/).length < 2 ? 0 : Math.round((marks * got.length) / points.length);
    return {
      ...base, points: key.points || [], awarded, marks, score: awarded / marks, correct: awarded / marks >= 0.5, got, missed: points.filter((p) => !got.includes(p)), aiMarked: false,
      feedback: "You're offline, so this is a rough mark: it counts the marking points your answer mentions. Compare your answer with the model answer below.",
    };
  }
  const correct = q.type === "fill" ? fillMatches(answer, key.answer) : String(answer) === String(key.answer);
  return { ...base, correct, score: correct ? 1 : 0 };
}

/** Finds a question (with its answer key) in any saved course. */
export async function findQuestion(questionId) {
  for (const id of (await savedCourses()).keys()) {
    const q = (await getBundle(id))?.questions.find((x) => x.id === questionId);
    if (q) return q;
  }
  return null;
}

/* ---------- the outbox: what was done offline ---------- */

function readOutbox() {
  try { return JSON.parse(localStorage.getItem(OUTBOX) || "[]"); } catch { return []; }
}
export const pending = () => readOutbox().length;
/** v3.4 everything waiting to be sent: courses, and all other changes. */
export const pendingAll = () => pending() + waiting();

export function queue(event) {
  try {
    const list = readOutbox();
    list.push({ ...event, at: new Date().toISOString() });
    localStorage.setItem(OUTBOX, JSON.stringify(list.slice(-2000)));
  } catch { /* storage full or blocked: the work is still shown, it just won't sync */ }
  window.dispatchEvent(new CustomEvent("outbox"));
}

let flushing = null;
/** Sends what was done offline. Safe to call any time; does nothing when offline or when there is nothing to send. */
export function flush() {
  if (!online() || !pending()) return Promise.resolve(0);
  return (flushing ??= (async () => {
    let sent = 0;
    try {
      for (;;) {
        const list = readOutbox();
        if (!list.length) break;
        const batch = list.slice(0, 200);
        const res = await fetch("/api/sync", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ events: batch }) });
        if (res.status === 401) break; // signed out: keep it for after sign-in
        if (!res.ok && res.status < 500) { localStorage.setItem(OUTBOX, JSON.stringify(readOutbox().slice(batch.length))); continue; } // can't be applied: drop this batch
        if (!res.ok) break;
        localStorage.setItem(OUTBOX, JSON.stringify(readOutbox().slice(batch.length)));
        sent += batch.length;
      }
    } catch { /* still offline */ } finally {
      flushing = null;
    }
    window.dispatchEvent(new CustomEvent("outbox"));
    if (sent) window.dispatchEvent(new CustomEvent("synced", { detail: sent }));
    return sent;
  })());
}

/* ---------- answering requests without a connection ---------- */

/**
 * Called by api.js when a request could not reach the server. Returns what the server would have said for the
 * things that work offline (a saved page, a lesson step, a quick check, a flashcard grade), or undefined.
 */
export async function offlineAnswer(method, path, body) {
  if (method === "GET") return (await cached(path)) ?? undefined;
  const deen = offlineDeenAnswer(method, path, body);
  if (deen !== undefined) return deen;
  let m;
  if (method === "POST" && (m = /^\/api\/topics\/([^/]+)\/bite$/.exec(path))) {
    queue({ type: "bite", topicId: m[1], index: body.index });
    let finished = false;
    await patchCached(`/api/topics/${m[1]}`, (t) => {
      t.progress.bitesDone = Math.max(t.progress.bitesDone || 0, body.index + 1);
      if (body.index === t.bites.length - 1 && !t.progress.learned) finished = t.progress.learned = true;
      if (finished) patchCached(`/api/packs/${t.packId}/offline`, (b) => { if (b.topics[t.id]) b.topics[t.id].progress = t.progress; });
    }).catch(() => {});
    return { xp: 0, finished, offline: true };
  }
  if (method === "POST" && (m = /^\/api\/cards\/([^/]+)\/grade$/.exec(path))) {
    queue({ type: "card", cardId: m[1], grade: body.grade });
    const days = { again: 0.007, hard: 1, good: 2, easy: 4 }[body.grade] ?? 1;
    writeDue({ ...readDue(), [m[1]]: new Date(Date.now() + days * 86400_000).toISOString() });
    return { xp: 0, offline: true };
  }
  if (method === "POST" && path === "/api/check") {
    const q = await findQuestion(body.questionId);
    if (!q) return undefined;
    queue({ type: "answer", questionId: q.id, answer: body.answer, mode: "check" });
    return gradeLocal(q, body.answer);
  }
  if (method === "POST" && (m = /^\/api\/library\/books\/([^/]+)\/sections\/([^/]+)\/read$/.exec(path))) {
    queue({ type: "bookRead", bookId: decodeURIComponent(m[1]), sectionId: decodeURIComponent(m[2]) });
    await patchCached(`/api/library/books/${m[1]}`, (detail) => {
      const section = detail.book?.sections?.find((s) => s.id === decodeURIComponent(m[2]));
      if (section) section.done = true;
    }).catch(() => {});
    return { saved: true, offline: true };
  }
  if (method === "POST" && /^\/api\/topics\/[^/]+\/shared$/.test(path)) return { xp: 0 };
  return keepForLater(method, path, body);
}

/* ---------- quizzes and mock exams with no connection ---------- */

const shuffle = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
const STYLES = { mixed: null, objective: ["mcq", "tf"], fill: ["fill"], written: WRITTEN };
const publicQ = ({ key, ...q }) => q;

/** A quiz, speed round or mock exam built from the saved course. Same shape as the server's quiz session. */
export async function localQuiz({ packId, mode = "quiz", style = "mixed", origin, setId, topicIds, count, minutes }) {
  const bundle = await getBundle(packId);
  if (!bundle) throw new Error("This course isn't saved on this device yet. Open it once while you're online and it will be saved for offline use.");
  let pool = bundle.questions;
  if (topicIds?.length) pool = pool.filter((q) => topicIds.includes(q.topicId));
  if (origin === "past") pool = pool.filter((q) => q.origin === "past" || q.origin === "web");
  if (mode === "speed") pool = pool.filter((q) => (q.type === "mcq" || q.type === "tf") && q.difficulty <= 2);
  else if (STYLES[style]) pool = pool.filter((q) => STYLES[style].includes(q.type));
  if (!pool.length) throw new Error("No saved questions match this choice.");
  const want = Math.min(pool.length, mode === "speed" ? 40 : Math.max(style === "written" ? 1 : 5, Math.min(mode === "exam" ? 60 : 20, Number(count) || (mode === "exam" ? 30 : style === "written" ? 4 : 10))));
  let picked;
  if (mode !== "speed" && style === "mixed") {
    const written = shuffle(pool.filter((q) => WRITTEN.includes(q.type)));
    const objective = shuffle(pool.filter((q) => !WRITTEN.includes(q.type)));
    const w = written.filter((q, _i, a) => q.type !== "essay" || a.filter((x) => x.type === "essay").indexOf(q) < Math.max(1, Math.round(want / 10))).slice(0, Math.min(written.length, objective.length ? Math.max(1, Math.round(want * 0.25)) : want));
    picked = [...objective.slice(0, want - w.length), ...w];
    if (picked.length < want) picked.push(...written.filter((q) => !picked.includes(q)).slice(0, want - picked.length));
  } else picked = shuffle(pool).slice(0, want);
  const byId = new Map(picked.map((q) => [q.id, q]));
  const titles = new Map(Object.values(bundle.topics).map((t) => [t.id, t.title]));
  const results = new Map();
  const started = Date.now();
  const suggested = Math.round(picked.reduce((n, q) => n + (WRITTEN.includes(q.type) ? Math.min(20, (q.marks || 3) * 1.5) : 1.2), 0));
  return {
    id: "local-" + started, local: true, mode, packTitle: bundle.pack.title, questions: picked.map(publicQ),
    timeLimit: mode === "speed" ? 60 : mode === "exam" ? Math.max(5, Math.min(180, Number(minutes) || suggested)) * 60 : null,
    /** Marks one answer here. In a mock exam the answer is only kept until the paper is handed in. */
    answer(questionId, answer) {
      const q = byId.get(questionId);
      const r = gradeLocal(q, answer);
      results.set(questionId, { answer, ...r });
      if (mode === "exam") return { saved: true };
      queue({ type: "answer", questionId, answer, mode });
      return r;
    },
    finish() {
      if (mode === "exam") for (const [id, r] of results) queue({ type: "answer", questionId: id, answer: r.answer, mode: "exam" });
      const byTopic = new Map();
      let awarded = 0, marks = 0;
      for (const q of picked) {
        const r = results.get(q.id);
        const worth = WRITTEN.includes(q.type) ? q.marks || 1 : 1;
        marks += worth;
        awarded += WRITTEN.includes(q.type) ? Math.round((r?.score || 0) * worth) : r?.correct ? 1 : 0;
        const e = byTopic.get(q.topicId) || { topicId: q.topicId, title: titles.get(q.topicId) || "", correct: 0, total: 0 };
        e.total++;
        if (r?.correct) e.correct++;
        byTopic.set(q.topicId, e);
      }
      return {
        id: this.id, mode, offline: true, score: picked.filter((q) => results.get(q.id)?.correct).length, total: picked.length, xp: 0,
        marks: { awarded, total: marks }, seconds: Math.round((Date.now() - started) / 1000),
        topics: [...byTopic.values()].sort((a, b) => a.correct / a.total - b.correct / b.total),
        review: picked.map((q) => {
          const r = results.get(q.id) || {};
          return { ...publicQ(q), topicTitle: titles.get(q.topicId) || "", given: r.answer ?? null, correct: !!r.correct, awarded: r.awarded ?? 0, got: r.got || [], missed: r.missed || [], feedback: r.feedback || "", correctAnswer: q.key.correctAnswer, correctText: q.key.correctText, points: q.key.points || [], explanation: q.key.explanation, source: q.key.source };
        }),
      };
    },
  };
}

/** Flashcards to review from the saved courses: cards that were due, and new cards from lessons already learned. */
export async function localReview(packId) {
  const cards = [];
  const now = new Date().toISOString();
  for (const id of packId ? [packId] : (await savedCourses()).keys()) {
    const b = await getBundle(id);
    if (!b) continue;
    const local = readDue();
    for (const c of b.cards) {
      const started = b.topics[c.topicId]?.progress?.bitesDone > 0 || b.topics[c.topicId]?.progress?.learned;
      const dueAt = local[c.id] || c.dueAt;
      if (dueAt ? dueAt <= now : started) cards.push({ id: c.id, front: c.front, back: c.back, kind: c.kind, topic: c.topic, isNew: !dueAt });
    }
  }
  return { cards: cards.slice(0, 40), offline: true };
}

/* ---------- v2.42.2 Simrah Docs offline ---------- */
// Docs keeps its files on the phone (IndexedDB) and does its work there; what it needs from the server is the PDF
// reader and PDF maker. The service worker keeps them in their own cache across updates; this fetches them once
// while online (opening Docs, or on Wi-Fi), so opening, making and signing PDFs works with no connection.
const DOCS_LIBS = ["/vendor/business/pdfjs.mjs", "/vendor/business/pdf.worker.mjs", "/vendor/business/pdf-lib.js", "/vendor/formulajs/formula.min.js"];
// v2.42.6 Simrah's small on-phone engines, kept for offline too (not needed for Docs to count as ready): maths (math.js),
// dates (chrono), search (MiniSearch), Word (mammoth). The text reader and photo engine are bigger and come when used.
const TOOL_LIBS = ["/vendor/mathjs/math.min.js", "/vendor/chrono/chrono.min.mjs", "/vendor/minisearch/minisearch.mjs", "/vendor/mammoth/mammoth.browser.min.js"];
let warming = null;
export function warmDocs({ wifiOnly = false } = {}) {
  if (warming || !online() || !navigator.serviceWorker?.controller || !hasCaches()) return warming;
  if (wifiOnly && (lowData() || !onWifi())) return null;
  warming = (async () => {
    const c = await caches.open("lwm-vendor-v1");
    const missing = [];
    for (const f of [...DOCS_LIBS, ...TOOL_LIBS]) if (!(await c.match(f))) missing.push(f);
    for (const f of missing) await fetch(f, { credentials: "same-origin" }).catch(() => {}); // the worker files them
    return missing.length;
  })().catch(() => 0).finally(() => setTimeout(() => { warming = null; }, 60e3));
  return warming;
}
/** True when Docs has everything it needs offline on this phone. */
export async function docsReady() {
  if (!hasCaches()) return false;
  try { const c = await caches.open("lwm-vendor-v1"); for (const f of DOCS_LIBS) if (!(await c.match(f))) return false; return true; } catch { return false; }
}
