// v1.54 the administrator adds subjects to Deen Academy, and can take one out.
//
// A subject the administrator adds has a title (and, if they like, its Arabic name and a line about it), the stage it
// is taught at, and its lessons: one title per line, or suggested by Simrah. Each lesson is written in full by Simrah
// the first time it is opened (or ahead, in Build ahead), once for everyone, with its required exam, the same as every
// other lesson of the school (deenDeep.js, kind "custom"). The subject counts towards the stages, the module exams and
// the certificate like the others.
//
// A built-in subject is not deleted: it is taken out of the school (its lessons, books and videos are no longer shown
// or required) and can be put back. Learners' scores are kept either way.
import { randomUUID } from "node:crypto";
import { aiEnabled } from "./config.js";
import { completeJsonFull } from "./engine/ai.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { FACULTIES, applyFaculties } from "../public/js/deen/faculties.js";

const BUILTIN = FACULTIES.filter((f) => !f.custom).map((f) => ({ ...f })); // as shipped, before anything is applied
const TONES = ["emerald", "gold", "teal", "blue", "rose", "violet"];
const ICONS = ["book", "star", "scale", "heart", "compass", "globe", "scroll", "family", "quran"];
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const slug = (t) => str(t, 60).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "subject";

const saved = () => {
  const s = getSetting("deenSubjects", {}) || {};
  return { added: Array.isArray(s.added) ? s.added : [], removed: Array.isArray(s.removed) ? s.removed : [] };
};
const toFaculty = (a) => ({ id: a.id, title: a.title, ar: a.ar || "", ic: a.ic || "book", tone: a.tone || "emerald", blurb: a.blurb || "", tracks: [], knowledge: [], topics: [],
  custom: a.lessons.map((l) => ({ id: l.id, title: l.title })), stage: a.stage || 2 });

/** Puts the school's subjects in place (built-in ones not taken out, then the administrator's own). */
export function loadSubjects() {
  const s = saved();
  applyFaculties([...BUILTIN.filter((f) => !s.removed.includes(f.id)), ...s.added.map(toFaculty)]);
}
const store = (s) => { putSetting("deenSubjects", s); loadSubjects(); };

/** For learners' browsers: the administrator's own subjects, so their pages can find them. */
export const customFaculties = () => saved().added.map(toFaculty);

/** A custom lesson by id: { lesson, subject } or null. */
export function customLesson(id) {
  for (const a of saved().added) {
    const l = a.lessons.find((x) => x.id === id);
    if (l) return { lesson: l, subject: a };
  }
  return null;
}

function lessonsFrom(text, old = []) {
  const titles = (Array.isArray(text) ? text : String(text || "").split(/\n+/)).map((t) => str(String(t).replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""), 140)).filter((t) => t.length > 2);
  const seen = new Set();
  return titles.filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, 60).map((t) => {
    const same = old.find((l) => l.title.toLowerCase() === t.toLowerCase());
    return same ? { ...same, title: t } : { id: `cx-${randomUUID().slice(0, 12)}`, title: t };
  });
}
function fields(input, old = {}) {
  const title = input.title !== undefined ? str(input.title, 80) : old.title;
  if (!title || title.length < 3) throw new HttpError(400, "Give the subject a title.");
  return {
    title, ar: input.ar !== undefined ? str(input.ar, 60) : old.ar || "", blurb: input.blurb !== undefined ? str(input.blurb, 240) : old.blurb || "",
    stage: input.stage !== undefined ? ([1, 2, 3].includes(Number(input.stage)) ? Number(input.stage) : 2) : old.stage || 2,
    tone: TONES.includes(input.tone) ? input.tone : old.tone || TONES[(saved().added.length + 2) % TONES.length],
    ic: ICONS.includes(input.ic) ? input.ic : old.ic || "book",
  };
}

