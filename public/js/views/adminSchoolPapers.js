import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const date = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
const stateLabel = (state) => ({ queued: "Queued", working: "Processing", ready: "Ready for learners", failed: "Needs attention" }[state] || state);

export async function adminSchoolPapers({ main, setTitle, onCleanup }) {
  setTitle("Build past papers", "/admin/library");
  main.className = "main wide admin-page";
  let data;
  try { data = await api.get("/api/admin/school/papers"); }
  catch (e) {
    main.replaceChildren(h("section", { class: "card empty" }, h("h2", null, "Past-paper builder couldn't load"), h("p", { class: "muted" }, e.message),
      h("button", { class: "btn soft", type: "button", onclick: () => adminSchoolPapers({ main, setTitle, onCleanup }) }, "Try again")));
    return;
  }
  let selectedKey = "", timer = null;
  const search = h("input", { class: "input", type: "search", placeholder: "Find a school subject, IJMB, certification, promotion or Library course", "aria-label": "Find a course" });
  const select = h("select", { class: "input", "aria-label": "Choose course or exam" });
  const detail = h("div");
  const uploads = h("input", { class: "input", type: "file", multiple: true, accept: ".pdf,.docx,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif", disabled: true });
  const uploadButton = h("button", { class: "btn", type: "button", disabled: true }, icon("upload"), "Upload and prepare past papers");
  const searchHint = h("input", { class: "input", maxlength: 160, placeholder: "Optional: year, exam body, grade or topic" });
  const webButton = h("button", { class: "btn soft", type: "button" }, icon("search"), "Search online for past papers");
  const newTargetName = h("input", { class: "input", maxlength: 160, placeholder: "e.g. ICAN Strategic Case Study, IJMB Chemistry, GL 08 to GL 09" });
  const newTargetCategory = h("select", { class: "input" }, ["Professional certification", "Promotion exam", "IJMB", "Secondary school", "University", "Professional course", "Other"].map((x) => h("option", { value: x }, x)));
  const addTarget = h("button", { class: "btn ghost", type: "button" }, icon("plus"), "Add target");
  const refresh = async () => { data = await api.get("/api/admin/school/papers", { noOffline: true }); draw(); };
  const selected = () => data.options.find((o) => o.key === selectedKey) || null;
  const buildCourse = async (button, item) => {
    button.disabled = true;
    try {
      const r = await api.post("/api/admin/school/build", { items: [{ subject: item.subject, track: item.track, cls: item.cls }] });
      if (r.errors?.length) toast(r.errors[0]); else toast(r.started ? `Building ${item.subjectName} · ${item.label}.` : "This course is already in the Library.");
      await refresh();
    } catch (e) { toast(e.message); button.disabled = false; }
  };
  const uploadFiles = async () => {
    const item = selected(), files = [...(uploads.files || [])];
    if (!item?.packId || !files.length) return;
    uploadButton.disabled = true; let added = 0;
    for (const file of files) try {
      await api.upload(`/api/admin/school/papers/file?key=${encodeURIComponent(item.key)}&name=${encodeURIComponent(file.name)}`, file); added++;
    } catch (e) { toast(`${file.name}: ${e.message}`); }
    uploads.value = "";
    if (added) toast(`${added} paper${added === 1 ? "" : "s"} queued for question preparation.`);
    try { await refresh(); } catch (e) { toast(e.message); }
  };
  uploadButton.addEventListener("click", uploadFiles);
  webButton.addEventListener("click", async () => {
    const item = selected(); if (!item?.packId) return toast("Choose a ready course first.");
    webButton.disabled = true;
    try { await api.post("/api/admin/school/papers/search", { key: item.key, hint: searchHint.value }); toast("Simrah is searching for papers and preparing questions."); await refresh(); }
    catch (e) { toast(e.message); }
    finally { webButton.disabled = false; }
  });
  addTarget.addEventListener("click", async () => {
    if (!newTargetName.value.trim()) return toast("Enter the subject, course or exam name.");
    addTarget.disabled = true;
    try {
      const r = await api.post("/api/admin/school/papers/target", { title: newTargetName.value, category: newTargetCategory.value });
      newTargetName.value = ""; await refresh(); selectedKey = r.key; draw();
      toast(r.already ? "This course is already in the builder." : "Question bank added. Upload a paper or search online to build it out.");
    } catch (e) { toast(e.message); }
    finally { addTarget.disabled = false; }
  });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const options = data.options.filter((o) => !q || `${o.subjectName} ${o.label} ${o.courseTitle || ""}`.toLowerCase().includes(q));
    if (!options.some((o) => o.key === selectedKey)) selectedKey = options[0]?.key || "";
    select.replaceChildren(...(options.length ? options.map((o) => h("option", { value: o.key }, `${o.subjectName} · ${o.label}${o.packStatus === "ready" ? " · ready" : o.packStatus === "processing" ? " · building" : " · build first"}`)) : [h("option", { value: "" }, "No courses match this search")]));
    select.value = selectedKey;
    const item = selected();
    if (!item) { detail.replaceChildren(h("p", { class: "small muted" }, "No courses match this search. Add a target below if the subject or exam is not listed.")); uploads.disabled = uploadButton.disabled = true; return; }
    const ready = item.packId && item.packStatus === "ready" && item.topics > 0;
    uploads.disabled = uploadButton.disabled = !ready;
    const sets = item.sets || [];
    const build = item.packStatus === "processing" ? h("p", { class: "notice info small" }, icon("refresh"), "Simrah is building this course. This page will update when lessons are ready.")
      : !item.packId ? item.subject ? h("div", { class: "notice info small stack" }, h("span", null, "Build this curriculum subject first; its past questions will then publish with the course."), h("button", { class: "btn soft small", type: "button", onclick: (e) => buildCourse(e.currentTarget, item) }, icon("sparkle"), `Build ${item.subjectName} · ${item.label}`)) : h("p", { class: "notice info small" }, "Build or list this course first, then add its question sets.")
      : !ready ? h("p", { class: "notice info small" }, "Wait until the course lessons finish building before adding papers.") : null;
    detail.replaceChildren(
      h("div", { class: "row between wrap" }, h("div", null, h("p", { class: "eyebrow" }, item.track === "ijmb" ? "IJMB A-LEVEL" : item.track ? "SCHOOL SUBJECT" : "LIBRARY COURSE"), h("h2", { class: "h3" }, item.courseTitle || `${item.subjectName} · ${item.label}`)),
        h("span", { class: "pill" }, ready ? `${item.topics} lessons · ready` : item.packStatus === "processing" ? "Building" : "Not built")),
      build,
      ready ? h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Search online · optional focus"), searchHint),
        h("button", { class: "btn soft", type: "button", disabled: !data.web, onclick: () => webButton.click() }, icon("search"), data.web ? "Search online for past papers" : "Online search unavailable for current AI provider"),
        h("label", { class: "field" }, h("span", null, `Upload paper · up to ${data.uploadMb} MB each`), uploads,
          h("small", { class: "muted" }, "PDF, Word, PowerPoint, text or image papers. Simrah extracts questions and answers for learner practice and timed mocks.")), uploadButton) : null,
      h("section", { class: "stack" }, h("h3", { class: "section-title" }, "Question sets and processing status", h("small", null, String(sets.length))),
        sets.length ? h("div", { class: "stack" }, sets.map((s) => h("article", { class: "card flat row wrap between" }, h("div", null, h("b", null, s.title), h("small", { class: "muted", style: { display: "block" } }, `${stateLabel(s.status)} · ${s.count || 0} questions${s.createdAt ? ` · ${date(s.createdAt)}` : ""}`), s.error ? h("small", { class: "notice bad small", style: { display: "block" } }, s.error) : null), s.status === "ready" ? h("span", { class: "pill good" }, `${s.count} questions`) : null)))
          : h("p", { class: "small muted" }, "No question sets have been prepared for this course yet.")),
    );
  };
  search.addEventListener("input", draw);
  select.addEventListener("change", () => { selectedKey = select.value; draw(); });
  main.replaceChildren(
    h("a", { class: "back-link", href: "/admin/library/school-subjects", "data-link": "" }, icon("back"), " School subjects"),
    h("section", { class: "card stack" }, h("p", { class: "eyebrow" }, "ADMINISTRATION · QUESTION BANKS"), h("h1", null, "Build past papers ahead"),
      h("p", { class: "muted" }, "Prepare reusable past-question sets for secondary school, IJMB, professional certifications, promotion exams and any listed Library course. Upload a paper or let Simrah search online; prepared questions are added to that course’s Past questions area."),
      !data.ai ? h("p", { class: "notice small" }, icon("shield"), "Enable the AI tutor to extract questions and prepare answers.") : null,
      h("label", { class: "field" }, h("span", null, "Search subject, exam or course"), search), h("label", { class: "field" }, h("span", null, "Target"), select), detail,
      h("hr", { class: "soft-hr" }), h("h3", { class: "section-title" }, "Not listed? Add a target"),
      h("p", { class: "small muted" }, "Create a question bank for any subject, qualification or promotion path, then add materials or search online."),
      h("div", { class: "grid two" }, h("label", { class: "field" }, h("span", null, "Course or exam name"), newTargetName), h("label", { class: "field" }, h("span", null, "Category"), newTargetCategory)), addTarget),
    h("p", { class: "tiny muted" }, "Prepared question sets are published to existing learner copies and future learners through the course Library entry."),
  );
  draw();
  timer = setInterval(async () => {
    if (!main.isConnected) return clearInterval(timer);
    const item = selected(); if (!item || !(item.packStatus === "processing" || item.sets?.some((s) => ["queued", "working"].includes(s.status)))) return;
    try { await refresh(); } catch { /* retry on next poll */ }
  }, 10000);
  onCleanup?.(() => clearInterval(timer));
}
