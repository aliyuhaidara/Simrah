// My Path (v1.17: one personal name for the studio, for every learner): everything a learner needs to get ready for a
// world of work that AI is changing, shaped by who they are.
//   work   — professionals: certifications, the AI-proof 30-day plan, future-skills lessons, CV builder, toolkit, brief.
//   campus — universities, polytechnics, colleges: CV builder, CGPA planner, "is my course AI-proof?", lessons, toolkit.
//   school — secondary: career paths, AI-smart lessons, prompt lab, essay and interview coach, daily brief.
// v1.12 adds the CV builder, CV upload, the CGPA planner, the Skill Passport and six new tools.
import { api } from "../api.js";
import { isSecondary, state } from "../main.js";
import { online } from "../offline.js";
import { bar, h, icon, mdEl, toast } from "../ui.js";
import { exportButton, nodesBlocks } from "../export.js";
import { askCompanion } from "../companion.js";
import { listen, Recognition } from "../listen.js";
import { futureParts } from "./future.js";
import { circlesCard } from "./circles.js";
import { cvBuilder, uploadButton } from "./cvbuilder.js";
import { cgpaPlanner } from "./cgpa.js";
import { pathwayForProfile } from "../proPathways.js";

const KIND = { chartered: "Chartered status", certification: "Certification", membership: "Membership", licence: "Licence to practise" };
const TABS = {
  work: [["overview", "Overview"], ["route", "My goal"], ["jobs", "Jobs & gigs"], ["cv", "CV builder"], ["toolkit", "Toolkit"], ["plan", "AI-proof plan"], ["skills", "Skills"], ["certs", "Certifications"], ["brief", "Daily brief"]],
  campus: [["overview", "Overview"], ["jobs", "Jobs & internships"], ["cv", "CV builder"], ["cgpa", "CGPA planner"], ["toolkit", "Toolkit"], ["plan", "AI and my course"], ["skills", "Skills"], ["certs", "Certifications"], ["brief", "Daily brief"]],
  school: [["overview", "Overview"], ["toolkit", "Tools"], ["skills", "AI-smart lessons"], ["brief", "Daily brief"]],
};
const HERO = {
  work: ["My Path", "Grow your career. Stay ahead of AI.", "Certifications, an AI-proof plan, a recruiter-ready CV and coaching tools to move up."],
  campus: ["My Path", "Graduate ready for the AI era.", "Your CV, your CGPA, the skills employers now want, and coaching for your first job or project."],
  school: ["My Path", "Discover your future. Learn to use AI well.", "Find the courses and careers that fit you, learn to use AI honestly, and get coached on essays and interviews."],
};
const TOOLS = {
  pitch: { icon: "mic", blurb: "Rehearse a presentation or pitch out loud. Get scored on structure, clarity and persuasion, your pace and filler words, a stronger version and the questions you'll be asked." },
  writing: { icon: "pencil", blurb: "Emails, memos and reports: a polished version, a short version, a subject line, and the phrases that could land badly." },
  decoder: { icon: "scan", blurb: "Circulars, policies, regulations and contracts: what it really says, what it means for you, actions and deadlines, risks, and an email to your team." },
  minutes: { icon: "summary", blurb: "Rough notes or a transcript in. Clean minutes out: decisions, who does what by when, open issues and a follow-up email." },
  cv: { icon: "file", blurb: "Upload or paste your CV. Get a score, what to fix, stronger lines, ATS tips and the keywords recruiters search for." },
  coverLetter: { icon: "mail", blurb: "Paste the job advert and a little about you. Get a tailored letter, an email subject line and a follow-up." },
  linkedin: { icon: "user", blurb: "Three headlines, an About section and post ideas that show what you can do." },
  interview: { icon: "chat", blurb: "The questions you're likely to face, then practise an answer and get it scored." },
  scenario: { icon: "puzzle", blurb: "A realistic workplace situation to handle. Write what you'd do and get coached like a senior colleague would." },
  negotiate: { icon: "trend", blurb: "A word-for-word script for a raise or a new offer, and what else to ask for." },
  promptLab: { icon: "wand", blurb: "Write a prompt for ChatGPT or Gemini, get it scored and see a much better version. The key AI skill." },
  careerPaths: { icon: "compass", blurb: "Three realistic paths for you, with the steps, skills and credentials, and how AI is changing each one." },
  project: { icon: "layers", blurb: "Final-year project or seminar: strong topics, a chapter outline, methods and sources, and honest AI use." },
  essay: { icon: "pencil", blurb: "Scholarship essays and personal statements: a score, what to fix and a stronger opening, in your voice." },
};
const DESK = { pitch: "Rehearse a pitch", writing: "Polish an email or memo", decoder: "Decode a document", minutes: "Write up a meeting" };
// What each tool asks for: the label of its text box, the placeholder and whether it takes a role.
const ASK = {
  pitch: { label: "Your talk", rows: 9, ph: "Tap Speak and give your talk as you would on the day, or paste your script or slide notes.", role: "What is it?", rolePh: "e.g. Budget pitch to the board, sales pitch, conference talk", speak: true },
  writing: { label: "What you've written", rows: 9, ph: "Paste your email, memo, report section or message.", role: "Who is it for?", rolePh: "e.g. My MD, a client, the whole team" },
  decoder: { label: "The document", rows: 12, ph: "Paste the circular, policy, regulation or contract, or upload it as a PDF or Word file.", role: "Your role", upload: true },
  minutes: { label: "Your meeting notes or transcript", rows: 10, ph: "Paste rough notes or a transcript, or tap Speak and talk through what happened. Names, decisions and dates help.", role: "The meeting", rolePh: "e.g. Finance weekly, project kick-off", upload: true },
  cv: { label: "Your CV", rows: 12, ph: "Paste the text of your CV here, or upload it as a PDF or Word file.", role: "Role you're applying for", upload: true },
  coverLetter: { label: "The job advert and a little about you", rows: 9, ph: "Paste the advert, then add two or three lines about your experience and why you want the job.", role: "Role", upload: true },
  linkedin: { label: "Tell me about you", rows: 6, ph: "Your experience, two or three achievements you're proud of, and where you want to go next.", role: "Role you're aiming at" },
  interview: { label: "Anything about the interview (optional)", rows: 4, ph: "Optional: the company, the job advert, the scholarship or school.", role: "The role, course or scholarship" },
  scenario: { label: "What should the challenge be about? (optional)", rows: 3, ph: "Optional: e.g. a difficult client, a missed deadline, using AI on confidential data.", role: "Your role" },
  negotiate: { label: "Your situation", rows: 6, ph: "Your role, current pay, what you want, your achievements this year, and whether it's a raise or a new offer.", role: "Role" },
  promptLab: { label: "Your prompt", rows: 5, ph: "Write the prompt exactly as you'd type it into ChatGPT, Gemini or Copilot.", goal: "What do you want the AI to do?" },
  careerPaths: { label: "What do you enjoy, or what do you want? (optional)", rows: 4, ph: "Optional: subjects or work you enjoy, what you're good at, where you'd like to live and work." },
  project: { label: "Your idea, topic or problem", rows: 5, ph: "Your department and any idea you have, even a rough one. e.g. Mass Communication: social media and youth voting." },
  essay: { label: "Your essay", rows: 12, ph: "Paste your essay or personal statement.", role: "What is it for?", rolePh: "e.g. MTN Foundation scholarship, UK university personal statement", upload: true },
};

