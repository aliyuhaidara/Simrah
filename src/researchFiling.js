// v2.60 Research: where Simrah's notes and sections go. Pure, no database.
//
// Before, every `add_note` made a new "Note from Simrah", every saved tool result made a new item titled with the tool's
// name, and `write_section` matched only an identical title. So "Intro" and "Introduction" became two sections, the same
// output saved twice became two notes, and a whole-paper draft sat on top of the sections it repeated. Now:
//   - a note belongs to ONE place: a section of the paper ("Notes on Introduction"), a tool ("Search strategy") or
//     "General notes", and there is at most one note per place. A new note for that place is merged into it, and
//     anything already written there is left out.
//   - a section is found by what it is (its slot), not only by its exact title, and a text that holds several sections
//     is filed section by section.
// The slots are the same ones Write uses (public/js/research/sections.js), so the server and the phone agree.
import { PAPER_SLOTS, RESOURCE_SHELVES, SLOT_IDS, slotLabel, slotOf } from "../public/js/research/sections.js";

export { slotLabel, slotOf };
const PAPER_IDS = new Set(PAPER_SLOTS.map((s) => s[0]));
export const isPaperSlot = (id) => PAPER_IDS.has(id);

/** Which slot each research tool's output belongs to (the phone's SLOT_BY_TASK, widened to every tool that files). */
export const TASK_SLOT = {
  review: "literature", method: "methodology", abstract: "abstract", framework: "framework", results: "results",
  discussion: "discussion", conclusion: "conclusion", limitations: "limitations", autopilot: "whole", proposal: "plan",
  deepsearch: "search", strategy: "search", matrix: "search", evidence: "search", claimcheck: "search", summarise: "search",
  question: "gap", topics: "gap", plan: "plan", outline: "plan", objectives: "plan", timeline: "plan", budget: "plan",
  sampling: "plan", ethics: "plan", dmp: "plan", grant: "plan",
};

/** A slot id from an id, a label ("Literature review") or free text ("chapter 2"); "" when none fits. */
export function resolveSlot(section) {
  const raw = String(section || "").trim();
  if (!raw) return "";
  const low = raw.toLowerCase();
  if (SLOT_IDS.has(low)) return low;
  const all = [...PAPER_SLOTS, ...RESOURCE_SHELVES];
  const byLabel = all.find(([, label]) => label.toLowerCase() === low);
  if (byLabel) return byLabel[0];
  return PAPER_SLOTS.find(([, , re]) => re.test(raw))?.[0] || "";
}

/* ---------- text overlap ---------- */
const words = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
function shingles(t, n = 4) {
  const w = words(t), out = new Set();
  if (!w.length) return out;
  if (w.length < n) { out.add(w.join(" ")); return out; }
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}
/** The share (0..1) of `a`'s phrases that also appear in `b`. 1 means everything in `a` is already in `b`. */
export function coverage(a, b) {
  const sa = shingles(a); if (!sa.size) return 0;
  const sb = shingles(b); let hit = 0;
  for (const s of sa) if (sb.has(s)) hit++;
  return hit / sa.size;
}
const SAME = 0.85;

/**
 * Put `incoming` into `existing` without repeating anything:
 *   same      everything in it is already there (nothing changes)
 *   replaced  it is a fuller version of what is there (it holds all of it)
 *   appended  only the paragraphs that are new are added (`dropped` = how many repeats were left out)
 *   new       there was nothing yet
 */
export function mergeText(existing, incoming, { sep = "\n\n" } = {}) {
  const ex = String(existing || "").trim(), inc = String(incoming || "").trim();
  if (!inc) return { body: ex, how: "same", dropped: 0 };
  if (!ex) return { body: inc, how: "new", dropped: 0 };
  if (coverage(inc, ex) >= SAME) return { body: ex, how: "same", dropped: 0 };
  if (coverage(ex, inc) >= SAME) return { body: inc, how: "replaced", dropped: 0 };
  const paras = inc.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const keep = paras.filter((p) => words(p).length < 8 || coverage(p, ex) < SAME);
  if (!keep.length) return { body: ex, how: "same", dropped: paras.length };
  return { body: `${ex}${sep}${keep.join("\n\n")}`, how: "appended", dropped: paras.length - keep.length };
}

/** A note's text without a repeated title line or a "Note:" lead-in. */
/**
 * v2.64 A note's text without the chat around it: "Sure! Here's…" openings, "I hope this helps / Let me know…" endings,
 * "As an AI…" lines, tool call lines (ACTION {…}), hidden notes (<<<META…), a code fence wrapped round the whole text,
 * empty headings, repeated rules and stray bold marks. The content itself is never changed.
 */
