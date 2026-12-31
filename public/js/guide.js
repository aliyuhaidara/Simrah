// v1.12 interactive tour, replacing the old welcome video: full-screen "story" slides with small live animations,
// shaped by who the learner is. Tap the right side (or swipe) for the next slide, the left side to go back.
// Nothing to download, so it opens instantly on any phone and costs no data.
import { h, icon, companionFace } from "./ui.js";
import { learnerType, state } from "./main.js";

const KINDS = [["school", "Secondary school", "school"], ["campus", "University or college", "cap"], ["work", "Working professional", "briefcase"]];
const kindOf = () => { const t = learnerType(); return t === "secondary" ? "school" : t === "university" || t === "tertiary" ? "campus" : t ? "work" : ""; };

/* ---------- the little scenes ---------- */
const scene = (cls, ...kids) => h("div", { class: `tour-scene ${cls}`, "aria-hidden": "true" }, ...kids);
const bubble = (txt, cls = "") => h("div", { class: "ts-bubble " + cls }, txt);
const scenes = {
  hello: () => scene("s-hello", h("div", { class: "ts-face" }, companionFace(120)), bubble("Hi! I'm Simrah, your study and career companion.", "b1")),
  learn: (k) => scene("s-learn",
    h("div", { class: "ts-doc" }, h("i"), h("i"), h("i"), h("i"), h("b", null, k === "school" ? "Biology · SS 2" : k === "campus" ? "ACC 301 notes.pdf" : "ICAN study text")),
    h("div", { class: "ts-arrow" }, icon("sparkle")),
    h("div", { class: "ts-cards" }, ["Lesson 1", "Lesson 2", "Lesson 3"].map((t, i) => h("span", { class: `c${i}` }, icon("play"), t)))),
  practise: (k) => scene("s-quiz",
    h("div", { class: "ts-q" }, h("small", null, k === "school" ? "WAEC style" : k === "campus" ? "Past question" : "ICAN style"), h("b", null, k === "school" ? "Which organ pumps blood?" : "Assets = Liabilities + ?")),
    ...(k === "school" ? ["Lungs", "Heart", "Liver"] : ["Revenue", "Equity", "Expenses"]).map((o, i) => h("div", { class: "ts-opt" + (i === 1 ? " right" : "") }, o, i === 1 ? icon("check") : null)),
    h("div", { class: "ts-score" }, "82%", h("small", null, "mock exam"))),
  solve: () => scene("s-solve", h("div", { class: "ts-phone" }, h("div", { class: "ts-paper" }, h("b", null, "2x + 6 = 14"), h("i"), h("i")), h("span", { class: "ts-scan" })),
    h("div", { class: "ts-steps" }, h("span", null, "2x = 8"), h("span", null, "x = 4 ✓"))),
  ask: () => scene("s-ask", bubble("Explain this like I'm new to it", "me"), h("div", { class: "ts-typing" }, h("i"), h("i"), h("i")), bubble("Think of a market stall: what you own was paid for by you or a lender…", "her")),
  studio: (k) => k === "school"
    ? scene("s-studio", h("div", { class: "ts-path p0" }, icon("compass"), "Medicine"), h("div", { class: "ts-path p1" }, icon("compass"), "Nursing"), h("div", { class: "ts-path p2" }, icon("compass"), "Health data"), h("div", { class: "ts-chip" }, icon("wand"), "Prompt lab 9/10"))
    : k === "campus"
      ? scene("s-studio", h("div", { class: "ts-ring" }, h("b", null, "4.52"), h("small", null, "CGPA")), h("div", { class: "ts-cv" }, h("i"), h("i"), h("i"), h("i")), h("div", { class: "ts-chip" }, icon("check"), "CV ready"))
      : scene("s-studio", h("div", { class: "ts-meter" }, h("b", null, "35%"), h("small", null, "of the job AI speeds up")), h("div", { class: "ts-cv" }, h("i"), h("i"), h("i"), h("i")), h("div", { class: "ts-chip" }, icon("bolt"), "Day 3 of 30")),
  // v2.34.1 What's new since the tour was made: Simrah Docs, Simrah Gizmo, CV Studio and the Simrah menu of tools.
  docs: () => scene("s-docs",
    h("div", { class: "ts-phone" }, h("div", { class: "ts-paper" }, h("b", null, "Receipt"), h("i"), h("i"), h("i")), h("span", { class: "ts-frame" })),
    h("div", { class: "ts-fmts" }, h("span", { class: "f0" }, icon("file"), "PDF"), h("span", { class: "f1" }, icon("pencil"), "Signed"), h("span", { class: "f2" }, icon("calc"), "Excel"), h("span", { class: "f3" }, icon("globe"), "Hausa"))),
  gizmo: () => scene("s-gizmo",
    h("div", { class: "ts-flip" }, h("div", { class: "ts-flip-in" }, h("div", { class: "fr" }, h("small", null, "Biology"), h("b", null, "What does photosynthesis make?")), h("div", { class: "bk" }, h("b", null, "Glucose and oxygen")))),
    h("div", { class: "ts-lead" }, h("span", { class: "l0" }, h("b", null, "1"), "Aisha", h("em", null, "2,840")), h("span", { class: "l1" }, h("b", null, "2"), "You", h("em", null, "2,610"))),
    h("div", { class: "ts-chip" }, icon("flame"), "7-day streak")),
  cv: () => scene("s-studio", h("div", { class: "ts-cv" }, h("i"), h("i"), h("i"), h("i"), h("i")), h("div", { class: "ts-meter" }, h("b", null, "92%"), h("small", null, "match for the job")), h("div", { class: "ts-chip" }, icon("check"), "Cover letter ready")),
  tools: () => scene("s-tools", h("div", { class: "ts-grid" }, [["heart", "Medical"], ["scale", "Law"], ["globe", "Translate"], ["flame", "Chef"], ["image", "Image"], ["code", "Code"]].map(([ic, t], n) => h("span", { class: `g${n}` }, icon(ic), t)))),
  plan: () => scene("s-plan", h("div", { class: "ts-cal" }, ["M", "T", "W", "T", "F", "S", "S"].map((d, i) => h("span", { class: i === 2 || i === 4 ? "on" : "" }, d))), h("div", { class: "ts-chip" }, icon("wifioff"), "Works offline"), h("div", { class: "ts-chip c2" }, icon("whatsapp"), "Morning quiz")),
  // v3.7 One Simrah AI chat, offline answers, Player, Simcut, Insight Studio, Office Desk, faith and the Android app.
  chat: () => scene("s-chat", bubble("Make my sales list into a report", "me"), bubble("Done. Here are the totals, a chart and a Word file.", "her"),
    h("div", { class: "ts-fmts row" }, h("span", { class: "f0" }, icon("file"), "Word"), h("span", { class: "f1" }, icon("chart"), "Chart"), h("span", { class: "f2" }, icon("calc"), "Excel"))),
  offline: () => scene("s-offline", h("div", { class: "ts-face" }, companionFace(110)), bubble("No internet? Ask me anyway.", "b1"), h("div", { class: "ts-chip" }, icon("wifioff"), "Works offline")),
  video: () => scene("s-video", h("div", { class: "ts-screen" }, icon("play")),
    h("div", { class: "ts-track" }, ["#38bdf8", "#f59e0b", "#34d399", "#a78bfa"].map((c, i) => h("span", { class: `t${i}`, style: { background: c } }, icon(i % 2 ? "image" : "videocam")))),
    h("div", { class: "ts-wave" }, ...Array.from({ length: 24 }, (_, i) => h("i", { style: { height: `${8 + ((i * 7) % 20)}px` } })))),
  insight: () => scene("s-insight", h("div", { class: "ts-bars" }, [46, 72, 58, 96, 84].map((v, i) => h("i", { class: `b${i}`, style: { height: `${v}%` } }))),
    h("div", { class: "ts-chip" }, icon("chart"), "Slides ready")),
  office: () => scene("s-tools", h("div", { class: "ts-grid" }, [["file", "Letters"], ["pencil", "Sign"], ["check", "Tasks"], ["send", "Messages"], ["videocam", "Meetings"], ["calc", "Calendar"]].map(([ic, t], n) => h("span", { class: `g${n}` }, icon(ic), t)))),
  faith: () => scene("s-faith", h("div", { class: "ts-pair" }, h("span", { class: "g0" }, icon("crescent"), h("b", null, "My Deen"), h("small", null, "Prayer times, Qur'an, duas")), h("span", { class: "g1" }, icon("cross"), h("b", null, "My Faith"), h("small", null, "Bible, devotions, prayer")))),
  phone: () => scene("s-phone", h("div", { class: "ts-note" }, companionFace(44), h("div", null, h("b", null, "Time for Asr"), h("small", null, "Simrah"))),
    h("div", { class: "ts-acts" }, h("span", { class: "yes" }, icon("check"), "I've prayed"), h("span", null, "Open My Deen")), h("div", { class: "ts-chip" }, icon("bell"), "Rings on your phone")),
  done: () => scene("s-done", h("div", { class: "ts-face small" }, companionFace(90)), h("div", { class: "ts-confetti" }, ...Array.from({ length: 14 }, (_, i) => h("i", { class: `k${i % 7}` })))),
};