function credCard(c, who, p) {
  const price = c.pricing || {};
  return h("article", { class: "cred-card" + (c.required ? " required" : "") },
    h("div", { class: "row between", style: { alignItems: "flex-start", gap: "10px" } },
      h("div", { style: { minWidth: 0 } }, h("p", { class: "eyebrow dark" }, [KIND[c.kind] || "Certification", c.region === "International" ? "International" : "Nigeria"].join(" · ")), h("h3", null, c.name), h("p", { class: "small muted", style: { margin: "2px 0 0" } }, c.body)),
      h("div", { class: "cred-badges" }, h("span", { class: `pill ${price.type === "free" ? "good" : ""}` }, price.display || "Fee varies"), c.required ? h("span", { class: "pill accent" }, "Needed to practise") : null)),
    h("p", { class: "small", style: { margin: "10px 0 6px" } }, c.why),
    c.path ? h("p", { class: "small muted", style: { margin: "0 0 8px" } }, h("b", null, "How: "), c.path) : null,
    price.note ? h("p", { class: "tiny muted cred-price-note" }, price.note) : null,
    c.reasons?.length ? h("div", { class: "chip-pick" }, c.reasons.slice(0, 3).map((r) => h("span", { class: "chip" }, r))) : null,
    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
      state.config?.features?.proCentre === false ? null : h("a", { class: "btn small", href: `/pro/find?q=${encodeURIComponent(c.name)}`, "data-link": "" }, icon("target"), "Prepare for it"), // v2.93
      c.url ? h("a", { class: "btn soft small", href: c.url, target: "_blank", rel: "noopener" }, icon("globe"), /placng\.org/.test(c.url) ? "The law behind it" : "Official site") : null,
      price.sourceUrl && price.sourceUrl !== c.url ? h("a", { class: "btn ghost small", href: price.sourceUrl, target: "_blank", rel: "noopener" }, icon("globe"), "Fee details") : null,
      h("button", { class: "btn ghost small", type: "button", onclick: () => askCompanion(`I'm ${who || "a working professional"}${p.qualification ? ` with a ${p.qualification}${p.discipline ? ` in ${p.discipline}` : ""}` : ""}. Is the ${c.name} from ${c.body} right for me, and how would I prepare for it alongside work?`) }, icon("chat"), `Ask ${state.config.assistantName}`)));
}

const list = (items, cls = "tick-list good") => (items?.length ? h("ul", { class: cls }, items.map((x) => h("li", null, x))) : null);
const copyBtn = (txt) => h("button", { class: "btn ghost small", type: "button", onclick: () => navigator.clipboard?.writeText(txt).then(() => toast("Copied"), () => {}) }, icon("copy"), "Copy");
const card = (title, ...body) => h("div", { class: "card" }, h("h3", { class: "section-title" }, title), ...body);
const copyCard = (title, txt, md) => (txt ? h("div", { class: "card" }, h("div", { class: "row between" }, h("h3", { class: "section-title" }, title), copyBtn(txt)), md ? mdEl(txt) : h("p", { class: "pre" }, txt)) : null);
const score = (n, of, line) => h("div", { class: "card tool-score" }, h("b", null, `${n}/${of}`), h("p", null, line));
const issues = (title, xs) => (xs?.length ? card(title, h("ul", { class: "tick-list warn" }, xs.map((x) => h("li", null, h("b", null, x.issue), h("small", null, x.fix))))) : null);
const two = (a, b) => h("div", { class: "grid two" }, a, b);
const chips = (xs) => h("div", { class: "chip-pick" }, xs.map((k) => h("span", { class: "chip" }, k)));

/*
 * v1.13 Speak instead of typing, in any tool box. For the pitch coach it also times the talk and counts words and
 * filler words, so the coach can comment on delivery. All on the phone: only the words are sent.
 */
const FILLERS = /\b(um+|uh+|erm|er|ehn|like|you know|basically|actually|i mean|kind of|sort of)\b/gi;
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
export function dictation(box, onTick) {
  if (!Recognition) return null;
  let session = null, keep = false, since = 0, ms = 0, timer = 0, starting = false;
  const heard = []; // what each listening run heard, kept apart from typed text for the delivery figures
  const btn = h("button", { class: "chip tk-mic", type: "button" });
  const draw = () => { btn.classList.toggle("on", keep); btn.replaceChildren(icon(keep ? "stop" : "mic"), keep ? " Stop" : " Speak"); };
  const spoken = () => ms + (keep && since ? Date.now() - since : 0);
  const stop = () => { if (!keep) return; keep = false; ms = spoken(); since = 0; clearInterval(timer); session?.stop(); session = null; draw(); onTick?.(); };
  btn.addEventListener("click", async () => {
    if (keep) return stop();
    if (starting) return;
    starting = true;
    const base = box.value.trim();
    const run = heard.push("") - 1;
    session = await listen({
      alive: () => box.isConnected,
      onText: (fin, interim) => {
        heard[run] = fin;
        box.value = [base, fin, interim].filter(Boolean).join(" ").slice(0, box.maxLength > 0 ? box.maxLength : undefined);
        box.dispatchEvent(new Event("input"));
      },
      onStop: () => stop(),
    });
    starting = false;
    if (!session) return;
    keep = true;
    since = Date.now();
    timer = setInterval(() => (box.isConnected ? onTick?.() : stop()), 1000);
    draw();
  });
  draw();
  return {
    btn, stop, listening: () => keep,
    /** How the talk was delivered, once there's enough of it to judge. */
    stats() {
      const all = heard.join(" ");
      const words = all.split(/\s+/).filter(Boolean);
      const t = spoken();
      if (!t) return null;
      const fillers = {};
      for (const m of all.toLowerCase().matchAll(FILLERS)) fillers[m[1]] = (fillers[m[1]] || 0) + 1;
      return { ms: t, words: words.length, wpm: t > 10000 ? Math.round(words.length / (t / 60000)) : 0, fillers };
    },
  };
}
const statsLine = (s) => (s ? [clock(s.ms), `${s.words} words`, s.wpm ? `${s.wpm} words a minute` : "", Object.keys(s.fillers).length ? `fillers: ${Object.entries(s.fillers).map(([k, n]) => `${k} ×${n}`).join(", ")}` : ""].filter(Boolean).join(" · ") : "");
const marksRow = (marks) => h("div", { class: "card tk-marks" }, Object.entries(marks).map(([k, v]) => h("div", null,
  h("div", { class: "row between" }, h("small", null, k), h("b", null, `${v}/10`)), bar(v * 10, v >= 7 ? "good" : v >= 5 ? "" : "accent"))));

