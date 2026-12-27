// v2.41 Simrah Chat: turning answers into files, and keeping the conversation's thread. Pure functions (no DOM), so
// they run on the phone and in the tests alike.

const clean = (s) => String(s || "").replace(/\*\*|__|`/g, "").replace(/^#+\s*/, "").trim();

/**
 * Slides from what Simrah wrote. Understands "## Slide 1: Title", "**Slide 2 — Title**", "Slide 3 - Title" and, when
 * there are no slide labels, one slide per heading. Bullets become the slide's points; "Notes:" lines its speaker notes.
 * → { title, slides: [{ layout, title, body, notes }] } (slides is empty when nothing slide-like was found)
 */
export function slidesFromMarkdown(md) {
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const SLIDE = /^\s*(?:#{1,4}\s*)?(?:\*\*|__)?\s*slide\s*(\d+)\s*(?:[:.)—–-]|\s)\s*(.*?)\s*(?:\*\*|__)?\s*$/i;
  const HEAD = /^\s*#{1,3}\s+(.+?)\s*$/;
  const labelled = lines.some((l) => SLIDE.test(l));
  const slides = [];
  let cur = null, deckTitle = "";
  const push = () => { if (cur && (cur.title || cur.points.length)) slides.push(cur); };
  for (const raw of lines) {
    const l = raw.trimEnd();
    const s = labelled ? SLIDE.exec(l) : null, hd = !labelled ? HEAD.exec(l) : null;
    if (s || hd) { push(); cur = { title: clean(s ? s[2] : hd[1]).replace(/^[—–:-]\s*/, ""), points: [], notes: [] }; continue; }
    if (!cur) { const t = HEAD.exec(l); if (t && !deckTitle) deckTitle = clean(t[1]); continue; }
    if (/^\s*(?:---+|\*\*\*+)\s*$/.test(l)) { cur.closed = true; continue; }
    if (!l.trim()) continue;
    const note = /^\s*(?:[-*>]\s*)?(?:\*\*|_)?(?:speaker )?notes?(?:\*\*|_)?\s*[:—-]\s*(.+)$/i.exec(l);
    if (note) { cur.notes.push(clean(note[1])); continue; }
    const b = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(l);
    const t = clean(b ? b[1] : l);
    if (!t) continue;
    // the chat around the slides ("Want me to add a slide?") is not slide text
    if (!b && (cur.closed || /^(want me|would you|shall i|should i|let me know|the app|i can also|tell me|need me|do you want|here'?s|hope this)/i.test(t))) continue;
    // a subtitle line straight after a title-slide label ("How to Cook Rice & Stew") becomes its first point
    cur.points.push(t);
  }
  push();
  const out = slides.slice(0, 40).map((x, i, all) => {
    const thanks = i === all.length - 1 && /thank|questions?\b|q ?& ?a/i.test(x.title);
    const layout = i === 0 && (/title|welcome|intro/i.test(x.title) || x.points.length <= 3) ? "title" : thanks ? "thanks" : "bullets";
    let title = x.title, points = x.points;
    // "Slide 1 — Title" followed by the real title as the first line: lift it up
    if (/^(title( slide)?|cover|intro(duction)?)$/i.test(title) && points.length) { title = points[0]; points = points.slice(1); }
    return { layout, title: title.slice(0, 200), body: points.slice(0, 8).join("\n").slice(0, 2000), notes: x.notes.join(" ").slice(0, 1000) };
  });
  return { title: deckTitle || out[0]?.title || "Presentation", slides: out };
}

/** The first Markdown table in an answer → rows of cells ([] when there is none). */
export function tableFromMarkdown(md) {
  const rows = [];
  let started = false;
  for (const l of String(md || "").split("\n")) {
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^\s*\|?\s*:?-{2,}/.test(l.replace(/^\s*\|/, "|").replace(/^\|\s*/, "")) && /^[\s|:-]+$/.test(l)) { started = true; continue; }
      rows.push(l.trim().replace(/^\||\|$/g, "").split("|").map((c) => clean(c)));
      started = true;
    } else if (started && rows.length) break;
  }
  return rows;
}
const COLS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Rows → a sheet for Simrah Sheets: numbers stay numbers (₦, commas and % understood), the header row is bold. */
export function rowsToSheet(rows, name = "Sheet1") {
  const cells = {}, fmt = {}, widths = {};
  rows.slice(0, 500).forEach((r, i) => r.slice(0, 26).forEach((v, j) => {
    const ref = `${COLS[j]}${i + 1}`, s = String(v ?? "").trim();
    const n = /^[-+]?[₦$£€]?\s*[\d,]+(\.\d+)?\s*%?$/.test(s) && i > 0 ? Number(s.replace(/[₦$£€,\s%]/g, "")) / (s.endsWith("%") ? 100 : 1) : NaN;
    cells[ref] = Number.isFinite(n) ? n : s;
    if (i === 0) fmt[ref] = { b: 1 };
    else if (Number.isFinite(n) && s.endsWith("%")) fmt[ref] = { f: "percent" };
    else if (Number.isFinite(n) && /[₦$£€]/.test(s)) fmt[ref] = { f: "money" };
    widths[j] = Math.max(widths[j] || 80, Math.min(260, 14 + s.length * 8));
  }));
  // a total row under the numeric columns, when the table has numbers and no total yet
  const last = rows.length, hasTotal = rows.some((r) => /^(grand )?total/i.test(String(r[0] || "")));
  if (last > 2 && !hasTotal) {
    const numeric = rows[0].map((_, j) => rows.slice(1).every((r) => r[j] == null || r[j] === "" || typeof cells[`${COLS[j]}${rows.indexOf(r) + 1}`] === "number"));
    if (numeric.some((x, j) => x && j > 0)) {
      cells[`A${last + 1}`] = "Total"; fmt[`A${last + 1}`] = { b: 1 };
      numeric.forEach((x, j) => { if (x && j > 0) { const ref = `${COLS[j]}${last + 1}`; cells[ref] = `=SUM(${COLS[j]}2:${COLS[j]}${last})`; fmt[ref] = { b: 1, ...(fmt[`${COLS[j]}2`]?.f ? { f: fmt[`${COLS[j]}2`].f } : {}) }; } });
    }
  }
  return { name, cells, fmt, widths, rows: Math.max(60, last + 10), cols: Math.max(10, rows[0]?.length || 0) };
}

/** "...in detail", "more detailed", "expand it": the person wants more than a reformat of the last answer. */
export const wantsDetail = (text) => /\b(detail(ed|s)?|in depth|in-depth|expand(ed)?|elaborate|comprehensive|full(er)?|longer|more (content|points|information))\b/i.test(String(text || ""));
/** A title from an answer's own words: "# Title", "Slide 1: Title", or its first bold line. */
export function titleFromAnswer(md) {
  const t = String(md || "");
  const m = /^\s*#{1,3}\s+(?:slide\s*\d+\s*[:.\-–—]\s*)?(.+)$/im.exec(t) || /^\s*\**\s*slide\s*1\s*[:.\-–—]\s*(.+?)\**\s*$/im.exec(t);
  const s = (m?.[1] || "").replace(/[*_`#]/g, "").trim();
  return /^(title( slide)?|introduction|overview)$/i.test(s) ? "" : s.slice(0, 100);
}

