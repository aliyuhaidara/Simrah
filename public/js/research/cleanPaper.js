// v2.50 Paper cleaning engine. Simrah's drafts arrive with her working notes mixed in: placeholders ("_Not in the proposal yet…_"),
// instructions to the researcher ("Your Chapter One is currently 563 words…"), "supervisory notes", empty headings, the same section
// twice ("… (from Simrah)"), chapters out of order and the same reference listed twice. This engine removes all of that and puts the
// paper in order. Pure functions, no DOM: used by Paper preview, by every export, when a Simrah section is moved to Write, and by tests.
import { PAPER_SLOTS } from "./sections.js";

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
const strip = (s) => String(s || "").replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim();
const norm = (s) => strip(s).toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
export const baseTitle = (t) => String(t || "").replace(/\s*\((from simrah|copy|draft|simrah)\)\s*$/i, "").replace(/\s*[-–—]\s*(simrah draft|copy)\s*$/i, "").trim();

/* ---------- what does not belong ---------- */
const PLACEHOLDER = [
  /^_?\s*not in the proposal yet\b/i,
  /^(_\s*|\[\s*)(insert|add|write|your|enter|todo|tbd|placeholder|to be (added|completed|written)|lorem ipsum)\b[^\n]{0,160}(\s*_|\s*\])$/i,
  /^\s*(todo|tbd|lorem ipsum)\b[^\n]{0,80}$/i,
  /^_?\s*(table\s*\/\s*figure|table or figure)\b[^\n]{0,80}$/i,
  /^_?\s*present the results in the order of\b/i,
  /^_\s*(write|describe|state|explain|summari[sz]e|outline|discuss|name|group|present)\s+(this|the|your|each|a)\b[^\n]{0,140}_$/i,
  /^_?\s*(draft|section)\s+(pending|coming)\b/i,
  /^\[(?!S?\d+\b)(?!(?:figure|fig\.?|table|plate|box|appendix|chart|map|photo)\b)(?![^\]]*\b(?:19|20)\d\d\b)[A-Za-z][^\]\n]{3,80}\]$/i,
  /^>\s*from your approved proposal\b/i,
  /^_?\s*(this )?(section|part) (is|has been) (left )?(empty|blank)\b/i,
];
// A note from Simrah to the researcher, rather than text of the paper.
const NOTE_HEAD = /(supervis(or|ory) notes?|notes? (to|for) (the )?(researcher|student|author|you)|a few (notes|points|things)|before you (take|submit|go)|next steps? (?:for you|to take|before)|what to do next|how to use this|simrah'?s? (note|comment|advice)|my (notes?|comments?|suggestions?)|word count check|things to (check|fix|do)|reviewer'?s? (notes?|comments?)|feedback on (your|this))/i;
const ADDRESSES_YOU = /^(?:[-*•]\s*)?(?:\*\*)?\s*(you(?:'ve|'re|r|\s+(?:have|are|should|need|may|might|can|could|must|will|chose|chosen|want|did|didn't|haven't))|your\s+(?:chapter|proposal|draft|study|question|supervisor|work|paper|thesis|library|sources?|methodology|introduction|literature|abstract|section|data|sample)|consider\b|make sure\b|remember\b|before you\b|be sure\b|do not forget\b|don't forget\b|i (?:have|suggest|recommend|would|noticed|found|couldn't)|here(?:'s| is| are)\b|below (?:is|are)\b|sure[,!]|certainly[,!]|note that you\b|please\b|feel free\b|let me know\b|if you (?:want|would|need|like)\b|i can\b)/i;
const SOURCE_NOTE = /^(?:[-*•]\s*)?(?:\*\*)?\[?S\d+\]?\b.{0,200}\b(not usable|unusable|not relevant|irrelevant|cannot be used|can't be used|should be (?:replaced|removed|dropped)|off[- ]topic|drop (?:it|this)|weak source|only an abstract|paywalled)/i;
const META_LINE = /^(?:[-*•]\s*)?(?:\*\*)?\s*(word count|words|status|confidence|tip|note to self|simrah|ai[- ]generated|draft status|reading time)\s*[:：]/i;
const FENCE_NOTE = /^(?:---+|\*\*\*+|___+)$/;

export const isPlaceholder = (p) => { const t = String(p || "").trim(); return !!t && PLACEHOLDER.some((re) => re.test(t)); };
/** True for a paragraph that talks to the researcher instead of being part of the paper. */
export const isNote = (p) => {
  const t = String(p || "").trim().replace(/^>\s*/, "");
  if (!t) return false;
  if (SOURCE_NOTE.test(t) || META_LINE.test(t)) return true;
  if (ADDRESSES_YOU.test(t)) {
    // "Your" inside a quoted instrument ("Your age?") or a survey item is not a note; those are short and end with a question mark.
    if ((/[?:]\s*$/.test(t) || /(\[\s*\]|\(\s*\)|☐|_{3,})/.test(t)) && t.length < 140) return false;
    return true;
  }
  return false;
};

/* ---------- parse into blocks ---------- */
function blocks(md) {
  const lines = String(md || "").replace(/\r/g, "").split("\n"), out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push({ type: "p", text: para.join("\n") }); para = []; } };
  for (const line of lines) {
    const hd = /^(#{1,6})\s+(.*\S)\s*$/.exec(line);
    if (hd) { flush(); out.push({ type: "h", level: hd[1].length, text: hd[2].trim() }); continue; }
    if (!line.trim()) { flush(); continue; }
    // bullets and table rows stay one block per line so a single bad bullet can go on its own
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) { flush(); out.push({ type: "p", text: line, list: true }); continue; }
    para.push(line);
  }
  flush();
  return out;
}
const render = (bs) => { const o = []; let prevList = false;
  for (const b of bs) { if (b.type === "h") { o.push("", `${"#".repeat(b.level)} ${b.text}`, ""); prevList = false; } else if (b.list) { o.push(b.text); prevList = true; } else { if (prevList) o.push(""); o.push(b.text, ""); prevList = false; } }
  return o.join("\n").replace(/\n{3,}/g, "\n\n").trim(); };
