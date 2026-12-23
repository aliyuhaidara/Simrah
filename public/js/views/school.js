// The secondary school hub: the learner's subjects from the Nigerian curriculum, and BECE, WAEC, NECO and JAMB
// tutorials. Starting a subject builds an ordinary course from the syllabus (no upload); its lessons appear as
// they are written, and lessons another learner already has arrive straight away.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { bar, h, icon, modal, plural, toast } from "../ui.js";
import { stageSteps } from "./book.js";
import { videoShelf } from "./videos.js";
import { practicalHub, supportsPractical, typeFor } from "../practicals/hub.js";

const EXAM_LOOK = {
  bece: ["BECE", "Basic Education Certificate Exam", "ex-bece"],
  waec: ["WAEC", "WASSCE, May/June", "ex-waec"],
  neco: ["NECO", "SSCE, June/July", "ex-neco"],
  jamb: ["JAMB", "UTME for admission", "ex-jamb"],
  ijmb: ["IJMB", "A-Level direct entry", "ex-ijmb"],
};
const TRACK_NAME = { class: "", bece: "BECE prep", waec: "WAEC prep", neco: "NECO prep", jamb: "JAMB prep", ijmb: "IJMB A-Level" };

/** Starts (or opens) a school course and goes to it. */
async function start(btn, body) {
  if (btn) btn.disabled = true;
  try {
    const r = await api.post("/api/school/start", body);
    if (r.ready) toast("Ready! Your lessons are all here.");
    else if (!r.already) toast("Your course is being prepared. Start as soon as the first lesson is in.");
    go(`/pack/${r.packId}`);
  } catch (e) {
    if (btn) btn.disabled = false;
    if (e.pass) return; // the passes sheet is open
    if (e.status === 402 || e.extra?.upgrade) {
      const see = await modal("Your plan is full", h("p", null, e.message), [{ label: "Not now", class: "ghost", value: false }, { label: "See plans", value: true }]);
      if (see) go("/plans");
    } else toast(e.message);
  }
}

const courseLine = (c) => h("a", { class: "sc-course", href: `/pack/${c.id}`, "data-link": "" },
  h("span", { class: "grow" }, h("b", null, c.title), h("small", null, c.status === "processing" ? `Preparing · ${c.lessons} of ${c.planned} lessons ready` : `${c.learned} of ${c.lessons} lessons done`)),
  h("span", { class: "sc-meter" }, bar(c.lessons ? (c.learned / c.lessons) * 100 : 0, "good")), icon("next"));

