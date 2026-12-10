// v1.52 the interactive steps of a Deen Academy lesson, made from its own cards (no AI, so every lesson has them).
// The lesson player (views/deenKnowledge.js) shows them; this file has no browser code so the server tests can run it.
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sentences = (t) => String(t || "").replace(/\s+/g, " ").match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) || [];
const STOP = new Set(["the", "and", "of", "a", "an", "in", "on", "to", "for", "is", "its", "what", "how", "why", "with", "your", "you", "from", "who", "when", "this", "that", "are", "be", "by", "or", "as", "at"]);
/** Hides the words of the card's heading in a sentence from it, so the check asks for understanding, not spotting. */
function mask(text, heading) {
  const words = String(heading).toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));
  let out = text;
  for (const w of words) out = out.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\w*`, "giu"), "____");
  return out.replace(/(____\s*){2,}/g, "____ ");
}
const clipText = (s, n) => (s.length > n ? s.slice(0, s.lastIndexOf(" ", n - 1) > n * 0.6 ? s.lastIndexOf(" ", n - 1) : n - 1) + "…" : s);
/** The sentence of a card that best explains it: not too short, and not mostly the heading. */
function keyLine(c, n = 170) {
  const ss = sentences(c.t).filter((x) => x.length >= 40);
  const best = ss.find((x) => mask(x, c.h) === x) || ss[0] || c.t;
  return clipText(mask(best, c.h), n);
}
export function lessonSteps(l) {
  const cards = l.cards || [];
  // A hadith book's cards are headed by their numbers, and two cards with the same heading can't be told apart.
  const distinct = new Set(cards.map((c) => c.h.trim().toLowerCase())).size === cards.length;
  const interactive = l.kind !== "hadith" && distinct && cards.length >= 2 && !cards.every((c) => /^[\p{L} '-]*\d+[\d:–-]*$/u.test(c.h.trim()));
  const steps = [{ t: "intro" }];
  // v1.53 a full lesson opens with a real situation and a question to reason about first.
  if (l.hook || l.predict) steps.push({ t: "hook" });
  cards.forEach((c, k) => {
    steps.push({ t: "card", k });
    // A check after every second card (not after the last: the matching comes then), on the two just read.
    if (interactive && k % 2 === 1 && k < cards.length - 1) {
      const from = Math.random() < 0.5 ? k : k - 1;
      // The other options: the cards already read first, then the lesson's later ideas, up to four in all.
      const others = (list) => shuffle(list.map((x) => x.h).filter((x) => x !== cards[from].h));
      const pool = [...others(cards.slice(0, k + 1)), ...others(cards.slice(k + 1))].slice(0, 3);
      const o = shuffle([cards[from].h, ...pool]);
      steps.push({ t: "check", from, q: keyLine(cards[from]), o, a: o.indexOf(cards[from].h) });
    }
  });
  // A full lesson matches its key terms to their meanings; a short one its ideas to the lines that explain them.
  if (l.terms?.length >= 3) steps.push({ t: "match", pairs: shuffle(l.terms).slice(0, 5).map((x) => ({ h: x.term, t: x.def })) });
  else if (interactive && cards.length >= 3) steps.push({ t: "match", pairs: shuffle(cards).slice(0, 5).map((c) => ({ h: c.h, t: keyLine(c, 130) })) });
  if (l.cases?.length) l.cases.forEach((c, i) => { if (c.s && c.o?.length >= 2) steps.push({ t: "case", i }); });
  else if (l.case?.s && l.case.o?.length >= 2) steps.push({ t: "case", i: -1 });
  if (l.traps?.length) steps.push({ t: "traps" });
  // The evidence step only when there is something on it (the school's own lessons may have none).
  if (l.evidence?.length || l.practice?.length || l.views || l.scholar || l.read || l.surah) steps.push({ t: "evidence" });
  if (l.teach?.prompt) steps.push({ t: "teach" });
  // v1.55 an academy lesson: what it asks of each of them, questions to talk over, an activity and a du'a
  if (l.together && (l.together.discuss?.length || l.together.activity || Object.keys(l.together.roles || {}).length)) steps.push({ t: "together" });
  if ((l.quiz?.length || l.examSize) && cards.length >= 2) steps.push({ t: "recall" });
  return steps;
}

/** What a step is called on the lesson's map. */
export const STEP_NAMES = { intro: "Introduction", hook: "Opening", card: "Card", check: "Check", match: "Matching", case: "A case", traps: "Misunderstandings", evidence: "Evidence", teach: "Teach it back", together: "Together", recall: "Recall", exam: "Exam" };
/** The question shown before a card's explanation, so the learner thinks first. */
export function thinkFirst(c) {
  const hd = String(c.h).trim();
  const short = hd.split(/\s+/).length <= 4 && !/[?:]/.test(hd);
  return hd.endsWith("?") ? hd : short ? `What do you already know about “${hd}”? Answer in your head, then read on.` : `“${hd}”: what do you expect this to say? Answer in your head, then read on.`;
}
