import { buildIdf, contentWords, stem, wordCount } from "./text.js";
import { skipByHeading } from "./relevance.js";

const MIN_WORDS = 120; // smaller sections are grouped with their neighbours
const TARGET_WORDS = 900;
const MAX_WORDS = 1800; // larger sections are split

/**
 * Turns extracted blocks from one or more sources into study topics:
 * [{ title, paragraphs: [string], words }]
 */
export function segment(sources) {
  const sections = [];
  const dropped = []; // sections skipped by heading, kept so the student can restore them
  for (const src of sources) {
    const blocks = src.blocks || [];
    const levels = blocks.filter((b) => b.kind === "h").map((b) => b.level);
    // Use the highest heading level that splits the material into a sensible number of parts.
    const counts = [1, 2, 3].map((l) => levels.filter((x) => x <= l).length);
    const totalWords = blocks.reduce((n, b) => n + (b.kind === "p" ? wordCount(b.text) : 0), 0);
    const ideal = Math.max(1, Math.round(totalWords / TARGET_WORDS));
    let splitLevel = 1;
    for (const l of [1, 2, 3]) if (counts[l - 1] > 0 && counts[l - 1] <= ideal * 2.5) splitLevel = l;
    if (counts[splitLevel - 1] === 0) splitLevel = Math.max(1, ...levels, 1);

    let current = { title: src.title, paragraphs: [], subheads: [] };
    let skipping = null;
    for (const b of blocks) {
      if (b.kind === "h" && b.level <= splitLevel) {
        if (current.paragraphs.length) (skipping ? dropped : sections).push(skipping ? { ...current, reason: skipping } : current);
        skipping = skipByHeading(b.text.trim());
        current = { title: cleanTitle(b.text), paragraphs: [], subheads: [] };
      } else if (b.kind === "h") {
        current.paragraphs.push({ text: b.text, heading: true });
        current.subheads.push(b.text);
      } else if (!isTocLine(b.text)) {
        current.paragraphs.push({ text: b.text });
      }
    }
    if (current.paragraphs.length) (skipping ? dropped : sections).push(skipping ? { ...current, reason: skipping } : current);
  }

  // Split oversized sections at sub-headings or paragraph boundaries.
  const sized = [];
  for (const s of sections) {
    const w = s.paragraphs.reduce((n, p) => n + wordCount(p.text), 0);
    if (w <= MAX_WORDS) {
      sized.push(s);
      continue;
    }
    const parts = Math.ceil(w / TARGET_WORDS);
    const per = w / parts;
    let chunk = [];
    let n = 0;
    let part = 1;
    for (const p of s.paragraphs) {
      const pw = wordCount(p.text);
      const atBoundary = p.heading || n >= per;
      if (chunk.length && n + pw > per * 1.15 && atBoundary) {
        sized.push({ title: subTitle(s.title, chunk, part++), paragraphs: chunk });
        chunk = [];
        n = 0;
      }
      chunk.push(p);
      n += pw;
    }
    if (chunk.length) sized.push({ title: subTitle(s.title, chunk, part), paragraphs: chunk });
  }

  // Group consecutive tiny sections (e.g. single slides) into one topic; a tiny tail joins the previous topic.
  const merged = [];
  let group = null;
  const close = () => {
    if (!group) return;
    const titles = group.titles.filter(Boolean);
    // Joining the first and last title of a merged group (e.g. "3.3 X … 4.6 Y") reads like a typo, not a
    // real title — it stitches together two unrelated headings from opposite ends of the material. Once a
    // group has more than a few small sections, just name it after the first one and say how many more it covers.
    group.title = titles.length <= 1 ? titles[0] || "" : titles.length <= 3 ? titles.slice(0, -1).join(", ") + " & " + titles[titles.length - 1] : `${titles[0]} (+${titles.length - 1} more)`;
    merged.push(group);
    group = null;
  };
  for (const s of sized) {
    const w = s.paragraphs.reduce((n, p) => n + wordCount(p.text), 0);
    if (w >= MIN_WORDS && !group) {
      merged.push({ ...s, words: w });
      continue;
    }
    if (!group) group = { titles: [], paragraphs: [], words: 0 };
    if (group.paragraphs.length) group.paragraphs.push({ text: s.title, heading: true });
    group.titles.push(s.title);
    group.paragraphs.push(...s.paragraphs);
    group.words += w;
    if (group.words >= MIN_WORDS * 2) close();
  }
  if (group) {
    const prev = merged[merged.length - 1];
    if (group.words < MIN_WORDS && prev && prev.words + group.words <= MAX_WORDS) {
      prev.paragraphs.push({ text: group.titles[0], heading: true }, ...group.paragraphs);
      prev.words += group.words;
      group = null;
    } else close();
  }

  // Give generic or missing titles a meaningful one from the most distinctive words.
  const idf = buildIdf(merged.map((m) => m.paragraphs.map((p) => p.text).join(" ")));
  const out = merged
    .filter((m) => m.words >= 25)
    .map((m, i) => {
      const text = m.paragraphs.map((p) => p.text).join("\n\n");
      let title = m.title && !/^(slide \d+|untitled)$/i.test(m.title) ? m.title : "";
      if (!title || title.length < 3) title = keywordTitle(text, idf) || `Part ${i + 1}`;
      return { title: title.slice(0, 120), paragraphs: m.paragraphs.filter((p) => !p.heading || p.text.length < 160).map((p) => (p.heading ? "## " + p.text : p.text)), words: m.words };
    });
  out.dropped = dropped
    .map((d) => ({ title: (d.title || "Untitled").slice(0, 120), paragraphs: d.paragraphs.map((p) => p.text), words: d.paragraphs.reduce((n, p) => n + wordCount(p.text), 0), reason: d.reason }))
    .filter((d) => d.words >= 15);
  return out;
}

function isTocLine(t) {
  return /\.{5,}\s*\d+$/.test(t) || /^(\d+(\.\d+)*\s+)?[A-Za-z][^.]{3,80}\s+\d{1,3}$/.test(t) && t.split(" ").length < 12 && /\s\d{1,3}$/.test(t) && !/[a-z]{3,}\s+(is|are|was)\s/.test(t);
}

function cleanTitle(t) {
  return t.replace(/\s+/g, " ").replace(/\.{3,}\s*\d*$/, "").trim();
}

function subTitle(base, chunk, part) {
  const head = chunk.find((p) => p.heading);
  return head && head.text.length < 90 ? `${base}: ${head.text}` : `${base} (part ${part})`;
}

function keywordTitle(text, idf) {
  const score = new Map();
  for (const w of contentWords(text)) {
    const s = stem(w);
    const e = score.get(s) || { w, n: 0 };
    e.n += 1;
    score.set(s, e);
  }
  const top = [...score.entries()]
    .map(([s, e]) => ({ w: e.w, v: e.n * idf(s) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((x) => x.w[0].toUpperCase() + x.w.slice(1));
  return top.join(", ");
}
