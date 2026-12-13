import { api } from "../api.js";
import { h, icon } from "../ui.js";
import { PRO_PATHWAYS, pathwayForProfile } from "../proPathways.js";

const ROLE_LABELS = { secondary: "Secondary school", university: "University", tertiary: "Polytechnic / college", professional: "Working professional", both: "Working and studying" };
const LABELS = {
  role: "Learner type", schoolClass: "Class", stream: "Class stream", exams: "Exams", subjects: "Subjects", examYear: "Exam year", dreamCourse: "Dream course",
  institution: "Institution", institutionType: "Institution type", award: "Award", programme: "Programme", level: "Level", gpa: "Results / CGPA",
  employer: "Employer", jobTitle: "Job title", industry: "Industry", experience: "Experience", qualification: "Highest qualification", discipline: "Course studied",
  track: "Working toward", certification: "Certification / body", awardingBody: "Awarding body", stage: "Stage", skillFocus: "Skills", targetRole: "Target role / business", examDate: "Target date", goal: "Chosen outcome", studyHours: "Study hours per week",
  strengths: "Strengths", weaknesses: "Challenges", styles: "Learning preferences", religion: "Religion", gender: "Gender",
};
const valueText = (value) => Array.isArray(value) ? value.join(", ") : String(value ?? "");
const choiceRows = (profile = {}) => Object.entries(LABELS).filter(([key]) => profile[key] !== undefined && profile[key] !== "" && !(Array.isArray(profile[key]) && !profile[key].length))
  .map(([key, label]) => [label, key === "role" ? (ROLE_LABELS[profile[key]] || profile[key]) : valueText(profile[key])]);
export const choiceCards = (profile) => {
  const rows = choiceRows(profile);
  return rows.length ? h("div", { class: "grid two admin-choice-grid" }, rows.map(([label, value]) => h("div", { class: "card flat" }, h("small", { class: "muted" }, label), h("b", null, value))))
    : h("p", { class: "small muted" }, "No study profile choices have been saved yet.");
};

function exampleProfile(track) {
  const base = { role: "professional", track, jobTitle: "Working professional", industry: "Nigeria", goal: PRO_PATHWAYS[track]?.outcomes?.[0] || "Build my next step" };
  const examples = {
    "Professional certification": { jobTitle: "Accountant", industry: "Finance", certification: "ICAN", awardingBody: "Institute of Chartered Accountants of Nigeria (ICAN)", stage: "Foundation / entry level" },
    "Membership / chartered status": { certification: "CIPM", awardingBody: "CIPM", stage: "Associate member" },
    "Licensing or regulatory exam": { jobTitle: "Nurse", certification: "NMCN licensing exam", awardingBody: "Nursing and Midwifery Council of Nigeria", stage: "First attempt" },
    "Vendor / technical certification": { jobTitle: "Network engineer", certification: "Cisco CCNA", awardingBody: "Cisco", stage: "Associate" },
    "Promotion exam or interview": { jobTitle: "Civil servant", certification: "Federal civil service promotion exam", awardingBody: "Federal Civil Service Commission", stage: "GL 08 to GL 09" },
    "Upskilling for my career": { skillFocus: "Excel and spreadsheets, Data analysis", stage: "I know the basics", targetRole: "Do my job better" },
    "Changing careers": { targetRole: "Data analyst", skillFocus: "Excel and spreadsheets, Power BI or dashboards", stage: "Decided and learning" },
    "Getting a new job": { targetRole: "Accountant", skillFocus: "interviews, aptitude tests, my CV" },
    "Postgraduate study (MBA, Masters, PhD)": { award: "Master's degree", institution: "University of Lagos", programme: "Accounting and Finance", level: "Planning to apply", stage: "Planning to apply" },
    "Continuing professional development (CPD)": { certification: "ICAN", awardingBody: "ICAN", stage: "20 units by December" },
    "Leadership and management": { skillFocus: "Leading a team, Giving feedback", targetRole: "Head of Finance", stage: "New manager" },
    "Starting or growing a business": { targetRole: "A small bakery", skillFocus: "bookkeeping, pricing, marketing", stage: "An idea" },
  };
  return { ...base, ...(examples[track] || {}) };
}