/** "build the slides", "give me the PowerPoint", "put that in Word", "make it a spreadsheet" → the kind, or null. */
export function buildFromPrevious(text) {
  const t = String(text || "").toLowerCase();
  if (!/\b(build|make|create|give|generate|turn|put|convert|export|save|send|download|prepare|get)\b/.test(t)) return null;
  const refers = /\b(it|this|that|these|those|them|above|the (slides?|deck|presentation|outline|answer|content|document|table|list|plan|letter))\b/.test(t) || /^(build|make|give|create|generate|prepare) (me )?(the|my|a|an)? ?(slides?|deck|powerpoint|ppt|presentation|word|docx|document|excel|spreadsheet|sheet|xlsx)\b/.test(t) || /\b(and )?give me the (powerpoint|ppt|pptx|word|docx|excel|xlsx|file)\b/.test(t);
  if (!refers) return null;
  if (/\b(slides?|deck|powerpoint|ppt|pptx|presentation)\b/.test(t)) return "deck";
  if (/\b(excel|spreadsheet|sheet|xlsx|csv)\b/.test(t)) return "sheet";
  if (/\b(word|docx|document|doc)\b/.test(t)) return "doc";
  return null;
}

/** Asking for a new file about a topic: "create a 5 slides presentation on how to cook rice" → { kind, n } or null. */
export function makeRequest(text) {
  const t = String(text || "").toLowerCase();
  const m = /\b(create|make|build|prepare|generate|design|write|draft|give me|i need|produce|develop|put together|set up)\b/.test(t);
  if (!m || !/\b(about|on|for|of|explaining|covering|titled|how to)\b/.test(t)) return null;
  const n = Number((/\b(\d{1,2})[ -]?(?:slides?|pages?)\b/.exec(t) || [])[1]) || 0;
  if (/\b(slides?|presentation|powerpoint|ppt|deck)\b/.test(t)) return { kind: "deck", n };
  if (/\b(spreadsheet|excel|xlsx|workbook)\b/.test(t)) return { kind: "sheet", n };
  if (/\b(word document|word file|docx|in word|as word)\b/.test(t)) return { kind: "doc", n };
  return null;
}