export async function school({ main, setTitle }) {
  setTitle("School hub", "");
  const d = await api.get("/api/school");
  const p = d.profile;
  const examsFor = (p.exams.length ? p.exams : /^JSS/.test(p.schoolClass || "") ? ["BECE"] : ["WAEC", "NECO", "JAMB"]).map((x) => x.toLowerCase()).filter((x) => EXAM_LOOK[x]);
  const visibleExamIds = [...new Set([...examsFor, "ijmb"] )];
  const started = new Map();
  for (const c of d.courses) if (!started.has(c.subject)) started.set(c.subject, c);
  const years = p.examYear ? Number(p.examYear) - new Date().getFullYear() : null;

  main.className = "main wide school";
  main.replaceChildren(
    h("section", { class: "school-hero" },
      h("div", { class: "sh-text" },
        h("p", { class: "eyebrow" }, [p.schoolClass, p.stream ? { science: "Science", art: "Arts", commercial: "Commercial", technical: "Technical" }[p.stream] + " class" : null].filter(Boolean).join(" · ") || "Secondary school"),
        h("h2", null, "Your subjects, your exams"),
        h("p", null, `Every topic in the Nigerian curriculum, taught by ${state.config.assistantName} with practice in the exam's own style.${years != null && years >= 0 ? ` ${p.exams.join(", ") || "Exams"} ${p.examYear}: ${years === 0 ? "this year" : plural(years, "year") + " to go"}.` : ""}`)),
      h("a", { class: "btn light small", href: "/welcome?edit=1", "data-link": "" }, icon("pencil"), "Class and subjects")),

    !d.ai && !d.courses.length ? h("p", { class: "notice small" }, `School lessons are written by the AI tutor, which isn't switched on yet. You can look through the syllabus now.`) : null,

    h("h3", { class: "section-title" }, "Exam tutorials"),
    h("div", { class: "exam-row" }, visibleExamIds.map((id) => {
      const [name, sub, cls] = EXAM_LOOK[id];
      return h("a", { class: `exam-tile ${cls}`, href: `/school/exam/${id}`, "data-link": "" }, h("b", null, name), h("small", null, sub), icon("next"));
    }), Object.keys(EXAM_LOOK).filter((id) => !visibleExamIds.includes(id)).length
      ? h("a", { class: "exam-tile ex-more", href: "#all-exams", onclick: (e) => { e.preventDefault(); document.getElementById("all-exams")?.scrollIntoView({ behavior: "smooth" }); } }, h("b", null, "More"), h("small", null, "Other exams"), icon("next")) : null),

    certificateCard(/^JSS/.test(p.schoolClass || "") ? "bece" : "senior"),

    h("div", { class: "row-cards" },
      h("a", { class: "card flat row-link", href: "/school/practicals", "data-link": "" }, h("span", { class: "tt-ico" }, icon("sparkle")), h("span", { class: "grow" }, h("b", null, "Practical Labs Hub"), h("small", null, "Practicals for every subject: guides, data tables, graphing and exam drills")), icon("next")),
      h("a", { class: "card flat row-link", href: "/jamb", "data-link": "" }, h("span", { class: "tt-ico" }, icon("award")), h("span", { class: "grow" }, h("b", null, "JAMB UTME"), h("small", null, "Open the independent JAMB module")), icon("next"))),

    d.courses.length ? h("h3", { class: "section-title" }, "Carry on", h("a", { class: "small", href: "/library", "data-link": "" }, "All my courses")) : null,
    d.courses.length ? h("div", { class: "card rows" }, d.courses.slice(0, 5).map(courseLine)) : null,

    h("h3", { class: "section-title" }, "My subjects", h("a", { class: "small", href: "/welcome?edit=1", "data-link": "" }, "Change")),
    h("div", { class: "subject-grid" }, d.subjects.map((s, i) => {
      const c = started.get(s.id);
      return h("a", { class: `subject-tile st${i % 6}`, href: `/school/${s.id}`, "data-link": "" },
        h("span", { class: "st-emoji", "aria-hidden": "true" }, s.emoji || "📘"),
        h("b", null, s.name),
        h("small", null, c ? `${c.learned}/${c.lessons} lessons` : (s.exams || []).join(" · ") || "Curriculum"));
    })),

    d.combination ? h("div", { class: "card combo-card" },
      h("p", { class: "eyebrow dark" }, "JAMB subject combination"),
      h("b", null, d.combination.course),
      h("div", { class: "chip-pick", style: { marginTop: "8px" } }, d.combination.subjects.map((x) => h("span", { class: "chip on" }, x))),
      h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Universities can add their own requirements. Confirm on the JAMB brochure and the university's website.")) : null,

    h("div", { class: "row-cards" },
      h("a", { class: "card flat row-link", href: "/catalogue?section=school", "data-link": "" }, h("span", { class: "tt-ico" }, icon("library")), h("span", { class: "grow" }, h("b", null, "Ready-made subjects"), h("small", null, "Subjects other students started, ready to add at once")), icon("next")),
      h("a", { class: "card flat row-link", href: "/library", "data-link": "" }, h("span", { class: "tt-ico" }, icon("upload")), h("span", { class: "grow" }, h("b", null, "My notes and uploads"), h("small", null, "Notes from school you turned into lessons")), icon("next"))),

    h("h3", { class: "section-title", id: "all-exams" }, "All exams"),
    h("div", { class: "card rows" }, d.exams.map((e) => h("a", { class: "row-link", href: `/school/exam/${e.id}`, "data-link": "" },
      h("span", { class: "tt-ico" }, icon("award")), h("span", { class: "grow" }, h("b", null, e.name), h("small", null, e.full)), icon("next")))),

    h("details", { class: "card fold", style: { marginTop: "16px" } },
      h("summary", null, h("span", { class: "grow" }, h("b", null, "All subjects"), h("small", null, `${d.allSubjects.length} subjects in the curriculum`)), icon("next")),
      h("div", { class: "fold-body subject-list" }, d.allSubjects.map((s) => h("a", { href: `/school/${s.id}`, "data-link": "" }, `${s.emoji || ""} ${s.name}`.trim(), h("small", null, s.stage === "ijmb" ? " IJMB A-Level" : s.stage === "junior" ? " JSS" : s.stage === "senior" ? " SS" : " JSS & SS"))))),
  );
}

/** The practical catalogue: every school subject has practicals; arriving from an exam page shows that exam's subjects. */
export async function practicalLabsPage({ main, setTitle, query }) {
  setTitle("Practical Labs Hub", "/school");
  const schoolData = await api.get("/api/school");
  const exam = (query.get("exam") || "").toLowerCase();
  let subjects = schoolData.allSubjects.filter(supportsPractical);
  const forExam = subjects.filter((s) => (s.exams || []).some((x) => String(x).toLowerCase() === exam));
  if (exam && forExam.length) subjects = forExam;
  const KINDS = { lab: "Science and laboratory", skills: "Practical skills and technical", study: "Applied and study practicals" };
  const select = h("select", { class: "input", id: "lab-subject", "aria-label": "Choose a subject" },
    Object.entries(KINDS).map(([kind, label]) => {
      const list = subjects.filter((s) => typeFor(s) === kind).sort((x, y) => x.name.localeCompare(y.name));
      return list.length ? h("optgroup", { label }, list.map((s) => h("option", { value: s.id }, s.name))) : null;
    }));
  const wanted = query.get("subject");
  if (wanted && subjects.some((s) => s.id === wanted)) select.value = wanted;
  const panel = h("div", { class: "lab-catalogue-panel" });
  const render = async () => {
    panel.replaceChildren(h("p", { class: "muted" }, "Loading…"));
    const s = await api.get(`/api/school/subjects/${encodeURIComponent(select.value)}`);
    const hub = practicalHub({ subject: s, profile: schoolData.profile || {}, courses: s.courses || [], preferredTier: exam });
    if (hub) hub.open = true;
    panel.replaceChildren(hub || h("p", { class: "muted" }, "No practical guide is available for this subject yet."));
  };
  select.addEventListener("change", () => render().catch((e) => toast(e.message)));
  main.className = "main wide school practical-catalogue";
  main.replaceChildren(h("section", { class: "school-hero" }, h("div", { class: "sh-text" }, h("p", { class: "eyebrow" }, exam ? `SCHOOL HUB · ${exam.toUpperCase()} PRACTICALS` : "SCHOOL HUB · PRACTICALS"), h("h2", null, "Practical Labs Hub"), h("p", null, "Pick any subject for apparatus, guided procedures, observations, graphs and exam drills, matched to BECE, WAEC, NECO, JAMB or IJMB."))),
    h("label", { class: "field" }, h("span", null, "Subject"), select), panel);
  await render();
}

/**
 * v1.26 the certificate this learner is working towards: the BECE one in JSS, the WAEC, NECO and JAMB one in SS.
 * How many subjects are finished, what is still needed, and the certificate itself once earned.
 */
function certificateCard(stage) {
  if (state.config?.features?.certificates === false) return null;
  const box = h("div");
  api.get(`/api/school/certificate/${stage}`).then((sp) => {
    const done = sp.subjects.filter((x) => x.complete).length;
    const need = sp.need.subjects;
    const jamb = sp.jamb ? Math.min(sp.jamb.passed, sp.jamb.needed) : 0;
    const parts = need + (sp.jamb ? sp.jamb.needed : 0);
    const pct = sp.certificate ? 100 : Math.round(((Math.min(done, need) + jamb) / parts) * 100);
    box.replaceChildren(h("section", { class: `card sc-cert sc-cert-${stage}` + (sp.certificate ? " earned" : "") },
      h("div", { class: "sc-cert-head" },
        h("span", { class: "sc-cert-medal", "aria-hidden": "true" }, icon(stage === "bece" ? "award" : "cap")),
        h("div", { class: "grow" },
          h("small", null, sp.certificate ? "Certificate earned" : "Your certificate"),
          h("b", null, stage === "bece" ? "BECE certificate" : stage === "ijmb" ? "IJMB certificate" : "WAEC, NECO and JAMB certificate"))),
      h("p", { class: "sc-cert-goal" }, sp.certificate ? "Masha'Allah! Every lesson finished and every mock passed. Share it with your family." : stage === "ijmb"
        ? "Three A-Level subjects: every lesson of each IJMB course, and the mock IJMB passed with E (40%) or better. Your grades become IJMB points out of 16."
        : stage === "bece"
        ? `Finish every JSS 1 to 3 lesson and pass the mock BECE in ${need} subjects, English Studies and Mathematics among them.`
        : `Five credits with English and Mathematics (every SS 1 to 3 lesson, mock WAEC and NECO passed), and the mock JAMB in Use of English and three more subjects.`),
      bar(pct, "good"),
      h("p", { class: "tiny sc-cert-count" }, sp.certificate ? "" : stage === "ijmb" ? `${Math.min(done, need)} of ${need} A-Level subjects finished` : stage === "bece" ? `${Math.min(done, need)} of ${need} subjects finished` : `${Math.min(done, need)} of ${need} credits · JAMB ${jamb} of ${sp.jamb.needed} subjects`),
      sp.certificate ? h("a", { class: "btn light", href: `/cert/${sp.certificate.id}`, "data-link": "" }, icon("award"), "View my certificate")
        : h("details", { class: "sc-cert-more" }, h("summary", null, "What's left"), stageSteps(sp))));
  }).catch(() => box.remove());
  return box;
}

/**
 * v2.22 the subject's diagram gallery: labelled diagrams for its syllabus (WAEC, NECO, JAMB and IJMB topics), loaded
 * only when the fold is opened. Each lesson also shows its own diagrams inside the lesson.
 */
function subjectDiagrams(s) {
  const fold = h("details", { class: "card fold sd-fold", hidden: true },
    h("summary", null, h("span", { class: "grow" }, h("b", null, "Diagram gallery"), h("small", null, "Labelled diagrams for this syllabus")), icon("next")));
  const body = h("div", { class: "fold-body lesson-diagram-grid" });
  fold.append(body);
  const words = [s.name, ...Object.values(s.topics || {}).flat().map((t) => `${t.t} ${t.d || ""}`), ...(s.jamb || []).map((t) => `${t.t} ${t.d || ""}`), ...((s.ijmb?.topics) || []).map((t) => `${t.t} ${t.d || ""}`)].join(" \n ");
  import("../diagrams/library.js").then(({ DIAGRAMS, findDiagrams, diagramFigure }) => {
    const ids = findDiagrams(words, { title: words, subject: s.name, max: 12 });
    if (!ids.length) return;
    fold.hidden = false;
    fold.querySelector("small").textContent = `${ids.length} labelled diagram${ids.length === 1 ? "" : "s"}: ${ids.slice(0, 3).map((id) => DIAGRAMS[id].title).join(", ")}${ids.length > 3 ? "…" : ""}`;
    fold.addEventListener("toggle", () => {
      if (!fold.open || body.childElementCount) return;
      if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));
      body.replaceChildren(...ids.map((id) => diagramFigure(id)));
    });
  }).catch(() => {});
  return fold;
}

