import { completeJson } from "./ai.js";

/*
 * v1.8.3 — Simrah names a course (or an Islamic book) from the file itself when nobody typed a name: the title on the
 * cover or first page, the course code, and for a book its author and topic. One short, fast AI call on the opening
 * pages; without the AI (or if it fails), the first real heading, when the file name itself says nothing.
 */
const str = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").replace(/^["'“”]+|["'“”.]+$/g, "").slice(0, max) : "");
const NOT_A_TITLE = /^(contents|table of contents|preface|foreword|introduction$|acknowledg|dedication|copyright|all rights|in the name of allah|bismillah|page \d|(chapter|unit|lecture|module|week|topic|part|section|lesson)\b)/i;
/** A file name that says nothing about the course ("scan_0042", "IMG-2024", "document (3)"): worth replacing even without the AI. */
export const genericName = (filename = "") => {
  const base = String(filename).replace(/\.[^.]+$/, "");
  const letters = (base.match(/[a-z]/gi) || []).length;
  const digits = (base.match(/\d/g) || []).length;
  return !base || letters < 4 || digits > letters || /^(scan|img|image|doc|document|file|download|untitled|new|book|ih|cam|whatsapp|pdf|wa\d)/i.test(base);
};

/** The first heading that reads like a title (no AI). */
export function headingTitle(blocks = []) {
  const early = blocks.slice(0, 25);
  const h = early.find((b) => b.kind === "h" && b.text && b.text.length >= 4 && b.text.length <= 100 && !NOT_A_TITLE.test(b.text.trim()));
  return h ? str(h.text, 100) : "";
}

/**
 * Works out a name for a course or book from the start of its text. Returns { title, author, topic } (any may be "").
 * `topics` is the list a book's topic must come from.
 */
export async function detectName({ blocks = [], text = "", filename = "", book = false, topics = [], useAi = false, userId = null }) {
  // Without the AI, a heading only replaces a file name that says nothing (a heading may just be the first chapter).
  const fallback = { title: genericName(filename) ? headingTitle(blocks) : "", author: "", topic: "" };
  if (!useAi) return fallback;
  const opening = text.split(/\s+/).slice(0, 1200).join(" ");
  const ask = book
    ? `Name this Islamic book from its opening pages. Return ONLY JSON: {"title": "the book's title as printed (English if given, else transliterated), no subtitle unless needed", "author": "author's name as printed, or \\"\\"", "topic": one of ${JSON.stringify(topics)}}`
    : `Name this course from its opening pages (lecture notes, a textbook, a handout). Return ONLY JSON: {"title": "a short course name, with the course code first if one is printed (e.g. \\"ACC 101: Financial Accounting\\"), at most 70 characters", "author": ""}`;
  try {
    const r = await completeJson({ system: "You read the first pages of a document and say what it is called. Use only what is printed in it; if no title is printed, give a short accurate name for what it covers.", messages: [{ role: "user", content: `File name: ${filename}\n<opening>\n${opening}\n</opening>\n\n${ask}` }], maxTokens: 200, purpose: "title", userId, fast: true }, 1);
    return {
      title: str(r?.title, 100) || fallback.title,
      author: book ? str(r?.author, 120) : "",
      topic: book && topics.includes(r?.topic) ? r.topic : "",
    };
  } catch {
    return fallback;
  }
}
