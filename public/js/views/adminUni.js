// v1.44 Administration → University courses: find a department's courses on the web and build them straight into the
// catalogue, add a course by hand, or upload your own material for a course (listed in the catalogue once built).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, modal, toast } from "../ui.js";
import { quickFind, uniSearch } from "./findCourses.js";

export async function adminUni({ main, setTitle }) {
  setTitle("University courses", "/admin/library");
  main.className = "main wide admin-page uf-page";
  const d = await api.get("/api/admin/uni");
  const who = state.config.assistantName;
  let current = null;
  const picked = new Set();
  const buildBtn = h("button", { class: "btn", type: "button", disabled: true }, icon("sparkle"), "Build the chosen courses into the Library");
  const allBox = h("label", { class: "check-row small" }, h("input", { type: "checkbox", onchange: (e) => { for (const c of current?.courses || []) if (!c.catalogue && !c.building) e.target.checked ? picked.add(c.id) : picked.delete(c.id); ui.draw(current); } }), h("span", null, "Choose every course not yet in the Library"));
  const sync = () => { buildBtn.disabled = !picked.size; buildBtn.lastChild.textContent = picked.size ? `Build ${picked.size} course${picked.size === 1 ? "" : "s"} into the Library` : "Build the chosen courses into the Library"; };
  buildBtn.addEventListener("click", async () => {
    buildBtn.disabled = true;
    try {
      const r = await api.post("/api/admin/uni/build", { ids: [...picked] });
      toast(`${r.started} course${r.started === 1 ? " is" : "s are"} being built${r.skipped ? `; ${r.skipped} already there` : ""}. Follow them in What the AI is building.`);
      picked.clear();
      if (current) ui.draw(await api.get(`/api/admin/uni/list?key=${encodeURIComponent(current.key || "")}`).catch(() => current));
    } catch (e) { toast(e.message); }
    sync();
  });
  const upload = async (c) => {
    try { const r = await api.post(`/api/admin/uni/courses/${c.id}/upload`, {}); toast("Add the files for this course. It goes into the Library once it's built."); go(`/pack/${r.packId}/add`); } catch (e) { toast(e.message); }
  };
  const ui = uniSearch({
    admin: true,
    onCourses: (r) => { current = r; sync(); },
    courseActions: (c) => {
      if (c.catalogue) return [h("span", { class: "pill good" }, icon("check"), `In the Library · ${c.catalogue.lessons} lessons`)];
      if (c.building) return [h("span", { class: "pill" }, icon("refresh"), "Being built")];
      const box = h("input", { type: "checkbox", checked: picked.has(c.id), "aria-label": `Build ${c.title}` });
      box.addEventListener("change", () => { box.checked ? picked.add(c.id) : picked.delete(c.id); sync(); });
      return [h("label", { class: "check-row small" }, box, h("span", null, "Build from the web")),
        h("button", { class: "btn ghost small", type: "button", onclick: () => upload(c) }, icon("upload"), "Upload my material")];
    },
  });

  // A course the search missed, added by hand (then built from the web, or from your own files).
  const addCourse = async () => {
    const f = (label, attrs = {}) => { const i = h("input", { class: "input", ...attrs }); return [h("label", { class: "field" }, h("span", null, label), i), i]; };
    const [fi, inst] = f("University or institution", { value: current?.institution || "", maxlength: 120 });
    const [fp, prog] = f("Course of study", { value: current?.programme || "", maxlength: 140 });
    const [fl, lvl] = f("Level", { value: current?.level || "", maxlength: 40, placeholder: "e.g. 200 Level" });
    const [fs, sem] = f("Semester (optional)", { value: current?.semester || "", maxlength: 30, placeholder: "First or Second" });
    const [fc, code] = f("Course code (optional)", { maxlength: 20, placeholder: "e.g. ECO 201" });
    const [ft, title] = f("Course title", { maxlength: 140, placeholder: "e.g. Introductory Microeconomics" });
    const [fu, units] = f("Units (optional)", { maxlength: 6 });
    const how = h("select", { class: "input" }, h("option", { value: "web" }, `${who} finds the outline on the web and writes the lessons`), h("option", { value: "upload" }, "I'll upload my own material for it"));
    const yes = await modal("Add a university course", h("div", { class: "stack" }, fi, fp, h("div", { class: "grid2" }, fl, fs), h("div", { class: "grid2" }, fc, fu), ft, h("label", { class: "field" }, h("span", null, "Lessons from"), how)),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Add it", value: true }]);
    if (!yes) return;
    try {
      const c = await api.post("/api/admin/uni/courses", { institution: inst.value, programme: prog.value, level: lvl.value, semester: sem.value, code: code.value, title: title.value, units: units.value, source: how.value === "upload" ? "upload" : "manual" });
      if (how.value === "upload") return upload(c);
      const r = await api.post("/api/admin/uni/build", { ids: [c.id] });
      toast(r.started ? `${c.title} is being built into the Library.` : "It's already there.");
    } catch (e) { toast(e.message); }
  };

  const recent = d.searches.length ? h("details", { class: "card fold adm-fold" },
    h("summary", null, h("span", { class: "tt-ico" }, icon("history")), h("span", { class: "grow" }, h("b", null, "Departments found so far"), h("small", null, `${d.searches.length} searches · ${d.listed} course${d.listed === 1 ? "" : "s"} in the Library`)), h("i", { class: "fold-caret", "aria-hidden": "true" })),
    h("div", { class: "fold-body" }, h("ul", { class: "vl-list" }, d.searches.map((s) => h("li", null,
      h("span", { class: "grow" }, h("b", null, `${s.programme} · ${s.level}`), h("small", null, `${s.institution}${s.semester ? ` · ${s.semester}` : ""} · ${s.courses} courses, ${s.listed} in the Library · used ${s.hits} time${s.hits === 1 ? "" : "s"}`)),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { const r = await api.get(`/api/admin/uni/list?key=${encodeURIComponent(s.key)}`); ui.draw({ ...r, key: s.key }); ui.out.scrollIntoView({ behavior: "smooth" }); } catch (e) { toast(e.message); } } }, "Open")))))) : null;

  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("school"), " University courses"),
    h("p", { class: "lead" }, `Build courses ahead into the Library so students add them free and nobody pays twice. Type a course code, search a department's courses, add a certification or licence, or upload your own material. Each topic costs one small AI request for a lesson plan; ${who}'s own engine writes the full lesson, diagrams, quizzes and flashcards, and the same course at another institution reuses it free.`),
    !d.ai ? h("p", { class: "notice small" }, "The AI isn't switched on, so courses can't be found or built yet.") : !d.web ? h("p", { class: "notice small" }, "The AI in use can't search the web, so course lists come from what it knows. Gemini, Anthropic or Meta can search.") : null,
    h("div", { class: "row wrap", style: { gap: "8px" } }, h("button", { class: "btn soft small", type: "button", onclick: addCourse }, icon("plus"), "Add a course by hand"), h("a", { class: "btn ghost small", href: "/admin/builds", "data-link": "" }, icon("refresh"), "What the AI is building")),
    recent, finderTabs(ui, current, upload, who), allBox, ui.out, h("div", { class: "hl-save" }, buildBtn));
}

