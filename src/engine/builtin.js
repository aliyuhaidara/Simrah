import { buildIdf, clip, contentWords, jaccard, seeded, sentences, shuffle, simplifySentence, stem, wordCount, STOPWORDS } from "./text.js";

/*
 * Built-in learning engine: works offline with no AI key.
 * It never invents facts — every point, term and question is taken from the learner's own material,
 * and every question carries the source sentence it came from.
 */

const PRONOUN_START = /^(it|this|these|those|they|he|she|there|which|that|such|one|we|you|i|here|what|who|how|why|when|where|each|both|all|some|many|most|another|other)$/i;
const DEF_VERBS = "is defined as|are defined as|can be defined as|may be defined as|is known as|are known as|refers to|refer to|is referred to as|means|mean|is called|are called|is the term for|occurs when|occur when|is|are|denotes";
const DEF_RE = new RegExp(`^(the |an? )?([A-Za-z][\\w'’/-]*(?:\\s+[\\w'’/-]+){0,4}?)\\s*,?\\s+(${DEF_VERBS})\\s+(.{12,})$`, "i");
const CUES = /\b(important|key|main|principle|essential|must|therefore|thus|hence|consequently|because|defined|known as|refers to|purpose|advantage|disadvantage|function|role|cause|effect|result|types? of|consists? of|includes?|steps?|stages?|process|rule|law|theory)\b/i;