function toolResult(r, ctx) {
  const R = {
    pitch: () => [score(r.score, 10, r.verdict), marksRow(r.marks),
      r.delivery ? h("p", { class: "notice info small" }, icon("mic"), " ", r.delivery) : null,
      r.strengths.length ? card("What works", list(r.strengths)) : null, issues("Make it stronger", r.improve),
      copyCard("Open with", r.opening), copyCard("Close with", r.closing), copyCard("A stronger version", r.better, true),
      r.questions.length ? card("Questions you'll probably get", ...r.questions.map((x) => h("details", { class: "iq" }, h("summary", null, h("b", null, x.q)), h("p", { class: "small" }, x.answer)))) : null,
      h("button", { class: "btn soft block", type: "button", onclick: ctx.again }, icon("mic"), "Rehearse again")],
    writing: () => [score(r.score, 10, [r.what, r.tone].filter(Boolean).join(". ")),
      issues("What to change", r.fixes),
      copyCard("Subject line", r.subject),
      copyCard("Ready to send", r.polished), copyCard("The short version", r.shorter),
      r.risky.length ? card("Could land badly", h("ul", { class: "tick-list warn" }, r.risky.map((x) => h("li", null, h("b", null, `"${x.phrase}"`), h("small", null, `${x.why} Try: "${x.instead}"`))))) : null],
    decoder: () => [h("div", { class: "card tool-score" }, h("b", null, icon("scan")), h("p", null, r.docType ? h("small", { class: "muted", style: { display: "block" } }, r.docType) : null, r.gist)),
      copyCard("The one-minute brief", r.brief, true),
      r.forYou ? card("What it means for you", h("p", null, r.forYou)) : null,
      r.actions.length ? card("What to do", h("ul", { class: "tick-list good" }, r.actions.map((x) => h("li", null, h("b", null, x.what), x.by ? h("small", null, `By ${x.by}`) : null)))) : null,
      r.risks.length ? card("Watch out for", list(r.risks, "tick-list warn")) : null,
      r.questions.length ? card("Ask before you act", list(r.questions, "tick-list")) : null,
      copyCard("Email to your team", r.email)],
    minutes: () => [h("div", { class: "card" }, h("h3", { class: "section-title" }, r.title || "Minutes"), h("p", null, r.summary)),
      r.decisions.length ? card("Decisions", list(r.decisions)) : null,
      r.actions.length ? card("Actions", h("table", { class: "tk-actions" }, h("thead", null, h("tr", null, h("th", null, "What"), h("th", null, "Who"), h("th", null, "By"))),
        h("tbody", null, r.actions.map((x) => h("tr", null, h("td", null, x.task), h("td", null, x.owner || h("span", { class: "muted" }, "?")), h("td", null, x.due || h("span", { class: "muted" }, "?"))))))) : null,
      r.open.length ? card("Still open", list(r.open, "tick-list warn")) : null,
      copyCard("Copy the minutes", minutesText(r)), copyCard("Follow-up email", r.email)],
    cv: () => [score(r.score, 100, r.verdict),
      r.strengths.length ? card("What works", list(r.strengths)) : null, issues("Fix these", r.fixes),
      copyCard("Your new summary", r.summary),
      r.bullets.length ? card("Stronger lines", ...r.bullets.map((b) => h("div", { class: "before-after" }, b.before ? h("p", { class: "small muted" }, h("s", null, b.before)) : null, h("p", null, b.after)))) : null,
      r.keywords.length ? card("Keywords to include", chips(r.keywords)) : null,
      r.atsTips?.length ? card("So application software reads it well", list(r.atsTips, "tick-list")) : null,
      h("a", { class: "card flat tt-link", href: "/career?tab=cv", "data-link": "" }, h("span", { class: "tt-ico" }, icon("file")), h("span", null, h("b", null, "Rebuild it in the CV builder"), h("small", { class: "muted", style: { display: "block" } }, "Import this CV, polish it and save a clean PDF.")), icon("next"))],
    coverLetter: () => [r.subject ? h("div", { class: "card tool-score" }, h("b", null, "Subject"), h("p", null, r.subject)) : null, copyCard("Your cover letter", r.letter),
      r.highlights.length ? card("What it leans on", list(r.highlights)) : null, copyCard("Follow-up message, a week later", r.followUp)],
    linkedin: () => [card("Headlines", ...r.headlines.map((x) => h("div", { class: "row between copy-row" }, h("p", null, x), copyBtn(x)))), copyCard("About", r.about),
      card("Skills to list", chips(r.skills)), r.posts.length ? card("Post ideas", list(r.posts, "tick-list")) : null],
    interview: () => (r.questions
      ? r.questions.map((q, i) => h("details", { class: "card iq" },
        h("summary", null, h("b", null, `${i + 1}. ${q.q}`)), h("p", { class: "small" }, h("b", null, "They're testing: "), q.why), h("p", { class: "small" }, h("b", null, "Tip: "), q.tip),
        h("button", { class: "btn soft small", type: "button", onclick: () => ctx.practise(q.q) }, icon("mic"), "Practise this one")))
      : [score(r.score, 10, "Your answer, scored like a real interview."), two(card("Good", list(r.good)), card("Improve", list(r.improve, "tick-list warn"))), copyCard("A stronger answer", r.betterAnswer)]),
    scenario: () => (r.challenge
      ? [h("div", { class: "card scenario" }, h("p", { class: "fc-eyebrow" }, "Your challenge"), h("h3", null, r.challenge.title), h("p", null, r.challenge.situation), h("p", { class: "scenario-task" }, icon("target"), h("b", null, r.challenge.task)),
        r.challenge.hints.length ? h("details", { class: "small" }, h("summary", null, "Two things to think about"), list(r.challenge.hints, "tick-list")) : null,
        h("button", { class: "btn block", type: "button", onclick: () => ctx.respond(`${r.challenge.title}\n${r.challenge.situation}\nTask: ${r.challenge.task}`) }, icon("pencil"), "Write how I'd handle it"))]
      : [score(r.score, 10, r.lesson || "How you handled it."), two(card("Strong", list(r.strong)), card("Risky", list(r.risks, "tick-list warn"))), copyCard("How an expert would handle it", r.expert, true)]),
    negotiate: () => [r.range ? h("div", { class: "card tool-score" }, h("b", null, "Your ask"), h("p", null, r.range)) : null, copyCard("What to say", r.script, true),
      two(card("Your strongest points", list(r.points)), card("Avoid", list(r.avoid, "tick-list warn"))), r.beyondPay.length ? card("Also worth asking for", list(r.beyondPay, "tick-list")) : null],
    promptLab: () => [score(r.score, 10, r.verdict), r.missing.length ? card("What your prompt is missing", list(r.missing, "tick-list warn")) : null,
      copyCard("A much better prompt", r.better), r.why.length ? card("Why it works better", list(r.why, "tick-list")) : null,
      r.safety ? h("p", { class: "notice info small" }, icon("shield"), " ", r.safety) : null],
    careerPaths: () => [r.intro ? h("p", { class: "lead" }, r.intro) : null, ...r.paths.map((x, i) => h("details", { class: "card path-card", open: i === 0 },
      h("summary", null, h("span", { class: "path-n" }, String(i + 1)), h("b", { class: "grow" }, x.title), icon("next")),
      h("p", { class: "small" }, x.fit),
      x.steps.length ? h("ol", { class: "path-steps" }, x.steps.map((s) => h("li", null, s))) : null,
      x.skills.length ? h("div", null, h("small", { class: "muted" }, "Skills"), chips(x.skills)) : null,
      x.credentials.length ? h("p", { class: "small" }, h("b", null, "Helps: "), x.credentials.join(" · ")) : null,
      x.outlook ? h("p", { class: "small" }, h("b", null, "AI and this path: "), x.outlook) : null,
      x.earnings ? h("p", { class: "small muted" }, h("b", null, "Earnings: "), x.earnings) : null)),
      r.firstStep ? h("div", { class: "card studio-next" }, h("p", { class: "fc-eyebrow" }, "This week"), h("p", null, r.firstStep)) : null],
    project: () => [r.topics.length ? card("Topic ideas", ...r.topics.map((x) => h("div", { class: "skill-item" }, h("b", null, x.title), h("p", { class: "small" }, x.why)))) : null,
      r.outline.length ? card("Chapter outline", h("ol", { class: "path-steps" }, r.outline.map((x) => h("li", null, x)))) : null,
      copyCard("Method", r.methods, true), r.sources.length ? card("Where to look", list(r.sources, "tick-list")) : null,
      r.pitfalls.length ? card("Avoid", list(r.pitfalls, "tick-list warn")) : null, r.aiUse ? h("p", { class: "notice info small" }, icon("shield"), " ", r.aiUse) : null],
    essay: () => [score(r.score, 10, r.verdict), r.strengths.length ? card("What works", list(r.strengths)) : null, issues("Make it stronger", r.improve),
      copyCard("A stronger opening", r.opening), r.checklist.length ? card("Before you submit", list(r.checklist, "tick-list")) : null],
  };
  return h("div", { class: "stack" }, (R[r.kind] || (() => []))());
}