function slides(k) {
  const studio = {
    school: ["Grow", "Find the courses and careers that fit you, learn to use AI honestly in the Prompt lab, and get coached on essays and interviews."],
    campus: ["Grow", "Build a CV employers want, plan your CGPA to the class you're aiming for, and get help with your project and interviews."],
    work: ["Grow", "See how AI is changing your job, follow a 30-day plan, build a recruiter-ready CV and practise real workplace challenges."],
  }[k];
  return [
    ["hello", "Welcome to Simrah", "Lessons, practice, documents and career tools in one app, shaped around you.", null],
    ["learn", k === "school" ? "Every subject, ready to start" : "Your material into lessons", k === "school" ? "The Nigerian curriculum topic by topic, or upload your own notes. Short lessons with real examples." : "Upload PDFs, slides or photos of notes. Simrah writes short lessons that make sense.", k === "school" ? "/school" : "/new"],
    ["practise", "Practise like the real exam", "Quizzes, written answers marked with feedback, past questions and timed mock exams.", "/library"],
    ["solve", "Snap and solve", "Photograph any question and get the working, step by step.", "/solve"],
    ["docs", "Scan and sort any document", "Snap pages straight and clean, then sign, merge or turn them into PDF, Word or Excel. Simrah reads, explains and translates them.", "/docs"],
    ["gizmo", "Remember it with Simrah Gizmo", "Flashcards and quizzes from any notes, reviews timed to what you forget, and live quizzes with friends.", "/recall"],
    ["chat", "One chat for answers and work", "Ask a question or ask for a document, a table, a plan or a web page. Simrah sees which you want and keeps the work beside the chat.", "/chat"],
    ["offline", "She answers without the internet", "School subjects, word meanings, sums step by step and spelling, from her own knowledge. She keeps learning as she goes.", "/chat"],
    ["studio", studio[0], studio[1], "/grow"],
    k === "school" ? null : ["cv", "A CV that gets interviews", "CV Studio: 14 designs, tailored to each job, with a cover letter and interview practice.", "/cv"],
    k === "school" ? null : ["office", "Office Desk", "Letters on letterhead with signature and stamp, tasks, messages and video meetings with a calendar.", "/office"],
    k === "school" ? null : ["insight", "Insight Studio", "Turn a spreadsheet into clean data, charts, a dashboard and slides. The Guide inside shows how, with a PDF to keep.", "/insight"],
    ["video", "Make and edit videos", "Simcut joins several pictures and videos, with no watermark. Simrah Player trims, adds subtitles and saves your files.", "/simcut"],
    ["tools", "Help for life, in one place", "The Medical Desk, Simrah Law, Translate, Chef, Image and Code Studio, all in the Simrah menu.", "/simrah"],
    ["plan", "Plan your week, study anywhere", "A timetable with gentle reminders, offline lessons and a morning quiz on WhatsApp.", "/timetable"],
    ["faith", "Faith, if you want it", "My Deen for Muslims and My Faith for Christians, with reminders you choose.", null],
    ["phone", "Simrah for Android", "Prayer alarms, study sessions and reminders ring from your phone. Tick a prayer straight from the notification.", null],
    ["done", "You're ready", "Start with one lesson today. Simrah will take it from there.", null],
  ].filter(Boolean);
}