/**
 * v2.44 The administrator's four ways to build a course ahead: a course code (instant, no search), a course of study
 * (web search), a certification or licence, or uploading their own material. Each found course lands in the same
 * list with "Build from the web" and "Upload my material".
 */
export function finderTabs(ui, current, upload, who) {
  const quick = quickFind(ui, { institution: current?.institution || "" });
  const f = (label, attrs = {}) => { const i = h("input", { class: "input", ...attrs }); return [h("label", { class: "field" }, h("span", null, label), i), i]; };
  const [fi, inst] = f("University, polytechnic or awarding body", { maxlength: 120, placeholder: "e.g. University of Lagos" });
  const [ft, title] = f("Course title", { maxlength: 140, placeholder: "e.g. Introductory Microeconomics" });
  const [fc, code] = f("Course code (optional)", { maxlength: 20, placeholder: "e.g. ECO 201" });
  const [fl, lvl] = f("Level or year", { maxlength: 40, placeholder: "e.g. 200 Level, Year 2, or Professional certification" });
  const [fp, prog] = f("Course of study (optional)", { maxlength: 140, placeholder: "e.g. Economics" });
  const sem = h("select", { class: "input" }, h("option", { value: "" }, "Both semesters"), h("option", { value: "First" }, "First semester"), h("option", { value: "Second" }, "Second semester"));
  const go1 = h("button", { class: "btn block", type: "button" }, icon("upload"), "Create the course and add my files");
  go1.addEventListener("click", async () => {
    if (title.value.trim().length < 3) return toast("Type the course title.");
    go1.disabled = true;
    try {
      const c = await api.post("/api/admin/uni/courses", { institution: inst.value || "Any institution", programme: prog.value, level: lvl.value || "100 Level", semester: sem.value, code: code.value, title: title.value, source: "upload" });
      await upload(c);
    } catch (e) { toast(e.message); }
    go1.disabled = false;
  });
  const up = h("div", { class: "card stack" },
    h("p", { class: "small muted", style: { margin: 0 } }, `Upload lecture notes, slides (PowerPoint), PDFs, Word files or photos of a textbook. ${who} reads them, writes one compact lesson plan per topic and builds every lesson from it with her own engine, then lists the course in the Library for everyone.`),
    fi, ft, h("div", { class: "grid2" }, fc, fl), h("div", { class: "grid2" }, fp, h("label", { class: "field" }, h("span", null, "Semester"), sem)), go1);
  const modes = [["code", "Course code", "hash"], ["study", "Course of study", "school"], ["cred", "Certification / licence", "award"], ["upload", "Upload material", "upload"]];
  const panes = { code: quick.code, study: ui.form, cred: quick.cred, upload: up };
  let mode = "code";
  const tabs = h("div", { class: "uf-modes four", role: "tablist" });
  const draw = () => {
    tabs.replaceChildren(...modes.map(([v, l, ic]) => h("button", { type: "button", role: "tab", class: "uf-mode" + (mode === v ? " on" : ""), "aria-selected": String(mode === v), onclick: () => { mode = v; draw(); } }, icon(ic), h("span", null, l))));
    for (const [k, el] of Object.entries(panes)) el.hidden = k !== mode;
  };
  draw();
  return h("div", { class: "stack" }, tabs, quick.code, ui.form, quick.cred, up);
}
