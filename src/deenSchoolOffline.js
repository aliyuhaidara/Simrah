// v1.64 Deen Academy with no connection. The phone asks for the plan (every page of the learner's school that can
// be kept), then fetches the lessons in batches and keeps each one in its saved-data cache under the address the page
// itself asks for, so the school opens and reads the same offline. Nothing here writes or translates a lesson: only
// what is already written is sent. Exams are marked on the server, so they wait for a connection.
import { HttpError } from "./http.js";
import { schoolSubjects } from "./deenProgram.js";
import { bookLesson } from "./deenSchoolBooks.js";
import { hadithLesson } from "./deenHadithLessons.js";
import { deepForOffline, writtenOf } from "./deenDeep.js";

const LESSON_BYTES = 14_000; // a full lesson, compressed on the way, is about this much
const enc = encodeURIComponent;
const deepPath = (id, lang) => `/api/deen/deep/${enc(id)}${lang ? `?lang=${lang}` : ""}`;

/** Every page of the learner's school that the phone can keep, with an estimate of the data it takes. */
export function offlinePlan(user, lang = "") {
  const { subjects } = schoolSubjects(user);
  const lessons = subjects.flatMap((s) => s.required);
  const deep = writtenOf(lessons.filter((l) => ["course", "library", "custom"].includes(l.kind)).map((l) => l.id));
  const books = lessons.filter((l) => l.kind === "book" && l.book && l.topic).map((l) => `/api/deen/school/book/${enc(l.book)}/${enc(l.topic)}`);
  const hadith = lessons.filter((l) => l.kind === "hadith" && l.col && l.n != null).map((l) => `/api/deen/school/hadith/${enc(l.col)}/${enc(l.n)}`);
  const pages = ["/api/deen", "/api/deen/school/subjects", "/api/deen/school/transcript", "/api/deen/school/report", "/api/deen/faculties", "/api/deen/knowledge",
    ...subjects.map((s) => `/api/deen/school/subjects/${enc(s.id)}`)];
  const items = [...deep.map((id) => deepPath(id, lang)), ...books, ...hadith];
  return {
    pages, items, lessons: lessons.length, written: deep.length + books.length + hadith.length,
    waiting: lessons.length - deep.length - books.length - hadith.length,
    bytes: items.length * LESSON_BYTES + pages.length * 6_000,
  };
}

/** A batch of lessons from the plan, as { data: { path: what that page gets } }. */
export function offlineBatch(user, paths = []) {
  if (!Array.isArray(paths) || paths.length > 40) throw new HttpError(400, "Send up to 40 lessons at a time.");
  const data = {};
  for (const p of paths) {
    let m;
    try {
      const u = new URL(String(p), "http://x");
      if ((m = /^\/api\/deen\/deep\/([^/]+)$/.exec(u.pathname))) {
        const r = deepForOffline(user, decodeURIComponent(m[1]), u.searchParams.get("lang") || "");
        if (r) data[p] = r;
      } else if ((m = /^\/api\/deen\/school\/book\/([^/]+)\/([^/]+)$/.exec(u.pathname))) data[p] = bookLesson(user, decodeURIComponent(m[1]), decodeURIComponent(m[2]));
      else if ((m = /^\/api\/deen\/school\/hadith\/([^/]+)\/([^/]+)$/.exec(u.pathname))) data[p] = hadithLesson(user, decodeURIComponent(m[1]), decodeURIComponent(m[2]));
    } catch { /* that one is left out; the rest are kept */ }
  }
  return { data };
}