function cleanTerm(t) {
  t = t.replace(/^(the|an?)\s+/i, "").replace(/\s+/g, " ").replace(/[,:;]+$/, "").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function isPlural(term) {
  const last = term.split(" ").pop().toLowerCase();
  return /s$/.test(last) && !/(ss|ness|sis|ics|us|ous|is)$/.test(last) && !/^[A-Z]{2,}s?$/.test(term);
}

/** The verb that links a term to its definition in a natural sentence. */
export function linkVerb(t) {
  if (t.verb && !/^(is|are)$/.test(t.verb)) return t.verb;
  return isPlural(t.term) ? "are" : "is";
}

/** Finds "X is/means/refers to Y", "Y is called X", "Full Name (ABBR) …" and "Term: definition" patterns. */
export function findTerms(sents, paragraphs = []) {
  const terms = [];
  const seen = new Set();
  const add = (term, definition, source, verb = "is") => {
    term = cleanTerm(term);
    const key = term.toLowerCase().split(" ").map(stem).join(" ");
    const firstWord = term.split(" ")[0];
    if (!term || term.length < 2 || term.length > 60 || seen.has(key) || PRONOUN_START.test(firstWord) || STOPWORDS.has(term.toLowerCase())) return;
    if (/^\d/.test(term) || term.split(" ").length > 6 || /[:;]/.test(term)) return;
    definition = definition.replace(/\s+/g, " ").trim().replace(/[;:,]$/, "").replace(/\.$/, "");
    if (/^(means?|refers? to)$/.test(verb)) definition = definition.replace(/^that\s+/i, "");
    if (wordCount(definition) < 3 || definition.length > 320) return;
    seen.add(key);
    const v = verb.replace(/^(is|are) (defined as|known as|called|referred to as|the term for)$/, "$1").replace(/^(can|may) be defined as$/, "is").replace(/^(refer|mean|occur)\b/, (m) => m + "s").replace(/^refers to$/, "refers to");
    terms.push({ term, definition, source, verb: v });
  };
  for (const s0 of sents) {
    const s = s0.replace(/\.$/, "");
    if (s.length > 400) continue;
    // "… is called X" — only when the sentence names a single thing.
    let m = (s.match(/\b(called|known as|termed)\b/g) || []).length === 1 && !/[:;]/.test(s)
      ? /^(?:this |these |the |an? )?(.{8,140}?)\s+(?:is|are)\s+(?:called|known as|termed|referred to as)\s+(?:an?\s+|the\s+)?["“']?([A-Za-z][\w' -]{2,50}?)["”']?$/.exec(s)
      : null;
    if (m && m[1].split(" ").length >= 3) {
      add(m[2], m[1], s0, "is");
      continue;
    }
    // "Full Name (ABBR) is/are …" or just "Full Name (ABBR)"
    const acr = /\b((?:[A-Z][a-z]+\s+(?:of\s+|and\s+|for\s+)?){1,6}[A-Z][a-z]+)\s+\(([A-Z]{2,8})\)(?:\s+(?:is|are|refers to)\s+(.{12,}))?/.exec(s);
    if (acr) add(acr[2], acr[3] ? `${acr[1]} — ${acr[3]}` : acr[1], s0, "is");
    m = DEF_RE.exec(s);
    if (m) {
      const [, article, subject, verb, rest] = m;
      const strongVerb = !/^(is|are)$/i.test(verb);
      // Plain "X is Y" counts when X is short (article-led or capitalised) and Y reads like a definition.
      const plainDefinition = subject.split(" ").length <= 4 && (article || /^[A-Z]/.test(subject)) && /^(an?|the|one|any|used|when|how|what|where|made|that|amounts?|records?|costs?|income|money)\b/i.test(rest);
      if ((strongVerb || plainDefinition) && !/\(([A-Z]{2,8})\)/.test(subject)) add(subject, rest, s0, verb.toLowerCase());
    }
  }
  for (const p of paragraphs) {
    const m = /^([A-Z][\w' /-]{1,50}):\s+(.{12,300})$/.exec(p.trim());
    if (m && m[1].split(" ").length <= 5) add(m[1], m[2], p, "is");
  }
  return terms;
}

/** Ranks sentences by distinctive content, cue phrases and position; returns diverse top sentences in reading order. */
export function keySentences(paras, idf, want) {
  const scored = [];
  paras.forEach((p, pi) => {
    if (p.startsWith("## ")) return;
    sentences(p).forEach((s, si) => {
      const wc = wordCount(s);
      if (wc < 7 || wc > 55 || /\?$/.test(s) || /^(figure|table|source|activity|exercise|self[- ]assessment)\b/i.test(s)) return;
      const cw = contentWords(s);
      if (cw.length < 3) return;
      const tf = cw.reduce((n, w) => n + idf(stem(w)), 0) / Math.sqrt(cw.length);
      let score = tf;
      if (si === 0) score *= 1.25;
      if (CUES.test(s)) score *= 1.2;
      if (DEF_RE.test(s.replace(/\.$/, ""))) score *= 1.3;
      scored.push({ s, score, pi, si });
    });
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of scored) {
    if (picked.length >= want) break;
    if (picked.some((p) => jaccard(p.s, c.s) > 0.45)) continue;
    picked.push(c);
  }
  return picked.sort((a, b) => a.pi - b.pi || a.si - b.si);
}

/** Candidate key phrases (1–4 words) for fill-in-the-blank questions. */
function keyPhrases(text, idf, terms) {
  const out = new Map();
  for (const t of terms) out.set(t.term.toLowerCase(), { phrase: t.term, score: 10 });
  const ws = String(text).match(/[A-Za-z][A-Za-z'-]*/g) || [];
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= ws.length; i++) {
      const gram = ws.slice(i, i + n);
      const lower = gram.map((w) => w.toLowerCase());
      if (STOPWORDS.has(lower[0]) || STOPWORDS.has(lower[n - 1]) || lower.some((w) => w.length < 3)) continue;
      const key = lower.join(" ");
      const score = lower.reduce((s, w) => s + idf(stem(w)), 0) * (n > 1 ? 1.4 : 1);
      const e = out.get(key);
      if (e) e.score += score * 0.3;
      else out.set(key, { phrase: gram.join(" "), score, count: 1 });
    }
  }
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, 40).map((x) => x.phrase);
}

function blank(sentence, phrase) {
  const re = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  return re.test(sentence) ? sentence.replace(re, "_____") : null;
}

/**
 * Builds all study content for one topic.
 * @param topic {title, paragraphs}
 * @param ctx { idf, packTerms: [{term, definition}] , seed }
 */
export function buildTopic(topic, ctx) {
  const rand = seeded(ctx.seed || topic.title);
  const paras = topic.paragraphs;
  const text = paras.filter((p) => !p.startsWith("## ")).join(" ");
  const allSents = paras.filter((p) => !p.startsWith("## ")).flatMap((p) => sentences(p));
  const terms = findTerms(allSents, paras).slice(0, 12);
  const wc = wordCount(text);
  const want = Math.max(3, Math.min(8, Math.round(wc / 140)));
  const key = keySentences(paras, ctx.idf, want);
  const keyPoints = key.map((k) => simplifySentence(k.s));
  const summary = key.slice(0, Math.min(3, key.length)).map((k) => simplifySentence(k.s)).join(" ");

  // "Learn" explanation in plain structure: nutshell, ideas, vocabulary.
  const explanation = [
    `### In a nutshell`,
    summary || clip(text, 400),
    keyPoints.length ? `### The key ideas\n` + keyPoints.map((p) => `- ${p}`).join("\n") : "",
    terms.length ? `### Words to know\n` + terms.map((t) => `- **${t.term}** ${linkVerb(t)} ${t.definition}.`).join("\n") : "",
  ].filter(Boolean).join("\n\n");

  // Questions
  const questions = [];
  const pool = [...new Map([...terms, ...(ctx.packTerms || [])].map((t) => [t.term.toLowerCase(), t])).values()];
  for (const t of terms) {
    // Distractors from the same lesson first (most plausible), then from the rest of the course.
    const notSelf = (o) => o.term.toLowerCase() !== t.term.toLowerCase();
    const local = shuffle(terms.filter(notSelf), rand);
    const others = [...local, ...shuffle(pool.filter((o) => notSelf(o) && !local.some((l) => l.term === o.term)), rand)];
    if (others.length >= 3) {
      const distract = others.slice(0, 6).sort((a, b) => Math.abs(a.term.length - t.term.length) - Math.abs(b.term.length - t.term.length)).slice(0, 3);
      const options = shuffle([t.term, ...distract.map((d) => d.term)], rand);
      questions.push({ type: "mcq", prompt: `Which term matches this description?\n“${clip(t.definition, 220)}”`, options, answer: String(options.indexOf(t.term)), explanation: `**${t.term}** ${linkVerb(t)} ${t.definition}.`, source: t.source, difficulty: 1 });
      const defs = shuffle([t, ...others.slice(0, 3)].map((x) => clip(x.definition, 150)), rand);
      questions.push({ type: "mcq", prompt: `Which of these ${/^(means|refers to|occurs when)$/.test(t.verb) ? `does **${t.term}** ${t.verb.replace(/s( |$)/, "$1")}` : `describes **${t.term}**`}?`, options: defs, answer: String(defs.indexOf(clip(t.definition, 150))), explanation: `**${t.term}** ${linkVerb(t)} ${t.definition}.`, source: t.source, difficulty: 2 });
      const swap = others[0];
      if (rand() < 0.5 && wordCount(t.definition) <= 30) {
        questions.push({ type: "tf", prompt: `True or false: **${swap.term}** ${linkVerb({ term: swap.term, verb: t.verb })} ${t.definition}.`, options: ["True", "False"], answer: "1", explanation: `False — that describes **${t.term}**, not ${swap.term}.`, source: t.source, difficulty: 2 });
      } else if (wordCount(t.definition) <= 30) {
        questions.push({ type: "tf", prompt: `True or false: **${t.term}** ${linkVerb(t)} ${t.definition}.`, options: ["True", "False"], answer: "0", explanation: `True — **${t.term}** ${linkVerb(t)} ${t.definition}.`, source: t.source, difficulty: 1 });
      }
    }
  }
  const phrases = keyPhrases(text, ctx.idf, terms);
  for (const k of key) {
    const candidates = phrases.filter((p) => blank(k.s, p) && !STOPWORDS.has(p.toLowerCase()));
    const phrase = candidates[0];
    if (!phrase) continue;
    const prompt = blank(k.s, phrase);
    const sameShape = phrases.filter((p) => p.toLowerCase() !== phrase.toLowerCase() && !k.s.toLowerCase().includes(p.toLowerCase()) && Math.abs(p.split(" ").length - phrase.split(" ").length) <= 1);
    if (sameShape.length >= 3) {
      const options = shuffle([phrase, ...shuffle(sameShape, rand).slice(0, 3)], rand);
      questions.push({ type: "mcq", prompt: `Fill in the blank:\n${prompt}`, options, answer: String(options.indexOf(phrase)), explanation: k.s, source: k.s, difficulty: 2 });
    } else {
      questions.push({ type: "fill", prompt: `Fill in the blank:\n${prompt}`, options: null, answer: phrase, explanation: k.s, source: k.s, difficulty: 3 });
    }
  }

  // Written practice, so a course is never multiple choice only: explain a term, and explain a key idea.
  for (const t of terms.slice(0, 3)) {
    const model = `${t.term} ${linkVerb(t)} ${t.definition}.`;
    questions.push({ type: "short", prompt: `In your own words, explain what **${t.term}** means.`, options: { points: [t.definition], marks: 2 }, answer: model, explanation: model, source: t.source, difficulty: 2 });
  }
  if (key.length >= 2) {
    const pts = key.slice(0, 4).map((k) => simplifySentence(k.s));
    questions.push({ type: "essay", prompt: `Explain the main ideas of “${topic.title}” as you would in an exam answer.`, options: { points: pts, marks: pts.length * 2 }, answer: pts.join(" "), explanation: "A strong answer covers each key idea from your material in your own words.", source: key[0].s, difficulty: 3 });
  }

  // Flashcards: terms first, then cloze cards from key ideas.
  const cards = terms.map((t) => ({ kind: "term", front: `What ${isPlural(t.term) ? "are" : "is"} **${t.term}**?`, back: t.verb === "occurs when" ? `It occurs when ${t.definition}.` : t.definition.charAt(0).toUpperCase() + t.definition.slice(1) + "." }));
  for (const k of key.slice(0, 5)) {
    const phrase = phrases.find((p) => blank(k.s, p));
    if (phrase && cards.length < 10) cards.push({ kind: "cloze", front: blank(simplifySentence(k.s), phrase) || blank(k.s, phrase), back: phrase });
  }

  // Bite-size lesson: short cards with a quick check after every two.
  const bites = [{ type: "intro", title: topic.title, body: summary || clip(text, 300), minutes: Math.max(2, Math.round(wc / 200)) }];
  const qs = dedupeQuestions(questions).slice(0, 24);
  const checkable = qs.map((q, i) => ({ q, i })).filter(({ q }) => q.type === "mcq" || q.type === "tf");
  let checkIdx = 0;
  key.forEach((k, i) => {
    const context = clip(paras.filter((p) => !p.startsWith("## "))[k.pi] || k.s, 600);
    bites.push({ type: "learn", title: `Idea ${i + 1}`, body: context, highlight: k.s });
    if (i % 2 === 1 && checkable[checkIdx]) bites.push({ type: "check", question: checkable[checkIdx++].i });
  });
  if (terms.length) bites.push({ type: "terms", terms: terms.slice(0, 8).map(({ term, definition }) => ({ term, definition })) });
  if (checkable[checkIdx]) bites.push({ type: "check", question: checkable[checkIdx].i });
  bites.push({ type: "recap", points: keyPoints.slice(0, 5) });

  return {
    summary,
    explanation,
    keyPoints,
    terms: terms.map(({ term, definition, verb }) => ({ term, definition, verb })),
    analogy: null,
    example: null,
    questions: qs,
    cards,
    bites,
    engine: "builtin",
  };
}

function dedupeQuestions(qs) {
  const seen = new Set();
  return qs.filter((q) => {
    const k = q.prompt.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function packIdf(topics) {
  return buildIdf(topics.flatMap((t) => t.paragraphs));
}

/** Passage search for the offline tutor (BM25 over paragraphs). */
export function searchPassages(question, topics, k = 3) {
  const docs = [];
  for (const t of topics) for (const p of t.paragraphs) if (!p.startsWith("## ") && wordCount(p) >= 8) docs.push({ topicId: t.id, topicTitle: t.title, text: p });
  const qTerms = [...new Set(contentWords(question).map(stem))];
  if (!qTerms.length || !docs.length) return [];
  const idf = buildIdf(docs.map((d) => d.text));
  const avg = docs.reduce((n, d) => n + wordCount(d.text), 0) / docs.length;
  const k1 = 1.4, b = 0.75;
  return docs
    .map((d) => {
      const tf = new Map();
      for (const w of contentWords(d.text).map(stem)) tf.set(w, (tf.get(w) || 0) + 1);
      const len = wordCount(d.text);
      const score = qTerms.reduce((s, w) => {
        const f = tf.get(w) || 0;
        return s + (f ? idf(w) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / avg))) : 0);
      }, 0);
      return { ...d, score };
    })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