const shingles = (s) => { const w = norm(s).split(" ").filter(Boolean), out = new Set(); for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3).join(" ")); return out; };
export const similarity = (a, b) => { const A = shingles(a), B = shingles(b); if (!A.size || !B.size) return norm(a) === norm(b) ? 1 : 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.min(A.size, B.size); };

/**
 * Clean one section body. Returns { body, removed: [{ why, text }] }.
 * `seen` is a Set shared across the paper so a paragraph already used elsewhere is not repeated.
 */
export function cleanBody(md, { seen = new Set(), title = "", learner = false } = {}) {
  const removed = [], keep = [];
  const bs = blocks(md);
  let skipUntilLevel = 0, noteRun = false;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (b.type === "h") {
      if (skipUntilLevel && b.level > skipUntilLevel) { removed.push({ why: "note", text: b.text }); continue; }
      skipUntilLevel = 0;
      if (!learner && NOTE_HEAD.test(b.text)) { skipUntilLevel = b.level; removed.push({ why: "note", text: b.text }); continue; }
      // a heading repeating the section's own title adds nothing
      if (keep.length === 0 && title && norm(b.text) === norm(baseTitle(title))) { removed.push({ why: "duplicate", text: b.text }); continue; }
      // the same heading twice in a row of siblings
      const prevH = [...keep].reverse().find((x) => x.type === "h");
      if (prevH && prevH.level === b.level && norm(prevH.text) === norm(b.text) && keep.at(-1) === prevH) { removed.push({ why: "duplicate", text: b.text }); continue; }
      keep.push({ ...b }); continue;
    }
    if (skipUntilLevel) { removed.push({ why: "note", text: b.text.slice(0, 120) }); continue; }
    if (FENCE_NOTE.test(b.text.trim())) continue;
    // "A few supervisory notes before you take this forward:" and the bullets under it are Simrah talking to the researcher
    if (!learner && !b.list && b.text.length < 200 && NOTE_HEAD.test(b.text)) { noteRun = true; removed.push({ why: "note", text: b.text.slice(0, 120) }); continue; }
    if (noteRun && b.list) { removed.push({ why: "note", text: b.text.slice(0, 120) }); continue; }
    noteRun = false;
    if (isPlaceholder(b.text)) { removed.push({ why: "placeholder", text: b.text.slice(0, 120) }); continue; }
    if (!learner && isNote(b.text)) { removed.push({ why: "note", text: b.text.slice(0, 120) }); continue; }
    const key = norm(b.text);
    if (key.length > 50 && seen.has(key)) { removed.push({ why: "duplicate", text: b.text.slice(0, 120) }); continue; }
    if (key.length > 50) seen.add(key);
    keep.push({ ...b });
  }
  // headings left with nothing under them (a heading is kept only if some text follows before a heading of its own level or higher)
  const out = [];
  for (let i = 0; i < keep.length; i++) {
    const b = keep[i];
    if (b.type === "h") {
      let has = false;
      for (let j = i + 1; j < keep.length; j++) { if (keep[j].type === "h") { if (keep[j].level <= b.level) break; continue; } has = true; break; }
      if (!has) { // a parent heading is fine when a deeper heading with content follows
        let deeper = false;
        for (let j = i + 1; j < keep.length && !(keep[j].type === "h" && keep[j].level <= b.level); j++) if (keep[j].type !== "h") { deeper = true; break; }
        if (!deeper) { removed.push({ why: "empty", text: b.text }); continue; }
      }
    }
    out.push(b);
  }
  return { body: render(out), removed };
}

