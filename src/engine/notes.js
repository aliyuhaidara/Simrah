import { complete } from "./ai.js";
import { searchPassages } from "./builtin.js";
import { clip, contentWords, stem } from "./text.js";

/*
 * v1.15 Ask my notes: questions answered ONLY from the learner's own courses (their uploads, catalogue courses they
 * added and Islamic books they read), with the course and lesson each part came from. Unlike the chat, Simrah adds
 * nothing from outside: when the notes don't cover it, she says so. Without the AI it still answers, by quoting the
 * best sentences. One short, fast AI call per question, on the learner's daily allowance of questions to Simrah.
 */
const PASSAGES = 6;
const NOT_COVERED = "NOT_IN_NOTES";

const termsOf = (s) => [...new Set(contentWords(s).map(stem))];
/** The sentences of a passage that best match the question, in their original order. */
export function quoteFor(text, question, n = 2) {
  const q = new Set(termsOf(question));
  const sents = String(text).match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [text];
  const top = sents.map((t, i) => ({ t: t.trim(), i, s: termsOf(t).filter((w) => q.has(w)).length }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i);
  return clip(top.length ? [...new Set(top.map((x) => x.t))].join(" ") : text, 420);
}

const SYSTEM = `You answer a learner's question using ONLY the numbered passages from their own course notes.
Rules:
- Use only what the passages say. Do not add facts, examples or background from anywhere else.
- Cite every point with the passage number in square brackets, like [2].
- If the passages do not answer the question, reply with exactly ${NOT_COVERED} and nothing else. If they answer only part of it, answer that part and say plainly what the notes don't cover.
- Short, clear Markdown: a direct answer first, then up to 5 bullet points. Under 200 words. British spelling.`;

/**
 * @param topics [{ id, title, packId, packTitle, paragraphs }]
 * @returns {{ found: boolean, content: string, sources: Array<{ n, topicId, title, packId, course, quote }>, ai: boolean }}
 */
export async function askNotes({ question, topics, useAi, userId }) {
  const q = String(question || "").trim();
  const byId = new Map(topics.map((t) => [t.id, t]));
  const hits = searchPassages(q, topics, PASSAGES);
  if (!hits.length) return { found: false, content: "", sources: [], ai: false };
  const sources = hits.map((p, i) => {
    const t = byId.get(p.topicId);
    return { n: i + 1, topicId: p.topicId, title: p.topicTitle, packId: t?.packId || null, course: t?.packTitle || "", quote: quoteFor(p.text, q), text: p.text };
  });
  const strip = (s) => s.map(({ text, ...rest }) => rest);
  if (!useAi) {
    const top = sources.slice(0, 3);
    return { found: true, content: top.map((s) => `> ${s.quote}\n\n— *${s.title}* [${s.n}]`).join("\n\n"), sources: strip(top), ai: false };
  }
  const passages = sources.map((s) => `[${s.n}] (${s.course ? `${s.course} › ` : ""}${s.title})\n${clip(s.text, 1100)}`).join("\n\n");
  const content = String(await complete({
    system: SYSTEM,
    messages: [{ role: "user", content: `<passages>\n${passages}\n</passages>\n\nQuestion: ${q}` }],
    maxTokens: 700, purpose: "notes", userId, fast: true,
  })).trim();
  if (!content || content.includes(NOT_COVERED)) return { found: false, content: "", sources: [], ai: true };
  const used = new Set([...content.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
  return { found: true, content, sources: strip(sources.filter((s) => used.has(s.n))), ai: true };
}
