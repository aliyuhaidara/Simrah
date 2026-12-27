// v2.93 How ready someone is for an exam. The same sums run on the server and in the tests; the page explains them in words.
//   a topic: a quarter from its lessons, three quarters from answers. Only the latest try at each question counts, older
//   answers count less, and it takes 8 questions before a topic can be full.
//   a paper: its topics by the syllabus's own weights, then a third from the latest timed mock once there is one.
export const NEED = 8, HALF_DAYS = 45, MOCK_DAYS = 60;
const days = (from, to) => Math.max(0, (Date.parse(to) - Date.parse(from)) / 864e5);
/** answers: [{question, score 0..1, at}] for one topic; at = now as an ISO time. → 0..1 */
export function mastery(answers, at) {
  const latest = new Map(); for (const a of answers) { const b = latest.get(a.question); if (!b || b.at <= a.at) latest.set(a.question, a); }
  let sum = 0, all = 0; for (const a of latest.values()) { const w = 0.5 ** (days(a.at, at) / HALF_DAYS); sum += w * a.score; all += w; }
  return all ? (sum / all) * Math.min(1, latest.size / NEED) : 0;
}
export const topicReady = ({ lessons = 0, done = 0, answers = [] }, at) => { const m = mastery(answers, at); return lessons ? 0.25 * (done / lessons) + 0.75 * m : m; };
/** Topic weights as shares of 1. A topic with no weight gets the average of those that have one (all equal when none do). */
export function shares(topics) {
  const known = topics.filter((t) => t.weight > 0), avg = known.length ? known.reduce((n, t) => n + t.weight, 0) / known.length : 1, w = topics.map((t) => (t.weight > 0 ? t.weight : avg)), all = w.reduce((a, b) => a + b, 0) || 1; return w.map((x) => x / all);
}
/** topics: [{weight, ready 0..1}], mock: {percent, at} | null → 0..100 */
export function paperReady(topics, mock, at) {
  const s = shares(topics), base = topics.reduce((n, t, i) => n + s[i] * t.ready, 0) * 100; return Math.round(mock && days(mock.at, at) <= MOCK_DAYS ? base * 0.65 + mock.percent * 0.35 : base);
}
/** Nobody is called ready without passing a timed mock with 5 marks to spare. */
export function level(ready, mock, pass = 50, started = true) {
  if (!started && !ready) return ["new", "Not started"]; if (ready >= Math.max(70, pass + 10) && mock && mock.percent >= pass + 5) return ["ready", "Ready for the exam"];
  if (ready >= 55) return ["close", mock ? "Getting close" : "Getting close: sit a timed mock"]; if (ready >= 25) return ["build", "Building up"]; return ["start", "Early days"];
}