export async function subjectPage({ main, setTitle, params, query }) {
  const [s, me] = await Promise.all([api.get(`/api/school/subjects/${params.id}`), api.get("/api/school").catch(() => null)]);
  setTitle(s.name, "/school");
  const classes = Object.keys(s.topics).filter((c) => s.topics[c]?.length);
  const mineClass = me?.profile?.schoolClass;
  let cls = query.get("class") || (classes.includes(mineClass) ? mineClass : classes[0]);
  const has = (track, c) => s.courses.find((x) => x.track === track && (track !== "class" || x.cls === c));
  const practicals = practicalHub({ subject: s, profile: me?.profile || {}, courses: s.courses || [], go });

  const list = h("div");
  const tabs = h("div", { class: "seg class-tabs", role: "tablist" });
  const draw = () => {
    tabs.replaceChildren(...classes.map((c) => h("button", { type: "button", role: "tab", class: c === cls ? "on" : "", "aria-selected": String(c === cls), onclick: () => { cls = c; draw(); } }, c)));
    const topics = s.topics[cls] || [];
    const have = has("class", cls);
    const now = (s.instant || []).includes(`class|${cls}`);
    const btn = h("button", { class: "btn block big", type: "button" }, icon(have ? "play" : now ? "plus" : "sparkle"), have ? `Open ${s.name} · ${cls}` : `${now ? "Add" : "Start"} ${cls} ${s.name}`);
    btn.addEventListener("click", () => (have ? go(`/pack/${have.id}`) : start(btn, { subject: s.id, track: "class", cls })));
    list.replaceChildren(
      h("p", { class: "muted small", style: { margin: "4px 0 10px" } }, `${plural(topics.length, "topic")} in the ${cls} scheme of work. Each becomes a full lesson designed for at least 15 minutes of reading, with worked examples, practice questions, flashcards and diagrams where they help explain the topic.`),
      h("ol", { class: "syllabus" }, topics.map((t) => h("li", null, h("b", null, t.t), t.d ? h("small", null, t.d) : null))),
      btn,
      now && !have ? h("p", { class: "tiny center", style: { marginTop: "8px", color: "var(--good)" } }, icon("check"), " Ready now: every lesson is already written.")
        : !s.ai && !have ? h("p", { class: "tiny muted center", style: { marginTop: "8px" } }, "Lessons are written by the AI tutor, which isn't switched on yet.") : null);
  };
  draw();

  const examBtns = ["bece", "waec", "neco", "jamb"].filter((x) => (s.exams || []).includes(x.toUpperCase()) || (x === "jamb" && s.jamb.length)).map((x) => {
    const have = has(x);
    const now = (s.instant || []).includes(`${x}|`);
    const b = h("button", { class: `exam-tile ex-${x}`, type: "button" }, h("b", null, EXAM_LOOK[x][0]), h("small", null, have ? "Open your course" : now ? `${TRACK_NAME[x]} · ready now` : TRACK_NAME[x]), icon("next"));
    b.addEventListener("click", () => (have ? go(`/pack/${have.id}`) : start(b, { subject: s.id, track: x })));
    return b;
  });

  main.className = "main wide school school-subject-page";
  main.replaceChildren(
    h("div", { class: "subject-head" }, h("span", { class: "st-emoji big", "aria-hidden": "true" }, s.emoji || "📘"),
      h("div", null, h("h2", { class: "page-title", style: { margin: 0 } }, s.name), h("p", { class: "muted small", style: { margin: "2px 0 0" } }, [s.stage === "junior" ? "Junior secondary" : s.stage === "senior" ? "Senior secondary" : s.stage === "ijmb" ? "IJMB A-Level" : "JSS and SS", (s.exams || []).join(", ")].filter(Boolean).join(" · ")))),
    examBtns.length ? h("h3", { class: "section-title" }, "Exam prep", h("small", null, "the whole syllabus, exam style")) : null,
    examBtns.length ? h("div", { class: "exam-row" }, examBtns) : null,
    practicals,
    subjectDiagrams(s),
    classes.length ? h("h3", { class: "section-title" }, "By class") : null,
    classes.length ? tabs : null,
    classes.length ? h("div", { class: "card" }, list) : null,
    s.jamb.length ? h("details", { class: "card fold", style: { marginTop: "16px" } },
      h("summary", null, h("span", { class: "grow" }, h("b", null, "JAMB UTME syllabus"), h("small", null, plural(s.jamb.length, "topic"))), icon("next")),
      h("ol", { class: "syllabus fold-body" }, s.jamb.map((t) => h("li", null, h("b", null, t.t), t.d ? h("small", null, t.d) : null)))) : null,
    videoShelf("school", s.id, { title: `Videos for ${s.name}` }), // v1.54
    h("p", { class: "tiny muted", style: { marginTop: "16px" } }, icon("shield"), " Topics follow the NERDC curriculum and the WAEC, NECO and JAMB syllabuses. Schools may teach them in a different order."),
  );
}

