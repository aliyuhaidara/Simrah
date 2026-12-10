import { completeJson } from "./ai.js";

/*
 * Animated lessons ("Watch"). A lesson becomes a storyboard: short scenes, each drawn by one of the app's
 * templates and read aloud by the phone's own voice. Nothing is filmed, generated as pictures or streamed, so a
 * storyboard is a few kilobytes of JSON.
 *
 * School lessons get one written by the AI (once per curriculum topic, shared by every learner). Every other
 * lesson gets one assembled from what the lesson already holds, at no AI cost.
 *
 * v1.25.2 Watch covers the whole lesson: every teaching card of the bite-size lesson (or every section of the
 * explanation) becomes scenes, in order, instead of a one-minute summary. Boards carry FULL so that shared school
 * boards written before then are written again once, the next time someone opens them.
 */
export const FULL = 2;
export const MAX_SCENES = 40;
export const SCENE_KINDS = ["title", "points", "steps", "cycle", "timeline", "compare", "diagram", "chart", "chat"];

const STORY_SCHEMA = `Reply with JSON only, in this shape:
{"title":"short title",
 "scenes":[ 8 to 24 scenes, as many as the lesson needs, each one of:
  {"kind":"title","emoji":"one emoji","heading":"…","sub":"one line","say":"narration"},
  {"kind":"points","heading":"…","items":["2 to 5 short points"],"say":"…"},
  {"kind":"steps","heading":"…","items":["each line of a worked solution, in order"],"say":"…"},
  {"kind":"cycle","heading":"…","items":["3 to 6 stages that loop back to the first"],"say":"…"},
  {"kind":"timeline","heading":"…","items":[{"when":"year or stage","what":"short"}],"say":"…"},
  {"kind":"compare","heading":"…","left":{"label":"…","items":["…"]},"right":{"label":"…","items":["…"]},"say":"…"},
  {"kind":"diagram","heading":"…","centre":"the thing","items":["part: what it does", "…up to 6"],"say":"…"},
  {"kind":"chart","heading":"…","unit":"% or other unit","items":[{"label":"…","value":12}],"say":"…"},
  {"kind":"chat","items":[{"who":"student","text":"…"},{"who":"simrah","text":"…"}],"say":"…"} ],
 "check":{"q":"one question","options":["3 or 4 options"],"answer":0,"why":"one sentence"}}`;

const SYSTEM = `You write storyboards for animated lessons for Nigerian secondary school students. The animated lesson teaches the WHOLE lesson, not a summary: go through every section and every idea of the lesson in order, with the worked examples, and leave nothing out. Use more than one scene for a long section. Each scene has one narration line ("say", 1–3 short spoken sentences) and a visual chosen from a fixed set of templates. Start with a "title" scene and end with a recap ("points"). Pick templates that fit the subject: "steps" for maths and chemistry working, "cycle" for cycles, "timeline" for history and government, "compare" for two things side by side, "diagram" for parts of something, "chart" only for real figures, "chat" for a common confusion cleared up by Simrah. Use everyday Nigerian examples. Be accurate: no invented facts or figures. Keep on-screen text short (under 12 words a line). On-screen text (headings, items, labels, the check question) shows maths and science the way it is written on a board, with plain-text symbols: x², x³, −, +, ±, ×, ÷, √, π, ≤, ≥, ≠, α, β, and fractions as a/b or (a + b)/c, for example "x² − Sx + P = 0", "Sum = −b/a = −3", "α² + β² = (α + β)² − 2αβ". Never LaTeX, and never maths in words on screen. Narration is spoken by a voice, so write it the way a friendly teacher talks to one student: contractions (it's, you'll), short sentences mixed with a few longer ones, now and then a question to the learner, and numbers, money, maths and symbols written as they are said (500 naira, 20 percent, equals, x squared minus S x). In the narration: no symbols, no markdown, no lists read out as fragments. Usually 500 to 1,500 words in total, depending on how much the lesson holds.`;