/** The minutes as plain text, to paste into an email or a document. */
const minutesText = (r) => [r.title, "", r.summary, r.decisions.length ? `\nDecisions\n${r.decisions.map((x) => `- ${x}`).join("\n")}` : "",
  r.actions.length ? `\nActions\n${r.actions.map((x) => `- ${x.task}${x.owner ? ` (${x.owner})` : ""}${x.due ? `, by ${x.due}` : ""}`).join("\n")}` : "",
  r.open.length ? `\nStill open\n${r.open.map((x) => `- ${x}`).join("\n")}` : ""].filter((x) => x !== "").join("\n").trim();

function toolkit(f, p) {
  const box = h("div");
  const open = (id, preset = {}) => {
    const a = ASK[id] || ASK.linkedin;
    const qa = id === "interview" || id === "scenario";
    const answering = qa && !!preset.question;
    const role = h("input", { class: "input", id: "tk-role", maxlength: 100, value: preset.role || (a.rolePh ? "" : p.jobTitle || p.programme || p.dreamCourse || ""), placeholder: a.rolePh || "e.g. Senior Accountant, Graduate Trainee" });
    const textBox = h("textarea", { class: "input", id: "tk-text", rows: a.rows, maxlength: f.tools.find((t) => t.id === id)?.max || 3000, placeholder: a.ph });
    const count = h("small", { class: "muted tk-count" });
    const recount = () => { count.textContent = `${textBox.value.length.toLocaleString()} / ${textBox.maxLength.toLocaleString()}`; };
    textBox.addEventListener("input", recount);
    recount();
    const live = h("small", { class: "muted tk-live" });
    const mic = a.goal ? null : dictation(textBox, () => { if (a.speak) live.textContent = statsLine(mic.stats()); });
    const goal = h("input", { class: "input", id: "tk-goal", maxlength: 400, placeholder: "e.g. Explain photosynthesis so I understand it, not write my homework" });
    const question = h("textarea", { class: "input", id: "tk-q", rows: 3, maxlength: 1500, readonly: id === "scenario" });
    question.value = preset.question || "";
    const answer = h("textarea", { class: "input", id: "tk-a", rows: 7, maxlength: 3000, placeholder: id === "scenario" ? "What would you do, step by step, and why?" : "Type your answer the way you'd say it" });
    const out = h("div");
    const label = answering ? (id === "scenario" ? "Coach me" : "Score my answer") : id === "interview" ? "Show likely questions" : id === "scenario" ? "Give me a challenge" : id === "careerPaths" ? "Map my paths" : "Get my results";
    const go_ = h("button", { class: "btn big block", type: "button", disabled: !f.ai || !online() }, icon("sparkle"), label);
    go_.addEventListener("click", async () => {
      mic?.stop();
      const delivery = a.speak ? mic?.stats() : null;
      go_.disabled = true;
      out.replaceChildren(h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `${state.config.assistantName} is working on it…`)));
      try {
        const r = await api.post(`/api/future/tool/${id}`, { role: role.value, text: textBox.value, question: answering ? question.value : id === "promptLab" ? goal.value : delivery?.wpm ? `Spoke for ${clock(delivery.ms)} at ${delivery.wpm} words a minute. Filler words heard: ${Object.entries(delivery.fillers).map(([k, n]) => `${k} ×${n}`).join(", ") || "none"}.` : "", answer: answering ? answer.value : "" });
        const result = toolResult(r, { practise: (q) => open("interview", { role: role.value, question: q }), respond: (q) => open("scenario", { role: role.value, question: q }), again: () => open(id, { role: role.value }) });
        // v1.14 every tool's result as a Simrah PDF or Word file, or text to paste.
        const toolName = f.tools.find((t) => t.id === id)?.name || "My Path";
        const forRole = role.value.trim();
        out.replaceChildren(h("div", { class: "row wrap export-row" }, exportButton(() => ({
          title: r.title || (forRole ? `${toolName}: ${forRole}` : toolName),
          kind: "My Path",
          blocks: nodesBlocks(result),
        }), { label: "Save as PDF or Word" })), result);
        out.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) { out.replaceChildren(); toast(e.message); }
      go_.disabled = false;
    });
    const fields = answering
      ? [h("label", { class: "field" }, h("span", null, id === "scenario" ? "The challenge" : "Question"), question), h("label", { class: "field" }, h("span", null, "Your answer"), answer)]
      : [a.goal ? h("label", { class: "field" }, h("span", null, a.goal), goal) : null,
        h(mic || a.upload ? "div" : "label", { class: "field" }, h("span", { class: "row between" }, a.label, h("span", { class: "row", style: { gap: "6px" } }, mic?.btn, a.upload ? uploadButton((t) => { textBox.value = t.slice(0, textBox.maxLength); recount(); }) : null)), textBox, h("span", { class: "row between" }, a.speak ? live : h("span"), count))];
    box.replaceChildren(
      h("button", { class: "link-btn", type: "button", onclick: drawList }, icon("back"), "All tools"),
      h("div", { class: "card stack tool-open" },
        h("div", { class: "fc-head" }, h("span", { class: "fc-ico soft" }, icon(TOOLS[id]?.icon || "sparkle")), h("b", { class: "grow" }, f.tools.find((t) => t.id === id)?.name || id)),
        h("p", { class: "small muted" }, TOOLS[id]?.blurb),
        a.role ? h("label", { class: "field" }, h("span", null, a.role), role) : null,
        ...fields, go_, h("p", { class: "tiny muted" }, "Private to you: not shared with anyone and not kept after you leave this page.")),
      out);
    window.scrollTo(0, 0);
  };
  const drawList = () => box.replaceChildren(h("div", { class: "tool-grid" }, f.tools.map((t) => h("button", { class: "card tool-card", type: "button", onclick: () => open(t.id) },
    h("span", { class: "fc-ico soft" }, icon(TOOLS[t.id]?.icon || "sparkle")), h("b", null, t.name), h("small", null, TOOLS[t.id]?.blurb || "")))));
  drawList();
  box.openTool = open;
  return box;
}

