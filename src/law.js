import { randomUUID } from "node:crypto";
import { completeJsonFull } from "./engine/ai.js";
import { contentWords, stem } from "./engine/text.js";
import { searchPassages } from "./engine/builtin.js";
import { db, json, now, parse } from "./db.js";
import { LAWS, LAW_AREAS, lawById } from "./data/nigerian-laws.js";

/*
 * v1.20 Simrah Law: a legal assistant for Nigerian law.
 *
 * Simrah answers questions about the law in plain words, naming the law (and the section, when she has it) behind
 * each point, what to do next, where to get free help, and when a lawyer is needed. She knows the map of Nigerian
 * law (src/data/nigerian-laws.js). An administrator can add the full official text of any law (a PDF, Word file,
 * pasted text or a link); it is split into sections, and from then on Simrah quotes those sections and learners can
 * read and search them. Where the AI has web search, she also checks for recent changes when the texts don't cover
 * the question. It is legal information, not a lawyer's advice, and every answer says when to see one.
 */
export const STATES = ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"];
export const LAW_HISTORY = "_law";
const PASSAGES = 6;
const SECTION_MAX = 2400; // a long section is searched in parts, each keeping its section number

const str = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const arr = (v, n = 8, max = 500) => (Array.isArray(v) ? v : []).map((x) => str(typeof x === "string" ? x : "", max)).filter(Boolean).slice(0, n);

/* ---------- the text of a law, as sections ---------- */

const ROMAN = "(?:[IVXLC]+|\\d+)";
/**
 * Splits the text of an Act into its numbered sections ("35. (1) Every person shall be entitled…"). Numbers are only
 * accepted in order (allowing small gaps for repealed sections), so a "3." inside a list isn't taken for section 3.
 * Part and Chapter headings are kept on the sections under them. Text with too few sections is kept in parts instead.
 */