/**
 * Does this message look like a job (make, convert, open, build…) rather than a question? Only these are worth the
 * interpreter's small AI call when the phone's own router didn't recognise them; questions go straight to the answer.
 */
export function looksLikeTask(text) {
  const t = String(text || "").toLowerCase().trim();
  if (!t || t.length > 400) return false;
  if (/^(what|why|how|who|when|where|which|is|are|can you explain|explain|tell me about|do you|did|does|should|could|would)\b/.test(t) && !/\b(make|create|build|convert|give me|generate)\b/.test(t)) return false;
  return /\b(make|create|build|generate|convert|turn|compress|resize|reduce|scan|open|send me|give me|prepare|draft|design|export|download|save|put|merge|combine|remind|remember|invoice|receipt|quotation|calculate|find)\b/.test(t)
    && /\b(it|this|that|them|file|pdf|word|docx|excel|sheet|spreadsheet|slides?|presentation|powerpoint|deck|image|photo|picture|logo|flyer|invoice|receipt|budget|document|doc|papers?|app|tool|page|kb|mb|png|jpe?g|me)\b/.test(t);
}

/**
 * What the AI should see of this chat: the last turns in full (tool results included, as short notes), and anything
 * older condensed into a few lines, so Simrah keeps the thread of long conversations without paying for all of it.
 */
export function aiContext(messages, { keep = 12 } = {}) {
  const turns = [];
  for (const m of messages) {
    if (m.role === "user" && (m.content || m.files?.length)) turns.push({ role: "user", content: m.content || `(sent ${m.files.join(", ")})` });
    else if (m.role === "assistant" && m.status === "done" && m.content) {
      const made = [m.office?.title && `made "${m.office.title}"`, m.files?.length && `made ${m.files.map((f) => f.name || f).join(", ")}`].filter(Boolean).join("; ");
      // v2.42 a tool's result is told as a note (the AI copied a "[Done with a phone tool…]" prefix into its replies)
      turns.push({ role: "assistant", content: m.ai ? m.content : `${m.content.replace(/```svg[\s\S]*?```/g, "").slice(0, m.analysis ? 1500 : 400)}${made ? `\n\n(The app's phone tools ${made}.)` : ""}` });
    }
  }
  // providers want turns to alternate: join neighbours from the same side
  const merged = [];
  for (const t of turns) { const prev = merged[merged.length - 1]; if (prev && prev.role === t.role) prev.content += `\n\n${t.content}`; else merged.push({ ...t }); }
  const recent = merged.slice(-keep), older = merged.slice(0, -keep);
  const summary = older.length ? older.map((t) => `${t.role === "user" ? "They" : "You"}: ${t.content.replace(/\s+/g, " ").slice(0, 160)}`).join("\n").slice(-2500) : "";
  return { messages: recent, summary };
}