/** The Skill Passport card: a public page of the learner's certificates, lessons and skills, off until they turn it on. */
function passportCard(initial) {
  let st = initial || { on: false, url: null };
  const box = h("div", { class: "card passport-card" });
  const draw = () => {
    const sw = h("input", { type: "checkbox", checked: st.on, "aria-label": "Share my Skill Passport" });
    sw.addEventListener("change", async () => {
      try { st = await api.put("/api/career/passport", { on: sw.checked }); draw(); toast(st.on ? "Your Skill Passport is live" : "Your Skill Passport is private"); } catch (e) { toast(e.message); sw.checked = !sw.checked; }
    });
    box.replaceChildren(
      h("div", { class: "fc-head" }, h("span", { class: "fc-ico" }, icon("award")), h("div", { class: "grow" }, h("p", { class: "fc-eyebrow" }, "New · Skill Passport"), h("b", null, "Show what you've learned")),
        h("label", { class: "pp-switch" }, sw, h("i"))),
      h("p", { class: "small" }, "A public page with your certificates, courses and skills, verified by the app. Put the link on your CV, LinkedIn or WhatsApp status."),
      st.on && st.url ? h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn soft small", href: st.url, target: "_blank", rel: "noopener" }, icon("eye"), "Open"),
        copyBtn(st.url),
        h("a", { class: "btn soft small", href: `https://wa.me/?text=${encodeURIComponent(`My Skill Passport on ${state.config.appName}: ${st.url}`)}`, target: "_blank", rel: "noopener" }, icon("whatsapp"), "Share")) : h("small", { class: "muted" }, "Off: only you can see your record."));
  };
  draw();
  return box;
}

/**
 * v2.50 My Path is retired as a page. Its useful parts live on as their own pages, reached from Grow:
 *   /toolkit coaching tools · /cgpa CGPA planner · /jobs jobs and internships · /ai-proof AI-proof plan ·
 *   /ai-skills future-skills lessons · /certs certifications · /goal my goal (professionals) · /brief daily AI brief.
 * `careerPage("toolkit", "Career toolkit")` opens one of them on its own, without the My Path header and tabs.
 */
export const careerPage = (tabId, title) => ({ main, setTitle, query }) => career({ main, setTitle, query: new URLSearchParams({ tab: tabId, ...(query?.get?.("tool") ? { tool: query.get("tool") } : {}) }), only: title });