export function splitSections(text) {
  const t = String(text || "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!t) return [];
  const marks = [];
  const re = new RegExp(`(^|\\n|[.;:]\\s+)(?:(PART|CHAPTER)\\s+(${ROMAN})\\b[ \\t.:-]*([^\\n]{0,90}))|(^|\\n|\\s)(\\d{1,3}[A-Z]?)\\.\\s+(?=[A-Z(“"'])`, "g");
  let last = 0, m;
  while ((m = re.exec(t))) {
    if (m[2]) { marks.push({ at: m.index + m[1].length, part: `${m[2][0]}${m[2].slice(1).toLowerCase()} ${m[3]}${m[4] ? ` ${m[4].trim()}` : ""}`.trim() }); continue; }
    const n = parseInt(m[6], 10);
    // On its own line with a heading or "(1)" after it, it's clearly a section: a bigger jump is allowed (omitted parts).
    const strong = m[5] !== " " && /^\d{1,3}[A-Z]?\.\s+(?:\(1\)|[A-Z][^\n]{2,90}\n)/.test(t.slice(m.index + m[5].length, m.index + m[5].length + 120));
    if (n > last && n <= last + (strong ? 60 : 4) && !(last === 0 && n > (strong ? 60 : 3))) {
      marks.push({ at: m.index + m[5].length, n: m[6] });
      last = n;
    }
  }
  const nums = marks.filter((x) => x.n);
  if (nums.length < 5) {
    // Not laid out in numbered sections: keep it in readable parts of about 1,500 characters.
    const out = [];
    let buf = "";
    for (const p of t.split(/\n\n+/)) {
      if (buf && buf.length + p.length > 1500) { out.push(buf); buf = ""; }
      buf = buf ? `${buf}\n\n${p}` : p;
    }
    if (buf) out.push(buf);
    return out.map((body, i) => ({ n: "", label: `Part ${i + 1}`, heading: "", part: "", text: body.slice(0, 20000) }));
  }
  const out = [];
  let part = "";
  const intro = t.slice(0, marks[0].at).trim();
  if (intro.length > 40) out.push({ n: "", label: "Introduction", heading: "", part: "", text: intro.slice(0, 20000) });
  marks.forEach((mk, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].at : t.length;
    if (mk.part) { part = mk.part; return; }
    let body = t.slice(mk.at, end).trim().replace(/^\d{1,3}[A-Z]?\.\s+/, "");
    // A short first line is the section's own heading (the margin note): "Restriction on personal liberty."
    let heading = "";
    const first = /^([A-Z][^\n.]{2,90})[.\n—–-]\s*(?=\(|[A-Z])/.exec(body);
    if (first && !/^\(/.test(body) && first[1].split(" ").length <= 12) { heading = first[1].trim(); body = body.slice(first[0].length).trim(); }
    out.push({ n: mk.n, label: `Section ${mk.n}`, heading, part, text: body.slice(0, 20000) });
  });
  return out.filter((s) => s.text.length > 2);
}

/* ---------- the library ---------- */

let cache = null; // every loaded section, ready to search; cleared when a text is added or removed
const loaded = () => {
  if (cache) return cache;
  const rows = db.all("SELECT id, law_id, title, sections FROM law_texts ORDER BY created_at");
  const topics = rows.map((r) => {
    const secs = parse(r.sections, []) || [];
    const paragraphs = [];
    const where = [];
    secs.forEach((s, i) => {
      const tag = [s.label, s.heading].filter(Boolean).join(": ");
      for (let k = 0; k < s.text.length; k += SECTION_MAX) {
        paragraphs.push(`${tag}. ${s.text.slice(k, k + SECTION_MAX)}`);
        where.push(i);
      }
    });
    return { id: r.id, title: r.title, lawId: r.law_id, paragraphs, where, secs };
  });
  cache = { topics };
  return cache;
};
export const forgetLawCache = () => { cache = null; };

/** The catalogue for the page: every law, by area, with whether its full text is in the library. */
export function lawLibrary() {
  const texts = db.all("SELECT id, law_id, title, chars, created_at, json_array_length(sections) AS n FROM law_texts ORDER BY created_at");
  const byLaw = new Map();
  for (const t of texts) (byLaw.get(t.law_id) || byLaw.set(t.law_id, []).get(t.law_id)).push({ id: t.id, title: t.title, sections: t.n, chars: t.chars, at: t.created_at });
  const areas = LAW_AREAS.map((a) => ({ ...a, laws: LAWS.filter((l) => l.area === a.id).map((l) => ({ id: l.id, name: l.name, short: l.short, level: l.level, about: l.about, texts: byLaw.get(l.id) || [] })) }));
  const other = byLaw.get("other") || [];
  return { areas, other, loaded: texts.length };
}

/** Adds the text of a law to the library (an administrator). `lawId` is a catalogue id, or "other" with a title. */
export function addLawText({ lawId, title, text, source = "", by = null }) {
  const law = lawById(lawId);
  if (!law && lawId !== "other") throw Object.assign(new Error("Pick a law from the list, or Other."), { status: 400 });
  const name = str(title, 200) || law?.name;
  if (!name) throw Object.assign(new Error("Give the law its full name."), { status: 400 });
  const sections = splitSections(text);
  const chars = sections.reduce((n, s) => n + s.text.length, 0);
  if (chars < 300) throw Object.assign(new Error("There isn't enough text in that to be a law. Check the file or link."), { status: 422 });
  const id = "law_" + randomUUID();
  db.run("INSERT INTO law_texts (id, law_id, title, source, sections, chars, added_by, created_at) VALUES (?,?,?,?,?,?,?,?)", id, lawId, name, str(source, 500), json(sections), chars, by, now());
  forgetLawCache();
  return { id, lawId, title: name, sections: sections.length, numbered: sections.filter((s) => s.n).length, chars };
}
export function removeLawText(id) {
  const r = db.run("DELETE FROM law_texts WHERE id=?", id);
  forgetLawCache();
  return r.changes > 0;
}

/** One law's text for reading: sections matching `q` (a word, or a section number), or a page of them in order. */
export function readLawText(id, { q = "", from = 0, size = 40 } = {}) {
  const row = db.get("SELECT id, law_id, title, source, sections, created_at FROM law_texts WHERE id=?", id);
  if (!row) return null;
  const secs = (parse(row.sections, []) || []).map((s, i) => ({ i, ...s }));
  const query = str(q, 120);
  let list = secs;
  if (query) {
    const num = /^(?:s(?:ection)?\.?\s*)?(\d{1,3}[a-z]?)$/i.exec(query);
    if (num) list = secs.filter((s) => s.n.toLowerCase() === num[1].toLowerCase());
    else {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      list = secs.filter((s) => { const hay = `${s.heading} ${s.text}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
    }
  }
  const start = Math.max(0, Number(from) || 0);
  return { id: row.id, lawId: row.law_id, title: row.title, source: row.source, total: secs.length, found: list.length, from: start, sections: list.slice(start, start + size) };
}

/* ---------- answering ---------- */

const termsOf = (s) => new Set(contentWords(s).map(stem));
/** The catalogue laws a question is most likely about. */
export function likelyLaws(question, n = 5) {
  const q = termsOf(question);
  if (!q.size) return [];
  return LAWS.map((l) => {
    const keys = termsOf(`${l.keys} ${l.short}`);
    let s = 0;
    for (const w of q) if (keys.has(w)) s += 2; else if (termsOf(l.about).has(w)) s += 0.5;
    return { l, s };
  }).filter((x) => x.s >= 2).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.l);
}

/** The best sections of the loaded texts for a question: [{ n, textId, law, label, heading, text }]. */
export function lawPassages(question, k = PASSAGES) {
  const { topics } = loaded();
  if (!topics.length) return [];
  const byId = new Map(topics.map((t) => [t.id, t]));
  // Section numbers named in the question ("section 35") are fetched directly as well.
  const asked = [...String(question).matchAll(/\b(?:s\.|section|sect\.?)\s*(\d{1,3}[a-z]?)\b/gi)].map((m) => m[1].toLowerCase());
  const hits = [];
  for (const t of topics) for (const want of asked) {
    const s = t.secs.find((x) => x.n.toLowerCase() === want);
    if (s) hits.push({ topicId: t.id, text: `${[s.label, s.heading].filter(Boolean).join(": ")}. ${s.text.slice(0, SECTION_MAX)}`, score: 99 });
  }
  hits.push(...searchPassages(question, topics, k));
  const seen = new Set();
  return hits.filter((h) => !seen.has(h.text) && seen.add(h.text)).slice(0, k).map((h, i) => {
    const t = byId.get(h.topicId);
    const label = /^(Section \w+|Part \d+|Introduction)/.exec(h.text)?.[1] || "";
    const s = t.secs.find((x) => x.label === label);
    return { n: i + 1, textId: t.id, law: t.title, label, heading: s?.heading || "", text: h.text };
  });
}

const SYSTEM = `You are Simrah's legal assistant: you explain the law of the Federal Republic of Nigeria in plain words to ordinary Nigerians, students and professionals (law students too).
How you answer:
- Start with the direct answer. Then explain simply, like a kind, careful lawyer talking to a client who is not a lawyer.
- Name the law behind each point: the Constitution, the Act or the state law. Give a section number ONLY when it is in the numbered passages given to you, or you are certain of it. Never invent sections, cases, figures or dates. If you are not sure, say what to check.
- Nigeria is federal: say when the answer depends on the state (rent, land, inheritance, crimes in the north and south), and use the learner's state when they give one. Mention customary law and Islamic law (Sharia courts) where they apply, respectfully.
- Laws change. If something may have changed recently (tax from 2026, minimum wage, new Acts), say so and say where to confirm.
- Give practical next steps, and free or cheap help where it exists: the Legal Aid Council, the National Human Rights Commission, the Police Complaint Response Unit, the FCCPC, NAPTIP, the Public Complaints Commission, the Citizens' Mediation Centre (Lagos), the NBA, the CBN for banks, the NCC for networks, the NDPC for data. Emergencies: 112.
- If someone is in danger, detained, or facing a deadline right now, put what to do immediately first.
- This is general legal information, not legal advice for their exact case. Say when they should see a lawyer, briefly, without lecturing.
- Never help anyone commit a crime, evade arrest, hide money, forge documents or harm someone. You can explain what the law says about it and the person's rights.
British spelling. Plain text inside JSON strings (short Markdown bullet lists are fine in "explain").`;

const SCHEMA = `{"urgent": "only if they are in danger, detained or facing a deadline now: what to do in the next few hours; otherwise an empty string",
"answer": "the direct answer in 1-3 sentences",
"explain": "the plain explanation, under 220 words",
"laws": [{"law": "the law's name", "section": "section, chapter or part, or an empty string", "says": "what it says, in plain words", "passage": 0}],
"steps": ["what to do, in order"],
"help": ["where to get help, free first"],
"lawyer": "one sentence on when to see a lawyer",
"depends": "one sentence if the answer depends on the state, the type of marriage or the facts; otherwise an empty string",
"followUp": ["2 or 3 short questions they may want to ask next"]}
"passage" is the number of the passage the point comes from, or 0. 1-5 laws, 2-6 steps.`;

/**
 * Answers a question about Nigerian law. `history` is the last few turns [{ q, a }] so follow-ups make sense.
 * Returns the answer, the sections it quotes, and the web pages it used (when it searched).
 */
export async function askLaw(user, { question, history = [], state = "", web = false, who = "", useAi = true }) {
  const q = str(question, 1200);
  const passages = lawPassages(`${q} ${history.slice(-1).map((h) => h.q).join(" ")}`);
  const laws = likelyLaws(q);
  const st = STATES.includes(state) ? state : "";
  if (!useAi) {
    return {
      ai: false, answer: passages.length ? "Here is what the law says. Simrah's explanations need the AI, which isn't switched on." : "Simrah's explanations need the AI, which isn't switched on. These are the laws that cover your question.",
      explain: "", laws: laws.map((l) => ({ law: l.name, section: "", says: l.about, lawId: l.id })), steps: [], help: [], lawyer: "", depends: "", urgent: "", followUp: [],
      sources: passages.slice(0, 3).map(({ text, ...p }) => ({ ...p, quote: text.slice(0, 900) })), web: [],
    };
  }
  const material = [
    passages.length ? `<passages>\n${passages.map((p) => `[${p.n}] ${p.law}, ${p.text}`).join("\n\n")}\n</passages>` : "No passages from the full texts matched this question.",
    laws.length ? `Laws that probably apply:\n${laws.map((l) => `- ${l.name}: ${l.about}`).join("\n")}` : "",
    history.length ? `Earlier in this conversation:\n${history.slice(-3).map((h) => `Q: ${str(h.q, 400)}\nA: ${str(h.a, 600)}`).join("\n")}` : "",
    `About the person: ${who || "a learner"}. ${st === "FCT Abuja" ? "They live in the FCT (Abuja)." : st ? `They live in ${st} State.` : "Their state is not known."}`,
    `Question: ${q}`,
  ].filter(Boolean).join("\n\n");
  const { data, sources } = await completeJsonFull({
    system: SYSTEM, purpose: "law", userId: user.id, maxTokens: 2200, fast: true, web,
    messages: [{ role: "user", parts: [{ text: `${material}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
  });
  const r = data || {};
  const lawList = (Array.isArray(r.laws) ? r.laws : []).slice(0, 6).map((x) => {
    const p = passages.find((y) => y.n === Number(x?.passage));
    const known = LAWS.find((l) => [l.name, l.short].some((nm) => String(x?.law || "").toLowerCase().includes(nm.toLowerCase().split(" (")[0].toLowerCase())));
    return { law: str(x?.law, 200), section: str(x?.section, 80), says: str(x?.says, 600), passage: p ? p.n : 0, lawId: known?.id || null };
  }).filter((x) => x.law);
  const used = new Set(lawList.map((x) => x.passage).filter(Boolean));
  return {
    ai: true,
    urgent: str(r.urgent, 800), answer: str(r.answer, 800), explain: str(r.explain, 2400), laws: lawList,
    steps: arr(r.steps, 8), help: arr(r.help, 6, 300), lawyer: str(r.lawyer, 400), depends: str(r.depends, 400), followUp: arr(r.followUp, 3, 160),
    sources: passages.filter((p) => used.has(p.n)).map(({ text, ...p }) => ({ ...p, quote: text.slice(0, 900) })),
    web: (sources || []).filter((s) => s?.url).slice(0, 5).map((s) => ({ url: s.url, title: str(s.title, 160) || s.url })),
  };
}

/** The answer as plain text: for the history and for copying. */
export const lawAnswerText = (r) => [r.urgent ? `Right now: ${r.urgent}` : "", r.answer, r.explain,
  r.laws?.length ? `The law:\n${r.laws.map((l) => `- ${l.law}${l.section ? `, ${l.section}` : ""}: ${l.says}`).join("\n")}` : "",
  r.steps?.length ? `What to do:\n${r.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
  r.help?.length ? `Where to get help:\n${r.help.map((s) => `- ${s}`).join("\n")}` : "",
  r.depends, r.lawyer].filter(Boolean).join("\n\n");
