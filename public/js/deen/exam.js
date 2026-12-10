// v1.49 every lesson of Deen Academy ends with an exam that must be passed (PASS per cent or more) before the lesson
// counts: the courses, the Knowledge Library, the books, and the Nikah and Usrah sessions (each member takes it on their
// own after the session). A lesson not passed can be retaken; the best score is kept. Shared by the server and browser.

export const PASS = 60;
export const passed = (score) => score != null && Number(score) >= PASS;

/** A small seeded random, so a session's exam is the same every time it is opened. */
export function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const firstSentence = (t) => { const s = String(t || "").trim(); const m = s.match(/^.{20,}?[.!?](\s|$)/); return (m ? m[0] : s).trim(); };
/** A question with the right answer and three others drawn from the pool, in a shuffled order. */
export function choice(q, right, pool, rand, why = "") {
  const others = [...new Set(pool.filter((x) => x && x !== right))];
  const picked = [];
  while (others.length && picked.length < 3) picked.push(others.splice(Math.floor(rand() * others.length), 1)[0]);
  if (!right || picked.length < 2) return null;
  const o = [right, ...picked];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return { q, o, a: o.indexOf(right), why };
}

/** The exam for a Nikah or Usrah session: what it teaches, its words, its source and its du'a. */
export function sessionExam(s, list) {
  const rand = rng(s.id);
  const others = list.filter((x) => x.id !== s.id);
  return [
    choice("What did this session teach?", firstSentence(s.learn), others.map((x) => firstSentence(x.learn)), rand, firstSentence(s.learn)),
    choice("Which words did the session begin with?", s.text, others.map((x) => x.text), rand, `${s.text} (${s.ref})`),
    choice("Where are those words from?", s.ref, others.map((x) => x.ref), rand, `The session's words are from ${s.ref}.`),
    s.dua?.en ? choice("Which du'a closed the session?", s.dua.en, others.map((x) => x.dua?.en), rand, `${s.dua.en} (${s.dua.src || ""})`.replace(/ \(\)$/, "")) : null,
  ].filter(Boolean);
}

/** A session as a lesson for the lesson player: the teaching to read again, then its exam. */
export function sessionLesson(s, list, kind) {
  return {
    id: s.id, title: s.title, mins: 4, intro: "Read the session's teaching again, then take its exam. You need " + PASS + "% to pass.",
    cards: [
      { h: "The words", t: `“${s.text}”\n${s.ref}` },
      { h: "What it teaches", t: s.learn },
      { h: kind === "couple" ? "For the husband and the wife" : "For each of you", t: (kind === "couple" ? ["husband", "wife"] : ["father", "mother", "son", "daughter"]).filter((r) => s[r]).map((r) => `${r[0].toUpperCase()}${r.slice(1)}: ${s[r]}`).join("\n\n") },
    ].filter((c) => c.t),
    evidence: [], practice: s.activity ? [s.activity] : [], views: "", scholar: "",
    quiz: sessionExam(s, list),
  };
}
