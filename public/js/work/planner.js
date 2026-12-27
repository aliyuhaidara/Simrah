// v2.59 Turning one message into tasks, without the AI (v3.6 shared by the server's engine and the chat on the phone). A message with a list ("1. … 2. …", bullets, one job
// per line) or several jobs in a sentence ("convert 5 km to miles and count the words in this, then write a thank-you
// note") becomes separate tasks that run at the same time. Splitting is deliberately cautious: text pasted for a job
// ("sort these lines:" followed by lines) stays in one piece, and a sentence is only cut where each side is a job.

const clip = (v, n) => String(v ?? "").slice(0, n);

const VERBS = "develop|set up|setup|put together|produce|compile|split|save|turn|put|calculate|compute|convert|count|write|draft|compose|summari[sz]e|translate|find|list|make|create|generate|explain|compare|check|sort|extract|format|give|tell|work out|add|subtract|increase|decrease|reduce|remove|clean|tidy|rewrite|proofread|edit|plan|outline|suggest|recommend|prepare|build|design|describe|define|analy[sz]e|review|research|look up|search|schedule|remind|roll|flip|pick|hash|encode|decode|loan|vat|what|how|when|where|who|why|which|is|are|can|does|do|should|will";
const TASKY = new RegExp(`^(?:and\\s+|then\\s+|also\\s+|please\\s+|next\\s+)*(?:${VERBS})\\b`, "i");
const BULLET = /^\s*(?:[-*•–]|\d{1,2}[.)]|\(\d{1,2}\)|[a-z][.)])\s+(\S.*)$/;