/** The tour itself. `onClose` runs when it ends or is closed. */
export function tour({ kind = kindOf(), onClose, inShell = !!state.user } = {}) {
  const root = h("div", { class: "tour", role: "dialog", "aria-modal": "true", "aria-label": "Quick tour" });
  let i = 0, timer = null, list = [];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const close = () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); removeEventListener("popstate", close); root.remove(); onClose?.(); };
  addEventListener("popstate", close); // Back leaves the tour with the page
  const onKey = (e) => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); };
  const step = (d) => { if (i + d >= list.length) return close(); i = Math.max(0, i + d); draw(); };

  const pickKind = () => {
    root.className = "tour t-pick";
    root.replaceChildren(h("div", { class: "tour-card" },
      h("button", { class: "tour-x", type: "button", "aria-label": "Close", onclick: close }, icon("close")),
      h("div", { class: "tour-body" }, scenes.hello(), h("h2", null, "Who are you learning as?"), h("p", null, "The tour shows what the app does for you."),
        h("div", { class: "tour-kinds" }, KINDS.map(([id, label, ic]) => h("button", { type: "button", onclick: () => { kind = id; list = slides(kind); i = 0; draw(); } }, icon(ic), label))))));
  };

  const draw = () => {
    clearTimeout(timer);
    const [sc, title, body, href] = list[i];
    root.className = `tour k-${kind}`;
    const last = i === list.length - 1;
    root.replaceChildren(h("div", { class: "tour-card" },
      h("div", { class: "tour-bars" }, list.map((_, n) => h("span", { class: n < i ? "done" : n === i ? "now" : "" }, h("i")))),
      h("button", { class: "tour-x", type: "button", "aria-label": "Close", onclick: close }, icon("close")),
      h("div", { class: "tour-body" }, scenes[sc](kind), h("h2", null, title), h("p", null, body)),
      h("button", { class: "tour-tap prev", type: "button", "aria-label": "Back", onclick: () => step(-1) }),
      h("button", { class: "tour-tap next", type: "button", "aria-label": "Next", onclick: () => step(1) }),
      h("div", { class: "tour-foot" },
        last
          ? h("a", { class: "btn big block", href: inShell ? "/" : "/join", "data-link": "", onclick: () => close() }, inShell ? "Start learning" : "Start free", icon("next"))
          : [href && inShell ? h("a", { class: "btn ghost-light small", href, "data-link": "", onclick: () => close() }, "Open it") : h("span"),
            h("button", { class: "btn light", type: "button", onclick: () => step(1) }, "Next", icon("next"))])));
    if (!reduced && !last) timer = setTimeout(() => root.isConnected && step(1), 6500);
  };

  // Swipes on a phone.
  let x0 = null;
  root.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
  document.addEventListener("keydown", onKey);
  if (kind) { list = slides(kind); draw(); } else pickKind();
  return root;
}