const plain = (s) => String(s ?? "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
/** Shortens on screen text without cutting a word in half (v1.19): at the last full sentence or word that fits, with "…". */
export function clip(s, n) {
  const t = plain(s);
  if (t.length <= n) return t;
  const room = t.slice(0, n - 1);
  const stop = Math.max(room.lastIndexOf(". "), room.lastIndexOf("; "), room.lastIndexOf("? "), room.lastIndexOf("! "));
  if (stop >= n * 0.6) return room.slice(0, stop + 1);
  const space = room.lastIndexOf(" ");
  return (space >= n * 0.5 ? room.slice(0, space) : room).replace(/[\s,;:.\-–—(]+$/, "") + "…";
}
const list = (a, n, len = 150) => (Array.isArray(a) ? a.map((x) => clip(x, len)).filter(Boolean).slice(0, n) : []);

// Boards saved before v1.19 were cut at a fixed number of letters, sometimes mid-word ("and the financi").
const OLD_CUTS = new Set([40, 60, 70, 80, 90, 120, 160, 420]);
const mend = (v) => (typeof v === "string" ? (OLD_CUTS.has(v.length) && /[A-Za-z0-9]$/.test(v) && v.includes(" ") ? v.slice(0, v.lastIndexOf(" ")).replace(/[\s,;:\-–—(]+$/, "") + "…" : v)
  : Array.isArray(v) ? v.map(mend) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "kind" || k === "who" || k === "emoji" ? x : mend(x)])) : v);
/** A stored board, tidied for the player: words cut in half by older versions end with "…" instead. */
export const mendBoard = (board) => (board && Array.isArray(board.scenes) ? { ...board, scenes: board.scenes.map(mend), check: board.check ? { ...board.check, q: mend(board.check.q), options: mend(board.check.options), why: mend(board.check.why) } : board.check } : board);

/** Keeps only what the player can draw, with every text clipped; null when too little is left to make a lesson. */
export function normaliseBoard(raw, fallbackTitle = "") {
  if (!raw || typeof raw !== "object") return null;
  const scenes = [];
  for (const s of Array.isArray(raw.scenes) ? raw.scenes.slice(0, MAX_SCENES) : []) {
    if (!s || !SCENE_KINDS.includes(s.kind)) continue;
    const say = clip(s.say, 1200);
    const base = { kind: s.kind, heading: clip(s.heading, 90), say };
    let scene = null;
    if (s.kind === "title") scene = { ...base, emoji: [...plain(s.emoji)].slice(0, 2).join("") || "📘", sub: clip(s.sub, 160) };
    else if (s.kind === "points" || s.kind === "steps") scene = { ...base, items: list(s.items, s.kind === "steps" ? 7 : 5, s.kind === "steps" ? 120 : 160) };
    else if (s.kind === "cycle") scene = { ...base, items: list(s.items, 6, 48) };
    else if (s.kind === "timeline") scene = { ...base, items: (Array.isArray(s.items) ? s.items : []).slice(0, 6).map((x) => ({ when: clip(x?.when, 24), what: clip(x?.what, 110) })).filter((x) => x.when && x.what) };
    else if (s.kind === "compare") scene = { ...base, left: { label: clip(s.left?.label, 30), items: list(s.left?.items, 4, 90) }, right: { label: clip(s.right?.label, 30), items: list(s.right?.items, 4, 90) } };
    else if (s.kind === "diagram") scene = { ...base, centre: clip(s.centre, 48), items: list(s.items, 6, 120) };
    else if (s.kind === "chart") scene = { ...base, unit: clip(s.unit, 12), items: (Array.isArray(s.items) ? s.items : []).slice(0, 6).map((x) => ({ label: clip(x?.label, 24), value: Number(x?.value) })).filter((x) => x.label && Number.isFinite(x.value) && x.value >= 0) };
    else if (s.kind === "chat") scene = { ...base, items: (Array.isArray(s.items) ? s.items : []).slice(0, 4).map((x) => ({ who: x?.who === "simrah" ? "simrah" : "student", text: clip(x?.text, 220) })).filter((x) => x.text) };
    const empty = (scene.items && !scene.items.length) || (scene.kind === "compare" && (!scene.left.items.length || !scene.right.items.length)) || (scene.kind === "cycle" && scene.items.length < 3);
    if (!empty && (say || scene.kind === "title")) scenes.push(scene);
  }
  if (scenes.length < 3) return null;
  const c = raw.check;
  const options = list(c?.options, 4, 120);
  const check = c && clip(c.q, 240) && options.length >= 2 && Number.isInteger(c.answer) && c.answer >= 0 && c.answer < options.length
    ? { q: clip(c.q, 240), options, answer: c.answer, why: clip(c.why, 240) } : null;
  return { title: clip(raw.title, 80) || clip(fallbackTitle, 80), scenes, check, ...(raw.full ? { full: raw.full } : {}) };
}