export async function career({ main, setTitle, query, only = "" }) {
  const certsOn = state.config.features?.career !== false;
  const futureOn = state.config.features?.futureReady !== false;
  main.className = "main wide";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "180px" } }));
  const [d, f] = await Promise.all([
    certsOn ? api.get("/api/career").catch(() => null) : null,
    futureOn ? api.get("/api/future").catch((e) => ({ error: e.message })) : null,
  ]);
  const fOk = f && !f.error ? f : null;
  const group = fOk?.group || (isSecondary() ? "school" : "work");
  const [eyebrow, title, baseLead] = HERO[group];
  setTitle(only || eyebrow, "/");
  const p = { ...(state.user.profile || {}), ...(d?.profile || {}) };
  const pathway = pathwayForProfile(p);
  const lead = group === "work" && pathway ? `Your My Path is set up for ${pathway.focus}. It brings your next steps, study materials, matched lessons and tools together.` : baseLead;
  const who = [p.jobTitle, p.employer && `at ${p.employer}`].filter(Boolean).join(" ") || (group === "campus" ? `${p.programme || "university"} student` : "");
  const parts = fOk ? futureParts(fOk, p) : null;
  const tabs = TABS[group].filter(([id]) => (id === "route" ? !!pathway : id === "certs" ? !!d?.suggestions : id === "jobs" ? certsOn && !!fOk : id === "overview" ? true : !!fOk));
  if (only && query.get("tab") === "cgpa" && !tabs.some(([id]) => id === "cgpa")) tabs.push(["cgpa", "CGPA planner"]); // anyone may plan a CGPA, a worker on a part-time degree too
  let tab = tabs.some(([id]) => id === query.get("tab")) ? query.get("tab") : only ? (tabs.find(([id]) => id !== "overview")?.[0] || "overview") : group === "work" && pathway ? "route" : "overview";
  const body = h("div", { class: "studio-body" });
  const seg = h("div", { class: "studio-tabs", role: "tablist" });
  let kit = null;
  const openTool = (id) => { show("toolkit"); kit?.openTool(id); };

  let certFilter = "all", certQuery = "", certLimit = 30;
  const certsView = () => {
    const root = h("div", { class: "stack" });
    const search = h("input", { class: "input", type: "search", maxlength: 100, placeholder: "Search by certification, skill or provider", value: certQuery, "aria-label": "Search certifications" });
    const filterBar = h("div", { class: "seg cred-filters", role: "group", "aria-label": "Filter certifications by price" });
    const count = h("p", { class: "small muted" });
    const items = h("div", { class: "cred-list" });
    const draw = () => {
      const q = certQuery.toLowerCase().trim();
      const filtered = (d?.suggestions || []).filter((c) => (certFilter === "all" || c.pricing?.type === certFilter) && (!q || `${c.name} ${c.body} ${c.kind}`.toLowerCase().includes(q)));
      const shown = filtered.slice(0, certLimit);
      count.textContent = `${filtered.length} ${filtered.length === 1 ? "option" : "options"}${certFilter === "all" ? "" : ` · ${certFilter === "unknown" ? "fee not confirmed" : certFilter}`} · ${d?.catalogCount || filtered.length} in the Library`;
      items.replaceChildren(...(shown.length ? shown.map((c) => credCard(c, who, p)) : [h("div", { class: "card flat empty" }, icon("award"), h("b", null, "No matching certifications"), h("p", { class: "small muted" }, "Try another search or choose a different price filter."))]));
      if (filtered.length > shown.length) items.append(h("button", { class: "btn soft", type: "button", onclick: () => { certLimit += 30; draw(); } }, `Show ${Math.min(30, filtered.length - shown.length)} more`));
    };
    const drawFilters = () => filterBar.replaceChildren(...[["all", "All"], ["free", "Free"], ["paid", "Paid"], ["unknown", "Check fee"]].map(([id, label]) => h("button", { type: "button", class: certFilter === id ? "on" : "", "aria-pressed": String(certFilter === id), onclick: () => { certFilter = id; certLimit = 30; drawFilters(); draw(); } }, label)));
    search.addEventListener("input", () => { certQuery = search.value; certLimit = 30; draw(); });
    drawFilters();
    root.replaceChildren(
      h("p", { class: "lead" }, who ? `Certification and learning options for ${who}${p.qualification ? `, with a ${p.qualification}` : ""}.` : "Explore professional credentials and free digital learning options matched to your profile."),
      d.missing.length ? h("a", { class: "notice info small role-nudge", href: "/welcome?edit=1", "data-link": "" }, icon("pencil"),
        h("span", null, h("b", null, "Sharper suggestions: "), `add your ${d.missing.map((m) => ({ employer: "workplace", jobTitle: "job title", qualification: "highest qualification", programme: "course of study" })[m]).join(", ")} to your profile.`), icon("next")) : null,
      h("div", { class: "cred-controls" }, search, filterBar), count, items,
      h("p", { class: "tiny muted" }, icon("shield"), `Prices are shown in Naira using the app's USD/NGN rate where a provider publishes a USD fee. Estimates exclude taxes and can differ by country or exam delivery. Confirm current requirements, fees and exemptions with the official provider before registering.`));
    draw();
    return root;
  };

  const jobsView = () => {
    const campus = group === "campus";
    const search = h("input", { class: "input", type: "search", maxlength: 100, value: p.jobTitle || p.programme || p.discipline || "", placeholder: campus ? "e.g. Data analyst, finance intern, graduate trainee" : "e.g. Accountant, project manager, UX designer", "aria-label": "Role or opportunity to search for" });
    const category = h("select", { class: "input", "aria-label": "Opportunity type" }, [
      ["jobs", campus ? "Graduate & entry-level jobs" : "Professional jobs & contracts"],
      ["internships", "Internships and placements"],
      ["freelance", "Paid freelance work"],
    ].map(([id, label]) => h("option", { value: id, selected: id === (campus ? "internships" : "jobs") }, label)));
    const region = h("select", { class: "input", "aria-label": "Search region" }, [
      ["nigeria", "Nigeria"], ["international", "International · open to Nigerians"],
    ].map(([id, label]) => h("option", { value: id, selected: id === "nigeria" }, label)));
    const location = h("input", { class: "input", type: "text", maxlength: 100, placeholder: "City or country (optional)", "aria-label": "Preferred city or country" });
    const status = h("p", { class: "small muted job-status", role: "status", "aria-live": "polite" });
    const results = h("div", { class: "job-results stack" });
    const button = h("button", { class: "btn", type: "button", disabled: !fOk?.webSearch, onclick: run }, icon("search"), "Find 30 opportunities");
    function draw(data) {
      const jobs = data.jobs || [];
      status.textContent = data.note || `${data.count || jobs.length} opportunities found.`;
      results.replaceChildren(...jobs.map((j) => h("article", { class: "card job-card" },
        h("div", { class: "row between job-card-head" }, h("div", null, h("p", { class: "eyebrow dark" }, [j.type, j.location].filter(Boolean).join(" · ")), h("h3", null, j.title), h("p", { class: "small muted", style: { margin: "2px 0 0" } }, j.company)),
          h("span", { class: "pill" }, j.pay || "Pay not stated")),
        j.summary ? h("p", { class: "small" }, j.summary) : null,
        j.match ? h("p", { class: "small job-match" }, h("b", null, "Why it fits: "), j.match) : null,
        j.requirements?.length ? h("div", { class: "chip-pick" }, j.requirements.map((x) => h("span", { class: "chip" }, x))) : null,
        h("div", { class: "row wrap job-card-foot" }, j.posted ? h("small", { class: "muted" }, `Posted ${j.posted}`) : null, j.deadline ? h("small", { class: "muted" }, `Deadline ${j.deadline}`) : null,
        h("a", { class: "btn soft small", href: j.url, target: "_blank", rel: "noopener noreferrer" }, icon("globe"), "View advert / apply"), j.source ? h("small", { class: "muted" }, `Source: ${j.source}`) : null))));
      if (!jobs.length) results.replaceChildren(h("div", { class: "card flat empty" }, icon("search"), h("b", null, "No adverts could be checked this time"), h("p", { class: "small muted" }, "Try a broader role or a different region, or search the job sites below.")));
      // v1.42.2 ready-made searches on the big job sites, so there is always somewhere to look.
      if (data.boards?.length) results.append(h("div", { class: "card flat stack" }, h("b", null, "Search the job sites too"),
        h("div", { class: "row wrap", style: { gap: "6px" } }, data.boards.map((b) => h("a", { class: "btn soft small", href: b.url, target: "_blank", rel: "noopener noreferrer" }, icon("globe"), b.name)))));
    }
    async function run() {
      button.disabled = true;
      button.replaceChildren(icon("refresh"), " Searching current adverts…");
      status.textContent = "Starting a live search in the background. This page will stay responsive.";
      results.replaceChildren(h("div", { class: "skeleton", style: { height: "220px" } }));
      try {
        const started = await api.post("/api/career/jobs", { search: search.value, category: category.value, region: region.value, location: location.value }, { noOffline: true });
        if (started.state === "done") { draw(started.data); return; }
        const began = Date.now();
        let delay = 1600;
        while (Date.now() - began < 6 * 60_000) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          const task = await api.get(`/api/career/jobs/${encodeURIComponent(started.id)}`, { noOffline: true });
          if (task.state === "done") { draw(task.data); return; }
          if (task.state === "failed") throw Object.assign(new Error(task.error || "Simrah couldn't retrieve verified adverts just now. Please try again."), { boards: task.boards });
          const seconds = Math.round((Date.now() - began) / 1000);
          status.textContent = seconds < 35 ? "Checking live job and internship sources…" : `Still searching and checking adverts (${seconds}s). This can take two or three minutes; you can leave this page and come back.`;
          if (seconds > 45) delay = 3000;
        }
        throw new Error("The live search is taking longer than usual. Try again shortly; a finished search is saved for 90 minutes.");
      } catch (e) {
        status.textContent = e.message;
        results.replaceChildren(h("div", { class: "notice info small" }, icon("shield"), " Try again in a moment, or a broader role."));
        if (e.boards?.length) draw({ jobs: [], boards: e.boards, note: e.message }); // v1.42.3 the job sites still help
      } finally {
        button.disabled = !fOk?.webSearch;
        button.replaceChildren(icon("search"), "Find 30 opportunities");
      }
    }
    region.addEventListener("change", () => { location.placeholder = region.value === "nigeria" ? "City or state in Nigeria (optional)" : "Country or remote preference (optional)"; });
    return h("div", { class: "stack job-finder" },
      h("div", { class: "card job-search-form stack" },
        h("div", null, h("p", { class: "fc-eyebrow" }, "Live · profile matched"), h("h3", { class: "section-title" }, campus ? "Find your next opportunity" : "Find your next role"), h("p", { class: "small muted" }, "Searches for up to 30 current adverts in the background, so a slow source won't block the page. Search results are reused for 90 minutes; confirm each advert is still open before applying.")),
        h("label", { class: "field" }, h("span", null, "Role or skill area"), search),
        h("div", { class: "grid two" }, h("label", { class: "field" }, h("span", null, "Opportunity type"), category), h("label", { class: "field" }, h("span", null, "Region"), region)),
        h("label", { class: "field" }, h("span", null, "City or country (optional)"), location),
        campus ? h("p", { class: "tiny muted" }, "Choose internships while studying. Graduate roles may ask for final-year status or completed studies; internship pay is shown when the advert states it.") : null,
        h("p", { class: "tiny muted" }, "For international results, Simrah checks whether applicants based in Nigeria are eligible. Only your role, field, qualification, experience or study level, and chosen location are used for matching; your name, employer and contact details are not sent."),
        !fOk?.webSearch ? h("p", { class: "notice info small" }, icon("shield"), " Live matching needs an AI engine with web search enabled. Ask the administrator to configure Gemini, Anthropic or Meta web search.") : null,
        button),
      status, results);
  };

  const link = (ic, title_, sub, onclick, href) => h(href ? "a" : "button", { class: "card flat tt-link", ...(href ? { href, "data-link": "" } : { type: "button", onclick }) }, h("span", { class: "tt-ico" }, icon(ic)),
    h("span", null, h("b", null, title_), h("small", { class: "muted", style: { display: "block" } }, sub)), icon("next"));
  const tile = (ic, label, value, sub, onclick) => h("button", { class: "card studio-tile", type: "button", onclick }, h("span", { class: "fc-ico soft" }, icon(ic)), h("small", null, label), h("b", null, value), h("small", { class: "muted" }, sub));

  const actionHref = (action) => ({
    courses: `/catalogue?q=${encodeURIComponent(pathway?.search || p.certification || p.skillFocus || p.targetRole || p.programme || "")}`,
    upload: "/new",
    timetable: "/timetable",
    toolkit: "/toolkit",
    certifications: "/certs",
    jobs: "/jobs",
    cv: "/cv",
    growth: "/growth",
    promotion: "/promotion",
    record: "/record",
    findCourses: "/find-courses",
    helpers: "/helpers",
  }[action.type] || "/grow");
  const actionAvailable = (action) =>
    (action.type !== "certifications" || !!d?.suggestions) &&
    (action.type !== "jobs" || (certsOn && !!fOk)) &&
    (action.type !== "toolkit" || !!fOk) &&
    (action.type !== "promotion" || state.config.features?.promotion !== false) &&
    (action.type !== "findCourses" || state.config.features?.uniCourses !== false) &&
    (action.type !== "helpers" || state.config.features?.helpers !== false);
  const pathwayView = () => {
    if (!pathway) return h("div", { class: "card empty" }, h("h3", null, "Choose your goal"), h("p", { class: "small muted" }, "Update your study profile to choose what you're working toward and open a pathway shaped for it."), h("a", { class: "btn soft", href: "/welcome?edit=1", "data-link": "" }, "Update profile"));
    const term = String(p.certification || p.awardingBody || "").trim().toLowerCase();
    const official = term ? (d?.suggestions || []).find((c) => `${c.name} ${c.body}`.toLowerCase().includes(term) && c.url) : null;
    const lesson = fOk?.topics?.[0];
    const actions = pathway.actions.filter(actionAvailable);
    return h("div", { class: "stack learner-pathway" },
      h("section", { class: "card studio-next" },
        h("p", { class: "fc-eyebrow" }, "My Path · matched to your profile"),
        h("h3", null, pathway.title),
        h("p", { class: "lead" }, pathway.intro),
        pathway.focus ? h("p", { class: "studio-chip" }, pathway.focus) : null,
        pathway.selectedGoal ? h("p", { class: "small" }, h("b", null, "Your outcome: "), pathway.selectedGoal) : null,
        pathway.selectedStage ? h("p", { class: "small" }, h("b", null, "Current stage: "), pathway.selectedStage) : null,
        pathway.examDate ? h("p", { class: "small" }, h("b", null, "Target date: "), pathway.examDate) : null),
      pathway.outcomes?.length ? h("section", { class: "card flat" }, h("h3", { class: "section-title" }, "You can work toward"),
        h("div", { class: "chip-pick" }, pathway.outcomes.map((outcome) => h("span", { class: "chip" + (outcome === pathway.selectedGoal ? " on" : "") }, outcome)))) : null,
      h("h3", { class: "section-title" }, "Your next steps"),
      h("div", { class: "grid two" }, pathway.steps.map((step, i) => h("article", { class: "card path-step" },
        h("span", { class: "pill accent" }, `Step ${i + 1}`), h("p", { class: "small" }, step)))),
      h("section", { class: "card" },
        h("h3", { class: "section-title" }, "Learning materials and tools"),
        h("p", { class: "small muted" }, "Search the Library and shared courses for your exact target, then add the official syllabus, study text, notes or job documents. Simrah turns your materials into short lessons, quizzes and practice shaped around your level and outcome."),
        actions.length ? h("div", { class: "stack" }, actions.map((a) => link(a.type === "courses" ? "library" : a.type === "upload" ? "upload" : a.type === "promotion" ? "trend" : a.type === "jobs" ? "briefcase" : a.type === "cv" ? "file" : a.type === "timetable" ? "calendar" : a.type === "growth" ? "layers" : "next", a.label, a.note, null, actionHref(a)))) : null,
        official ? h("p", { class: "notice info small", style: { marginTop: "12px" } }, h("b", null, "Official provider link: "), h("a", { href: official.url, target: "_blank", rel: "noopener noreferrer" }, official.name), " · Confirm the current syllabus, fees, eligibility and dates with the provider.") : null,
        h("p", { class: "tiny muted", style: { marginTop: "10px" } }, "If the Library has no matching course yet, upload the source material or ask an administrator to add it. Always verify current requirements with the official body or employer.")),
      h("section", { class: "card flat" },
        h("div", { class: "row between wrap" }, h("div", null, h("h3", { class: "section-title" }, "Lessons for this goal"), h("p", { class: "small muted" }, lesson ? `${lesson.name} is tailored to your selected path. Open My Path → Skills to study the short lessons and practise each one.` : "Short, goal-specific lessons appear here when My Path learning is switched on.")),
          lesson ? h("a", { class: "btn soft small", href: "/career?tab=skills", "data-link": "" }, "Open lessons", icon("next")) : null)));
  };

  const overview = () => {
    if (!fOk) return h("div", { class: "stack" }, pathway ? link("compass", pathway.title, `${pathway.focus} · your selected outcome, practical steps and learning resources.`, null, "/career?tab=route") : null, f?.error ? h("p", { class: "notice info small" }, f.error, " ", h("a", { href: "/welcome?edit=1", "data-link": "" }, "Update your profile")) : null, d ? certsView() : null);
    const plan = fOk.plan;
    const done = plan?.progress.done.length || 0;
    const next = plan?.plan.find((x) => !plan.progress.done.includes(x.day));
    const lessons = fOk.topics.flatMap((t) => t.lessons.map((l) => ({ ...l, topic: t })));
    const nextLesson = lessons.find((l) => !l.done);
    const lessonTile = tile("layers", group === "school" ? "AI-smart lessons" : "Future skills", `${lessons.filter((l) => l.done).length}/${lessons.length}`, "lessons done", () => show("skills"));
    const tiles = {
      work: [tile("bolt", "30-day plan", plan ? `${done}/30` : "Start", plan ? "days done" : "Is your job AI-proof?", () => show("plan")), tile("file", "CV builder", "Build", "a recruiter-ready CV", () => show("cv")), lessonTile, tile("briefcase", "Toolkit", String(fOk.tools.length), "career tools", () => show("toolkit"))],
      campus: [tile("file", "CV builder", "Build", "your graduate CV", () => show("cv")), tile("chart", "CGPA planner", "Plan", "your class of degree", () => show("cgpa")), lessonTile, tile("briefcase", "Toolkit", String(fOk.tools.length), "coaching tools", () => show("toolkit"))],
      school: [tile("compass", "Career paths", "Discover", "courses and careers for you", () => openTool("careerPaths")), lessonTile, tile("wand", "Prompt lab", "Practise", "the key AI skill", () => openTool("promptLab")), tile("pencil", "Essay coach", "Improve", "essays and statements", () => openTool("essay"))],
    }[group];
    const start = group === "school"
      ? h("div", { class: "card studio-next" }, h("p", { class: "fc-eyebrow" }, "Start here"), h("h3", null, "What could you become?"), h("p", null, "Tell Simrah what you enjoy and see three paths: the course to study, the JAMB subjects, the skills, and how AI is changing each career."),
        h("button", { class: "btn small", type: "button", onclick: () => openTool("careerPaths") }, "Map my future", icon("next")))
      : plan && next ? h("div", { class: "card studio-next" }, h("p", { class: "fc-eyebrow" }, `Today · day ${next.day} of 30`), h("h3", null, next.title), h("p", null, next.task), bar(Math.round((done / 30) * 100), "good"),
        h("button", { class: "btn small", type: "button", onclick: () => show("plan") }, "Open my plan", icon("next")))
        : !plan ? h("div", { class: "card studio-next" }, h("p", { class: "fc-eyebrow" }, "Start here"), h("h3", null, group === "campus" ? "Is your course AI-proof?" : "Is your job AI-proof?"),
          h("p", null, group === "campus" ? "See how AI is changing the jobs your course leads to, what employers now want from graduates, and get a 30-day plan." : "See which parts of your work AI is taking over, which stay human, and get a 30-day plan to stay ahead."),
          h("button", { class: "btn small", type: "button", onclick: () => show("plan") }, group === "campus" ? "Check my course" : "Check my job", icon("next"))) : null;
    const top = d?.suggestions?.[0];
    // v1.13 the work desk: the tools for the work itself, one tap from the top of the studio.
    const deskIds = Object.keys(DESK).filter((id) => fOk.tools.some((t) => t.id === id));
    const desk = deskIds.length ? h("div", { class: "card work-desk" }, h("p", { class: "fc-eyebrow" }, group === "work" ? "Your work desk" : "Presentations and writing"),
      h("div", { class: "desk-grid" }, deskIds.map((id) => h("button", { class: "desk-btn", type: "button", onclick: () => openTool(id) }, h("span", { class: "fc-ico soft" }, icon(TOOLS[id].icon)), h("b", null, DESK[id]))))) : null;
    return h("div", { class: "stack" },
      pathway ? link("compass", pathway.title, `${pathway.focus} · ${pathway.steps.length} practical steps and matched resources.`, null, "/career?tab=route") : null,
      h("div", { class: "studio-tiles" }, tiles),
      certsOn ? link("briefcase", group === "campus" ? "Find internships and graduate roles" : "Find your next job or paid gig", "Choose Nigeria or international opportunities, and get up to 30 profile-matched adverts.", () => show("jobs")) : null,
      link("layers", "Build Lab", "Give Simrah your goal and timeline. Get practical ideas, a step-by-step plan and progress you can show.", null, "/growth"),
      // v1.27 promotion exam prep, for working learners.
      group === "work" && state.config.features?.promotion !== false ? h("a", { class: "card pr-entry", href: "/promotion", "data-link": "" },
        h("span", { class: "pr-entry-ico" }, icon("trend")),
        h("span", { class: "grow" }, h("small", null, "Going for promotion?"), h("b", null, "Promotion exam prep"), h("span", null, "Your papers, full CBT mocks, interview board and memo practice: civil service, hospitals, schools, uniformed services, banks, companies and NGOs.")),
        icon("next")) : null,
      group === "work" ? desk : start, group === "work" ? start : desk,
      nextLesson ? link(nextLesson.topic.icon, `Next lesson: ${nextLesson.title}`, `${nextLesson.topic.name} · 5–8 minutes`, null, `/future/lesson/${nextLesson.topic.id}/${nextLesson.n}`) : null,
      group !== "school" ? passportCard(fOk.passport) : null,
      group === "work" && top ? link("award", `Top certification for you: ${top.name}`, top.body, () => show("certs")) : null,
      group === "campus" ? link("layers", "Final-year project helper", "Topics, chapter outline, methods and honest AI use.", () => openTool("project")) : null,
      group === "school" ? link("chat", "Interview practice", "Scholarship, admission and leadership interviews, scored.", () => openTool("interview")) : null,
      link("sparkle", fOk.brief ? fOk.brief.headline : "Today's AI brief", group === "school" ? "A practical AI idea and a tool to try today" : `One useful AI idea for ${fOk.industry || "your field"}, refreshed daily`, () => show("brief")),
      circlesCard(),
      group === "work" ? link("paper", "CPD study record", "A dated log of your study hours to print or export.", null, "/record") : null,
      h("p", { class: "tiny muted" }, h("a", { href: "/welcome?edit=1", "data-link": "" }, "Update your profile"), " for sharper suggestions."));
  };

  const views = {
    overview, route: pathwayView, jobs: jobsView, certs: certsView,
    cv: () => { const b = h("div", { class: "cv-builder" }); cvBuilder(b); return b; },
    cgpa: () => { const b = h("div", { class: "cgpa" }); cgpaPlanner(b); return b; },
    plan: () => parts.assess,
    skills: () => h("div", { class: "stack" }, h("p", { class: "muted small" }, group === "school" ? "Short lessons on using AI well: to learn faster, stay safe and honest, and get ready for the future." : group === "campus" ? "Short lessons on the skills employers now expect from graduates in the AI era." : pathway ? `Short lessons and practice matched to ${pathway.focus}${pathway.selectedGoal ? ` and your outcome, ${pathway.selectedGoal.toLowerCase()}` : ""}. They reflect the strengths, learning style and study time in your profile.` : "Short lessons, written for your job, on the skills that keep you valuable as work changes."), parts.skills),
    toolkit: () => (kit = toolkit(fOk, p)), brief: () => parts.brief,
  };
  function show(id) {
    tab = id;
    if (only) seg.replaceChildren(); else seg.replaceChildren(...tabs.map(([k, label]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === tab), class: k === tab ? "on" : "", onclick: () => show(k) }, label)));
    body.replaceChildren(views[id]());
    if (!only) history.replaceState(history.state, "", id === "overview" ? "/career" : `/career?tab=${id}`);
    seg.querySelector(".on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }

  main.replaceChildren(
    only ? h("header", { class: "studio-hero g-" + group + " slim" }, h("h2", null, only)) : null,
    only ? null : h("header", { class: `studio-hero g-${group}` },
      h("p", { class: "eyebrow" }, eyebrow),
      h("h2", null, title),
      h("p", null, group === "work" && who && !pathway ? `For ${/^[aeiou]/i.test(who) ? "an" : "a"} ${who}: ${lead.charAt(0).toLowerCase()}${lead.slice(1)}` : lead),
      pathway?.focus ? h("span", { class: "studio-chip" }, icon("compass"), pathway.focus) : p.certification ? h("span", { class: "studio-chip" }, icon("award"), `Preparing for ${p.certification}${p.stage ? ` · ${p.stage}` : ""}`) : null,
      group === "campus" && p.programme ? h("span", { class: "studio-chip" }, icon("cap"), [p.programme, p.level].filter(Boolean).join(" · ")) : null,
      group === "school" && p.dreamCourse ? h("span", { class: "studio-chip" }, icon("star"), `Dream course: ${p.dreamCourse}`) : null),
    seg, body);
  if (!d && !fOk && tab !== "route") body.replaceChildren(h("div", { class: "card empty" }, h("p", null, f?.error || "My Path is switched off at the moment."), f?.error ? h("a", { class: "btn", href: "/welcome?edit=1", "data-link": "" }, "Update profile") : null));
  else show(tab);
  if (query.get("tool") && fOk?.tools.some((t) => t.id === query.get("tool"))) openTool(query.get("tool"));
}