/* ---------- order ---------- */
export const chapterOf = (title) => {
  const m = /chapter\s*(\d+|one|two|three|four|five|six|seven|i{1,3}|iv|vi{0,2}|v)\b/i.exec(String(title || ""));
  return m ? (Number(m[1]) || NUM[m[1].toLowerCase()] || null) : null;
};
const RANK = { front: -1, abstract: 0, introduction: 1, literature: 2, framework: 2.5, methodology: 3, results: 4, discussion: 5, conclusion: 6, recommendations: 6.2, limitations: 6.5, declarations: 85, references: 90, appendices: 95 };
/** A rank for placing a section: its chapter number, else its place in a paper; null when unknown (it then stays beside the section before it). */
export function rankOf(sec) {
  const t = baseTitle(sec.title);
  if (/^(references?|bibliography|works cited)\b/i.test(t)) return 90;
  if (/^(appendi(x|ces)|annex)/i.test(t)) return 95;
  if (/^declarations$/i.test(t)) return 85;
  if (/^(declaration|acknowledg|dedication|certification|table of contents|list of)/i.test(t)) return /list of|table of/i.test(t) ? 0.5 : -1;
  if (/^(title|cover)\b/i.test(t)) return -2;
  const ch = chapterOf(t);
  if (ch) return ch;
  if (sec.slot && RANK[sec.slot] != null) return RANK[sec.slot];
  const hit = PAPER_SLOTS.find(([, , re]) => re.test(t));
  return hit ? RANK[hit[0]] : null;
}

/** Sort sections into paper order; unknown ones stay behind the known section they followed. Stable. */
export function sortSections(secs) {
  const groups = []; let cur = null;
  secs.forEach((s, i) => {
    const r = rankOf(s);
    if (r != null || !cur) { cur = { rank: r ?? -0.5, items: [s], at: i }; groups.push(cur); } else cur.items.push(s);
  });
  groups.sort((a, b) => a.rank - b.rank || a.at - b.at);
  return groups.flatMap((g) => g.items);
}

/* ---------- references ---------- */
const STOP = new Set("the of and in on for to a an with by from at as is are was were this that study research analysis review based using use into among between within their its".split(" "));
const words = (s) => norm(s).split(" ").filter((w) => w.length > 3 && !STOP.has(w));
export function cleanReferences(sources, { project = {}, text = "" } = {}) {
  const seen = new Map(), keep = [], dupes = [], doubtful = [];
  const topic = new Set([...words(project.title), ...words(project.question), ...words(project.field)]);
  for (const s of sources || []) {
    const d = s.data || {}, title = s.title || d.title || "";
    if (!norm(title)) { dupes.push({ source: s, why: "no title" }); continue; }
    const key = d.doi ? `doi:${String(d.doi).toLowerCase()}` : `${norm(title).slice(0, 80)}|${d.year || ""}`;
    const same = seen.get(key) || [...seen.entries()].find(([k, v]) => !k.startsWith("doi:") && similarity(norm(v.title), norm(title)) > 0.85)?.[1];
    if (same) { dupes.push({ source: s, why: `same as “${String(same.title).slice(0, 60)}”` }); continue; }
    seen.set(key, { title });
    keep.push(s);
    const overlap = words(title).filter((w) => topic.has(w)).length, authors = d.authors?.length || String(d.authors || "").length;
    const idx = (sources.indexOf(s) + 1), cited = new RegExp(`\\[[^\\]]*\\bS${idx}\\b`).test(text);
    if (topic.size >= 3 && !overlap && !cited) doubtful.push({ source: s, why: "not cited and unrelated to the topic" });
    else if (!authors && !d.year) doubtful.push({ source: s, why: "no author or year" });
  }
  return { keep, dupes, doubtful };
}

/* ---------- the whole paper ---------- */
/**
 * sections: [{ id, title, body, slot?, author? }] in the researcher's order.
 * Returns { sections, removed, merged, moved, report } where `sections` is clean, de-duplicated and in paper order.
 */
