// v3.4 Simrah's own reasoning: a question told in words is worked out step by step, on the phone or the server, with no AI
// and no internet. If any number in the question was not understood, she says nothing here rather than guess.
import { tidy } from "./say.js";
import { look, SUMS } from "./sums.js";
import { MATHS } from "./maths.js";
import { LOGIC } from "./logic.js";
import { skill } from "./skills.js";
import { CHAIN } from "./chain.js";
import { algebra } from "./algebra.js";
import { EXTRA } from "./more.js";

const by = (l) => new Map(l), M = by(MATHS), S = by(SUMS), L = by(LOGIC), C = by([...CHAIN, ["algebra", algebra], ...EXTRA]);
const ORDER = [["odd", C], ["algebra", C], ["dates", L], ["ranking", L], ["logic", L], ["ages", L], ["units", M], ["order", M], ["bill", C], ["averages", M], ["whole numbers", M], ["sequence", M], ["both", C], ["shape", M], ["forms", M], ["chance", M], ["zakat", C], ["clock", C], ["of of", C], ["angles", C], ["afford", C], ["counting", C], ["height", C], ["ratio", C], ["books", C], ["together", C], ["need", C], ["periodic", C], ["share", C], ["trade", C], ["missing", C], ["budget", C], ["back average", C], ["fill", C], ["same speed", C], ["groups", C], ["related", C], ["skill"], ["interest", S], ["tax", S], ["saving", S], ["percentage", S], ["proportion", S], ["travel", S], ["price", S], ["two-numbers", S], ["story", S], ["fraction", C], ["equation", M], ["sum", M]];
const MORE = { averages: ["Find the median of the same numbers", "What is standard deviation?"], shape: ["Explain the formula"], equation: ["Solve another: 3x − 7 = 14"], interest: ["What if it is compound interest?"], travel: ["What is the difference between speed and velocity?"] };

/** → { md, how, q } or null. `skills` are the formulas an administrator taught her. */
export function reason(text, { now = new Date(), skills = [], loud = false } = {}) {
  const raw = String(text || ""); if (!raw.trim() || raw.length > 600 || /\n.*\n.*\n/.test(raw)) return null;
  const t = tidy(raw), q = look(t); if (!t) return null;
  if (/^(?:write|draft|compose|make|create|generate|translate|summari[sz]e|remind|set|open|send|call)\b/.test(t) && !/^(?:write|make) .*\b(words|roman|fraction|decimal|percent|subject|standard form)/.test(t)) return null;
  for (const [id, map] of ORDER) {
    let r = null; try { r = id === "skill" ? skill(q, skills) : map.get(id)(q, now); } catch (e) { if (loud) throw e; r = null; }
    if (r && (r.used === -1 || r.used === q.nums.length) && !/NaN|undefined|Infinity|not a number/.test(r.md)) return { md: r.md, how: r.skill ? `skill: ${r.skill}` : id, q: t, followups: MORE[id] || [] };
  }
  return null;
}
