/*
 * Decides which sections of an upload are real course content and which are
 * "furniture": prefaces, author bios, acknowledgements, copyright pages,
 * contents lists, indexes and the like. Skipped sections are kept (so the
 * student can bring one back) but no lesson is built for them.
 */
import { wordCount } from "./text.js";

const SKIP_HEADING = [
  [/^(table of )?contents?$|^list of (figures|tables|illustrations|abbreviations|acronyms|plates|maps)|^abbreviations( and acronyms)?$/i, "contents list"],
  [/^(a )?(preface|foreword|prologue|forward)\b|^(author'?s?|editor'?s?|publisher'?s?|translator'?s?) (note|preface)|^note (to|from) (the )?(reader|author|editor|publisher)/i, "preface"],
  [/^(about|meet) (the |this )?(authors?|editors?|contributors?|writers?|instructors?|lecturers?|team)\b|^(the )?(authors?|contributors?|editors?|course team)( biograph(y|ies))?$|^notes? on (the )?contributors?|^biograph(y|ies)\b/i, "about the author"],
  [/^acknowledg(e)?ments?\b|^thanks\b|^dedication\b|^to my\b|^in memory of\b/i, "acknowledgements"],
  [/^(copyright|legal notice|disclaimer|terms (of use|and conditions)|licen[cs]e|isbn|publication details|about the publisher|published by|imprint|colophon)\b/i, "copyright and legal"],
  [/^(index|subject index|author index|bibliography|references?|works cited|further reading|suggested reading|recommended reading|sources|endnotes|footnotes)$/i, "references"],
  [/^(how to use (this|the) (book|guide|module|manual|course|text|workbook)|using this (book|guide|module|manual)|about (this|the) (book|guide|manual|module guide|course guide|free course|publication|edition|series)|welcome( to .*)?|how this (book|guide) is organi[sz]ed|study skills|study guide|reading guide|suggested study plan|course (outline|schedule|calendar)|module (handbook|overview)|assessment (information|schedule))\b/i, "study guide front matter"],
  [/^(cover|title page|half title|series (page|editor)|also by|praise for|endorsements?|reviews?|testimonials?|colophon)\b/i, "cover matter"],
  [/^(answer key|answers to (self|review|exercises)|solutions to)/i, "answer key"],
];

const BIO_WORDS = /\b(was born|born in|holds? (a |an )?(ph\.?d|doctorate|degree|master|bachelor|bsc|msc|mba)|received (his|her|their) (ph\.?d|degree)|is (a |an )?(professor|lecturer|senior lecturer|reader|researcher|consultant|author|writer|chartered)|has (taught|published|written|authored|worked)|currently (lives|works|teaches|serves)|lives in|married|his (research|interests|work)|her (research|interests|work)|(author|editor) of (several|numerous|over|more than)|fellow of the|member of the (institute|association|society)|previously (worked|served|held))\b/gi;
const THANKS = /\b(i would like to thank|i wish to thank|we (would like|wish) to thank|special thanks|grateful (to|for)|gratitude|acknowledg(e)?ment|indebted to|this book is dedicated|permission to reproduce|every effort has been made|copyright holders?)\b/gi;
const LEGAL = /\b(all rights reserved|isbn|first published|printed in|reprinted|no part of this (publication|book)|library of congress|british library|cataloguing|typeset|creative commons|licensed under|©|\(c\) ?\d{4})\b/gi;

function density(text, re) {
  const m = text.match(re);
  return m ? m.length / Math.max(1, wordCount(text) / 100) : 0;
}
function namesRatio(text) {
  const toks = text.split(/\s+/).filter(Boolean);
  if (toks.length < 20) return 0;
  const caps = toks.filter((t) => /^[A-Z][a-z]+[,.;]?$/.test(t)).length;
  return caps / toks.length;
}

/** Heading-only check, used while segmenting. */
export function skipByHeading(title) {
  const t = String(title || "").replace(/^(chapter|unit|part|section|module)?\s*[\divxlc]*[.:)\-–—\s]*(?=[A-Za-z])/i, "").trim();
  for (const [re, reason] of SKIP_HEADING) if (re.test(t) || re.test(String(title || "").trim())) return reason;
  return null;
}

/**
 * Looks at a built topic and decides. position: 0-based index, total: number of topics.
 * Content evidence is required for anything not caught by its heading, so real chapters
 * that merely mention a person or a date are never dropped.
 */
export function classify(topic, position, total) {
  const byHeading = skipByHeading(topic.title);
  if (byHeading) return { skip: true, reason: byHeading };
  const text = topic.paragraphs.filter((p) => !p.startsWith("## ")).join("\n");
  const words = wordCount(text);
  if (words < 20) return { skip: true, reason: "too short to teach" };
  const edge = position <= 1 || position >= total - 2; // furniture lives at the edges of a document
  const bio = density(text, BIO_WORDS);
  const thanks = density(text, THANKS);
  const legal = density(text, LEGAL);
  if (legal >= 1.2) return { skip: true, reason: "copyright and legal" };
  if (edge && thanks >= 1.0) return { skip: true, reason: "acknowledgements" };
  if (edge && bio >= 1.2) return { skip: true, reason: "about the author" };
  if (bio >= 2.5 && words < 900) return { skip: true, reason: "about the author" };
  if (edge && namesRatio(text) > 0.34 && words < 500) return { skip: true, reason: "names and credits" };
  const definitional = (text.match(/\b(is|are|means|refers to|defined as|consists of|results in|because|therefore|for example|for instance)\b/gi) || []).length / Math.max(1, words / 100);
  if (edge && words < 350 && definitional < 0.6 && /\b(welcome|this (book|guide|module|course) (is|has|will|aims)|you will (find|need)|how to (use|get the most))\b/i.test(text)) return { skip: true, reason: "study guide front matter" };
  return { skip: false };
}

/** Marks skipped topics but guarantees something is always left to teach. */
export function filterTopics(topics) {
  const verdicts = topics.map((t, i) => classify(t, i, topics.length));
  const kept = verdicts.filter((v) => !v.skip).length;
  if (!kept) return { keep: topics, skipped: [] }; // never throw away everything
  const keep = [];
  const skipped = [];
  topics.forEach((t, i) => (verdicts[i].skip ? skipped.push({ ...t, reason: verdicts[i].reason }) : keep.push(t)));
  return { keep, skipped };
}
