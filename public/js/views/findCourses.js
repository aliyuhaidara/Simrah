// v1.44 Find my courses: Simrah searches the web for a department's courses (by university, course of study and
// level), and any of them becomes a course of lessons with no upload. The same search and list serve Administration →
// University courses (admin: true), where courses are built straight into the catalogue.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { studyFields } from "./institution.js";

const SEMESTERS = [["", "Both semesters"], ["First", "First semester"], ["Second", "Second semester"]];

/** The search form and the list it finds. `onCourse(course, row)` adds the buttons on each course. */
export function uniSearch({ admin = false, prefill = {}, onCourses = null, courseActions, withCode = false }) {
  const study = studyFields({ role: "university", ...prefill }, { defaultType: "university" });
  const semester = h("select", { class: "input" }, SEMESTERS.map(([v, l]) => h("option", { value: v }, l)));
  const fresh = admin ? h("input", { type: "checkbox" }) : null;
  const go1 = h("button", { class: "btn block", type: "button" }, icon("search"), `Find the courses`);
  const out = h("div", { class: "stack uf-out", "aria-live": "polite" });
  // v2.46 the course code is one optional box inside "course of study": with a code, Simrah finds that one course.
  const code = withCode ? h("input", { class: "input", placeholder: "e.g. CSC 201", autocomplete: "off", autocapitalize: "characters", "aria-label": "Course code (optional)" }) : null;
  const codeTitle = withCode ? h("input", { class: "input", placeholder: "Course title, as on your course form", "aria-label": "Course title" }) : null;
  const codeTitleRow = withCode ? h("label", { class: "field", hidden: true }, h("span", null, "Course title"), codeTitle) : null;
  const codeHint = withCode ? h("p", { class: "small muted", "aria-live": "polite" }, "Know the code? Type it and Simrah reads the level and semester from it (CSC 201 is 200 level, first semester).") : null;
  const who = state.config.assistantName;

  const draw = (r) => {
    out.replaceChildren(
      h("div", { class: "uf-head" }, h("h3", null, `${r.programme} · ${r.level}`), h("p", { class: "small muted" }, `${r.institution}${r.semester ? ` · ${r.semester} semester` : ""} · ${r.courses.length} course${r.courses.length === 1 ? "" : "s"}`)),
      r.note ? h("p", { class: "notice info small" }, icon("sparkle"), " ", r.note) : null,
      !r.web ? h("p", { class: "notice small" }, `${who} couldn't search the web with the AI in use, so this list is from what she knows. Check it with your department.`) : null,
      r.courses.length ? h("div", { class: "uf-list" }, r.courses.map((c) => {
        const row = h("div", { class: "card uf-course" },
          h("div", { class: "uf-top" }, c.code ? h("span", { class: "uf-code" }, c.code) : null, h("b", null, c.title)),
          h("small", { class: "muted" }, [c.units && `${c.units} unit${c.units === "1" ? "" : "s"}`, c.semester && `${c.semester} semester`, c.topics ? `${c.topics} topics` : null].filter(Boolean).join(" · ")),
          c.about ? h("p", { class: "small", style: { margin: 0 } }, c.about) : null);
        row.append(h("div", { class: "row wrap uf-acts" }, ...courseActions(c, row, () => search(false))));
        return row;
      })) : h("p", { class: "muted" }, "No courses were found. Check the spelling of the course of study, or try the other semester."),
      r.sources?.length ? h("details", { class: "small muted" }, h("summary", null, `Where ${who} looked (${r.sources.length})`),
        h("ul", null, r.sources.map((s) => h("li", null, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title || s.url))))) : null);
    onCourses?.(r);
  };
  const findByCode = async () => {
    go1.disabled = true;
    try {
      const r = await api.post("/api/uni/code", { code: code.value, title: codeTitle.value, institution: study.get().institution || prefill.institution || "" }, { noOffline: true });
      if (r.needTitle) { codeTitleRow.hidden = false; codeHint.textContent = `${r.guess.code}: ${r.guess.level}, ${r.guess.semester} semester${r.guess.programme ? `, ${r.guess.programme}` : ""}. Simrah hasn't met this code before: type its title as it is on your course form.`; codeTitle.focus(); }
      else { codeHint.textContent = `${r.guess.level}, ${r.guess.semester} semester.`; draw({ programme: r.course.code || "Course", level: r.course.level, institution: r.course.institution, semester: r.course.semester, courses: [r.course], web: true, note: r.course.outlineNote || "" }); }
    } catch (e) { toast(e.message); }
    go1.disabled = false;
  };
  const search = async (wantFresh = !!fresh?.checked) => {
    if (code?.value.trim()) return findByCode();
    const ok = study.check();
    if (ok !== true) return toast(ok);
    const s = study.get();
    if (!s.programme.trim()) return toast("Type the course of study.");
    if (!s.level) return toast("Choose the level.");
    go1.disabled = true;
    out.replaceChildren(h("div", { class: "uf-wait" }, h("i", { class: "boot-mark small" }), h("span", null, `${who} is looking for the ${s.programme} ${s.level} courses at ${s.institution}. A web search can take a minute or two.`)));
    const busy = await import("../simrahBusy.js").then((m) => m.busy({ kind: "research", title: `Finding ${s.programme} ${s.level} courses` })).catch(() => null);
    try {
      let r = await api.post(admin ? "/api/admin/uni/find" : "/api/uni/find", { institution: s.institution, programme: s.programme, level: s.level, semester: semester.value, fresh: wantFresh }, { noOffline: true });
      // A new web search runs on the server; ask how it's going every few seconds, for up to six minutes.
      for (let i = 0; r.pending && i < 90 && out.isConnected; i++) {
        await new Promise((ok) => setTimeout(ok, 4000));
        r = await api.get(`${admin ? "/api/admin/uni/find/" : "/api/uni/find/"}${encodeURIComponent(r.key)}`, { noOffline: true });
      }
      if (r.error) throw new Error(r.error);
      if (r.pending) throw new Error(`${who} is still searching. Come back in a minute and search again: it carries on without you.`);
      draw(r);
    } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
    busy?.done();
    go1.disabled = false;
  };
  go1.addEventListener("click", () => search());
  code?.addEventListener("keydown", (e) => { if (e.key === "Enter") go1.click(); });
  const form = h("div", { class: "card stack" }, study.el, h("label", { class: "field" }, h("span", null, "Semester"), semester),
    withCode ? h("label", { class: "field" }, h("span", null, "Course code (optional)"), code) : null, codeTitleRow, codeHint,
    fresh ? h("label", { class: "check-row small" }, fresh, h("span", null, "Search the web again, even if this list was found before")) : null, go1);
  return { form, out, search, draw };
}

