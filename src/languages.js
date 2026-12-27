// v1.32 "In my language": any lesson explained in Hausa, Yoruba, Igbo or Nigerian Pidgin. Written by the AI once per
// lesson text and language, and kept for everyone, so the catalogue's shared courses (whose copies carry the same
// text) cost one AI call per language, ever.
import { createHash } from "node:crypto";
import { db, now } from "./db.js";
import { complete } from "./engine/ai.js";
import { clip } from "./engine/text.js";

export const LESSON_LANGS = {
  ha: { name: "Hausa", native: "Hausa", note: "Standard Kano Hausa in Boko (Latin) script, with the hooked letters (ɓ, ɗ, ƙ, ƴ) where they belong." },
  yo: { name: "Yoruba", native: "Yorùbá", note: "Standard Yoruba with tone marks and under-dots (ẹ, ọ, ṣ)." },
  ig: { name: "Igbo", native: "Igbo", note: "Standard Igbo (Igbo Izugbe) with the dotted letters (ị, ọ, ụ) and ṅ where they belong." },
  ff: { name: "Fulfulde", native: "Fulfulde", note: "Fulfulde (Fulani) as spoken in northern Nigeria (Adamawa, Gombe, Sokoto, Kano), in Latin script with the hooked letters (ɓ, ɗ, ƴ) and ŋ where they belong." }, // v1.54
  igl: { name: "Igala", native: "Igala", note: "Use standard Igala as spoken in Kogi State, with ẹ, ọ and ñ, and tone marks (á high, à low) where a word would be unclear without them. Igala is related to Yoruba but is its own language: never fill a gap with a Yoruba or Igbo word. If you are not sure of a word, keep the English in brackets." }, // v2.94
  fr: { name: "French", native: "Français", note: "Clear, everyday French as spoken in West Africa." }, // v3.4
  ar: { name: "Arabic", native: "العربية", note: "Clear Modern Standard Arabic that any Arabic speaker understands." },
  pcm: { name: "Nigerian Pidgin", native: "Pidgin", note: "Everyday Nigerian Pidgin as people really speak it in Lagos, Port Harcourt or Warri: warm and clear, never mocking." },
};
export const LANG_CODES = Object.keys(LESSON_LANGS);

/** One key for the same lesson text, wherever it was copied. */
export const lessonKey = (topic) => createHash("sha256").update(`${topic.title}\n${topic.source_text || topic.explanation || ""}`).digest("hex").slice(0, 32);

export function cachedLanguage(topic, lang) {
  return db.get("SELECT markdown FROM lesson_languages WHERE key=? AND lang=?", lessonKey(topic), lang)?.markdown || null;
}

export async function explainInLanguage(topic, lang, userId, student = "") {
  const L = LESSON_LANGS[lang];
  if (!L) throw new Error("Unknown language.");
  const cached = cachedLanguage(topic, lang);
  if (cached) return { markdown: cached, cached: true };
  const material = clip(topic.source_text || [topic.explanation, topic.example].filter(Boolean).join("\n\n"), 14000);
  const markdown = await complete({
    system: `You are Simrah, a warm Nigerian teacher. You explain lessons in ${L.name} so that a learner who thinks best in ${L.name} truly understands. ${L.note} Keep technical terms, names, formulas and numbers in English, and put a short ${L.name} meaning in brackets the first time each term appears. Use everyday Nigerian examples (the market, the farm, the bus stop, the family). Be accurate: never change the facts in the material. Write only in ${L.name}, apart from the English terms.`,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}<lesson title="${String(topic.title).replace(/"/g, "'")}">\n${material}\n</lesson>\n\nExplain this lesson in ${L.name}: the big idea first, then the key points in a short list, then one everyday example. End with a heading for the key words, listing 3 to 6 English terms with their meaning in ${L.name}. Reply in Markdown, 200 to 400 words. The headings must be in ${L.name} too.` }],
    maxTokens: 1800,
    purpose: "language",
    userId,
    fast: true,
  });
  const text = String(markdown || "").trim();
  if (text.length < 40) throw new Error("The explanation came back empty.");
  db.run("INSERT OR REPLACE INTO lesson_languages (key, lang, markdown, created_at) VALUES (?,?,?,?)", lessonKey(topic), lang, text, now());
  return { markdown: text, cached: false };
}