export async function adminLearnerPaths({ main, setTitle }) {
  setTitle("Learner pathways", "/admin");
  main.className = "main wide admin-page";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "220px" } }));
  let data;
  try { data = await api.get("/api/admin/learner-paths"); }
  catch (error) {
    main.replaceChildren(h("div", { class: "card empty" }, h("h2", null, "Learner pathways"), h("p", { class: "small" }, error.message), h("a", { class: "btn soft", href: "/admin", "data-link": "" }, "Back to Administration")));
    return;
  }
  const learners = Array.isArray(data.learners) ? data.learners : [];
  const trackNames = Object.keys(PRO_PATHWAYS);
  const search = h("input", { class: "input", type: "search", maxlength: 120, placeholder: "Search learners or their choices", "aria-label": "Search learners and profile choices" });
  const roleFilter = h("select", { class: "input", "aria-label": "Filter by learner type" }, [
    ["all", "All learner types"], ...Object.entries(ROLE_LABELS).map(([id, label]) => [id, label]),
  ].map(([id, label]) => h("option", { value: id }, label)));
  const trackFilter = h("select", { class: "input", "aria-label": "Filter by professional goal" }, [
    ["all", "All professional goals"], ...trackNames.map((name) => [name, name]),
  ].map(([id, label]) => h("option", { value: id }, label)));
  const previewTrack = h("select", { class: "input", "aria-label": "Choose a pathway to preview" }, trackNames.map((name) => h("option", { value: name }, name)));
  let previewLearnerId = "";
  const previewBox = h("section", { class: "stack" });
  const results = h("div", { class: "stack" });
  const count = h("p", { class: "small muted", role: "status" });

  const renderPreview = () => {
    const source = learners.find((learner) => learner.id === previewLearnerId);
    const profile = source ? source.profile : exampleProfile(previewTrack.value);
    const path = pathwayForProfile(profile);
    const title = source ? `Preview based on ${source.name}'s saved choices` : `Example view · ${previewTrack.value}`;
    if (!path) return h("div", { class: "card empty" }, h("h3", null, title), h("p", { class: "small muted" }, source ? "This learner has not selected a professional pathway." : "Choose a professional goal to see its pathway."), choiceCards(profile));
    return h("div", { class: "stack" },
      h("section", { class: "card studio-next" }, h("p", { class: "fc-eyebrow" }, "Learner Grow preview"), h("h3", null, title), h("p", { class: "lead" }, path.intro),
        path.focus ? h("p", { class: "studio-chip" }, path.focus) : null,
        path.selectedGoal ? h("p", { class: "small" }, h("b", null, "Chosen outcome: "), path.selectedGoal) : null,
        path.selectedStage ? h("p", { class: "small" }, h("b", null, "Current stage: "), path.selectedStage) : null,
        path.examDate ? h("p", { class: "small" }, h("b", null, "Target date: "), path.examDate) : null),
      h("section", { class: "card flat" }, h("h3", { class: "section-title" }, "Learner choices used"), choiceCards(profile)),
      h("section", { class: "stack" }, h("h3", { class: "section-title" }, "Available outcomes"), h("div", { class: "chip-pick" }, path.outcomes.map((outcome) => h("span", { class: "chip" + (outcome === path.selectedGoal ? " on" : "") }, outcome)))),
      h("section", { class: "stack" }, h("h3", { class: "section-title" }, "Path steps"), h("div", { class: "grid two" }, path.steps.map((step, i) => h("article", { class: "card path-step" }, h("span", { class: "pill accent" }, `Step ${i + 1}`), h("p", { class: "small" }, step))))),
      h("section", { class: "card" }, h("h3", { class: "section-title" }, "Materials, platforms and resources"),
        h("p", { class: "small muted" }, "This goal connects to the Simrah tools below. Shared Library material can be searched; learners can add official syllabuses, notes, course texts or work documents, then study them as lessons, quizzes and practice."),
        h("div", { class: "stack" }, path.actions.map((action) => h("article", { class: "card flat" }, h("b", null, action.label), h("p", { class: "small muted", style: { margin: "4px 0 0" } }, action.note)))),
        h("p", { class: "tiny muted" }, "Where an official provider or regulator applies, learners should confirm the current syllabus, eligibility, fees and dates with that source.")),
      h("section", { class: "card flat" }, h("h3", { class: "section-title" }, "Goal-specific lessons"), ...path.lessons.map((topic) => h("div", { class: "stack" }, h("b", null, topic.name), h("ul", { class: "tick-list good" }, topic.lessons.map((lesson) => h("li", null, lesson)))))));
  };

  const drawResults = () => {
    const query = search.value.trim().toLowerCase();
    const rows = learners.filter((learner) => {
      const profile = learner.profile || {};
      if (roleFilter.value !== "all" && profile.role !== roleFilter.value) return false;
      if (trackFilter.value !== "all" && profile.track !== trackFilter.value) return false;
      return !query || `${learner.name} ${learner.email} ${choiceRows(profile).flat().join(" ")}`.toLowerCase().includes(query);
    });
    count.textContent = `${rows.length} of ${learners.length} learners`;
    results.replaceChildren(...(rows.length ? rows.map((learner) => {
      const p = learner.profile || {};
      const identity = h("span", { class: "grow" }, h("b", null, learner.name), h("small", { class: "muted", style: { display: "block" } }, `${learner.email} · ${ROLE_LABELS[p.role] || learner.role}${p.track ? ` · ${p.track}` : ""}${p.goal ? ` · ${p.goal}` : ""}`));
      const preview = h("button", { class: "btn soft small", type: "button", onclick: () => { previewLearnerId = learner.id; if (p.track && PRO_PATHWAYS[p.track]) previewTrack.value = p.track; previewBox.replaceChildren(renderPreview()); previewBox.scrollIntoView({ behavior: "smooth", block: "start" }); } }, icon("compass"), "Preview choices");
      const account = h("a", { class: "btn ghost small", href: `/admin/learners?learner=${encodeURIComponent(learner.id)}`, "data-link": "" }, "Open account");
      return h("details", { class: "card fold adm-fold" }, h("summary", null, identity, h("i", { class: "fold-caret", "aria-hidden": "true" })),
        h("div", { class: "fold-body" }, choiceCards(p), h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } }, preview, account)));
    }) : [h("div", { class: "card flat empty" }, icon("search"), h("b", null, "No learners match those filters"), h("p", { class: "small muted" }, "Clear a filter or search another term."))]));
  };

  search.addEventListener("input", drawResults);
  roleFilter.addEventListener("change", drawResults);
  trackFilter.addEventListener("change", drawResults);
  previewTrack.addEventListener("change", () => { previewLearnerId = ""; previewBox.replaceChildren(renderPreview()); });
  previewBox.replaceChildren(renderPreview());
  drawResults();
  main.replaceChildren(
    h("div", { class: "row between wrap" }, h("div", null, h("p", { class: "eyebrow" }, "Administration"), h("h2", { class: "page-title" }, "Learner pathways")), h("a", { class: "btn ghost small", href: "/admin", "data-link": "" }, icon("back"), "Administration")),
    h("p", { class: "lead" }, "Review each learner's saved study choices and preview the Grow experience Simrah builds for every professional goal."),
    h("section", { class: "card stack" }, h("h3", { class: "section-title" }, "Preview a professional goal"), previewTrack, previewBox),
    h("section", { class: "stack" }, h("h3", { class: "section-title" }, "Learners and their choices"), h("div", { class: "grid two" }, search, roleFilter, trackFilter), count, results),
  );
}