/** The course-code and credential forms; both show one course in the same list as a search. */
export function quickFind(ui, pre) {
  const show = (r, label) => ui.draw({ programme: label, level: r.course.level, institution: r.course.institution, semester: r.course.semester, courses: [r.course], web: true, note: r.course.outlineNote || "" });
  const code = h("input", { class: "input", placeholder: "e.g. CSC 201", autocomplete: "off", autocapitalize: "characters", "aria-label": "Course code" });
  const title = h("input", { class: "input", placeholder: "Course title (if Simrah asks)", "aria-label": "Course title" });
  const uni = h("input", { class: "input", placeholder: "Your university (optional)", value: pre.institution || "", "aria-label": "University" });
  const hint = h("p", { class: "small muted", "aria-live": "polite" }, "Simrah reads the year and semester from the number: CSC 201 is 200 level, first semester.");
  const btn = h("button", { class: "btn block", type: "button" }, icon("search"), "Find this course");
  btn.addEventListener("click", async () => {
    if (!code.value.trim()) return toast("Type the course code.");
    btn.disabled = true;
    try {
      const r = await api.post("/api/uni/code", { code: code.value, title: title.value, institution: uni.value }, { noOffline: true });
      if (r.needTitle) { hint.textContent = `${r.guess.code}: ${r.guess.level}, ${r.guess.semester} semester${r.guess.programme ? `, ${r.guess.programme}` : ""}. Simrah hasn't met this code before: type its title as it is on your course form.`; title.focus(); }
      else { hint.textContent = `${r.guess.level}, ${r.guess.semester} semester.`; show(r, r.course.code || "Course"); }
    } catch (e) { toast(e.message); }
    btn.disabled = false;
  });
  code.addEventListener("keydown", (e) => { if (e.key === "Enter") btn.click(); });
  const codeForm = h("div", { class: "card stack" }, h("label", { class: "field" }, h("span", null, "Course code"), code), h("label", { class: "field" }, h("span", null, "Title"), title), h("label", { class: "field" }, h("span", null, "University"), uni), hint, btn);

  const kind = h("select", { class: "input" }, h("option", { value: "certification" }, "Professional certification (ICAN, ACCA, CIPM, PMP…)"), h("option", { value: "licence" }, "Licensing exam (Bar, NMCN, MDCN, COREN, PCN…)"));
  const name = h("input", { class: "input", placeholder: "e.g. ICAN Skills Level · Financial Reporting" });
  const body = h("input", { class: "input", placeholder: "e.g. Institute of Chartered Accountants of Nigeria" });
  const b2 = h("button", { class: "btn block", type: "button" }, icon("award"), "Find this exam");
  b2.addEventListener("click", async () => {
    b2.disabled = true;
    try { const r = await api.post("/api/uni/credential", { kind: kind.value, name: name.value, body: body.value }, { noOffline: true }); show(r, kind.value === "licence" ? "Licensing exam" : "Certification"); }
    catch (e) { toast(e.message); }
    b2.disabled = false;
  });
  const credForm = h("div", { class: "card stack" }, h("label", { class: "field" }, h("span", null, "Type"), kind), h("label", { class: "field" }, h("span", null, "Certification or licence"), name), h("label", { class: "field" }, h("span", null, "Awarding body"), body),
    h("p", { class: "small muted" }, "Simrah builds exam preparation from the awarding body's syllabus, paper by paper. Always check fees, dates and rules with the body itself."), b2);
  return { code: codeForm, cred: credForm };
}