/** Opens the tour over the app. Returns when it's closed. */
export function showGuide() {
  try { localStorage.setItem("guide-seen", "1"); } catch { /* ignore */ }
  return new Promise((resolve) => document.body.append(tour({ onClose: resolve })));
}

/** Shows the tour once per device, the first time someone reaches Today after signing up. */
export function maybeShowGuideOnce() {
  let seen = true;
  try { seen = !!localStorage.getItem("guide-seen"); } catch { /* ignore */ }
  if (!seen) setTimeout(showGuide, 600);
}

/** Public /guide page (shareable): the tour, and a way back when it's closed. */
export async function guidePage({ main, setTitle }) {
  const inShell = !!document.querySelector(".topbar");
  if (inShell) setTitle("Quick tour", "/me");
  main.className = inShell ? "main" : "landing";
  // v2.34.1 the tour covers the whole screen (inside <main> the top bar, menu and badges sat on top of it).
  const play = () => { document.querySelector("body > .tour")?.remove(); document.body.append(tour({ inShell, onClose: () => {} })); };
  const replay = h("button", { class: "btn big block", type: "button", onclick: play }, icon("play"), "Play the tour again");
  main.replaceChildren(h("div", { class: inShell ? "" : "l-wrap", style: { padding: "28px 0 110px" } },
    h("div", { class: "card center stack guide-end" }, companionFace(80), h("h2", { class: "page-title" }, "That's Simrah"), h("p", { class: "lead" }, "Lessons, practice, documents and career tools in one app, shaped around you."),
      replay, inShell ? h("a", { class: "btn soft big block", href: "/", "data-link": "" }, "Back to the app") : h("a", { class: "btn soft big block", href: "/join", "data-link": "" }, "Start free", icon("next")))));
  play();
  try { localStorage.setItem("guide-seen", "1"); } catch { /* ignore */ }
}