/** One AI call: the lesson as a storyboard. `lesson` is the stored lesson (title, explanation, key points, example). */
export async function writeStoryboard(lesson, { subjectName, cls, userId }) {
  const material = [
    `Topic: ${lesson.title}`,
    `Subject: ${subjectName}${cls ? ` (${cls})` : ""}`,
    lesson.keyPoints?.length ? `Key points:\n- ${lesson.keyPoints.join("\n- ")}` : "",
    lesson.explanation ? `Lesson:\n${String(lesson.explanation).slice(0, 9000)}` : "",
    teachingCards(lesson.bites).length ? `Lesson cards, in order:\n${teachingCards(lesson.bites).map((b) => `- ${b.title ? b.title + ": " : ""}${b.body}`).join("\n").slice(0, 6000)}` : "",
    lesson.example ? `Example:\n${String(lesson.example).slice(0, 1500)}` : "",
  ].filter(Boolean).join("\n\n");
  const raw = await completeJson({ system: SYSTEM, messages: [{ role: "user", content: `${material}\n\nTurn this lesson into an animated storyboard that teaches all of it.\n${STORY_SCHEMA}` }], maxTokens: 8000, purpose: "storyboard", userId, fast: true });
  const board = normaliseBoard({ ...raw, full: FULL }, lesson.title);
  if (!board) throw new Error("The storyboard came back unusable.");
  return board;
}

