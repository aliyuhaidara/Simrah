// v1.50 Simrah reviews Deen Academy. With the courses, the Knowledge Library and the Islamic books in one school,
// some lessons teach the same thing (the course's "Ihram and its rules" and the Knowledge Library's, a book chapter on
// purity and the course on it). The review finds them, subject by subject, and suggests one lesson to keep for each
// topic; the others are then "covered" by it: not required, not in the learner's path, and a pass in any of them counts
// for the one kept. It also tidies lesson titles (book chapters arrive as "CHAPTER 3 - THE BOOK OF PURITY").
// The administrator sees the suggestions and applies them (Administration → My Deen → Review Deen Academy).
import { aiEnabled } from "./config.js";
import { completeJsonFull } from "./engine/ai.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { schoolBooks } from "./deenSchoolBooks.js";
import { FACULTIES, facultyById } from "../public/js/deen/faculties.js";
import { trackById } from "../public/js/deen/school.js";
import { subjectById } from "../public/js/deen/knowledge.js";

const SMALL = new Set(["a", "an", "the", "and", "of", "in", "on", "for", "to", "with", "or", "by", "at", "from"]);
/** A tidy title: no "Chapter 3 -" or "12." in front, and no shouting. */
export function cleanTitle(t) {
  let s = String(t || "").replace(/\s+/g, " ").trim();
  s = s.replace(/^(chapter|lesson|section|part|unit|topic|bab|kitab)\s*([0-9]+|[ivxlc]+)\b\s*[:.\-–—)]*\s*/i, "");
  s = s.replace(/^[0-9]+\s*[.):\-–—]\s*/, "");
  if (s.length > 3 && s === s.toUpperCase() && /[A-Z]/.test(s)) {
    s = s.toLowerCase().split(" ").map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  }
  return s || String(t || "").trim();
}

/** Every lesson of a subject with where it comes from: course, library or book. */
export function subjectLessons(f, books = schoolBooks(null)) {
  return [
    ...f.tracks.map(trackById).filter(Boolean).flatMap((t) => t.lessons.map((l) => ({ id: l.id, source: "course", group: t.title, title: l.title }))),
    ...f.knowledge.map(subjectById).filter(Boolean).flatMap((s) => s.lessons.map((l) => ({ id: l.id, source: "library", group: s.title, title: l.title }))),
    ...books.filter((b) => b.faculty === f.id).flatMap((b) => b.lessons.map((l) => ({ id: l.id, source: "book", group: b.title, title: cleanTitle(l.title) }))),
  ];
}

const STOP = new Set("a an the and of in on for to with its it is are what how why your our we you who when from at by as be do does part one two three four five chapter lesson book".split(" "));
const words = (t) => new Set(String(t).toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ings|ing|es|s)$/, "")));
const flat = (t) => String(t).toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, "");
const RANK = { course: 0, library: 1, book: 2 }; // which to keep: a written course lesson first
/** Lessons from different places with nearly the same title (no AI): [{ keep, drop: [ids], why }]. */
export function matchByTitle(list) {
  const out = [];
  const taken = new Set();
  const sorted = [...list].sort((a, b) => RANK[a.source] - RANK[b.source]);
  for (const a of sorted) {
    if (taken.has(a.id)) continue;
    const A = words(a.title);
    if (!A.size) continue;
    const drop = [];
    for (const b of sorted) {
      if (b === a || b.source === a.source || taken.has(b.id) || RANK[b.source] < RANK[a.source]) continue;
      const B = words(b.title);
      const both = [...A].filter((w) => B.has(w)).length;
      const j = both / new Set([...A, ...B]).size;
      const union = new Set([...A, ...B]).size;
      // One shared word is a match only when the titles themselves are the same ("Neighbours", not "Who is Allah?" and "Allah is One").
      if (union === 1 ? flat(a.title) === flat(b.title) : j >= 0.6 || (both >= 2 && (both === A.size || both === B.size))) drop.push(b.id);
    }
    if (drop.length) { drop.forEach((id) => taken.add(id)); taken.add(a.id); out.push({ keep: a.id, drop, why: "Nearly the same title" }); }
  }
  return out;
}

const SYSTEM = `You are Simrah, reviewing the lessons of an online Islamic school (Deen Academy) for Muslims in Nigeria, one subject at a time.
The lessons come from three places: "course" (the school's own written lessons), "library" (Knowledge Library lessons) and "book" (chapters of classic Islamic books).
1. Find lessons that teach the same topic, so a learner studies it once. Group them; for each group choose the one to keep: a course lesson first, then library, then a book chapter. Only group lessons that really cover the same thing (not merely related topics: "Badr" and "Uhud" are different; "Ihram and its rules" twice is the same). Do not group two lessons from the same book or the same course.
2. Suggest a clear, consistent title for any lesson whose title is unclear, numbered, in capitals, or inconsistent with the others (short, in plain English, Arabic terms in brackets where helpful). Leave good titles alone.
Return ONLY JSON.`;
const SCHEMA = `{"duplicates": [{"keep": "id", "drop": ["id", "..."], "why": "a few words"}], "titles": {"id": "a better title"}}`;

let job = { running: false, step: "", done: 0, total: 0, error: null, at: null };
export const reviewJob = () => ({ ...job });