export function adminSubjects() {
  const s = saved();
  return {
    builtin: BUILTIN.map((f) => ({ id: f.id, title: f.title, ar: f.ar, blurb: f.blurb, ic: f.ic, tone: f.tone, removed: s.removed.includes(f.id) })),
    custom: s.added.map((a) => ({ ...a, lessons: a.lessons })), tones: TONES, icons: ICONS, ai: aiEnabled(),
  };
}

export function addSubject(admin, input = {}) {
  const s = saved();
  const f = fields(input);
  if ([...BUILTIN, ...s.added].some((x) => x.title.toLowerCase() === f.title.toLowerCase())) throw new HttpError(409, "There is already a subject with that title.");
  const lessons = lessonsFrom(input.lessons);
  if (lessons.length < 1) throw new HttpError(400, "List at least one lesson, one title per line (or ask Simrah to suggest them).");
  let id = `x-${slug(f.title)}`;
  while (BUILTIN.some((b) => b.id === id) || s.added.some((a) => a.id === id)) id = `x-${slug(f.title)}-${randomUUID().slice(0, 4)}`;
  s.added.push({ id, ...f, lessons, by: admin?.id || null, at: new Date().toISOString() });
  store(s);
  return adminSubjects();
}

export function editSubject(id, input = {}) {
  const s = saved();
  const a = s.added.find((x) => x.id === id);
  if (!a) throw new HttpError(404, "That subject isn't one you added.");
  Object.assign(a, fields(input, a));
  if (input.lessons !== undefined) {
    const lessons = lessonsFrom(input.lessons, a.lessons);
    if (!lessons.length) throw new HttpError(400, "A subject needs at least one lesson.");
    a.lessons = lessons;
  }
  store(s);
  return adminSubjects();
}

/** Takes a subject out: one the administrator added is deleted; a built-in one is hidden and can be put back. */
export function removeSubject(id) {
  const s = saved();
  if (s.added.some((a) => a.id === id)) s.added = s.added.filter((a) => a.id !== id);
  else if (BUILTIN.some((b) => b.id === id)) {
    if (!s.removed.includes(id)) s.removed.push(id);
    if (BUILTIN.length - s.removed.length < 1) throw new HttpError(400, "The school needs at least one subject.");
  } else throw new HttpError(404, "That subject isn't in the school.");
  store(s);
  return adminSubjects();
}
export function restoreSubject(id) {
  const s = saved();
  s.removed = s.removed.filter((x) => x !== id);
  store(s);
  return adminSubjects();
}

/** Simrah suggests the lessons of a new subject (titles only; each is written in full when first opened). */
export async function suggestLessons(admin, { title = "", blurb = "", stage = 2 } = {}) {
  if (!aiEnabled()) throw new HttpError(400, "Simrah's AI is off, so she can't suggest lessons. Type them in, one per line.");
  const t = str(title, 80);
  if (t.length < 3) throw new HttpError(400, "Give the subject a title first.");
  const { data } = await completeJsonFull({
    system: "You plan courses for Deen Academy, an online Islamic academy for adult Muslims in Nigeria (Maliki fiqh first, mainstream Sunni). Return ONLY JSON.",
    purpose: "deen", userId: admin?.id, maxTokens: 1500,
    messages: [{ role: "user", parts: [{ text: `Plan the lessons of a new subject.\nSubject: ${t}${blurb ? `\nAbout it: ${str(blurb, 240)}` : ""}\nLevel: ${["", "foundation (beginners)", "intermediate", "advanced"][Number(stage)] || "intermediate"}\n\nGive 8 to 16 lessons in teaching order, each a clear title of a single topic (no numbering).\nReturn ONLY a JSON object: {"lessons": ["…"]}` }] }],
  });
  const lessons = (Array.isArray(data?.lessons) ? data.lessons : []).map((x) => str(typeof x === "string" ? x : x?.title, 140)).filter((x) => x.length > 2).slice(0, 20);
  if (!lessons.length) throw new HttpError(502, "Simrah couldn't suggest lessons just now. Type them in, or try again.");
  return { lessons };
}