export function sanitizeNote(body) {
  let t = String(body || "").replace(/\r\n/g, "\n").replace(/\u00a0/g, " ");
  t = t.replace(/<<<META[\s\S]*$/i, "").replace(/^ACTION\s*\{.*\}\s*$/gim, "").replace(/^\s*FINAL QUESTION:\s*/gim, "**Recommended research question:** ");
  const fence = /^\s*```(?:markdown|md|text)?\s*\n([\s\S]*?)\n```\s*$/i.exec(t); if (fence) t = fence[1];
  const lines = t.split("\n");
  const chatty = /^(sure|certainly|of course|absolutely|great question|okay|ok|alright|here(?:'s| is| are)|below (?:is|are)|i(?:'ve| have) (?:prepared|written|put together|created|drafted)|as requested)\b[^\n]{0,160}[:!.]\s*$/i;
  while (lines.length && (!lines[0].trim() || chatty.test(lines[0].trim()))) lines.shift();
  const outro = /^(i hope (?:this|that) helps|hope (?:this|that) helps|let me know|feel free to|would you like (?:me )?to|do you want me to|if you(?:'d| would) like|shall i|is there anything else|happy to help|good luck)\b/i;
  while (lines.length && (!lines[lines.length - 1].trim() || outro.test(lines[lines.length - 1].replace(/^[*_\s]+/, "").trim()) || /^-{3,}\s*$/.test(lines[lines.length - 1].trim()))) lines.pop();
  t = lines.filter((l) => !/^\s*as an ai\b/i.test(l)).join("\n");
  t = t.replace(/^(#{1,6})\s*$/gm, "").replace(/(^-{3,}\s*$\n?){2,}/gm, "---\n").replace(/\*{4,}/g, "").replace(/^\s*\*\*\s*$/gm, "");
  return t.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

export function cleanNoteBody(title, body) {
  let t = sanitizeNote(body);
  const first = t.split("\n")[0] || "";
  const h = /^#{1,4}\s+(.+?)\s*#*$/.exec(first);
  if (h) {
    const a = words(h[1]).join(" "), b = words(title).join(" ");
    if (a === b || (b && (a.includes(b) || b.includes(a)))) t = t.split("\n").slice(1).join("\n").trim();
  }
  return t.replace(/^(?:note|notes|a note)\s*[:\-–]\s*/i, "").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Where a note belongs: { key, slot, title }. `key` is the one place (one note per key). A tool's output is filed under
 * the tool; anything else under the section it is about; the rest under "General notes".
 */
export function noteTarget({ section, task, taskLabel, title } = {}) {
  if (task) {
    const slot = TASK_SLOT[task] || "other";
    return { key: `t:${task}`, slot, task, title: String(taskLabel || title || task).slice(0, 300) };
  }
  const slot = resolveSlot(section) || resolveSlot(title);
  if (slot && isPaperSlot(slot)) return { key: `n:${slot}`, slot, title: `Notes on ${slotLabel(slot)}` };
  if (slot) return { key: `n:${slot}`, slot, title: `Notes: ${slotLabel(slot)}` };
  return { key: "n:general", slot: "general", title: "General notes" };
}

/** The key of a note made before keys existed, from its saved data or its title; "" for one that cannot be placed. */
export function legacyNoteKey(item, taskByLabel = {}) {
  let d = item?.data;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = {}; } }
  d = d || {};
  if (d.key) return d.key;
  if (d.task) return `t:${d.task}`;
  const t = String(item?.title || "");
  const tk = taskByLabel[t.trim().toLowerCase()];
  if (tk) return `t:${tk}`;
  const m = /^Notes on (.+)$/i.exec(t);
  if (m) { const s = resolveSlot(m[1]); if (s) return `n:${s}`; }
  if (/^(general notes|note from simrah|note|notes)$/i.test(t.trim()) || /^from chat\b/i.test(t) || /^from my library\b/i.test(t)) return "n:general";
  const s = resolveSlot(t);
  return s ? `n:${s}` : "n:general";
}

/**
 * A text that holds several sections ("# Introduction … # Methodology …") as [{ title, slot, body }], or [] when it is
 * one section. It splits only when at least two headings are different sections of the paper, so a Methodology with
 * "## Population" and "## Sampling" inside stays whole. A heading that is not a paper section stays inside the section
 * above it, with its heading.
 */
export function splitSections(body) {
  const text = String(body || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const at = (l) => lines.filter((x) => new RegExp(`^#{${l}}\\s+\\S`).test(x));
  const slotOfHeading = (h) => PAPER_SLOTS.find(([, , re]) => re.test(h))?.[0] || "";
  for (const lvl of [1, 2, 3]) {
    const heads = at(lvl);
    if (heads.length < 2) continue;
    const slots = new Set(heads.map((x) => slotOfHeading(x.replace(/^#+\s+/, "").replace(/\*+/g, ""))).filter(Boolean));
    if (slots.size < 2) continue;
    const re = new RegExp(`^#{${lvl}}\\s+(.+)$`), out = [];
    let cur = null;
    for (const line of lines) {
      const m = re.exec(line);
      const title = m ? m[1].replace(/\*+/g, "").trim() : "";
      const slot = m ? slotOfHeading(title) : "";
      if (m && slot) { if (cur) out.push(cur); cur = { title, slot, body: "" }; }
      else if (cur) cur.body += `${line}\n`;
    }
    if (cur) out.push(cur);
    // two parts that landed in one slot (two "Discussion" headings) are one part
    const merged = [];
    for (const p of out) {
      const prev = merged.find((x) => x.slot === p.slot);
      if (prev) prev.body = `${prev.body.trim()}\n\n${p.body.trim()}`;
      else merged.push({ ...p });
    }
    const res = merged.map((p) => ({ ...p, body: p.body.trim() })).filter((p) => p.body);
    if (res.length >= 2) return res;
  }
  return [];
}

/** The title a Simrah-made section gets: the section's own name for a part of the paper, so "Intro" and "Introduction" are one. */
export const sectionTitle = (slot, given) => (isPaperSlot(slot) ? slotLabel(slot) : String(given || "Section").slice(0, 300));
/** The slot a section belongs to (a paper section, or "" when it is the researcher's own named section). */
export const sectionSlot = (title, task) => (task && TASK_SLOT[task] && isPaperSlot(TASK_SLOT[task]) ? TASK_SLOT[task] : resolveSlot(title));