function clean(f, list, data, fallback) {
  const ids = new Map(list.map((l) => [l.id, l]));
  const used = new Set();
  const merges = [];
  for (const d of Array.isArray(data?.duplicates) ? data.duplicates : []) {
    const keep = String(d?.keep || "");
    if (!ids.has(keep) || used.has(keep)) continue;
    const drop = [...new Set((Array.isArray(d.drop) ? d.drop : []).map(String))].filter((id) => id !== keep && ids.has(id) && !used.has(id));
    if (!drop.length) continue;
    used.add(keep); drop.forEach((id) => used.add(id));
    merges.push({ subject: f.id, keep, drop, why: String(d.why || "").slice(0, 160) || "The same topic" });
  }
  const titles = {};
  for (const [id, t] of Object.entries(data?.titles && typeof data.titles === "object" ? data.titles : {})) {
    const l = ids.get(id);
    const s = String(t || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (l && s && s !== l.title) titles[id] = s;
  }
  return { merges: merges.length || !fallback ? merges : fallback.map((m) => ({ subject: f.id, ...m })), titles };
}

/** Runs the review in the background; the suggestions wait for the administrator. */
export function startReview(user, { useAi = true } = {}) {
  if (job.running) throw new HttpError(409, "Simrah is already reviewing the school.");
  const ai = useAi && aiEnabled();
  job = { running: true, step: "Starting", done: 0, total: FACULTIES.length, error: null, at: new Date().toISOString(), ai };
  (async () => {
    const books = schoolBooks(null);
    const merges = [], titles = {};
    for (const f of FACULTIES) {
      job.step = f.title;
      const list = subjectLessons(f, books);
      // Book chapter titles are tidied without the AI.
      for (const l of list) if (l.source === "book") { const raw = books.flatMap((b) => b.lessons).find((x) => x.id === l.id)?.title; if (raw && raw !== l.title) titles[l.id] = l.title; }
      const byTitle = matchByTitle(list);
      let out = { merges: byTitle.map((m) => ({ subject: f.id, ...m })), titles: {} };
      if (ai && list.length > 1) {
        try {
          const { data } = await completeJsonFull({
            system: SYSTEM, purpose: "deen", userId: user.id, maxTokens: 6000,
            messages: [{ role: "user", parts: [{ text: `Subject: ${f.title}\nLessons (id | from | group | title):\n${list.map((l) => `${l.id} | ${l.source} | ${l.group} | ${l.title}`).join("\n")}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
          });
          out = clean(f, list, data, byTitle);
          for (const m of out.merges) if (!m.why) m.why = "The same topic";
        } catch (e) { job.error = `${f.title}: ${e.message}. Matched by title instead.`; }
      }
      merges.push(...out.merges);
      Object.assign(titles, out.titles);
      job.done++;
    }
    const s = getSetting("deenSchoolReview", {}) || {};
    putSetting("deenSchoolReview", { ...s, pending: { at: new Date().toISOString(), ai, merges, titles } });
    job.running = false; job.step = "Done";
  })().catch((e) => { job.running = false; job.error = e.message; });
  return reviewJob();
}

const state = () => { const s = getSetting("deenSchoolReview", {}) || {}; return { merged: s.merged || {}, titles: s.titles || {}, pending: s.pending || null, appliedAt: s.appliedAt || null }; };
/** What the program uses: dropped id → kept id, and better titles. */
export function reviewMaps() { const s = state(); return { merged: s.merged, titles: s.titles }; }

export function reviewState() {
  const s = state();
  const books = schoolBooks(null);
  const names = new Map(FACULTIES.flatMap((f) => subjectLessons(f, books)).map((l) => [l.id, l]));
  const show = (id) => { const l = names.get(id); return l ? { id, title: s.titles[id] || l.title, source: l.source, group: l.group } : { id, title: id, source: "", group: "", gone: true }; };
  return {
    job: reviewJob(), ai: aiEnabled(), appliedAt: s.appliedAt,
    merged: Object.entries(s.merged).map(([drop, keep]) => ({ drop: show(drop), keep: show(keep) })),
    titles: Object.keys(s.titles).length,
    pending: s.pending ? { at: s.pending.at, ai: s.pending.ai, titles: Object.entries(s.pending.titles || {}).map(([id, t]) => ({ ...show(id), to: t })), merges: s.pending.merges.map((m, i) => ({ i, subject: facultyById(m.subject)?.title || m.subject, why: m.why, keep: show(m.keep), drop: m.drop.map(show) })) } : null,
  };
}

/** Applies the chosen suggestions ({ merges: [indexes], titles: true|false }), or undoes one merge ({ undo: dropId }). */
export function applyReview({ merges = [], titles = true, undo = null, discard = false } = {}) {
  const s = getSetting("deenSchoolReview", {}) || {};
  const merged = { ...(s.merged || {}) };
  if (undo) { delete merged[String(undo)]; putSetting("deenSchoolReview", { ...s, merged }); return reviewState(); }
  if (discard) { putSetting("deenSchoolReview", { ...s, pending: null }); return reviewState(); }
  const p = s.pending;
  if (!p) throw new HttpError(409, "There is no review waiting. Ask Simrah to review the school first.");
  const pick = new Set((Array.isArray(merges) ? merges : []).map(Number));
  p.merges.forEach((m, i) => { if (pick.has(i)) for (const d of m.drop) if (d !== m.keep) merged[d] = m.keep; });
  // A kept lesson is never itself covered by another (no chains).
  for (const k of Object.values(merged)) delete merged[k];
  const t = titles ? { ...(s.titles || {}), ...(p.titles || {}) } : s.titles || {};
  putSetting("deenSchoolReview", { merged, titles: t, pending: null, appliedAt: new Date().toISOString() });
  return reviewState();
}
