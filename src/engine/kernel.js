// v2.43 Lesson kernels: rich lessons for a fraction of the AI.
//
// Before: a university, certification or licence lesson cost up to three large AI calls (a 12,000-token lesson, a
// 5,000-token "extras" pass and, for long tracks, a 3,500-token outline), and the same course at two universities was
// written twice. Now the AI writes one small, dense KERNEL per topic (the facts that need a subject expert: the ideas,
// definitions, a worked example, a diagram plan, misconceptions and exam questions; about 2,500 tokens), and Simrah's
// built-in engine turns it into the whole lesson: a layered explanation (big picture → idea by idea → how it fits
// together → worked example → traps → exam), a labelled diagram drawn on the server as SVG, flashcards, quick checks,
// a step-by-step reader, a teach-back, a share card and an "order the steps" game.
//
// A kernel is kept by course TITLE and topic, not by institution, so "Introductory Microeconomics · Demand and supply"
// is paid for once for the whole country, and every later learner, at any university, gets it free.
import { db, json, now, parse } from "../db.js";
import { aiEnabled } from "../config.js";
import { completeJson } from "./ai.js";
import { TEACHER, normaliseAiTopic, normaliseDeep, weave } from "./teach.js";
import { clip, wordCount } from "./text.js";

let ready = false;
function table() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS lesson_kernels (key TEXT PRIMARY KEY, course TEXT, topic TEXT, kernel TEXT NOT NULL, uses INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`);
  ready = true;
}

const norm = (v) => String(v || "").toLowerCase().replace(/&/g, " and ").replace(/\b[a-z]{2,5}\s?\d{3}[a-z]?\b/g, " ").replace(/[^a-z0-9]+/g, " ")
  .replace(/\b(the|of|and|an?|to|in|i|introduction|introductory|principles|elements|course|topic)\b/g, " ").replace(/\s+/g, " ").trim();
/** The same course and topic, whatever the university or course code: "ECO 201 Introductory Microeconomics" ≈ "Microeconomics I". */
export const kernelKey = (course, topic) => `${norm(course).replace(/\b(1|2|3|ii?i?|one|two)\b/g, " ").replace(/\s+/g, " ").trim()}|${norm(topic)}`;

const KERNEL_SCHEMA = `Return ONLY compact JSON (no Markdown fences):
{"title":"clear topic title, max 70 chars",
"summary":"2–3 plain sentences: what this topic is and why it matters",
"hook":"1–2 sentences: a real situation where this idea matters to this learner",
"prereq":["2–4 earlier ideas to know first, each 3–10 words"],
"ideas":[{"h":"sub-heading","what":"precise definition or statement, 1–2 sentences","how":"how and why it works: cause and effect, the process in order, 3–5 sentences","eg":"a 1-sentence example ONLY if the idea is hard to grasp without one, else \"\"","pts":["2–3 short facts worth remembering"]}],
"links":"2–3 sentences: how the ideas connect to each other and to the next topic",
"terms":[{"term":"word","def":"plain one-sentence definition"}],
"diagram":{"kind":"flow|cycle|hub|tree|compare|layers|timeline|none","title":"short title","nodes":["2–5 word labels in order (flow, cycle, layers, timeline), or the centre first then its parts (hub, tree)"],"cols":["only for compare: 2 things compared"],"rows":[["aspect","first","second"]],"note":"one sentence: what the picture shows"},
"worked":"null, OR only for calculation / problem-solving topics (maths, physics, chemistry calculations, accounting, statistics, economics graphs): {\"q\":\"one exam-style problem\",\"steps\":[\"each step, what is done and why\"],\"ans\":\"the result\"}",
"analogy":"one vivid everyday analogy (Nigerian life welcome), 2–3 sentences",
"traps":[{"myth":"a common misunderstanding","truth":"the correct idea in 1–2 sentences"}],
"exam":["2–4 tips: how this is examined and what earns marks"],
"mcq":[{"q":"question","o":["A","B","C","D"],"a":0,"why":"why it is right and the tempting option is wrong","d":1}],
"tf":[{"q":"True or false: statement","a":true,"why":"..."}],
"short":[{"q":"explain / distinguish / state why","a":"model answer, 1–3 sentences","pts":["2–3 marking points"]}],
"essay":{"q":"an exam-style discuss / evaluate question","a":"model answer outline, 80–140 words","pts":["4–5 marking points"]}}
Rules: explain, don't pile up examples: at most 2 ideas carry an "eg", and "worked" is null unless the topic is about calculating or solving; 4–6 ideas in teaching order that together cover the WHOLE topic at this level; 5–8 terms; 6 mcq (at least 2 with "d":3, a short scenario needing application; distractors plausible and of similar length; "a" is the 0-based index); 2 tf; 2 short; 1 essay; 2–3 traps; diagram only when it truly helps and every label is accurate (otherwise "kind":"none"); at most 6 nodes and 4 rows. Maths in plain text with real symbols (x², √, ≤, π), never LaTeX. Be accurate; never invent statistics, names, dates, laws or exam rules.`;

const s = (v, n = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : typeof v === "number" ? String(v) : "");
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

/** Checks and trims a kernel from the AI. Throws when the heart of the lesson is missing. Pure. */
export function cleanKernel(raw, fallbackTitle = "") {
  const k = raw && typeof raw === "object" ? raw : {};
  const ideas = list(k.ideas, 7).map((i) => ({ h: s(i?.h, 90), what: s(i?.what, 500), how: s(i?.how, 1200), eg: s(i?.eg, 500), pts: list(i?.pts, 4).map((p) => s(p, 220)).filter(Boolean) })).filter((i) => i.h && (i.what || i.how));
  if (ideas.length < 2) throw new Error("The lesson plan came back without enough ideas.");
  const d = k.diagram && typeof k.diagram === "object" ? k.diagram : {};
  const kinds = ["flow", "cycle", "hub", "tree", "compare", "layers", "timeline"];
  return {
    title: s(k.title, 90) || fallbackTitle,
    summary: s(k.summary, 700),
    hook: s(k.hook, 400),
    prereq: list(k.prereq, 5).map((p) => s(p, 120)).filter(Boolean),
    ideas,
    links: s(k.links, 600),
    terms: list(k.terms, 10).map((t) => ({ term: s(t?.term, 80), def: s(t?.def || t?.definition, 300).replace(/\.$/, "") })).filter((t) => t.term && t.def),
    diagram: kinds.includes(d.kind) ? { kind: d.kind, title: s(d.title, 70), nodes: list(d.nodes, 6).map((n) => s(n, 48)).filter(Boolean), cols: list(d.cols, 2).map((c) => s(c, 30)), rows: list(d.rows, 4).map((r) => list(r, 3).map((c) => s(c, 60))).filter((r) => r.length === 3 && r.every(Boolean)), note: s(d.note, 240) } : null,
    worked: k.worked && typeof k.worked === "object" && s(k.worked.q) ? { q: s(k.worked.q, 700), steps: list(k.worked.steps, 10).map((x) => s(x, 400)).filter(Boolean), ans: s(k.worked.ans, 300) } : null,
    analogy: s(k.analogy, 600),
    real: s(k.real, 900),
    traps: list(k.traps, 4).map((t) => ({ myth: s(t?.myth, 260), truth: s(t?.truth, 400) })).filter((t) => t.myth && t.truth),
    exam: list(k.exam, 5).map((x) => s(x, 260)).filter(Boolean),
    mcq: list(k.mcq, 8), tf: list(k.tf, 3), short: list(k.short, 3), essay: k.essay && typeof k.essay === "object" ? k.essay : null,
  };
}

/* ---------------- diagrams: a plan from the kernel, drawn here as safe SVG elements (no AI drawing) ---------------- */
const W = 640, H = 360, FS = 13, CW = FS * 0.56; // approximate character width for the label font
const FILLS = ["#e8f2ff", "#e9f7ef", "#fff4e5", "#f3e8ff", "#ffe8ec", "#e6fffb"];
const INK = "#1f2937", EDGE = "#245b88";
/** Splits a label into at most `lines` lines of `max` characters. Pure. */
export function wrapLabel(label, max, lines = 2) {
  const out = [];
  let cur = "";
  for (const w of String(label).split(/\s+/).filter(Boolean)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  const kept = out.slice(0, lines).map((l) => (l.length > max ? l.slice(0, max - 1) + "…" : l));
  if (out.length > lines) { const l = kept[lines - 1].replace(/…$/, ""); kept[lines - 1] = (l.length < max ? l : l.slice(0, max - 1).replace(/\s+\S*$/, "")) + "…"; }
  return kept;
}
const textAt = (x, y, t, fs = FS) => ({ type: "text", x: Math.round(Math.max(2, x)), y: Math.round(y), fontSize: fs, fill: INK, text: t });
/** A labelled box: a rounded rectangle and its centred (by estimate) text lines. */
function box(x, y, w, h, label, fill) {
  const lines = wrapLabel(label, Math.max(4, Math.floor((w - 12) / CW)), 2);
  const top = y + h / 2 - (lines.length * (FS + 3)) / 2 + FS;
  return [{ type: "rect", x, y, width: w, height: h, rx: 10, fill, stroke: EDGE, strokeWidth: 1.5 },
    ...lines.map((l, i) => textAt(x + (w - l.length * CW) / 2, top + i * (FS + 3), l))];
}
/** A line with a small triangular head at (x2, y2). */
function arrow(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1), L = 8, sp = 0.45;
  const p = (ang) => `${(x2 - L * Math.cos(ang)).toFixed(1)},${(y2 - L * Math.sin(ang)).toFixed(1)}`;
  return [{ type: "line", x1, y1, x2, y2, stroke: EDGE, strokeWidth: 1.6 }, { type: "polygon", points: `${x2.toFixed(1)},${y2.toFixed(1)} ${p(a - sp)} ${p(a + sp)}`, fill: EDGE }];
}
/** Point where the ray from a box's centre towards (tx, ty) leaves the box. */
function edge(cx, cy, w, h, tx, ty) {
  const dx = tx - cx, dy = ty - cy;
  const k = Math.min(Math.abs(w / 2 / (dx || 1e-9)), Math.abs(h / 2 / (dy || 1e-9)));
  return [cx + dx * k, cy + dy * k];
}

/** The diagram plan as the lesson's visual ({ title, description, width, height, elements }), or null. Pure. */
export function drawDiagram(d) {
  if (!d) return null;
  const nodes = d.nodes || [];
  const els = [{ type: "rect", x: 0, y: 0, width: W, height: H, fill: "#ffffff" }];
  const title = wrapLabel(d.title || "", 60, 1)[0] || "";
  if (title) els.push(textAt((W - title.length * 15 * 0.56) / 2, 26, title, 15));
  const add = (...a) => { for (const x of a) els.push(...(Array.isArray(x) ? x : [x])); };
  if (d.kind === "flow" || d.kind === "timeline") {
    const n = nodes.length; if (n < 2) return null;
    if (d.kind === "flow") {
      // one row of up to 3, two rows (snaking) for 4–6
      const perRow = n <= 3 ? n : Math.ceil(n / 2), rows = Math.ceil(n / perRow);
      const bw = Math.min(170, (W - 40 - (perRow - 1) * 36) / perRow), bh = 62;
      const pos = nodes.map((_, i) => {
        const r = Math.floor(i / perRow), c = r % 2 ? perRow - 1 - (i % perRow) : i % perRow;
        const totalW = perRow * bw + (perRow - 1) * 36;
        return { x: (W - totalW) / 2 + c * (bw + 36), y: rows === 1 ? 150 : 70 + r * 140 };
      });
      nodes.forEach((label, i) => add(box(pos[i].x, pos[i].y, bw, bh, `${i + 1}. ${label}`, FILLS[i % FILLS.length])));
      for (let i = 0; i < n - 1; i++) {
        const a = pos[i], b = pos[i + 1];
        if (a.y === b.y) add(arrow(a.x < b.x ? a.x + bw + 2 : a.x - 2, a.y + bh / 2, a.x < b.x ? b.x - 3 : b.x + bw + 3, b.y + bh / 2));
        else add(arrow(a.x + bw / 2, a.y + bh + 2, b.x + bw / 2, b.y - 3));
      }
    } else {
      const y = 190, x0 = 50, x1 = W - 50, step = (x1 - x0) / (n - 1);
      add({ type: "line", x1: x0 - 20, y1: y, x2: x1 + 20, y2: y, stroke: EDGE, strokeWidth: 2 });
      nodes.forEach((label, i) => {
        const x = x0 + i * step, up = i % 2 === 0, bw = Math.min(150, step * 1.7);
        add({ type: "circle", cx: x, cy: y, r: 7, fill: FILLS[i % FILLS.length], stroke: EDGE, strokeWidth: 2 });
        add({ type: "line", x1: x, y1: up ? y - 8 : y + 8, x2: x, y2: up ? y - 34 : y + 34, stroke: EDGE, strokeWidth: 1 });
        add(box(Math.max(4, Math.min(W - bw - 4, x - bw / 2)), up ? y - 92 : y + 34, bw, 56, label, FILLS[i % FILLS.length]));
      });
    }
  } else if (d.kind === "cycle") {
    const n = nodes.length; if (n < 3) return null;
    const cx = W / 2, cy = 200, rx = 210, ry = 118, bw = 130, bh = 50;
    const pts = nodes.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
    nodes.forEach((label, i) => add(box(pts[i][0] - bw / 2, pts[i][1] - bh / 2, bw, bh, label, FILLS[i % FILLS.length])));
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
      const [sx, sy] = edge(ax, ay, bw + 8, bh + 8, bx, by), [ex, ey] = edge(bx, by, bw + 10, bh + 10, ax, ay);
      add(arrow(sx, sy, ex, ey));
    }
  } else if (d.kind === "hub" || d.kind === "tree") {
    const [centre, ...parts] = nodes; if (!centre || parts.length < 2) return null;
    if (d.kind === "tree") {
      const bw = Math.min(140, (W - 30 - (parts.length - 1) * 14) / parts.length), rootW = 220;
      add(box((W - rootW) / 2, 50, rootW, 54, centre, "#dbeafe"));
      const total = parts.length * bw + (parts.length - 1) * 14;
      parts.forEach((p, i) => {
        const x = (W - total) / 2 + i * (bw + 14);
        add(arrow(W / 2, 106, x + bw / 2, 226));
        add(box(x, 228, bw, 70, p, FILLS[(i + 1) % FILLS.length]));
      });
    } else {
      const cx = W / 2, cy = 200, bw = 132, bh = 50;
      parts.forEach((p, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / parts.length, x = cx + 228 * Math.cos(a), y = cy + 122 * Math.sin(a);
        const [sx, sy] = edge(cx, cy, 182, 62, x, y), [ex, ey] = edge(x, y, bw + 8, bh + 8, cx, cy);
        add({ type: "line", x1: sx, y1: sy, x2: ex, y2: ey, stroke: EDGE, strokeWidth: 1.6 });
        add(box(x - bw / 2, y - bh / 2, bw, bh, p, FILLS[(i + 1) % FILLS.length]));
      });
      add(box(cx - 88, cy - 28, 176, 56, centre, "#dbeafe"));
    }
  } else if (d.kind === "layers") {
    const n = nodes.length; if (n < 2) return null;
    const bh = Math.min(52, (H - 70) / n - 6);
    nodes.forEach((label, i) => { const w = 300 + (n - 1 - i) * 40; add(box((W - w) / 2, 46 + i * (bh + 6), w, bh, label, FILLS[i % FILLS.length])); });
  } else if (d.kind === "compare") {
    const rows = d.rows || [], cols = d.cols || [];
    if (rows.length < 2 || cols.length !== 2) return null;
    const c0 = 16, c1 = 196, c2 = 418, rh = Math.min(66, (H - 96) / rows.length);
    add({ type: "rect", x: c1 - 6, y: 42, width: 216, height: 34, rx: 8, fill: FILLS[0], stroke: EDGE, strokeWidth: 1 }, { type: "rect", x: c2 - 6, y: 42, width: 216, height: 34, rx: 8, fill: FILLS[2], stroke: EDGE, strokeWidth: 1 });
    add(textAt(c1 + 4, 64, wrapLabel(cols[0], 26, 1)[0]), textAt(c2 + 4, 64, wrapLabel(cols[1], 26, 1)[0]));
    rows.forEach((r, i) => {
      const y = 84 + i * rh;
      add({ type: "rect", x: 8, y, width: W - 16, height: rh - 6, rx: 6, fill: i % 2 ? "#f8fafc" : "#f1f5f9" });
      [[c0, r[0], 24], [c1, r[1], 30], [c2, r[2], 30]].forEach(([x, t, m]) => wrapLabel(t, m, 2).forEach((l, j) => add(textAt(x + 4, y + 22 + j * 17, l))));
    });
  } else return null;
  if (els.length > 40) els.length = 40;
  const labels = nodes.length ? nodes : (d.rows || []).map((r) => r[0]);
  return { title: d.title || "How it fits together", description: d.note || `Diagram: ${labels.join(", ")}.`, width: W, height: H, elements: els };
}

