// v1.12 CGPA planner for universities, polytechnics and colleges: courses per semester, the CGPA and class so far,
// and the average needed in the units still to come to reach a target class. No AI, saved as the learner types.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { askCompanion } from "../companion.js";

export async function cgpaPlanner(box) {
  box.replaceChildren(h("div", { class: "skeleton", style: { height: "200px" } }));
  let d;
  try { d = await api.get("/api/career/cgpa"); } catch (e) { box.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message))); return; }
  let c = d.cgpa;
  let s = d.summary;
  if (!c.semesters.length) c.semesters = [{ name: "Year 1 · First semester", courses: [{ code: "", units: 3, grade: "" }] }];
  const top = h("div");
  const list = h("div", { class: "stack" });
  let timer;
  const pills = [];
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { const r = await api.put("/api/career/cgpa", { cgpa: c }); s = r.summary; drawTop(); s.semesters.forEach((x, i) => { if (pills[i]) pills[i].textContent = x.gpa != null ? `GPA ${x.gpa}` : "No grades"; }); } catch (e) { toast(e.message); }
    }, 500);
  };

  const drawTop = () => {
    const scale = Number(c.scale);
    const pct = s.cgpa ? Math.round((s.cgpa / scale) * 100) : 0;
    const scaleSel = h("select", { class: "input" }, ["5", "4"].map((v) => h("option", { value: v, selected: c.scale === v }, v === "5" ? "5-point (universities)" : "4-point (polytechnics, some colleges)")));
    scaleSel.addEventListener("change", () => { c.scale = scaleSel.value; c.target = null; for (const sem of c.semesters) for (const x of sem.courses) x.grade = ""; save(); drawList(); });
    const targetSel = h("select", { class: "input" }, h("option", { value: "" }, "Choose a class"), s.classes.map((k) => h("option", { value: k.min, selected: Number(c.target) === k.min }, `${k.name} (${k.min}+)`)));
    targetSel.addEventListener("change", () => { c.target = Number(targetSel.value) || null; save(); });
    const units = h("input", { class: "input", type: "number", min: 0, max: 400, inputmode: "numeric", value: c.totalUnits || "", placeholder: "e.g. 160" });
    units.addEventListener("input", () => { c.totalUnits = Number(units.value) || null; save(); });
    top.replaceChildren(
      h("div", { class: "card cgpa-hero" },
        h("div", { class: "cgpa-ring", style: { "--p": `${pct}%` } }, h("b", null, s.cgpa != null ? s.cgpa.toFixed(2) : "–"), h("small", null, `of ${scale}.00`)),
        h("div", { class: "grow" },
          h("p", { class: "fc-eyebrow" }, "Your CGPA"),
          h("h3", null, s.class || "Add your grades below"),
          h("p", { class: "small muted" }, `${s.units} units graded`),
          s.needed !== null ? h("p", { class: "small cgpa-need" + (s.reachable ? "" : " hard") }, s.reachable ? `To finish on ${c.target}, you need an average of ${Math.max(0, s.needed).toFixed(2)} in your remaining ${c.totalUnits - s.units} units.` : `Reaching ${c.target} would need ${s.needed.toFixed(2)} in the units left, above the maximum. Aim for the class below and keep pushing.`) : h("p", { class: "small muted" }, "Set a target and your total units to see what you need."))),
      h("details", { class: "card cv-sec" }, h("summary", null, h("span", { class: "fc-ico soft" }, icon("target")), h("b", { class: "grow" }, "Scale and target"), icon("next")),
        h("div", { class: "cv-grid" }, h("label", { class: "field" }, h("span", null, "Grading scale"), scaleSel), h("label", { class: "field" }, h("span", null, "Target class"), targetSel), h("label", { class: "field" }, h("span", null, "Total units for your programme"), units))),
      s.semesters.some((x) => x.gpa !== null) ? h("div", { class: "cgpa-bars" }, s.semesters.map((x) => h("div", { class: "cgpa-bar" }, h("i", { style: { height: `${x.gpa ? Math.round((x.gpa / scale) * 100) : 2}%` } }), h("b", null, x.gpa ?? "–"), h("small", null, x.name.replace(/ ?· ?/, " ").replace("semester", "sem."))))) : null,
      s.cgpa ? h("button", { class: "btn ghost small", type: "button", onclick: () => askCompanion(`My CGPA is ${s.cgpa} on a ${scale}-point scale (${s.class})${c.target ? ` and I want to finish on ${c.target}` : ""}. Make me a realistic study plan for next semester, and tell me which kinds of courses to focus on.`) }, icon("chat"), "Ask Simrah for a plan") : null);
  };

  const drawList = () => list.replaceChildren(...c.semesters.map((sem, si) => {
    const name = h("input", { class: "input cgpa-name", value: sem.name, maxlength: 40, "aria-label": "Semester name" });
    name.addEventListener("input", () => { sem.name = name.value; save(); });
    const rows = sem.courses.map((x, ci) => {
      const code = h("input", { class: "input", value: x.code, maxlength: 20, placeholder: "Course", "aria-label": "Course code" });
      code.addEventListener("input", () => { x.code = code.value; save(); });
      const u = h("input", { class: "input", type: "number", min: 0, max: 12, inputmode: "numeric", value: x.units || "", "aria-label": "Units" });
      u.addEventListener("input", () => { x.units = Number(u.value) || 0; save(); });
      const g = h("select", { class: "input", "aria-label": "Grade" }, h("option", { value: "" }, "–"), s.grades.map((k) => h("option", { value: k, selected: x.grade === k }, k)));
      g.addEventListener("change", () => { x.grade = g.value; save(); });
      return h("div", { class: "cgpa-row" }, code, u, g, h("button", { class: "icon-btn", type: "button", "aria-label": "Remove course", onclick: () => { sem.courses.splice(ci, 1); save(); drawList(); } }, icon("x")));
    });
    const gpa = s.semesters[si]?.gpa;
    pills[si] = h("span", { class: "pill" }, gpa != null ? `GPA ${gpa}` : "No grades");
    return h("div", { class: "card cgpa-sem" },
      h("div", { class: "row between", style: { gap: "8px" } }, name, pills[si],
        h("button", { class: "icon-btn", type: "button", "aria-label": "Remove semester", onclick: () => { if (confirm("Remove this semester?")) { c.semesters.splice(si, 1); save(); drawList(); } } }, icon("trash"))),
      h("div", { class: "cgpa-row head" }, h("small", null, "Course"), h("small", null, "Units"), h("small", null, "Grade"), h("span")),
      ...rows,
      h("button", { class: "btn ghost small", type: "button", onclick: () => { if (sem.courses.length < 20) { sem.courses.push({ code: "", units: 3, grade: "" }); drawList(); } } }, icon("plus"), "Add a course"));
  }), h("button", { class: "btn soft block", type: "button", onclick: () => {
    if (c.semesters.length >= 14) return;
    const n = c.semesters.length;
    c.semesters.push({ name: `Year ${Math.floor(n / 2) + 1} · ${n % 2 ? "Second" : "First"} semester`, courses: [{ code: "", units: 3, grade: "" }] });
    drawList();
  } }, icon("plus"), "Add a semester"));

  drawTop();
  drawList();
  box.replaceChildren(h("p", { class: "lead" }, "Know exactly where you stand, and what it takes to reach the class you want."), top, list,
    h("p", { class: "tiny muted" }, "Class boundaries differ slightly between schools; check your student handbook. Saved as you type, only you can see it."));
}