const words_ = (t) => String(t || "").split(/\s+/).filter(Boolean);
export function cleanPaper(sections, { project = {}, sources = [], reorder = true } = {}) {
  const seen = new Set(), removed = [], merged = [];
  // 1. group sections that are the same part of the paper (same title once "(from Simrah)" is dropped)
  const byTitle = new Map(), ordered = [];
  for (const s of sections) {
    const t = baseTitle(s.title), k = norm(t) || `untitled-${ordered.length}`;
    const hit = byTitle.get(k);
    if (hit) { hit.parts.push(s); continue; }
    const g = { title: t || s.title || "Untitled", first: s, parts: [s] }; byTitle.set(k, g); ordered.push(g);
  }
  const out = [];
  for (const g of ordered) {
    let body = "";
    const ids = [];
    // the learner's own text is kept first; Simrah's text is added only where it says something new
    const parts = [...g.parts].sort((a, b) => (a.author === "learner" ? 0 : a.author === "both" ? 1 : 2) - (b.author === "learner" ? 0 : b.author === "both" ? 1 : 2));
    for (const p of parts) {
      const c = cleanBody(p.body, { seen, title: g.title, learner: p.author === "learner" });
      c.removed.forEach((r) => removed.push({ ...r, section: g.title }));
      if (!c.body) { ids.push(p.id); if (p !== parts[0]) merged.push({ title: g.title, why: "empty copy" }); continue; }
      // drop a copy only when most of ITS text is already in the section; a longer copy that contains the shorter one replaces it
      if (body && similarity(c.body, body) > 0.6) {
        if (parts[0].author !== "learner" && words_(c.body).length > words_(body).length * 1.5 && similarity(body, c.body) > 0.9) { body = c.body; }
        merged.push({ title: g.title, why: "repeated copy" }); ids.push(p.id); continue;
      }
      body = body ? `${body}\n\n${c.body}` : c.body; ids.push(p.id);
      if (p !== parts[0] && !merged.some((m) => m.title === g.title)) merged.push({ title: g.title, why: "two copies joined" });
    }
    out.push({ ...g.first, title: g.title, body, ids: ids.length ? ids : [g.first.id], dropped: !body });
  }
  // 2. sections with nothing left are not part of the paper
  // An empty section is left out of the preview and exports but is NOT clutter: the researcher may be about to write it.
  const live = out.filter((s) => !!s.body);
  const emptySections = out.filter((s) => !s.body);
  // 3. paper order
  const before = live.map((s) => s.title).join("|");
  const sorted = reorder ? sortSections(live) : live;
  // every section, empty ones included, in paper order: used when the clean-up is applied so no stub is lost
  const all = reorder ? sortSections(out) : out;
  const moved = sorted.map((s) => s.title).join("|") !== before;
  // 4. references
  const text = sorted.map((s) => s.body).join("\n");
  const refs = cleanReferences(sources, { project, text });
  const count = (w) => removed.filter((r) => r.why === w).length;
  const report = { placeholders: count("placeholder"), notes: count("note"), duplicates: count("duplicate") + merged.length, empty: count("empty"), emptySections: emptySections.length, reordered: moved, refDupes: refs.dupes.length, refDoubtful: refs.doubtful.length };
  report.total = report.placeholders + report.notes + report.duplicates + report.empty + (moved ? 1 : 0) + report.refDupes;
  return { sections: sorted, all, removed, merged, moved, refs, report };
}

/** One line for the user: what the engine changed. */
export function describeReport(r) {
  const bits = [];
  if (r.placeholders) bits.push(`${r.placeholders} placeholder${r.placeholders === 1 ? "" : "s"}`);
  if (r.notes) bits.push(`${r.notes} note${r.notes === 1 ? "" : "s"} from Simrah`);
  if (r.duplicates) bits.push(`${r.duplicates} repeated part${r.duplicates === 1 ? "" : "s"}`);
  if (r.empty) bits.push(`${r.empty} empty heading${r.empty === 1 ? "" : "s"}`);
  if (r.refDupes) bits.push(`${r.refDupes} repeated reference${r.refDupes === 1 ? "" : "s"}`);
  const s = bits.length ? `Removed ${bits.join(", ")}.` : "Nothing to remove.";
  return s + (r.reordered ? " Sections put in paper order." : "") + (r.refDoubtful ? ` ${r.refDoubtful} reference${r.refDoubtful === 1 ? "" : "s"} may not belong.` : "");
}
