// v1.24.1 Deen Academy year: a small helper so each month's lessons stay short to write and easy to check.
// L(id, title, cards, quiz, refs): cards are [heading, text]; quiz items are [question, right answer, [wrong answers], why].
// The right answer's place among the options is fixed per question (not always first), so it's the same for everyone.

const hash = (s) => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
const words = (s) => String(s).split(/\s+/).filter(Boolean).length;

export function L(id, title, cards, quiz, refs = []) {
  const n = cards.reduce((a, [h, t]) => a + words(h) + words(t), 0) + quiz.reduce((a, [q, r, w]) => a + words(q) + words(r) + w.reduce((b, x) => b + words(x), 0), 0);
  return {
    id, title, mins: Math.max(3, Math.round(n / 110) + 1),
    cards: cards.map(([h, t]) => ({ h, t })),
    quiz: quiz.map(([q, right, wrong, why]) => {
      const at = hash(id + q) % (wrong.length + 1);
      const o = [...wrong];
      o.splice(at, 0, right);
      return { q, o, a: at, why };
    }),
    refs,
  };
}
