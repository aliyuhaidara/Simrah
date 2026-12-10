// v2.33 Research tools: Critique, Humanizer and Plagiarism check (shared by the browser and the server).
// Everything in this file is pure (no database, no network, no AI) so it can be tested and so each tool still
// works, honestly labelled, when no AI is configured. The routes (src/routes/researchTools.js) add the AI and the
// library, and the scholarly-index lookups on top.

const clipN = (v, n) => String(v ?? "").slice(0, n);
export const MAX_TEXT = 120_000;

/* ------------------------------------------------------------------ text basics */

const ABBR = new Set(["al", "eg", "ie", "etc", "fig", "figs", "no", "nos", "vs", "dr", "prof", "mr", "mrs", "ms", "approx", "cf", "pp", "vol", "ed", "eds", "inc", "ltd", "co", "st", "jr", "sr", "e.g", "i.e", "et", "ca", "viz", "resp", "est", "dept", "univ"]);

/** Removes Markdown marks but keeps the characters' positions meaningful for words (used for counting, not offsets). */
export const stripMd = (t) => String(t || "").replace(/^#{1,6}\s+/gm, "").replace(/\*\*|__|`/g, "").replace(/^\s*[-*]\s+/gm, "").replace(/\[(.+?)\]\((.+?)\)/g, "$1");

/** Sentences with their offsets in `text` (so a report can highlight the exact original characters). */
export function sentenceSpans(text) {
  const s = String(text || ""), out = [];
  let start = 0, i = 0;
  const push = (end) => {
    let a = start, b = end;
    while (a < b && /\s/.test(s[a])) a++;
    while (b > a && /\s/.test(s[b - 1])) b--;
    if (b > a) out.push({ start: a, end: b, text: s.slice(a, b) });
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "\n" && s[i + 1] === "\n") { push(i); start = i + 2; i += 2; continue; }
    if (c === "\n" && /^\s*(#{1,6}\s|[-*]\s|\d+[.)]\s)/.test(s.slice(i + 1, i + 8))) { push(i); start = i + 1; i++; continue; }
    if (c === "." || c === "!" || c === "?") {
      let j = i + 1;
      while (j < s.length && /["”’')\]]/.test(s[j])) j++;
      if (j >= s.length) { i = j; break; }
      if (/\s/.test(s[j])) {
        const word = (/([A-Za-z.]+)$/.exec(s.slice(Math.max(0, i - 12), i)) || [, ""])[1].toLowerCase().replace(/\.$/, "");
        let k = j; while (k < s.length && /\s/.test(s[k]) && s[k] !== "\n") k++;
        const next = s[k] || "";
        const abbreviation = c === "." && (ABBR.has(word) || /^[a-z]$/.test(word)) && !/^\n/.test(s.slice(j, j + 1));
        const decimal = c === "." && /\d$/.test(s.slice(Math.max(0, i - 1), i)) && /^\d/.test(s.slice(i + 1, i + 2));
        if (!abbreviation && !decimal && (/[A-Z0-9"“(\[#]/.test(next) || s[j] === "\n" || !next)) { push(j); start = j; i = j; continue; }
      }
      i = j; continue;
    }
    i++;
  }
  push(s.length);
  return out;
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
export const wordsOf = (t) => (String(t || "").match(WORD) || []);
export const countWords = (t) => wordsOf(stripMd(t)).length;

const STOP = new Set("a an the and or but if then than so as of in on at to for from by with without into onto over under about above after before between during through against within upon is are was were be been being am do does did done have has had having it its this that these those there here which who whom whose what when where why how not no nor can could may might will would shall should must also very such their they them he she his her we our us you your i me my one two".split(" "));
export const isStop = (w) => STOP.has(w);
const stem = (w) => w.replace(/(?:ations?|ation|ments?|ness|ities|ity|ingly|ings?|edly|ed|ies|es|ly|s)$/i, (m) => (m === "ies" ? "y" : "")).replace(/(.)\1$/, "$1");

const CITE = /\[(?:S?\d+(?:\s*[,;–-]\s*S?\d+)*)\]|\((?:[A-Z][\p{L}'’-]+(?:\s+(?:and|&)\s+[A-Z][\p{L}'’-]+|\s+et al\.?)?,?\s+(?:19|20)\d{2}[a-z]?(?:[,;]\s*(?:p{1,2}\.\s*\d+(?:[–-]\d+)?|[A-Z][\p{L}'’-]+(?:\s+(?:and|&)\s+[A-Z][\p{L}'’-]+|\s+et al\.?)?,?\s+(?:19|20)\d{2}[a-z]?))*)\)|[A-Z][\p{L}'’-]+(?:\s+et al\.?)?\s+\((?:19|20)\d{2}[a-z]?\)/gu;
export const hasCitation = (t) => { CITE.lastIndex = 0; return CITE.test(String(t || "")); };
const stripCites = (t) => String(t || "").replace(CITE, " ");

/** Where the reference list starts (everything after it is not the writer's own prose). */
export function bodyEnd(text) {
  const m = /\n\s*#{0,3}\s*\**\s*(references|reference list|bibliography|works cited|literature cited)\s*\**\s*:?\s*\n/i.exec(text);
  return m ? m.index : text.length;
}

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 1;
  if (w.length <= 3) return 1;
  const m = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

/* ------------------------------------------------------------------ writing analysis (Critique and Humanizer both use it) */

const HEDGES = ["may", "might", "could", "possibly", "perhaps", "somewhat", "arguably", "seems", "appears", "suggests", "likely", "potentially", "tend to", "to some extent"];
const WEAK = ["very", "really", "quite", "rather", "basically", "actually", "just", "extremely", "highly", "literally", "definitely", "totally", "pretty much"];
const VAGUE = ["thing", "things", "stuff", "a lot", "lots of", "kind of", "sort of", "many people", "some people", "in general", "and so on", "etc"];
const ABSOLUTE = ["always", "never", "all", "every", "everyone", "no one", "nobody", "obviously", "clearly", "undoubtedly", "proves", "prove", "certainly", "without doubt", "completely", "entirely", "impossible"];
const CLAIM_CUES = /\b(studies (?:show|have shown|indicate|suggest)|research (?:shows|indicates|suggests|has shown)|it is (?:well[- ]known|widely accepted|generally agreed)|evidence (?:shows|suggests)|according to|experts (?:say|agree)|scholars (?:argue|agree)|has been (?:shown|found|proven|demonstrated)|were found to|significantly (?:higher|lower|more|less|increase|decrease)|\d+(?:\.\d+)?\s?%|(?:most|many|majority of) (?:people|studies|researchers|students))\b/i;
const TRANSITIONS = ["however", "moreover", "furthermore", "additionally", "in addition", "therefore", "thus", "consequently", "nevertheless", "similarly", "in contrast", "on the other hand", "in conclusion", "overall", "firstly", "secondly", "finally", "in summary", "as a result", "for example", "for instance"];
const PASSIVE = /\b(?:am|is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?(?:\w+ed|\w+en|made|done|shown|found|seen|given|taken|known|built|held|kept|set|put|read|written|used|run|led|sent)\b(?!\s+(?:to\b|up\b))/gi;

const countList = (lower, list) => list.reduce((n, p) => n + (lower.match(new RegExp(`\\b${p.replace(/ /g, "\\s+")}\\b`, "g")) || []).length, 0);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => { const m = mean(a); return a.length > 1 ? Math.sqrt(mean(a.map((x) => (x - m) ** 2))) : 0; };
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const clamp = (n, a = 0, b = 100) => Math.max(a, Math.min(b, n));

export function analyseWriting(raw) {
  const text = String(raw || "").slice(0, MAX_TEXT);
  const body = text.slice(0, bodyEnd(text));
  const plain = stripMd(body);
  const spans = sentenceSpans(body).filter((s) => wordsOf(s.text).length >= 2 && !/^#{1,6}\s/.test(s.text));
  const sentLens = spans.map((s) => wordsOf(stripMd(s.text)).length);
  const words = wordsOf(plain), n = words.length, lower = plain.toLowerCase();
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => wordsOf(p).length > 3 && !/^#{1,6}\s/.test(p));
  const syl = words.reduce((x, w) => x + syllables(w), 0);
  const avgLen = mean(sentLens);
  const fre = n && spans.length ? 206.835 - 1.015 * avgLen - 84.6 * (syl / n) : 0;
  const grade = n && spans.length ? 0.39 * avgLen + 11.8 * (syl / n) - 15.59 : 0;
  const passiveN = (plain.match(PASSIVE) || []).length;
  const hedgeN = countList(lower, HEDGES), weakN = countList(lower, WEAK), vagueN = countList(lower, VAGUE), absN = countList(lower, ABSOLUTE);
  const cites = (body.match(CITE) || []).length;
  const uncited = spans.filter((s) => CLAIM_CUES.test(s.text) && !hasCitation(s.text)).map((s) => ({ start: s.start, end: s.end, text: clipN(s.text, 260) }));
  const longSent = spans.filter((s, i) => sentLens[i] > 40).map((s) => ({ start: s.start, end: s.end, words: wordsOf(s.text).length, text: clipN(s.text, 260) }));
  const freq = new Map();
  for (const w of words.map((x) => x.toLowerCase())) if (w.length > 4 && !STOP.has(w)) freq.set(stem(w), [(freq.get(stem(w)) || [0, w])[0] + 1, w]);
  const overused = [...freq.values()].filter(([c]) => c >= Math.max(5, n / 90)).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([c, w]) => ({ word: w, count: c }));
  const starts = spans.map((s) => (wordsOf(s.text)[0] || "").toLowerCase());
  const startFreq = new Map(); for (const w of starts) startFreq.set(w, (startFreq.get(w) || 0) + 1);
  const topStart = [...startFreq.entries()].sort((a, b) => b[1] - a[1])[0] || ["", 0];
  const transitionStarts = spans.filter((s) => TRANSITIONS.some((t) => s.text.toLowerCase().startsWith(t))).length;
  const firstPerson = (lower.match(/\b(i|my|we|our|me|us)\b/g) || []).length;
  const paraLens = paragraphs.map((p) => wordsOf(p).length);

  const metrics = {
    words: n, sentences: spans.length, paragraphs: paragraphs.length,
    avgSentence: Math.round(avgLen * 10) / 10, sentenceSd: Math.round(sd(sentLens) * 10) / 10,
    readingEase: Math.round(fre), gradeLevel: Math.round(grade * 10) / 10,
    passivePct: pct(passiveN, spans.length), hedgesPer100: Math.round((hedgeN / Math.max(1, n)) * 1000) / 10,
    weakWords: weakN, vagueWords: vagueN, absolutes: absN,
    citations: cites, citationsPer100: Math.round((cites / Math.max(1, n)) * 1000) / 10,
    uncitedClaims: uncited.length, longSentences: longSent.length,
    avgParagraph: Math.round(mean(paraLens)), longestParagraph: Math.max(0, ...paraLens), shortParagraphs: paraLens.filter((x) => x < 40).length,
    topOpener: { word: topStart[0], pct: pct(topStart[1], spans.length) }, transitionStartPct: pct(transitionStarts, spans.length),
    firstPersonPer100: Math.round((firstPerson / Math.max(1, n)) * 1000) / 10,
  };

  // Local scores (0-100): honest, simple rules the writer can see the reasons for.
  const clarity = clamp(100 - Math.max(0, metrics.avgSentence - 24) * 3.2 - metrics.longSentences * 4 - Math.max(0, 30 - metrics.readingEase) * 0.5 - weakN * 1.2 - vagueN * 2);
  const evidence = clamp(60 + Math.min(40, metrics.citationsPer100 * 14) - uncited.length * 9 - absN * 3);
  const tone = clamp(100 - absN * 6 - weakN * 2.5 - vagueN * 3 - Math.max(0, metrics.firstPersonPer100 - 2) * 4 - Math.max(0, metrics.passivePct - 45) * 0.6);
  const structure = clamp(100 - Math.max(0, metrics.longestParagraph - 260) * 0.2 - metrics.shortParagraphs * 3 - (paragraphs.length < 2 && n > 220 ? 25 : 0) - Math.max(0, metrics.topOpener.pct - 30) * 1.2);
  const concision = clamp(100 - metrics.longSentences * 6 - overused.length * 3 - Math.max(0, metrics.passivePct - 40));
  const scores = { clarity: Math.round(clarity), evidence: Math.round(evidence), tone: Math.round(tone), structure: Math.round(structure), concision: Math.round(concision) };
  const overall = Math.round(mean(Object.values(scores)));

  const flags = [];
  if (metrics.avgSentence > 28) flags.push({ level: "medium", text: `Sentences average ${metrics.avgSentence} words. Aim for 18 to 25 and let a few short ones carry the key points.` });
  if (longSent.length) flags.push({ level: "medium", text: `${longSent.length} sentence${longSent.length === 1 ? " is" : "s are"} over 40 words. Split each at its main idea.` });
  if (uncited.length) flags.push({ level: "high", text: `${uncited.length} claim${uncited.length === 1 ? "" : "s"} read as evidence ("studies show", percentages, "according to") with no citation beside ${uncited.length === 1 ? "it" : "them"}.` });
  if (n > 250 && metrics.citationsPer100 < 0.4) flags.push({ level: "medium", text: "Very few citations for this length. An academic section normally cites in most paragraphs." });
  if (absN >= 3) flags.push({ level: "medium", text: `${absN} absolute words (always, never, clearly, proves…). Examiners ask for the evidence behind each.` });
  if (weakN >= 4) flags.push({ level: "low", text: `${weakN} filler words (very, really, quite…). Cut them or choose a stronger word.` });
  if (vagueN >= 3) flags.push({ level: "low", text: `${vagueN} vague phrases (things, a lot, many people…). Replace with the exact thing or number.` });
  if (metrics.passivePct > 55) flags.push({ level: "low", text: `${Math.round(metrics.passivePct)}% of sentences are passive. Some passive is normal in methods; use the active voice for your own argument.` });
  if (metrics.topOpener.pct >= 30 && spans.length >= 6) flags.push({ level: "low", text: `${metrics.topOpener.pct}% of sentences begin with "${metrics.topOpener.word}". Vary how sentences open.` });
  if (overused.length) flags.push({ level: "low", text: `Overused words: ${overused.slice(0, 4).map((o) => `${o.word} (${o.count})`).join(", ")}.` });
  if (metrics.longestParagraph > 320) flags.push({ level: "medium", text: `One paragraph runs ${metrics.longestParagraph} words. Give each paragraph one point.` });
  return { metrics, scores, overall, flags, uncitedClaims: uncited.slice(0, 12), longSentences: longSent.slice(0, 10), overused };
}

/* ------------------------------------------------------------------ AI-style patterns (Humanizer) */

// Phrase → plainer replacement ("" removes it). Case-insensitive; used for detection and for the offline rewrite.
export const STOCK = [
  ["delve into", "examine"], ["delves into", "examines"], ["delving into", "examining"], ["in today's fast-paced world", "today"], ["in today's digital age", "today"], ["in today's world", "today"],
  ["it is important to note that", ""], ["it is worth noting that", ""], ["it should be noted that", ""], ["it is crucial to", "we must"], ["it is essential to", "we need to"],
  ["plays a crucial role in", "matters for"], ["plays a vital role in", "matters for"], ["plays a pivotal role in", "shapes"], ["plays a significant role in", "affects"], ["play a crucial role in", "matter for"],
  ["in the realm of", "in"], ["a testament to", "evidence of"], ["rich tapestry", "mix"], ["tapestry of", "mix of"], ["the landscape of", "the field of"], ["ever-evolving", "changing"], ["ever-changing", "changing"],
  ["navigate the complexities of", "deal with"], ["navigating the complexities of", "dealing with"], ["multifaceted", "complex"], ["pivotal", "key"], ["paramount", "essential"], ["underscores", "shows"], ["underscore", "show"], ["underscoring", "showing"],
  ["leverage", "use"], ["leveraging", "using"], ["leveraged", "used"], ["foster", "encourage"], ["fosters", "encourages"], ["fostering", "encouraging"], ["holistic", "whole"], ["seamlessly", "smoothly"], ["seamless", "smooth"],
  ["shed light on", "clarify"], ["sheds light on", "clarifies"], ["shedding light on", "clarifying"], ["a myriad of", "many"], ["myriad", "many"], ["a plethora of", "many"], ["plethora", "wealth"],
  ["comprehensive understanding", "full understanding"], ["cutting-edge", "recent"], ["state-of-the-art", "current"], ["game-changer", "major change"], ["unlock the potential", "make use"], ["unlocking the potential", "making use"],
  ["serves as a", "is a"], ["serve as a", "is a"], ["stands as a", "is a"], ["highlights the importance of", "shows why we need"], ["highlight the importance of", "show why we need"], ["a wide range of", "many"], ["a wide array of", "many"],
  ["in light of", "given"], ["in order to", "to"], ["due to the fact that", "because"], ["owing to the fact that", "because"], ["with regard to", "on"], ["with respect to", "on"], ["in the context of", "in"],
  ["meticulous", "careful"], ["meticulously", "carefully"], ["commendable", "good"], ["embark on a journey", "begin"], ["embarks on a journey", "begins"], ["intricate", "detailed"], ["robust", "strong"],
  ["a double-edged sword", "a mixed blessing"], ["at the end of the day", "in the end"], ["moving forward", "next"], ["this essay will", "this study will"], ["in conclusion,", "To conclude,"], ["in summary,", "In short,"],
  ["not only", "both"], ["utilize", "use"], ["utilise", "use"], ["utilizes", "uses"], ["utilises", "uses"], ["utilizing", "using"], ["utilising", "using"], ["facilitate", "help"], ["facilitates", "helps"], ["demonstrates", "shows"], ["demonstrate", "show"],
  ["endeavour", "effort"], ["endeavor", "effort"], ["bolster", "strengthen"], ["bolsters", "strengthens"], ["garner", "attract"], ["garners", "attracts"], ["encompass", "include"], ["encompasses", "includes"], ["notably,", ""], ["importantly,", ""],
];
const STOCK_RE = STOCK.map(([p, r]) => [p, r, new RegExp(`(?<![\\p{L}-])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}(?![\\p{L}-])`, "giu")]);
const OPENERS_AI = ["furthermore", "moreover", "additionally", "in addition", "consequently", "overall", "ultimately", "in essence", "importantly", "notably", "interestingly", "in conclusion", "in summary", "thus", "therefore"];

export function aiPatterns(raw) {
  const text = String(raw || "").slice(0, MAX_TEXT);
  const body = text.slice(0, bodyEnd(text));
  const spans = sentenceSpans(body).filter((s) => wordsOf(s.text).length >= 3);
  const lens = spans.map((s) => wordsOf(stripMd(s.text)).length);
  const n = lens.reduce((a, b) => a + b, 0);
  const found = [];
  for (const [p, r, re] of STOCK_RE) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(body))) found.push({ phrase: m[0], suggest: r, start: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => a.start - b.start);
  const per1000 = n ? (found.length / n) * 1000 : 0;
  const burst = mean(lens) ? sd(lens) / mean(lens) : 0; // human prose is usually uneven (0.5+); machine prose often 0.3 or less
  const openers = spans.filter((s) => OPENERS_AI.some((o) => s.text.toLowerCase().startsWith(o))).length;
  const openerPct = spans.length ? (openers / spans.length) * 100 : 0;
  const dashes = (body.match(/—/g) || []).length;
  const triples = (body.match(/\b[\p{L}-]+,\s+[\p{L}-]+,\s+and\s+[\p{L}-]+/gu) || []).length;
  const colonSents = spans.filter((s) => /^[^:]{4,60}:\s/.test(s.text)).length;
  const lowerWords = wordsOf(body).map((w) => w.toLowerCase()).slice(0, 600);
  const ttr = lowerWords.length ? new Set(lowerWords).size / lowerWords.length : 1;
  const paraLens = body.split(/\n\s*\n/).map((p) => wordsOf(p).length).filter((x) => x > 8);
  const paraUniform = paraLens.length >= 4 ? sd(paraLens) / mean(paraLens) : 1;
  const startFreq = new Map(); for (const s of spans) { const w = (wordsOf(s.text)[0] || "").toLowerCase(); startFreq.set(w, (startFreq.get(w) || 0) + 1); }
  const topStart = Math.max(0, ...startFreq.values());

  const signals = [
    { key: "phrases", label: "Stock phrases", value: Math.round(per1000 * 10) / 10, unit: "per 1,000 words", weight: clamp(per1000 * 7, 0, 38), note: found.length ? `${found.length} common AI-style phrase${found.length === 1 ? "" : "s"} found.` : "No stock phrases found." },
    { key: "rhythm", label: "Sentence rhythm", value: Math.round(burst * 100) / 100, unit: "variation", weight: spans.length >= 6 ? clamp((0.55 - burst) * 90, 0, 24) : 0, note: burst < 0.35 && spans.length >= 6 ? "Sentences are very even in length. Human writing mixes short and long." : "Sentence lengths vary naturally." },
    { key: "openers", label: "Formal openers", value: Math.round(openerPct), unit: "% of sentences", weight: clamp(openerPct * 1.1, 0, 16), note: openerPct > 18 ? "Many sentences open with Furthermore, Moreover, Overall…" : "Openers are varied." },
    { key: "lists", label: "Lists of three and dashes", value: triples + dashes, unit: "found", weight: clamp((triples + dashes) * 2.2 - 2, 0, 10), note: triples + dashes > 4 ? "Many 'A, B, and C' lists and em dashes." : "Few list patterns." },
    { key: "sameness", label: "Repeated sentence starts", value: spans.length ? Math.round((topStart / spans.length) * 100) : 0, unit: "% the same word", weight: spans.length >= 6 ? clamp(((topStart / spans.length) * 100 - 22) * 0.7, 0, 8) : 0, note: "" },
    { key: "paragraphs", label: "Paragraph evenness", value: Math.round(paraUniform * 100) / 100, unit: "variation", weight: paraLens.length >= 4 ? clamp((0.3 - paraUniform) * 40, 0, 4) : 0, note: "" },
  ];
  const score = Math.round(clamp(signals.reduce((a, s) => a + s.weight, 0)));
  const label = score < 25 ? "Reads naturally" : score < 50 ? "A few AI-style patterns" : score < 75 ? "Many AI-style patterns" : "Strongly AI-patterned";
  return { score, label, signals, phrases: found.slice(0, 80), metrics: { sentences: spans.length, words: n, burstiness: Math.round(burst * 100) / 100, lexicalDiversity: Math.round(ttr * 100) / 100, colonSentences: colonSents } };
}

/** Offline rewrite: plain-word swaps, fewer formal openers, long sentences split. Meaning, numbers and citations untouched. */
export function humanizeLocal(raw, { strength = "standard" } = {}) {
  let text = String(raw || "").slice(0, MAX_TEXT);
  const level = { light: 1, standard: 2, strong: 3 }[strength] || 2;
  const changes = [];
  const keepCase = (from, to) => (to && /^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to);
  for (const [p, r, re] of STOCK_RE) {
    if (level === 1 && /^(utili|facilit|demonstrat|endeav|bolster|garner|encompass|notably|importantly|not only|robust|intricate)/.test(p)) continue;
    re.lastIndex = 0;
    text = text.replace(re, (m, off) => {
      const sentStart = off === 0 || /[.!?]\s*$|\n\s*$/.test(text.slice(Math.max(0, off - 3), off));
      let out = keepCase(m, r);
      if (!r && sentStart) out = "";
      changes.push({ from: m, to: out });
      return out;
    }).replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase());
  }
  // Formal openers: swap the heaviest for lighter ones, drop some.
  const swap = { furthermore: "Also", moreover: "Also", additionally: "Also", "in addition": "Also", consequently: "So", ultimately: "In the end", "in essence": "Put simply", thus: "So" };
  let seen = 0;
  text = text.replace(/(^|[.!?]\s+|\n)(Furthermore|Moreover|Additionally|In addition|Consequently|Ultimately|In essence|Thus|Overall|Importantly|Notably|Interestingly),?\s+/g, (m, pre, word) => {
    seen++;
    const k = word.toLowerCase();
    if (level >= 2 && seen % 2 === 0 && swap[k] === "Also") { changes.push({ from: word, to: "" }); return pre; }
    const to = swap[k];
    if (!to) { if (level >= 2) { changes.push({ from: word, to: "" }); return pre; } return m; }
    changes.push({ from: word, to: to });
    return `${pre}${to}, `;
  }).replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, a, b) => a + b.toUpperCase());
  if (level >= 2) {
    // Split sentences over 38 words at ", and" / ", but" / "; " / ", which" so the rhythm varies.
    text = text.split(/(\n\s*\n)/).map((para) => /^\s*$/.test(para) ? para : sentenceSpans(para).map((s) => {
      const w = wordsOf(s.text).length;
      if (w <= 38) return s.text;
      const mm = /^(.{60,}?)(?:;\s+|,\s+(?:and|but|while|whereas)\s+)(.{40,})$/s.exec(s.text);
      if (!mm) return s.text;
      changes.push({ from: "long sentence", to: "split in two" });
      const tail = mm[2].replace(/^(\w)/, (c) => c.toUpperCase());
      return `${mm[1].replace(/[,;]$/, "")}. ${tail}`;
    }).join(" ")).join("");
  }
  return { text: text.trim(), changes: changes.slice(0, 200), changed: changes.length };
}

/** Citations, numbers and quotations that must survive a rewrite; returns what went missing. */
export function preservation(before, after) {
  const grab = (t) => ({
    cites: [...new Set((String(t).match(CITE) || []).map((c) => c.replace(/\s+/g, " ").trim()))],
    numbers: [...new Set(String(t).match(/\b\d+(?:[.,]\d+)*%?/g) || [])].filter((x) => x.length > 1 || /%/.test(x)),
    quotes: [...new Set(String(t).match(/["“][^"”]{12,200}["”]/g) || [])],
  });
  const b = grab(before), a = grab(after);
  const miss = (k) => b[k].filter((x) => !a[k].includes(x));
  const lost = { citations: miss("cites"), numbers: miss("numbers"), quotes: miss("quotes") };
  return { ok: !lost.citations.length && !lost.numbers.length && !lost.quotes.length, lost, kept: { citations: b.cites.length - lost.citations.length, numbers: b.numbers.length - lost.numbers.length, quotes: b.quotes.length - lost.quotes.length }, total: { citations: b.cites.length, numbers: b.numbers.length, quotes: b.quotes.length } };
}

/* ------------------------------------------------------------------ plagiarism: fingerprints and matching */

/** Lower-case tokens without citations, markdown or punctuation. */
export const tokens = (t) => wordsOf(stripCites(stripMd(t))).map((w) => w.toLowerCase().replace(/^['’-]+|['’-]+$/g, "")).filter(Boolean);
const contentTokens = (toks) => toks.filter((w) => !STOP.has(w) && w.length > 2).map(stem);

const grams = (arr, n) => { const out = []; for (let i = 0; i + n <= arr.length; i++) out.push(arr.slice(i, i + n).join(" ")); return out; };

/** The fingerprint of one source text: exact 5-word shingles and 3-grams of content words. */
export function fingerprint(text) {
  const t = tokens(String(text || "").slice(0, 600_000));
  return { n: t.length, exact: new Set(grams(t, 5)), sem: new Set(grams(contentTokens(t), 3)) };
}

/** How much of one sentence appears in a source: { exact, sem, run } (all 0..1 except run, in words). */
export function sentenceMatch(sentenceText, fp) {
  const t = tokens(sentenceText);
  if (t.length < 6) return { exact: 0, sem: 0, run: 0, words: t.length };
  const g5 = grams(t, 5), g3 = grams(contentTokens(t), 3);
  const hits5 = g5.map((g) => fp.exact.has(g));
  const exact = g5.length ? hits5.filter(Boolean).length / g5.length : 0;
  const sem = g3.length ? g3.filter((g) => fp.sem.has(g)).length / g3.length : 0;
  // longest run of consecutive matched shingles = a copied stretch of (run + 4) words
  let best = 0, cur = 0; for (const h of hits5) { cur = h ? cur + 1 : 0; best = Math.max(best, cur); }
  return { exact, sem, run: best ? best + 4 : 0, words: t.length };
}

export function levelOf(m) {
  if (m.words < 6) return null;
  if (m.exact >= 0.7 || m.run >= 14) return "copied";
  if (m.exact >= 0.35 || m.sem >= 0.6 || m.run >= 9) return "close";
  if (m.exact >= 0.15 || m.sem >= 0.38 || m.run >= 6) return "overlap";
  return null;
}
const RANK = { copied: 3, close: 2, overlap: 1 };

/** Is this passage cited, or in quotation marks? Looks at the sentence and the one after it (a citation often trails). */
export function citedNear(spans, i, text) {
  const here = spans[i].text, next = spans[i + 1]?.text || "";
  if (hasCitation(here)) return "citation";
  if (/^[“"][^”"]{20,}[”"][\s.,;:)\]]*(?:\[[^\]]+\]|\([^)]*\d{4}[^)]*\))?[.]?$/.test(here.trim()) || (/["“]/.test(here) && /["”]/.test(here) && (here.match(/["“][^"”]{25,}["”]/g) || []).join("").length > here.length * 0.6)) return "quote";
  if (/^\s*(?:\[[^\]]+\]|\([^)]*\d{4}[a-z]?[^)]*\))\.?\s*$/.test(next) || (next.length < 60 && hasCitation(next))) return "citation";
  return "";
}

/**
 * Compares a document with a list of sources. `sources`: [{ id, label, kind, url?, text }].
 * Returns the report: per-passage matches (with offsets), per-source totals and the overall percentages.
 */
export function comparePlagiarism(rawText, sources, { minWords = 7 } = {}) {
  const text = String(rawText || "").slice(0, MAX_TEXT);
  const end = bodyEnd(text);
  const body = text.slice(0, end);
  const spans = sentenceSpans(body).filter((s) => !/^#{1,6}\s/.test(s.text));
  const total = spans.reduce((n, s) => n + tokens(s.text).length, 0);
  const prints = sources.map((s) => ({ ...s, fp: fingerprint(s.text) })).filter((s) => s.fp.n >= 12);
  const passages = [];
  const perSource = new Map(prints.map((p, i) => [i, { matchedWords: 0, passages: 0, copied: 0, close: 0, overlap: 0 }]));
  spans.forEach((sp, i) => {
    const w = tokens(sp.text).length;
    if (w < minWords) return;
    let best = null;
    prints.forEach((p, idx) => {
      const m = sentenceMatch(sp.text, p.fp), level = levelOf(m);
      if (!level) return;
      const score = RANK[level] * 10 + m.exact * 5 + m.sem * 3;
      const ps = perSource.get(idx);
      ps.matchedWords += w; ps.passages++; ps[level]++;
      if (!best || score > best.score) best = { score, level, source: idx, exact: Math.round(m.exact * 100), sem: Math.round(m.sem * 100), run: m.run };
    });
    if (best) {
      const cited = citedNear(spans, i, body);
      passages.push({ start: sp.start, end: sp.end, level: best.level, source: best.source, sourceId: prints[best.source].id, exact: best.exact, sem: best.sem, run: best.run, words: w, cited: cited || "", text: clipN(sp.text, 400) });
    }
  });
  const sum = (f) => passages.filter(f).reduce((n, p) => n + p.words, 0);
  const similar = sum(() => true), uncited = sum((p) => !p.cited), copied = sum((p) => p.level === "copied"), copiedUncited = sum((p) => p.level === "copied" && !p.cited);
  const r1 = (n) => Math.round(n * 10) / 10;
  const ratios = { overall: total ? r1((similar / total) * 100) : 0, uncited: total ? r1((uncited / total) * 100) : 0, copied: total ? r1((copied / total) * 100) : 0, copiedUncited: total ? r1((copiedUncited / total) * 100) : 0 };
  const sourcesOut = prints.map((p, idx) => {
    const s = perSource.get(idx);
    return { id: p.id, label: p.label, kind: p.kind, url: p.url || "", doi: p.doi || "", matchedWords: s.matchedWords, percent: total ? r1((s.matchedWords / total) * 100) : 0, passages: s.passages, copied: s.copied, close: s.close, overlap: s.overlap };
  }).filter((s) => s.passages).sort((a, b) => b.matchedWords - a.matchedWords);
  return { words: total, sentences: spans.length, ratios, passages, sources: sourcesOut, verdict: verdict(ratios, passages) };
}

export function verdict(r, passages) {
  const risk = r.copiedUncited >= 3 || r.uncited >= 15 ? "high" : r.uncited >= 6 || r.copied >= 3 ? "medium" : r.overall > 0 ? "low" : "clear";
  const text = {
    clear: "No overlap found with the sources checked.",
    low: "Little overlap, and most of it is cited or quoted. Check the highlighted passages are cited the way your style requires.",
    medium: "Some passages match published or saved text without a citation. Rewrite them in your own words or quote and cite them.",
    high: "Parts of this text are copied or very close to a source with no citation. Fix them before you submit.",
  }[risk];
  return { risk, text, advice: advice(r, passages) };
}
function advice(r, passages) {
  const out = [];
  const copiedUncited = passages.filter((p) => p.level === "copied" && !p.cited).length;
  if (copiedUncited) out.push(`${copiedUncited} passage${copiedUncited === 1 ? " is" : "s are"} copied almost word for word without a citation or quotation marks. Put them in your own words, or quote them exactly and cite the source.`);
  const close = passages.filter((p) => p.level === "close" && !p.cited).length;
  if (close) out.push(`${close} passage${close === 1 ? " follows" : "s follow"} a source's wording and structure closely. A paraphrase must change both the words and the sentence structure, and still be cited.`);
  const quoted = passages.filter((p) => p.cited === "quote").length;
  if (quoted) out.push(`${quoted} passage${quoted === 1 ? " is" : "s are"} quoted. Check each has a page or paragraph number if your style asks for one.`);
  if (!out.length && r.overall > 0) out.push("The matches found are cited. Keep your own analysis between quotations and citations.");
  if (!out.length) out.push("Nothing to fix from the sources checked. This is not a guarantee: your institution's own software checks more sources.");
  return out;
}

/** Sentences repeated inside the document itself (the same text pasted twice, or two sections saying the same). */
export function selfRepeats(rawText) {
  const text = String(rawText || "").slice(0, MAX_TEXT);
  const spans = sentenceSpans(text.slice(0, bodyEnd(text))).filter((s) => tokens(s.text).length >= 10);
  const seen = new Map(), out = [];
  for (const s of spans) {
    const key = tokens(s.text).join(" ");
    if (seen.has(key)) out.push({ start: s.start, end: s.end, first: seen.get(key).start, text: clipN(s.text, 260) });
    else seen.set(key, s);
  }
  // near repeats: two sentences sharing 70% of their 5-grams
  const fps = spans.map((s) => new Set(grams(tokens(s.text), 5)));
  for (let i = 0; i < spans.length && spans.length < 700; i++) for (let j = i + 1; j < spans.length; j++) {
    if (!fps[i].size || !fps[j].size || out.some((o) => o.start === spans[j].start)) continue;
    let inter = 0; for (const g of fps[i]) if (fps[j].has(g)) inter++;
    if (inter / Math.min(fps[i].size, fps[j].size) >= 0.7) out.push({ start: spans[j].start, end: spans[j].end, first: spans[i].start, text: clipN(spans[j].text, 260) });
  }
  return out.slice(0, 20);
}

/** Distinctive passages worth looking up outside (long, content-rich sentences, spread through the text). */
export function probes(rawText, max = 8) {
  const text = String(rawText || "").slice(0, MAX_TEXT);
  const spans = sentenceSpans(text.slice(0, bodyEnd(text))).filter((s) => !/^#{1,6}\s/.test(s.text));
  const scored = spans.map((s, i) => { const t = tokens(s.text), c = contentTokens(t); return { i, s, w: t.length, density: t.length ? c.length / t.length : 0 }; })
    .filter((x) => x.w >= 12 && x.w <= 60 && x.density > 0.45 && !CLAIM_CUES.test(x.s.text.slice(0, 0)))
    .sort((a, b) => b.density * Math.min(b.w, 30) - a.density * Math.min(a.w, 30));
  const picked = [];
  for (const x of scored) { if (picked.length >= max) break; if (picked.every((p) => Math.abs(p.i - x.i) > 2)) picked.push(x); }
  return picked.sort((a, b) => a.i - b.i).map((x) => ({ start: x.s.start, end: x.s.end, text: x.s.text, query: tokens(x.s.text).filter((w) => !STOP.has(w)).slice(0, 9).join(" ") }));
}

/** OpenAlex returns abstracts as an inverted index; this puts the words back in order. */
export function abstractFromIndex(inv) {
  if (!inv || typeof inv !== "object") return "";
  const out = [];
  for (const [w, pos] of Object.entries(inv)) for (const p of pos) out[p] = w;
  return out.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ critique: lenses, sections and prompt */

export const LENSES = {
  examiner: { label: "Thesis examiner", brief: "You are an external examiner reading this for a viva or thesis defence. Judge it as an examiner would: is the argument defensible, is every claim supported, would you pass it, and what would you ask the candidate?" },
  reviewer: { label: "Journal peer reviewer", brief: "You are Reviewer 2 for a good journal. Judge novelty, rigour, whether the evidence supports the claims, and whether the paper is ready to be sent out. Be fair and specific." },
  supervisor: { label: "Supervisor", brief: "You are a supportive but exacting supervisor giving feedback on a draft. Say what works, what must change first, and what to do next. Be constructive and concrete." },
  methodologist: { label: "Methodologist", brief: "You are a research methodologist and statistician. Examine design, sampling, measurement, analysis, validity, reliability, bias and whether conclusions follow from the method." },
  sceptic: { label: "Devil's advocate", brief: "You are a sceptical colleague. Find the weakest points: unsupported leaps, alternative explanations, overclaiming, missing counter-arguments and anything that would not survive a hostile question." },
};
export const SECTIONS = {
  general: "any academic text",
  abstract: "an abstract (purpose, method, findings, contribution, within the word limit)",
  introduction: "an introduction (context, problem, gap, aim, questions, contribution, structure)",
  literature: "a literature review (synthesis not listing, critical voice, gap, currency of sources)",
  methodology: "a methodology (design fits question, sampling, instruments, validity, reliability, ethics, reproducibility)",
  results: "a results chapter (findings reported fully and neutrally, statistics complete, tables and figures referenced, no interpretation)",
  discussion: "a discussion (findings against literature, explanation, implications, limitations, no new results)",
  conclusion: "a conclusion (answers each question, contribution, recommendations, no new material)",
};
export const CRITERIA = [["argument", "Argument and logic"], ["evidence", "Evidence and sources"], ["method", "Method and rigour"], ["originality", "Originality and contribution"], ["structure", "Structure and flow"], ["clarity", "Clarity of writing"], ["tone", "Scholarly tone"], ["citations", "Citation practice"]];

export function critiquePrompt({ text, lens = "examiner", section = "general", context = "" }) {
  const L = LENSES[lens] || LENSES.examiner;
  return `${L.brief}

The text is ${SECTIONS[section] || SECTIONS.general}.${context ? `\nProject context: ${clipN(context, 800)}` : ""}

Critique it honestly. Do not flatter. Quote the writer's exact words in "quote" (copy a short stretch verbatim, under 160 characters) so the writer can find each problem. Do not invent sources, statistics or facts. Judge only what is on the page.

Return ONLY valid JSON, no prose before or after, in this shape:
{
  "verdict": "two or three sentences: overall judgement as this reader",
  "overall": 0-100,
  "scores": { "argument": 0-100, "evidence": 0-100, "method": 0-100, "originality": 0-100, "structure": 0-100, "clarity": 0-100, "tone": 0-100, "citations": 0-100 },
  "strengths": ["specific strength, with what makes it work"],
  "issues": [ { "severity": "high|medium|low", "quote": "verbatim words from the text", "problem": "what is wrong and why it matters to this reader", "fix": "the concrete change to make" } ],
  "questions": ["a hard question this reader would ask the writer"],
  "fixFirst": ["the three changes that would improve this most, in order"]
}
Give 3 to 8 strengths-or-fewer, 5 to 12 issues, 4 to 8 questions. Use "n/a" for a score's value only when the text cannot be judged on it (use null). If the text is too short to judge, say so in "verdict" and keep lists short.

TEXT:
"""
${clipN(text, 24000)}
"""`;
}

/** Pulls the JSON object out of a model reply (it may be wrapped in a code fence or have a stray sentence). */
export function parseJsonReply(reply) {
  const s = String(reply || "");
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  const cand = fence ? fence[1] : s;
  const a = cand.indexOf("{"), b = cand.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(cand.slice(a, b + 1)); } catch { return null; }
}
export function cleanCritique(j, text) {
  if (!j || typeof j !== "object") return null;
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(clamp(Number(v))) : null);
  const arr = (v, n) => (Array.isArray(v) ? v.map((x) => clipN(typeof x === "string" ? x : x?.text || "", 400).trim()).filter(Boolean).slice(0, n) : []);
  const scores = Object.fromEntries(CRITERIA.map(([k]) => [k, num(j.scores?.[k])]));
  const issues = (Array.isArray(j.issues) ? j.issues : []).slice(0, 14).map((i) => {
    const quote = clipN(i?.quote, 200).trim();
    const at = quote && text ? text.toLowerCase().indexOf(quote.toLowerCase().slice(0, 60)) : -1;
    return { severity: ["high", "medium", "low"].includes(i?.severity) ? i.severity : "medium", quote, problem: clipN(i?.problem, 500).trim(), fix: clipN(i?.fix, 500).trim(), start: at >= 0 ? at : null, end: at >= 0 ? at + Math.min(quote.length, text.length - at) : null };
  }).filter((i) => i.problem);
  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  const given = Object.values(scores).filter((x) => x !== null);
  return { verdict: clipN(j.verdict, 900).trim(), overall: num(j.overall) ?? (given.length ? Math.round(mean(given)) : null), scores, strengths: arr(j.strengths, 8), issues, questions: arr(j.questions, 10), fixFirst: arr(j.fixFirst, 5) };
}

export function humanizePrompt({ text, strength = "standard", tone = "formal", dialect = "british", voice = "", keep = "" }) {
  const S = { light: "Make light edits only: swap stock phrases for plain words and vary a few sentence openings. Keep most sentences as they are.", standard: "Rewrite sentence by sentence where needed so the prose sounds like a careful human academic: uneven sentence length, concrete wording, no stock phrases, natural transitions.", strong: "Rewrite thoroughly in a natural human voice: restructure sentences, change the order of clauses, merge or split sentences, and replace every formulaic phrase, while the meaning stays exactly the same." }[strength] || "";
  const T = { formal: "Formal academic register.", plain: "Clear, plain academic English a good undergraduate would write.", confident: "Confident, direct academic voice; commit to claims the evidence supports." }[tone] || "";
  const D = { british: "Use British spelling (Nigerian and Commonwealth academic standard).", american: "Use American spelling." }[dialect] || "";
  return `Rewrite the text below so it reads as natural, human academic writing, in the author's own voice.

${S}
${T} ${D}
${voice ? `\nMatch the voice of this sample of the author's own writing (sentence length, word choice, how they begin and link sentences):\n"""\n${clipN(voice, 3000)}\n"""\n` : ""}
Rules you must follow:
1. Keep every fact, number, name, technical term, quotation and in-text citation exactly as given, including [S1]-style markers and (Author, 2020) citations. Do not add or remove any citation.
2. Do not add new claims, examples or facts. Do not remove claims.
3. Keep headings, lists and paragraph breaks as they are.
4. Avoid these AI-style habits: stock phrases (delve, tapestry, pivotal, plays a crucial role, it is important to note, in today's fast-paced world, multifaceted, underscores, leverage, foster, holistic, robust), stacked transitions (Furthermore, Moreover, Additionally), lists of exactly three, and sentences that all have the same length.
5. Mix very short sentences with longer ones. Prefer plain verbs. Use the active voice where it is natural.
${keep ? `6. Also keep these exactly as written: ${clipN(keep, 400)}\n` : ""}
Return ONLY the rewritten text. No preface, no notes, no quotation marks around it.

TEXT:
"""
${clipN(text, 20000)}
"""`;
}
