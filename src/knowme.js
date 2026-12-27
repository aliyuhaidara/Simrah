import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { db, json, now } from "./db.js";
import { completeJsonFull } from "./engine/ai.js";
import { readKnowMe } from "./engine/knowbrief.js";
import { persona } from "./future.js";

/*
 * v1.21 Get to know me: Simrah talks with the learner, one question at a time, about how they learn, what worries
 * them, what they love, when they study and how they like to be corrected. The answers (and a short portrait the AI
 * writes from them) go into every AI request about this learner through profileBrief, so lessons, Quick Solve, the
 * chat, marking and Simrah Law all fit the person. Asking the questions uses no AI; "Ask me more" and the portrait
 * are one AI call each. The learner can see, change and delete everything Simrah keeps.
 */

const STYLE = ["Examples and stories", "Pictures and diagrams", "Short step-by-step", "Practising with questions", "Talking it through", "Big picture first"];
export const QUESTIONS = [
  { id: "call", short: "Call me", q: "First, what would you like me to call you?", kind: "text", max: 40, ph: "e.g. Aisha, Mr Bello, Tobi" },
  { id: "why", short: "Wants help with", q: "What made you start using me? What do you most want help with right now?", kind: "text" },
  { id: "dream", short: "Dream", q: "Where do you see yourself in five years? Dream big.", kind: "text" },
  { id: "clicks", short: "Things click through", q: "Think of a time something finally clicked for you. How did it happen?", kind: "choice", options: STYLE },
  { id: "worry", short: "Worried about", q: "Which subject, topic or skill worries you most at the moment, and why?", kind: "text" },
  { id: "good", short: "Good at", q: "What are you naturally good at, in school, work or life?", kind: "text" },
  { id: "stuck", short: "When stuck", q: "When you get stuck on something hard, what do you usually do?", kind: "choice", options: ["Keep trying on my own", "Ask a friend or teacher", "Search online or watch a video", "Take a break and come back", "Move on and hope it doesn't come out"] },
  { id: "love", short: "Loves", q: "What do you love outside of studying? Football, music, cooking, business, Nollywood, games, faith, fashion… I'll use it in my examples.", kind: "text" },
  { id: "when", short: "Studies best", q: "When do you study best?", kind: "choice", options: ["Early morning", "Afternoon", "Evening", "Late at night", "Whenever I can find time"] },
  { id: "focus", short: "Focus span", q: "How long can you focus before you need a break?", kind: "choice", options: ["10 to 15 minutes", "About 25 to 30 minutes", "45 minutes to an hour", "More than an hour"] },
  { id: "exams", short: "Feels about exams", q: "Be honest: how do you feel about exams and tests?", kind: "choice", options: ["Confident", "A little nervous", "Very anxious", "I try not to think about them"] },
  { id: "correct", short: "Correct me", q: "When you get something wrong, how should I tell you?", kind: "choice", options: ["Straight to the point", "Gently, with encouragement", "Ask me questions so I find it myself"] },
  { id: "length", short: "Answers", q: "Do you like short answers or full explanations?", kind: "choice", options: ["Short and quick", "Somewhere in between", "Full detail, every step"] },
  { id: "language", short: "Most comfortable in", q: "Which language are you most comfortable in?", kind: "choice", options: ["English", "Hausa", "Yoruba", "Igbo", "Igala", "Nigerian Pidgin", "Another language"] },
  { id: "data", short: "Uses Simrah on", q: "How do you mostly use me?", kind: "choice", options: ["A phone, with little data", "A phone, with good data", "A laptop or computer", "A shared or family phone"] },
  { id: "keepgoing", short: "Keeps going because", q: "What keeps you going when studying gets hard?", kind: "text" },
  { id: "life", short: "Life to keep in mind", q: "Is there anything about your life I should keep in mind? Work shifts, family duties, health, faith, a long journey to school… Only if you want to share.", kind: "text", optional: true },
  { id: "anything", short: "Also said", q: "Last one: anything else you'd like me to know about you?", kind: "text", optional: true },
];
// v1.58 more than studies: life questions for everyone, and the deen for learners who chose Islam.
export const LIFE_QUESTIONS = [
  { id: "goodday", short: "A good day is", q: "Away from studies: what does a really good day look like for you?", kind: "text" },
  { id: "people", short: "Important people", q: "Who are the most important people in your life right now?", kind: "text", optional: true },
  { id: "change", short: "Wants to change", q: "What's one thing you'd like to change in your life this year, not only in your studies?", kind: "text" },
  { id: "unwind", short: "Unwinds by", q: "When you're tired or stressed, what helps you feel better?", kind: "choice", options: ["Talking to someone", "Prayer and dhikr", "Sleep and rest", "Music or a film", "Being outside or exercise", "Being alone for a while"] },
];
export const DEEN_QUESTIONS = [
  { id: "deen_where", short: "With the deen", q: "How would you describe where you are with your deen right now?", kind: "choice", options: ["Just starting or coming back", "I know the basics", "Practising and want to grow", "I've studied with a teacher"] },
  { id: "deen_salah", short: "Prayer", q: "How is your salah these days? Be honest, there's no judgement here.", kind: "choice", options: ["Working on praying all five", "All five, sometimes late", "All five on time", "The five and the sunnah prayers"] },
  { id: "deen_quran", short: "Qur'an", q: "And the Qur'an: where are you with reading it?", kind: "choice", options: ["I can't read Arabic yet", "I read slowly", "I read well", "I'm memorising"] },
  { id: "deen_madhhab", short: "School of fiqh", q: "Which school of fiqh do you follow?", kind: "choice", options: ["Maliki", "Hanafi", "Shafi'i", "Hanbali", "I'm not sure"] },
  { id: "deen_goal", short: "Deen goal", q: "What would you most like to grow in, in your deen?", kind: "text", ph: "e.g. Praying Fajr on time, memorising Juz 'Amma, being patient at home" },
  { id: "deen_hard", short: "Finds hard in the deen", q: "What do you find hardest about practising?", kind: "choice", options: ["Finding time", "Staying consistent", "Understanding the Arabic", "People around me", "Questions or doubts", "No teacher near me"], optional: true },
  { id: "deen_home", short: "Home life", q: "Your home life, so my advice fits: are you single, married, a parent?", kind: "choice", options: ["Single", "Married", "Married with children", "A single parent", "Prefer not to say"], optional: true },
  { id: "deen_habit", short: "Good habit", q: "Is there a good habit you already have, that I can help you keep? Morning azkar, Friday Kahf, sadaqah…", kind: "text", optional: true },
];
const isMuslim = (user) => {
  const p = typeof user?.profile === "string" ? (() => { try { return JSON.parse(user.profile); } catch { return {}; } })() : user?.profile || {};
  return p.religion === "islam";
};
/** The questions this learner is asked: the study ones, life, and the deen for Muslims (v1.58). */
export const questionsFor = (user) => [...QUESTIONS, ...LIFE_QUESTIONS, ...(isMuslim(user) ? DEEN_QUESTIONS : [])];
const BY_ID = Object.fromEntries([...QUESTIONS, ...LIFE_QUESTIONS, ...DEEN_QUESTIONS].map((q) => [q.id, q]));
const clip = (v, n) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, n) : "");