/** Joins short lines into speech without doubled full stops. */
const spoken = (a) => a.map((x) => String(x).trim().replace(/[.!?;:,\s]+$/, "")).filter(Boolean).join(". ") + ".";
/** v1.22: a list said the way a teacher counts it off ("First, … Next, … And finally, …"), not as a run of fragments. */
const LEADS = ["First", "Next", "Then", "Also", "On top of that"];
const lower = (x) => (/^(The|A|An|It|Its|This|That|These|Those|They|There|Every|Each|All|Most|Some|You|Your|We|In|On|At|When|If|For|To)\b/.test(x) ? x[0].toLowerCase() + x.slice(1) : x); // names keep their capital
export function counted(a) {
  const items = a.map((x) => String(x).trim().replace(/[.!?;:,\s]+$/, "")).filter(Boolean);
  if (items.length < 2) return spoken(items);
  return items.map((x, i) => `${i === items.length - 1 ? "And finally" : LEADS[i] || "Also"}, ${lower(x)}`).join(". ") + ".";
}
const sentences = (t, n) => String(t || "").replace(/[*_`#>]/g, "").split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 3).slice(0, n);

/** The lesson's own teaching cards (v1.25.2), for the AI's material: the parts that explain, not the quizzes. */
export function teachingCards(bites) {
  return (Array.isArray(bites) ? bites : []).filter((b) => b && ["learn", "analogy", "beyond"].includes(b.type) && b.body).map((b) => ({ title: plain(b.title), body: plain(b.body) }));
}

/** v1.25.2 A passage as the lines a scene can show: bullet lines kept whole, prose split into sentences. */
function lines(text) {
  const out = [];
  for (const raw of String(text || "").split(/\n+/)) {
    const line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (/^[-*•]|^\d+[.)]/.test(raw.trim())) out.push(line);
    else out.push(...line.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).map((x) => x.trim()).filter((x) => x.length > 1));
  }
  return out;
}
/** "Is it a, b, or c?" for a question's options, said aloud. */
function askOptions(options) {
  const o = (options || []).map((x) => lower(plain(x).replace(/[.!?]+$/, ""))).filter(Boolean);
  return o.length < 2 ? "" : `Is it ${o.slice(0, -1).join(", ")}, or ${o.at(-1)}?`;
}
const PER_SCENE = 4; // lines on one phone screen
/** A passage as one or more "points" scenes: everything in it is shown and read, a screenful at a time. */
function passage(scenes, heading, text, { lead = "", kind = "points" } = {}) {
  const all = lines(text);
  for (let k = 0; k < all.length; k += PER_SCENE) {
    const part = all.slice(k, k + PER_SCENE);
    const more = all.length > PER_SCENE;
    scenes.push({ kind, heading: k && more ? `${heading} (continued)` : heading, items: part,
      say: `${k === 0 && lead ? lead + " " : ""}${part.map((x) => (/[.!?]$/.test(x) ? x : x + ".")).join(" ")}` });
  }
}
/** The explanation's sections ("### Why it matters" and the text under it), for lessons without teaching cards. */
function sections(md) {
  const out = [];
  let cur = null;
  for (const line of String(md || "").split("\n")) {
    const m = line.match(/^#{2,4}\s+(.+)/);
    if (m) { cur = { heading: plain(m[1]), text: "" }; out.push(cur); continue; }
    if (!cur) { cur = { heading: "", text: "" }; out.push(cur); }
    cur.text += line + "\n";
  }
  return out.filter((x) => x.text.trim());
}

/**
 * A storyboard made from the lesson itself: no AI, so it is free for every course. v1.25.2: it follows the
 * bite-size lesson card by card, so everything the lesson teaches is shown and read aloud, in the same order.
 */
/** A kernel's diagram plan as one storyboard scene, or null. Pure. */
export function planScene(p) {
  if (!p || typeof p !== "object") return null;
  const nodes = (Array.isArray(p.nodes) ? p.nodes : []).map((n) => plain(n)).filter(Boolean).slice(0, 6), heading = clip(p.title, 90) || "The big picture", say = plain(p.note) || "";
  if (p.kind === "compare" && Array.isArray(p.rows) && p.rows.length && Array.isArray(p.cols) && p.cols.length === 2)
    return { kind: "compare", heading, left: { label: clip(p.cols[0], 30), items: p.rows.map((r) => `${r[0]}: ${r[1]}`).slice(0, 4) }, right: { label: clip(p.cols[1], 30), items: p.rows.map((r) => `${r[0]}: ${r[2]}`).slice(0, 4) }, say: say || `Compare ${p.cols[0]} and ${p.cols[1]}.` };
  if (nodes.length < 3) return null;
  if (p.kind === "cycle") return { kind: "cycle", heading, items: nodes, say: say || `It goes round in a cycle. ${counted(nodes)}` };
  if (p.kind === "flow" || p.kind === "layers") return { kind: "steps", heading, items: nodes, say: say || counted(nodes) };
  if (p.kind === "timeline") return { kind: "steps", heading, items: nodes, say: say || `Over time. ${counted(nodes)}` };
  if (p.kind === "hub" || p.kind === "tree") return { kind: "diagram", heading, centre: clip(nodes[0], 48), items: nodes.slice(1), say: say || `${nodes[0]} is made up of ${spoken(nodes.slice(1))}` };
  return null;
}

export function builtinStoryboard(lesson, question) {
  const scenes = [];
  const bites = Array.isArray(lesson.bites) ? lesson.bites : [];
  const intro = sentences(lesson.summary || lesson.explanation, 2).join(" ");
  scenes.push({ kind: "title", emoji: "📘", heading: lesson.title, sub: clip(sentences(lesson.summary || lesson.explanation, 1)[0], 160), say: `${lesson.title}. ${intro}` });
  // v2.44 a kernel lesson's diagram plan becomes a moving scene (flow → steps, cycle, timeline, compare, hub → diagram).
  const plan = planScene(lesson.deep?.plan);
  if (plan) scenes.push(plan);
  const points = (lesson.keyPoints || []).slice(0, 5);
  const taught = bites.some((b) => b?.type === "learn" && b.body);
  let terms = (lesson.terms || []).filter((t) => t?.term && t?.definition).slice(0, 6);
  const termScene = (list) => list.length >= 2 && scenes.push({ kind: "diagram", heading: "Words to know", centre: lesson.title, items: list.map((t) => `${t.term}: ${t.definition}`), say: spoken(list.map((t) => `${t.term} means ${t.definition}`)) });
  const trapScene = (traps) => traps.length && scenes.push({ kind: "compare", heading: "Don't fall for this", left: { label: "Myth", items: traps.map((t) => t.myth) }, right: { label: "Truth", items: traps.map((t) => t.truth) }, say: spoken(traps.map((t) => `Some people think ${String(t.myth).replace(/[.!?\s]+$/, "")}. In fact, ${t.truth}`)) });

  if (taught) {
    for (const b of bites) {
      if (!b || typeof b !== "object") continue;
      if (b.type === "why" && b.body) scenes.push({ kind: "chat", heading: b.title || "Why this matters", items: [{ who: "simrah", text: clip(b.body, 220) }], say: plain(b.body) });
      else if (b.type === "predict" && b.question && Array.isArray(b.options)) {
        const right = b.options[Number(b.answer)];
        scenes.push({ kind: "chat", heading: "Think first", items: [{ who: "simrah", text: clip(b.question, 220) }, ...(right ? [{ who: "student", text: clip(right, 220) }] : []), ...(b.reveal ? [{ who: "simrah", text: clip(b.reveal, 220) }] : [])],
          say: `Think about this first. ${plain(b.question)} ${askOptions(b.options)} ${b.reveal ? plain(b.reveal) : right ? `The answer is: ${plain(right)}.` : ""}` });
      }
      else if (b.type === "learn" && b.body) passage(scenes, plain(b.title) || "The idea", b.body);
      else if (b.type === "realworld" && b.scenario) passage(scenes, plain(b.title) || "In real life", `${b.scenario}${b.insight ? "\n" + b.insight : ""}`, { kind: "steps", lead: "Here it is in real life." });
      else if (b.type === "order" && Array.isArray(b.steps) && b.steps.length >= 2) scenes.push({ kind: "steps", heading: clip(b.prompt, 90) || "In order", items: b.steps, say: `In order. ${counted(b.steps)}` });
      else if (b.type === "analogy" && b.body) scenes.push({ kind: "chat", items: [{ who: "student", text: "I still don't quite get it." }, { who: "simrah", text: clip(b.body, 220) }], say: `Think of it like this. ${plain(b.body)}` });
      else if ((b.type === "match" && Array.isArray(b.pairs)) || (b.type === "terms" && Array.isArray(b.terms))) { termScene((b.pairs || b.terms).filter((t) => t?.term && t?.definition).slice(0, 6)); terms = []; }
      else if (b.type === "traps" && Array.isArray(b.traps)) trapScene(b.traps.filter((t) => t?.myth && t?.truth).slice(0, 3));
      else if (b.type === "beyond" && b.body) passage(scenes, plain(b.title) || "Going further", b.body, { lead: "Going a little further." });
      else if (b.type === "teachback" && Array.isArray(b.checklist) && b.checklist.length) scenes.push({ kind: "points", heading: "Now explain it yourself", items: b.checklist.slice(0, 5), say: `${plain(b.prompt) || "Now try explaining it in your own words."} A good explanation says this. ${counted(b.checklist.slice(0, 5))}` });
      else if (b.type === "recap" && Array.isArray(b.points) && b.points.length) scenes.push({ kind: "points", heading: "Remember", items: b.points.slice(0, 5), say: `To remember. ${counted(b.points.slice(0, 5))}` });
    }
    termScene(terms);
  } else {
    // An older lesson without teaching cards: every section of the explanation, then the extras.
    if (points.length) scenes.push({ kind: "points", heading: "The big ideas", items: points, say: `Here are the big ideas. ${counted(points)}` });
    for (const sec of sections(lesson.explanation)) passage(scenes, sec.heading || lesson.title, sec.text);
    termScene(terms);
    if (lesson.analogy) scenes.push({ kind: "chat", items: [{ who: "student", text: "I still don't quite get it." }, { who: "simrah", text: clip(lesson.analogy, 220) }], say: `Think of it like this. ${plain(lesson.analogy)}` });
    if (lesson.example) passage(scenes, "An example", lesson.example, { kind: "steps", lead: "For example." });
    trapScene((lesson.deep?.traps || []).filter((t) => t?.myth && t?.truth).slice(0, 3));
    if (points.length) scenes.push({ kind: "points", heading: "Remember", items: points.slice(0, 3), say: `To remember: ${spoken(points.slice(0, 3))}` });
  }
  const board = normaliseBoard({ title: lesson.title, full: FULL, scenes, check: question ? { q: question.prompt, options: question.options, answer: Number(question.answer), why: question.explanation } : null }, lesson.title);
  return board;
}