/** A job that points back at the one before it ("then make it shorter"): it must wait for that one's answer. */
const OWN_TEXT = /^[^:\n]{3,60}[:：]\s*["“]?[\s\S]{25,}$/; // v3.4 "Summarise this: …" brings its own text
const POINTS_BACK = /^(?:and\s+|then\s+|also\s+)?(?:(?:make|turn|put|convert|translate|summari[sz]e|shorten|expand|rewrite|format|sort|send|save|improve|polish)\s+(?:it|that|this|them|those|these)\b|(?:it|that|this|them)\b)|\b(?:the above|the result|the previous (?:answer|one|result)|the answer above|from (?:step|task) \d+|the (?:total|sum|answer|figure|amount|difference|outcome|new (?:price|amount|total)))\b/i;

/** A line that starts like a question is a job of its own ("what is 15% of 2400", "how many days until…"). */
const ASKY = /^(?:and\s+|then\s+|also\s+|please\s+)*(?:what|what's|whats|how|who|when|where|why|which|is|are|can|could|does|do|will)\b/i;

const label = (t) => { const s = String(t).replace(/\s+/g, " ").trim(); return s.length > 72 ? `${s.slice(0, 69).trimEnd()}…` : s; };

/**
 * → [{ id, text, label, after }]. `after` is the id of the task this one waits for ("" when it can start at once).
 * `max` caps the number of tasks.
 */
export function splitTasks(message, { max = 10, isJob = null } = {}) {
  const text = clip(message, 12_000).replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  const make = (parts) => {
    const clean = parts.map((p) => p.replace(/^\s*(?:and|then|also|next)\s+/i, "").replace(/[;,]\s*$/, "").trim()).filter((p) => p.length >= 3).slice(0, Math.max(1, max));
    return clean.map((p, i, a) => ({ id: `t${i + 1}`, text: p, label: label(p), after: i > 0 && POINTS_BACK.test(p) && !OWN_TEXT.test(p) ? a.length && `t${i}` : "" }));
  };
  // text handed over for a job stays whole: a fenced block, or a colon followed by a line break and more than one line
  const subject = /```/.test(text) || /:\s*\n[\s\S]*\S[\s\S]*\n/.test(text);

  // 1. an explicit list
  const lines = text.split("\n");
  const items = [];
  let cur = null, intro = [];
  for (const line of lines) {
    const m = BULLET.exec(line);
    if (m) { if (cur) items.push(cur); cur = m[1].trim(); }
    else if (cur && line.trim() && /^\s{2,}\S/.test(line)) cur += ` ${line.trim()}`; // a wrapped item
    else if (line.trim()) { if (cur) { items.push(cur); cur = null; } intro.push(line.trim()); }
  }
  if (cur) items.push(cur);
  if (items.length >= 2 && !/```/.test(text)) {
    // "Do these:" before the list is only a heading; any other line before or after it is a task of its own
    const extra = intro.filter((l) => !/^(?:please\s+)?(?:do|run|handle|help with|complete|finish|work on|here (?:are|is)|these|the following|my tasks|tasks)\b[^.?!]{0,60}[:：]?\s*$/i.test(l));
    return make([...extra.filter((l) => TASKY.test(l)), ...items]);
  }

  if (subject) return make([text]);

  // 2. one job per line (a line is a job when it starts like one, is a question, or one of Simrah's own tools recognises it)
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  const jobLine = (l) => TASKY.test(l) || ASKY.test(l) || /\?\s*$/.test(l) || !!(isJob && isJob(l));
  if (nonEmpty.length >= 2 && nonEmpty.every((l) => l.length <= 400 && jobLine(l))) return make(nonEmpty);

  // 3. several jobs in a sentence: split only where every part is a job of its own
  if (text.length <= 1500) {
    // a semicolon between jobs is a clear break
    const semi = text.split(/\s*;\s+/).map((p) => p.trim()).filter(Boolean);
    if (semi.length >= 2 && semi.every((p) => p.length >= 6 && p.length <= 400)) return make(semi);
    const sep = /(?<=[.?!])\s+(?=[A-Z])|,?\s+and then\s+|,?\s+then\s+|,\s+and\s+(?=[a-z])|\s+and\s+(?=(?:also\s+|please\s+)?(?:calculate|compute|convert|count|write|draft|summari[sz]e|translate|find|list|make|create|generate|explain|compare|check|sort|extract|format|give me|tell me|work out|what(?:'s| is)|how (?:many|much|do|does)|roll|flip|hash)\b)/i;
    const parts = text.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2 && parts.every((p) => p.length >= 6 && jobLine(p))) return make(parts);
  }
  return make([text]);
}

/** Does this task need what an earlier task produced? */
export const pointsBack = (text) => POINTS_BACK.test(String(text || "").trim());

/**
 * Which tasks can start together: tasks that wait for another are chained behind it ("lanes"). Returns an array of
 * lanes; each lane is an array of tasks that run one after another, and the lanes run side by side.
 */
export function lanesOf(tasks) {
  const lane = new Map(), lanes = [];
  for (const t of tasks) {
    if (t.after && lane.has(t.after)) { const l = lane.get(t.after); l.push(t); lane.set(t.id, l); }
    else { const l = [t]; lanes.push(l); lane.set(t.id, l); }
  }
  return lanes;
}

/** v3.6 A part that only finishes the one before it ("give examples", "and explain why") belongs to the same answer. */
const LEANS = /^(?:(?:and|then|also|please)\s+)*(?:give|show|add|include|list|state|provide|use)\s+(?:me\s+)?(?:an?\s+|some\s+|\w+\s+)?(?:examples?|reasons?|steps?|workings?|details?|diagrams?|references?)\b|^(?:(?:and|then|also|please)\s+)*(?:explain|say|tell me|show(?: me)?)\s+(?:why|how|your)\b|\b(?:it|its|them|they|their|these|those|each|both|same|above|such)\b/i;
/**
 * v3.6 One chat for everything: is this message several separate jobs? Returns them, or [] when it is one question.
 * It is stricter than splitTasks, because nobody pressed a "Work" button: a pasted list of names, a two-part question or
 * "explain X and give examples" stays one message. A list, or one job per line, counts when most of its lines are jobs.
 */
export function severalJobs(message, { max = 20, isJob = null } = {}) {
  const text = clip(message, 12_000).replace(/\r\n?/g, "\n").trim(), tasks = splitTasks(text, { max, isJob }); if (tasks.length < 2) return [];
  const job = (t) => TASKY.test(t) || ASKY.test(t) || /\?\s*$/.test(t) || !!(isJob && isJob(t)), jobs = tasks.filter((t) => job(t.text));
  if (text.split("\n").filter((l) => l.trim()).length > 1) return jobs.length > 1 && jobs.length >= tasks.length * 0.7 ? tasks : [];
  const whole = (t) => { const w = t.split(/\s+/).length; return ASKY.test(t) ? /\?$/.test(t) && w > 3 : TASKY.test(t) && w > 2; }; // two full questions, or jobs that start with a verb
  return tasks.every((t) => whole(t.text)) && tasks.slice(1).every((t) => !LEANS.test(t.text)) ? tasks : [];
}