/** v1.63 the subject's IJMB A-Level syllabus, paper by paper. */
function ijmbSyllabusFold(s) {
  const byPaper = new Map();
  for (const t of s.ijmb.topics) (byPaper.get(t.p) || byPaper.set(t.p, []).get(t.p)).push(t);
  return h("details", { class: "card fold", style: { marginTop: "16px" } },
    h("summary", null, h("span", { class: "grow" }, h("b", null, "IJMB A-Level syllabus"), h("small", null, `${plural(s.ijmb.topics.length, "topic")} · ${plural(s.ijmb.papers.length, "paper")}`)), icon("next")),
    h("div", { class: "fold-body" },
      h("ul", { class: "ij-papers small" }, s.ijmb.papers.map((x) => h("li", null, x))),
      [...byPaper].map(([paper, list]) => [h("h4", { class: "ij-paper" }, paper), h("ol", { class: "syllabus" }, list.map((t) => h("li", null, h("b", null, t.t), t.d ? h("small", null, t.d) : null)))])));
}

/** v1.63 the IJMB guide: the year step by step, grades and points, a points calculator, and what universities ask. */
function ijmbGuide(g) {
  const pick = () => h("select", { class: "input" }, g.grades.map((x) => h("option", { value: x.grade }, `${x.grade} · ${x.min}${x.grade === "A" ? "+" : ""}${x.grade === "F" ? "–39" : ""}`)));
  const sel = [pick(), pick(), pick()];
  sel.forEach((x, i) => { x.value = ["B", "C", "C"][i]; });
  const out = h("div", { class: "ij-total" });
  const calc = () => {
    const gs = sel.map((x) => g.grades.find((y) => y.grade === x.value));
    const bonus = gs.every((x) => x.grade !== "F") ? 1 : 0;
    const total = gs.reduce((n, x) => n + x.points, 0) + bonus;
    out.replaceChildren(h("b", null, String(total)), h("span", null, " / 16 points"), h("small", null, bonus ? `${gs.map((x) => x.points).join(" + ")} + 1 bonus (no F)` : "No bonus point: one subject is an F"));
  };
  sel.forEach((x) => x.addEventListener("change", calc));
  calc();
  return [
    h("h3", { class: "section-title" }, "Your IJMB year, step by step"),
    h("ol", { class: "card ij-steps" }, g.steps.map((x, i) => h("li", null, h("span", { class: "ij-n" }, String(i + 1)), h("div", null, h("b", null, x.t), h("small", null, x.d))))),
    h("div", { class: "grid two" },
      h("div", { class: "card" }, h("h4", null, "Grades and points"),
        h("table", { class: "ij-grades small" }, h("thead", null, h("tr", null, h("th", null, "Grade"), h("th", null, "Mark"), h("th", null, "Points"))),
          h("tbody", null, g.grades.map((x, i) => h("tr", null, h("td", null, h("b", null, x.grade), " ", x.label), h("td", null, x.grade === "A" ? "70 and above" : x.grade === "F" ? "Below 40" : `${x.min} to ${g.grades[i - 1].min - 1}`), h("td", null, String(x.points)))))),
        h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Plus one point when none of your three subjects is an F.")),
      h("div", { class: "card" }, h("h4", null, "Work out your points"),
        h("div", { class: "ij-calc" }, sel.map((x, i) => h("label", { class: "field" }, h("span", null, `Subject ${i + 1}`), x))), out)),
    h("details", { class: "card fold" },
      h("summary", null, h("span", { class: "grow" }, h("b", null, "Points universities have asked for"), h("small", null, `${g.points.length} universities`)), icon("next")),
      h("div", { class: "fold-body" },
        h("div", { class: "ij-unis" }, g.points.map(([u, n]) => h("div", { class: "combo-row" }, h("b", null, u), h("small", null, `about ${n} points`)))),
        h("p", { class: "tiny muted", style: { margin: "10px 0 0" } }, g.pointsNote))),
  ];
}

export async function examPage({ main, setTitle, params }) {
  if (params.id === "ijmb" && !params.standalone) { go("/ijmb", { replace: true }); return; }
  const e = await api.get(`/api/school/exams/${params.id}`);
  setTitle(e.name, e.id === "ijmb" ? "/ijmb" : "/school");
  const look = e.id === "ijmb" ? ["IJMB", "A-Level direct entry", "ex-ijmb"] : EXAM_LOOK[e.id] || [e.name, "", ""];
  const have = new Map(e.courses.map((c) => [c.subject, c]));
  const comboBox = h("div");
  if (e.combinations.length) {
    const input = h("input", { class: "input", placeholder: "Type a course, e.g. Law, Nursing, Computer Science", "aria-label": "Course you want to study" });
    const out = h("div", { class: "combo-list" });
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const rows = e.combinations.filter((c) => !q || c.course.toLowerCase().includes(q)).slice(0, q ? 12 : 6);
      out.replaceChildren(...(rows.length ? rows.map((c) => h("div", { class: "combo-row" }, h("b", null, c.course), h("small", null, c.subjects.join(e.ijmb ? " + " : " · ")), c.note ? h("small", { class: "muted" }, c.note) : null))
        : [h("p", { class: "small muted" }, e.ijmb ? "Not in this list. Ask your IJMB centre and check the university's requirements for that course." : "Not in this list. Check the JAMB brochure for that course.")]));
    };
    input.addEventListener("input", draw);
    draw();
    comboBox.append(h("h3", { class: "section-title" }, "Subject combinations"), h("div", { class: "card" }, input, out,
      h("p", { class: "tiny muted", style: { margin: "10px 0 0" } }, e.ijmb ? "Three A-Level subjects. Universities can add their own subjects and points, so confirm on the university's website and the JAMB Direct Entry brochure."
        : "Use of English is compulsory for everyone. Universities can add their own requirements, so confirm on the JAMB brochure.")));
  }

  main.className = "main wide school";
  const practicalPathway = { bece: "Foundations: identify apparatus, tools and materials, and build basic practical skills.", waec: "Alternative to Practical: interpret setups, record observations and calculate results.", neco: "Alternative to Practical: interpret setups, record observations and calculate results.", jamb: "Diagram checks: identify structures, instruments and setup errors.", ijmb: "Advanced practical analysis: data treatment, uncertainty and evaluation." }[e.id];
  main.replaceChildren(
    h("section", { class: `school-hero ${look[2]}` },
      h("div", { class: "sh-text" }, h("p", { class: "eyebrow" }, look[1] || "Exam"), h("h2", null, e.name), h("p", null, e.full))),
    e.id === "ijmb" || e.id === "waec" || e.id === "neco" || e.id === "jamb" || e.id === "bece"
      ? h("a", { class: "card flat row-link practical-exam-link", href: `/school/practicals?exam=${e.id}`, "data-link": "" }, h("span", { class: "tt-ico" }, icon("sparkle")), h("span", { class: "grow" }, h("b", null, e.id === "ijmb" ? "IJMB Practical Labs" : "Practical pathway"), h("small", null, practicalPathway)), icon("next")) : null,
    h("div", { class: "grid two" },
      h("div", { class: "card" }, h("h4", null, "When"), h("p", { class: "small" }, e.when), h("h4", null, "Format"), h("p", { class: "small" }, e.format)),
      h("div", { class: "card" }, h("h4", null, "Grading"), h("p", { class: "small" }, e.grading), e.subjectsText ? [h("h4", null, "Subjects"), h("p", { class: "small" }, e.subjectsText)] : null)),
    e.ijmb ? ijmbGuide(e.ijmb) : null,
    e.tips?.length ? h("div", { class: "card tips-card" }, h("h4", null, "How to prepare"), h("ul", null, e.tips.map((t) => h("li", null, t)))) : null,
    comboBox,
    h("h3", { class: "section-title" }, `${e.name} tutorials`, h("small", null, "pick a subject")),
    h("div", { class: "subject-grid" }, (e.subjects || []).map((s, i) => {
      const c = have.get(s.id);
      const b = h("button", { class: `subject-tile st${i % 6}`, type: "button" }, h("span", { class: "st-emoji", "aria-hidden": "true" }, s.emoji || "📘"), h("b", null, s.name), h("small", null, c ? `${c.learned}/${c.lessons} lessons${c.past ? ` · ${c.past} mock questions` : ""}` : s.papers ? plural(s.papers.length, "paper") : "Start prep"));
      b.addEventListener("click", () => (c ? go(`/pack/${c.id}`) : start(b, { subject: s.id, track: e.id })));
      return b;
    })),
    e.subjects.some((s) => (have.get(s.id)?.past || 0) > 0) ? h("section", { class: "stack" },
      h("h3", { class: "section-title" }, e.id === "ijmb" ? "IJMB past-paper mocks" : `${e.name} past-paper mocks`),
      h("p", { class: "small muted" }, "Open saved papers to practise or start a timed mock. For subjects without a paper set, open the course and ask Simrah to search the web for past questions."),
      h("div", { class: "grid two" }, e.subjects.filter((s) => (have.get(s.id)?.past || 0) > 0).map((s) => {
        const c = have.get(s.id);
        return h("a", { class: "card flat row-link", href: `/pack/${c.id}/past`, "data-link": "" }, h("span", { class: "tt-ico" }, icon("paper")),
          h("span", { class: "grow" }, h("b", null, s.name), h("small", null, `${c.past} saved questions · practise or take a timed mock`)), icon("next"));
      }))) : null,
    e.id === "ijmb" ? h("p", { class: "tiny muted", style: { marginTop: "16px" } }, icon("globe"), " Dates, fees, points and accepting universities change every session. Confirm with your IJMB-accredited centre, Ahmadu Bello University, Zaria, and the university you want. This is Simrah's tutorial and mock exams, not the IJMB itself.") : null,
    e.official ? h("p", { class: "tiny muted", style: { marginTop: "16px" } }, icon("globe"), " Dates, fees and rules change. Always confirm on ", h("a", { href: e.official, target: "_blank", rel: "noopener" }, e.official.replace(/^https?:\/\//, "").replace(/\/$/, "")), ".") : null,
  );
}

export async function jambPage(context) {
  return examPage({ ...context, params: { ...context.params, id: "jamb" } });
}

export async function ijmbPage(context) {
  return examPage({ ...context, params: { ...context.params, id: "ijmb", standalone: true } });
}