export async function findCourses({ main, setTitle, query }) {
  setTitle("Find my courses", "/library");
  const pre = await api.get("/api/uni/prefill").catch(() => ({}));
  const who = state.config.assistantName;
  const ui = uniSearch({
    withCode: true,
    prefill: { institution: pre.institution, programme: pre.programme, level: pre.level, institutionType: state.user.profile?.institutionType || "university", institutionId: state.user.profile?.institutionId },
    courseActions: (c, row, again) => {
      if (c.building) return [h("span", { class: "pill" }, icon("refresh"), "Being written")];
      const btn = h("button", { class: "btn small" + (c.catalogue ? "" : " soft"), type: "button" }, icon(c.catalogue ? "plus" : "sparkle"), c.catalogue ? `Add free · ${c.catalogue.lessons} lessons` : "Build this course");
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const r = await api.post(`/api/uni/courses/${c.id}/add`, {}, { noOffline: true });
          toast(r.already ? "It's already in My courses" : c.catalogue ? "Added to My courses" : `${who} is writing it now. Start on lesson 1 as soon as it's ready.`);
          go(`/pack/${r.packId}`);
        } catch (e) { btn.disabled = false; toast(e.message); }
      });
      return [btn];
    },
  });
  main.className = "main uf-page";
  // v2.45.1 one page for a course code and a course of study (code first, the whole semester's list below), and a
  // second tab for certifications and licences.
  const quick = quickFind(ui, pre);
  const modes = [["course", "My course", "school"], ["cred", "Certification / licence", "award"]];
  let mode = query?.get?.("mode") === "cred" ? "cred" : "course";
  const tabs = h("div", { class: "uf-modes two", role: "tablist" });
  const coursePane = h("div", { class: "stack uf-merged" },
    h("h3", { class: "uf-sh" }, icon("school"), " By course of study"), ui.form);
  const panes = { course: coursePane, cred: quick.cred };
  const drawTabs = () => {
    tabs.replaceChildren(...modes.map(([v, l, ic]) => h("button", { type: "button", role: "tab", class: "uf-mode" + (mode === v ? " on" : ""), "aria-selected": String(mode === v), onclick: () => { mode = v; drawTabs(); } }, icon(ic), h("span", null, l))));
    for (const [k, el] of Object.entries(panes)) el.hidden = k !== mode;
  };
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("search"), " Find my courses"),
    h("p", { class: "lead small" }, "Your course of study (add a course code to find just one course) or a certification. Any course becomes lessons with diagrams and exam practice. A course built before is ready at once, free."),
    pre.ai === false ? h("p", { class: "notice small" }, "Building new courses needs the AI, which isn't switched on yet. Courses already built still work.") : null,
    tabs, coursePane, quick.cred, ui.out);
  drawTabs();
  if (mode === "course" && pre.institution && pre.programme && pre.level) ui.search(false);
}