// Short, varied replies so the conversation feels like one, without an AI call per answer.
const REPLIES = {
  call: (a) => `Lovely to meet you properly, ${a}!`,
  why: () => "Thank you. That's exactly what I'll focus on with you.",
  dream: () => "I love that. I'll keep it in mind every time we study: each lesson is a step towards it.",
  clicks: (a) => `Noted: ${a.toLowerCase()}. I'll explain things that way first.`,
  worry: () => "Thank you for telling me. We'll take it slowly, and I'll check you really understand before moving on.",
  good: () => "Brilliant. I'll build on that and use it to help with the harder parts.",
  stuck: () => "Good to know. When you're stuck, I'll give you a hint first, then the full answer if you need it.",
  love: () => "Nice! Expect a few examples from that world in your lessons.",
  when: (a) => `${a} it is. I'll suggest study sessions around then.`,
  focus: (a) => `Got it, ${a.toLowerCase()}. I'll keep sessions to that size, with breaks.`,
  exams: (a) => (/anxious|not to think/i.test(a) ? "That's very normal. We'll practise little and often, so exam day feels familiar, not scary." : "Great. We'll keep that confidence up with regular practice."),
  correct: (a) => `I'll correct you ${/straight/i.test(a) ? "straight to the point" : /gently/i.test(a) ? "gently, and tell you what you got right too" : "by asking questions that lead you to the answer"}.`,
  length: (a) => (/short/i.test(a) ? "Short and quick, the key point first." : /full/i.test(a) ? "Full detail, every step, no skipping." : "Balanced: the main point, then enough detail to really get it."),
  language: (a) => (a === "English" ? "English it is." : `I'll explain in simple English, and you can always write to me in ${a === "Another language" ? "your language" : a}; I'll answer the same way.`),
  data: (a) => (/little data|shared/i.test(a) ? "I'll keep things light: shorter pages, fewer pictures, and offline study where I can." : "Perfect."),
  keepgoing: () => "Hold on to that. I'll remind you of it on the hard days.",
  life: () => "Thank you for trusting me with that. I'll plan around it.",
  anything: () => "Thank you. I know you much better now.",
  goodday: () => "That sounds lovely. I'll help you have more days like that.",
  people: () => "Thank you for telling me who matters to you.",
  change: () => "Let's work on that together, a little at a time.",
  unwind: (a) => `Good to know. On hard days I'll remind you: ${a.toLowerCase()}.`,
  deen_where: () => "Thank you. Every step towards Allah counts, and I'll meet you where you are.",
  deen_salah: (a) => (/working|late/i.test(a) ? "May Allah make it easy. I'll help you build it up gently, one prayer at a time." : "MashaAllah. I'll help you keep it, and grow in khushu'."),
  deen_quran: (a) => (/can't/i.test(a) ? "We'll start with the letters, step by step. It's never too late." : "MashaAllah. I'll keep the Qur'an close in our lessons."),
  deen_madhhab: (a) => (/not sure/i.test(a) ? "That's fine. I'll give the Maliki view first, as most people here follow it, and mention the others." : `I'll give the ${a} view first.`),
  deen_goal: () => "In sha' Allah, we'll work on that together.",
  deen_hard: () => "You're not alone in that. I'll keep it in mind and help where I can.",
  deen_home: () => "Thank you. I'll keep my advice fitting your home.",
  deen_habit: () => "MashaAllah! I'll help you keep it.",
};
const skipReply = () => "No problem, we can skip that one.";

function store(userId, k) {
  db.run("UPDATE users SET knowme=? WHERE id=?", json({ answers: k.answers, extra: k.extra, portrait: k.portrait, updatedAt: now() }), userId);
}
const fresh = (userId) => readKnowMe(db.get("SELECT knowme FROM users WHERE id=?", userId));

/** Every question (the built-in ones, then any Simrah added with "Ask me more"), with the learner's answers. */
export function knowState(user) {
  const k = readKnowMe(user);
  const base = questionsFor(user);
  const all = [...base, ...k.extra.map((x) => ({ ...x, kind: "text", ai: true }))];
  const items = all.map((q) => ({ id: q.id, q: q.q, short: q.short || "", kind: q.kind, options: q.options || null, ph: q.ph || "", optional: !!q.optional, ai: !!q.ai, why: q.why || "", answer: k.answers[q.id]?.a ?? null, skipped: !!k.answers[q.id]?.skipped, at: k.answers[q.id]?.at || null }));
  const answered = items.filter((q) => q.answer).length;
  const next = items.find((q) => q.answer === null && !q.skipped) || null;
  return { items, answered, total: items.length, next: next?.id || null, portrait: k.portrait, updatedAt: k.updatedAt, percent: Math.min(100, Math.round((answered / Math.max(1, base.length)) * 100)) };
}

/** Saves one answer (or a skip) and gives Simrah's reply and the next question. */
export function answer(user, id, value, { skip = false } = {}) {
  const k = fresh(user.id);
  const q = BY_ID[id] || k.extra.find((x) => x.id === id);
  if (!q) throw Object.assign(new Error("That question isn't there any more."), { status: 404 });
  let a = clip(String(value ?? ""), q.max || 600);
  if (!skip && q.kind === "choice" && a && !q.options.includes(a)) a = clip(a, 120); // "Other" typed in: kept as said
  if (!skip && !a) throw Object.assign(new Error("Type an answer, or skip this one."), { status: 400 });
  k.answers[id] = skip ? { q: q.q, short: q.short || "", skipped: true, at: now() } : { q: q.q, short: q.short || "", a, at: now() };
  store(user.id, k);
  const state = knowState({ knowme: json({ ...k }), profile: user.profile });
  return { reply: skip ? skipReply() : (REPLIES[id] || (() => "Thank you, that helps."))(a), ...state };
}

export function forget(user, id = null) {
  if (!id) { db.run("UPDATE users SET knowme=NULL WHERE id=?", user.id); return knowState({ profile: user.profile }); }
  const k = fresh(user.id);
  delete k.answers[id];
  k.extra = k.extra.filter((x) => x.id !== id);
  store(user.id, k);
  return knowState({ knowme: json(k), profile: user.profile });
}

/** A portrait without the AI: the answers, put into sentences. */
function plainPortrait(k) {
  const a = (id) => k.answers[id]?.a;
  const s = [];
  if (a("why")) s.push(`Wants help with: ${a("why")}.`);
  if (a("dream")) s.push(`Dream: ${a("dream")}.`);
  if (a("worry")) s.push(`Worried about: ${a("worry")}.`);
  if (a("good")) s.push(`Good at: ${a("good")}.`);
  if (a("love")) s.push(`Loves: ${a("love")}.`);
  if (a("change")) s.push(`Wants to change this year: ${a("change")}.`);
  if (a("deen_where")) s.push(`With the deen: ${a("deen_where").toLowerCase()}${a("deen_salah") ? `; prayer: ${a("deen_salah").toLowerCase()}` : ""}${a("deen_quran") ? `; Qur'an: ${a("deen_quran").toLowerCase()}` : ""}.`);
  const teach = [
    a("clicks") && `Explain through ${a("clicks").toLowerCase()} first`,
    a("correct") && `Correct them: ${a("correct").toLowerCase()}`,
    a("length") && `Answers: ${a("length").toLowerCase()}`,
    a("focus") && `Keep sessions to ${a("focus").toLowerCase()}`,
    a("when") && `Studies best: ${a("when").toLowerCase()}`,
    a("exams") && /anxious|not to think/i.test(a("exams")) && "Exams make them anxious: practise little and often, and reassure",
    a("language") && a("language") !== "English" && `Most comfortable in ${a("language")}`,
    a("data") && /little data|shared/i.test(a("data")) && "Little data: keep things light",
    a("love") && `Use examples from: ${a("love")}`,
    a("deen_madhhab") && !/not sure/i.test(a("deen_madhhab")) && `Give the ${a("deen_madhhab")} view first`,
    a("deen_goal") && `Help them grow in: ${a("deen_goal")}`,
  ].filter(Boolean);
  return { summary: s.join(" ").slice(0, 900), teach: teach.slice(0, 8), promises: [], engine: "builtin", at: now() };
}

/** Writes (or rewrites) Simrah's portrait of the learner from their answers. */
export async function buildPortrait(user, { useAi }) {
  const k = fresh(user.id);
  const said = Object.values(k.answers).filter((x) => x?.a);
  if (said.length < 3) throw Object.assign(new Error("Answer a few more questions first, so I have something to go on."), { status: 400 });
  let portrait = plainPortrait(k);
  if (useAi) {
    const who = persona(user).label;
    const { data } = await completeJsonFull({
      purpose: "knowme-portrait", userId: user.id, fast: true, maxTokens: 1500,
      system: `You are ${config.assistantName}, a personal AI tutor and companion for Nigerian learners. From a learner's answers to your get-to-know-you questions, write how you will teach and support them, in their studies, their life and (if they are Muslim and told you about it) their deen. Warm, specific, never judgemental, never invent facts. British spelling. Plain text inside JSON strings.`,
      messages: [{ role: "user", parts: [{ text: `The learner is ${who}. Their answers:\n${said.map((x) => `- ${x.q} → ${x.a}`).join("\n")}\n\nReturn ONLY JSON: {"summary": "3–4 sentences describing this learner for yourself: who they are, what drives them, what worries them, how they learn", "teach": ["5–8 short, concrete rules for teaching and supporting this person (e.g. 'Start with a football example', 'Keep sessions to 25 minutes')"], "promises": ["3 short promises to the learner, in the first person, e.g. 'I'll keep lessons short because you study after work'"]}` }] }],
    });
    const list = (v, n) => (Array.isArray(v) ? v : []).map((x) => clip(String(x || ""), 200)).filter(Boolean).slice(0, n);
    if (data?.summary) portrait = { summary: clip(data.summary, 900), teach: list(data.teach, 8), promises: list(data.promises, 4), engine: "ai", at: now() };
  }
  k.portrait = portrait;
  store(user.id, k);
  return knowState({ knowme: json(k), profile: user.profile });
}

/** "Ask me more": the AI asks up to three deeper questions, built on what the learner has said so far. */
export async function moreQuestions(user) {
  const k = fresh(user.id);
  const said = Object.values(k.answers).filter((x) => x?.a);
  if (said.length < 4) throw Object.assign(new Error("Answer a few of my questions first, then I'll ask you more."), { status: 400 });
  if (k.extra.filter((x) => !k.answers[x.id]).length >= 3) throw Object.assign(new Error("Answer the questions I already asked first."), { status: 400 });
  const { data } = await completeJsonFull({
    purpose: "knowme", userId: user.id, fast: true, maxTokens: 900,
    system: `You are ${config.assistantName}, a caring AI tutor getting to know a Nigerian learner so you can help them better. Ask natural, kind questions, one idea each, never about money, passwords, exact addresses or anything intrusive.`,
    messages: [{ role: "user", parts: [{ text: `The learner is ${persona(user).label}. What they've told you:\n${said.map((x) => `- ${x.q} → ${x.a}`).join("\n")}\n${k.extra.length ? `Questions you already asked: ${k.extra.map((x) => x.q).join(" | ")}\n` : ""}\nReturn ONLY JSON: {"questions": [{"q": "a follow-up question that goes deeper into something they said (max 25 words)", "short": "2–4 word label", "why": "one short sentence: how the answer will help you help them"}]} with exactly 3 questions.` }] }],
  });
  const add = (Array.isArray(data?.questions) ? data.questions : []).map((x) => ({ id: "ai_" + randomUUID().slice(0, 8), q: clip(String(x?.q || ""), 200), short: clip(String(x?.short || ""), 40), why: clip(String(x?.why || ""), 160) })).filter((x) => x.q.length > 8).slice(0, 3);
  if (!add.length) throw Object.assign(new Error("I couldn't think of good questions just now. Try again in a moment."), { status: 503 });
  k.extra = [...k.extra, ...add].slice(-15);
  store(user.id, k);
  return knowState({ knowme: json(k), profile: user.profile });
}