/* ---------------- the built-in composer: kernel → full lesson ---------------- */
const mcqOf = (q) => (q && s(q.q) && Array.isArray(q.o) ? { type: "mcq", prompt: s(q.q, 900), options: q.o.map((o) => s(String(o), 300)), answer: Number(q.a), explanation: s(q.why, 800), difficulty: [1, 2, 3].includes(q.d) ? q.d : 2 } : null);

/** Turns a kernel into the lesson shape the course player uses. No AI: pure apart from the seed. */
export function composeLesson(k, topicTitle) {
  const md = [];
  // v2.45 fewer examples: a worked example replaces the per-idea ones; otherwise at most two ideas keep theirs.
  const showEg = new Set(k.worked?.steps.length ? [] : k.ideas.filter((i) => i.eg).slice(0, 2));
  md.push("### The big picture", [k.summary, k.hook].filter(Boolean).join(" "));
  if (k.prereq.length) md.push("### Before you start", "Make sure these are clear first; each one is used below.\n" + k.prereq.map((p) => `- ${p}`).join("\n"));
  k.ideas.forEach((i, n) => {
    md.push(`### ${n + 1}. ${i.h}`, [i.what && `**In one line:** ${i.what}`, i.how].filter(Boolean).join("\n\n"));
    if (i.eg && showEg.has(i)) md.push(`> **Example:** ${i.eg}`);
    if (i.pts.length) md.push(i.pts.map((p) => `- ${p}`).join("\n"));
  });
  if (k.links) md.push("### How it all fits together", k.links);
  if (k.worked?.steps.length) md.push("### Worked example", `**${k.worked.q}**`, k.worked.steps.map((x, n) => `${n + 1}. ${x}`).join("\n"), k.worked.ans ? `**Answer:** ${k.worked.ans}` : "");
  if (k.traps.length) md.push("### Common mistakes", k.traps.map((t) => `- **Not quite:** ${t.myth}\n  **Actually:** ${t.truth}`).join("\n"));
  if (k.exam.length) md.push("### For the exam", k.exam.map((x) => `- ${x}`).join("\n"));
  const explanation = md.filter(Boolean).join("\n\n");

  const questions = [
    ...k.mcq.map(mcqOf).filter(Boolean),
    ...k.tf.map((q) => (s(q?.q) && typeof q.a === "boolean" ? { type: "tf", prompt: /^true or false/i.test(s(q.q)) ? s(q.q, 600) : `True or false: ${s(q.q, 600)}`, answer: q.a, explanation: s(q.why, 600), difficulty: 1 } : null)).filter(Boolean),
    ...k.short.map((q) => (s(q?.q) && s(q?.a) ? { type: "short", prompt: s(q.q, 600), answer: s(q.a, 800), points: list(q.pts, 4), marks: 3, explanation: "Marks go to each point stated clearly in your own words.", difficulty: 2 } : null)).filter(Boolean),
    ...(k.essay && s(k.essay.q) && s(k.essay.a) ? [{ type: "essay", prompt: s(k.essay.q, 600), answer: s(k.essay.a, 1400), points: list(k.essay.pts, 6), marks: 10, explanation: "Introduce, explain each point with an example, and conclude.", difficulty: 3 }] : []),
  ];
  // Fill-in-the-blank from the terms, so recall is practised without another call.
  for (const t of k.terms.slice(0, 2)) {
    const re = new RegExp(`\\b${t.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const host = k.ideas.map((i) => i.what).find((w) => re.test(w));
    if (host) questions.push({ type: "fill", prompt: host.replace(re, "_____"), answer: t.term, explanation: `${t.term}: ${t.def}.`, difficulty: 2 });
  }
  const bites = k.ideas.map((i) => ({ title: i.h, body: clip([i.what, i.how].filter(Boolean).join(" "), 880) }));
  const flashcards = [
    ...k.terms.map((t) => ({ front: `What is ${t.term}?`, back: t.def + "." })),
    ...k.ideas.filter((i) => i.how).slice(0, 4).map((i) => ({ front: `Why / how: ${i.h}?`, back: clip(i.how, 420) })),
    ...k.traps.slice(0, 2).map((t) => ({ front: `True or not: ${t.myth}`, back: t.truth })),
  ];
  const keyPoints = k.ideas.map((i) => i.pts[0] || i.what).filter(Boolean).slice(0, 8);
  const lesson = normaliseAiTopic({ title: k.title || topicTitle, summary: k.summary, explanation, key_points: keyPoints, terms: k.terms.map((t) => ({ term: t.term, definition: t.def })), analogy: k.analogy,
    example: "", bites, flashcards, questions }, topicTitle); // v2.45 the worked example is in the lesson once, not repeated in a box

  const order = ["flow", "cycle", "timeline"].includes(k.diagram?.kind) && k.diagram.nodes.length >= 3 ? { prompt: `Put these in order: ${k.diagram.title || topicTitle}`, steps: k.diagram.nodes } : null;
  const apply = k.mcq.map(mcqOf).filter((q) => q && q.difficulty === 3 && q.options.length >= 3 && q.options.length <= 4).slice(0, 1)
    .map((q) => ({ scenario: q.prompt, prompt: "What is the best answer?", options: q.options, answer: q.answer, explanation: q.explanation }));
  const deep = normaliseDeep({
    hook: k.hook, real_world: null, order, apply, traps: k.traps,
    beyond: k.links ? { title: "How it connects", body: k.links, why: "Seeing the links is what makes it stick." } : null,
    teach_back: { prompt: `Explain "${k.title || topicTitle}" to a classmate in 2–4 sentences.`, checklist: k.ideas.slice(0, 4).map((i) => i.h), model_answer: k.summary },
    share: [k.summary, ...k.ideas.slice(0, 3).map((i) => `• ${i.h}: ${clip(i.what, 140)}`)].filter(Boolean).join("\n"),
  });
  const pic = drawDiagram(k.diagram);
  if (pic) deep.visuals = [pic];
  // v2.44 the plan behind the picture: the free animated lesson (Watch) draws the same idea as a moving scene.
  if (k.diagram && k.diagram.kind !== "none") deep.plan = k.diagram;
  const out = weave(lesson, deep, { sections: true });
  out.kernel = true;
  return out;
}

/** Plain-text material for a kernel lesson: what the learner reads if they open "source" (no AI). */
export const kernelWords = (k) => wordCount([k.summary, ...k.ideas.map((i) => `${i.what} ${i.how}`)].join(" "));

/**
 * The kernel for one topic: from the nationwide store, or written now by one small AI call and kept.
 * `material` is the learner's own text when there is any (uploads); otherwise the AI teaches from subject knowledge.
 */
export async function lessonKernel({ course, topic, desc = "", brief = "", material = "", neighbours = [], userId, shareable = true, aiAllowed = true }) {
  table();
  const key = kernelKey(course, topic);
  if (shareable) {
    const row = db.get("SELECT kernel FROM lesson_kernels WHERE key=?", key);
    if (row) { db.run("UPDATE lesson_kernels SET uses=uses+1 WHERE key=?", key); return { kernel: parse(row.kernel, null), cached: true }; }
  }
  if (!aiEnabled() || !aiAllowed) throw new Error("The AI isn't available for this lesson plan just now.");
  const raw = await completeJson({
    system: `${TEACHER}\nYou are writing a compact lesson plan (a "kernel") that Simrah's own engine expands into a full lesson with diagrams, quizzes and flashcards. Every sentence must carry teaching value: no filler.`,
    messages: [{ role: "user", content: `Course: ${course}\nTopic: ${topic}${desc ? `\nWhat it covers: ${desc}` : ""}${neighbours.length ? `\nNearby topics in this course: ${neighbours.join("; ")}` : ""}${brief ? `\n<student>\n${brief}\n</student>` : ""}${material ? `\n<material>\n${clip(material, 14000)}\n</material>\nTeach from this material first; add accurate knowledge only where it is thin.` : ""}\n\n${KERNEL_SCHEMA}` }],
    maxTokens: 3200, purpose: "lesson-kernel", userId,
  });
  let kernel;
  try { kernel = cleanKernel(raw, topic); }
  catch (e) { e.raw = raw; throw e; } // a reply in the full lesson shape is still usable (teach.js compact path)
  if (shareable) db.run("INSERT OR REPLACE INTO lesson_kernels (key, course, topic, kernel, uses, created_at) VALUES (?,?,?,?,0,?)", key, String(course).slice(0, 160), String(topic).slice(0, 160), json(kernel), now());
  return { kernel, cached: false };
}

/** How many kernels are kept and how often they were reused (for the Developer page). */
export function kernelStats() {
  table();
  const r = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(uses),0) AS reused FROM lesson_kernels");
  return { kernels: r.n, reused: r.reused };
}
