// v1.12 CV builder: the learner's CV as fields, three designs, Simrah's polish, an import from an old CV (pasted or
// uploaded as PDF or Word), and "Save as PDF" through the browser's print dialog. Shared by My Path.
import { api } from "../api.js";
import { phoneInput } from "../phoneInput.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { h, icon, toast } from "../ui.js";

const COLOURS = ["#062a4a", "#0f766e", "#7c2d12", "#4c1d95", "#1f2937", "#9d174d"];
const DESIGNS = [["modern", "Modern", "A coloured side column for skills and contacts."], ["classic", "Classic", "One clean column. Safest for applicant-tracking software."], ["executive", "Executive", "A bold banner and serif headings for senior roles."]];

/** Reads a file the learner picked as base64, and asks the server for its text (no AI, so it costs nothing). */
export function readCvFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Choose a file."));
    if (file.size > 5 * 1048576) return reject(new Error("That file is over 5 MB. Save it again as a PDF and try once more."));
    const r = new FileReader();
    r.onerror = () => reject(new Error("That file couldn't be opened."));
    r.onload = () => api.post("/api/career/cv-file", { name: file.name, data: String(r.result).split(",")[1] || "" }).then(resolve, reject);
    r.readAsDataURL(file);
  });
}

/** A small "Upload PDF or Word" button that hands the text it reads to `onText`. */
export function uploadButton(onText, label = "Upload PDF or Word") {
  const input = h("input", { type: "file", accept: ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain", hidden: true });
  const btn = h("button", { class: "btn soft small", type: "button", onclick: () => input.click() }, icon("upload"), label);
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    btn.disabled = true;
    const was = btn.lastChild.textContent;
    btn.lastChild.textContent = "Reading…";
    try { const r = await readCvFile(f); onText(r.text, r); toast(`Read ${r.chars.toLocaleString()} characters from ${f.name}`); } catch (e) { toast(e.message); }
    btn.disabled = false;
    btn.lastChild.textContent = was;
  });
  return h("span", { class: "upload-wrap" }, btn, input);
}

/* ---------- the CV itself ---------- */

const sec = (title, ...body) => h("section", { class: "cvd-sec" }, h("h4", null, title), ...body);
const dates = (x) => [x.start, x.end].filter(Boolean).join(" – ");
const contactLine = (p) => [p.email, p.phone, p.location, p.linkedin, p.website].filter(Boolean);

/** The CV drawn in its design. Used for the live preview and for printing. */
export function cvDoc(cv) {
  const p = cv.personal;
  const exp = cv.experience.length ? sec("Experience", ...cv.experience.map((x) => h("div", { class: "cvd-item" },
    h("div", { class: "cvd-row" }, h("b", null, x.role || x.org), h("span", null, dates(x))),
    x.role && x.org ? h("p", { class: "cvd-org" }, [x.org, x.place].filter(Boolean).join(", ")) : null,
    x.bullets.length ? h("ul", null, x.bullets.map((b) => h("li", null, b))) : null))) : null;
  const edu = cv.education.length ? sec("Education", ...cv.education.map((x) => h("div", { class: "cvd-item" },
    h("div", { class: "cvd-row" }, h("b", null, x.qualification || x.school), h("span", null, dates(x))),
    x.qualification && x.school ? h("p", { class: "cvd-org" }, x.school) : null,
    x.details ? h("p", { class: "cvd-small" }, x.details) : null))) : null;
  const skills = cv.skills.length ? sec("Skills", h("div", { class: "cvd-tags" }, cv.skills.map((s) => h("span", null, s)))) : null;
  const certs = cv.certifications.length ? sec("Certifications", h("ul", { class: "cvd-plain" }, cv.certifications.map((c) => h("li", null, h("b", null, c.name), [c.body, c.year].filter(Boolean).length ? ` · ${[c.body, c.year].filter(Boolean).join(", ")}` : "")))) : null;
  const projects = cv.projects.length ? sec("Projects", ...cv.projects.map((x) => h("div", { class: "cvd-item" }, h("b", null, x.name), x.detail ? h("p", { class: "cvd-small" }, x.detail) : null, x.link ? h("p", { class: "cvd-small cvd-link" }, x.link) : null))) : null;
  const ach = cv.achievements.length ? sec("Achievements", h("ul", null, cv.achievements.map((a) => h("li", null, a)))) : null;
  const langs = cv.languages.length ? sec("Languages", h("p", { class: "cvd-small" }, cv.languages.join(" · "))) : null;
  const ints = cv.interests.length ? sec("Interests", h("p", { class: "cvd-small" }, cv.interests.join(" · "))) : null;
  const refs = cv.referees ? sec("Referees", h("p", { class: "cvd-small" }, cv.referees)) : null;
  const summary = cv.summary ? sec("Profile", h("p", null, cv.summary)) : null;
  const head = h("header", { class: "cvd-head" }, h("h3", null, p.name || "Your name"), p.title ? h("p", { class: "cvd-title" }, p.title) : null,
    cv.template === "modern" ? null : h("p", { class: "cvd-contact" }, contactLine(p).join("  ·  ")));
  const doc = h("article", { class: `cv-doc cvd-${cv.template}`, style: { "--cv": cv.colour } });
  if (cv.template === "modern") {
    doc.append(head, h("div", { class: "cvd-cols" },
      h("aside", { class: "cvd-side" }, sec("Contact", h("ul", { class: "cvd-plain" }, contactLine(p).map((c) => h("li", null, c)))), skills, langs, certs, ints),
      h("div", { class: "cvd-main" }, summary, exp, edu, projects, ach, refs)));
  } else doc.append(head, summary, exp, edu, skills, certs, projects, ach, langs, ints, refs);
  return doc;
}

/** Prints only the CV (Chrome on Android and every desktop browser offer "Save as PDF" here). */
export function printCv(cv) {
  document.getElementById("cv-print")?.remove();
  const holder = h("div", { id: "cv-print" }, cvDoc(cv));
  document.body.append(holder);
  document.body.classList.add("print-cv");
  const was = document.title;
  document.title = `${cv.personal.name || "My"} CV`;
  const done = () => { document.title = was; document.body.classList.remove("print-cv"); holder.remove(); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  setTimeout(() => window.print(), 50);
}

/* ---------- the editor ---------- */

const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
const input = (value, set, attrs = {}) => { const el = h("input", { class: "input", value: value || "", ...attrs }); el.addEventListener("input", () => set(el.value)); return el; };
const area = (value, set, attrs = {}) => { const el = h("textarea", { class: "input", rows: 3, ...attrs }); el.value = value || ""; el.addEventListener("input", () => set(el.value)); return el; };
const lines = (v) => String(v || "").split("\n").map((x) => x.replace(/^[\s•\-*]+/, "").trim()).filter(Boolean);
const commas = (v) => String(v || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

export async function cvBuilder(box) {
  box.replaceChildren(h("div", { class: "skeleton", style: { height: "220px" } }));
  let d;
  try { d = await api.get("/api/career/cv"); } catch (e) { box.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message))); return; }
  let cv = d.cv;
  let dirty = false;
  const preview = h("div", { class: "cv-preview" });
  const status = h("small", { class: "muted cv-status" }, d.saved ? "Saved" : "Not saved yet");
  const drawPreview = () => preview.replaceChildren(cvDoc(cv));
  let timer;
  const changed = () => { dirty = true; status.textContent = "Unsaved changes"; clearTimeout(timer); timer = setTimeout(drawPreview, 250); };
  const save = async (quiet) => {
    try { const r = await api.put("/api/career/cv", { cv }); cv = r.cv; dirty = false; status.textContent = "Saved"; if (!quiet) toast("CV saved"); } catch (e) { toast(e.message); }
  };

  const personal = () => {
    const P = cv.personal;
    const set = (k) => (v) => { P[k] = v; changed(); };
    const phone = phoneInput(P.phone || "");
    const savePhone = () => set("phone")(phone.value);
    phone.input.addEventListener("input", savePhone);
    phone.country.addEventListener("change", savePhone);
    return h("div", { class: "cv-grid" },
      field("Full name", input(P.name, set("name"), { maxlength: 80, autocomplete: "name" })),
      field("Headline", input(P.title, set("title"), { maxlength: 100, placeholder: "e.g. Chartered Accountant | Financial Reporting" })),
      field("Email", input(P.email, set("email"), { maxlength: 120, type: "email", autocomplete: "email" })),
      field("Phone", phone.el, "Select a country for the right international prefix."),
      field("Location", input(P.location, set("location"), { maxlength: 80, placeholder: "e.g. Abuja, Nigeria" })),
      field("LinkedIn", input(P.linkedin, set("linkedin"), { maxlength: 160, placeholder: "linkedin.com/in/you" })),
      field("Website or portfolio", input(P.website, set("website"), { maxlength: 160 })));
  };
  const repeat = (key, blank, row, addLabel) => {
    const wrap = h("div", { class: "cv-repeat" });
    const draw = () => wrap.replaceChildren(...cv[key].map((x, i) => h("div", { class: "cv-entry" },
      h("div", { class: "cv-entry-tools" },
        h("small", { class: "muted" }, `${i + 1}`),
        i ? h("button", { class: "icon-btn", type: "button", "aria-label": "Move up", onclick: () => { [cv[key][i - 1], cv[key][i]] = [cv[key][i], cv[key][i - 1]]; changed(); draw(); } }, icon("back")) : null,
        h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => { cv[key].splice(i, 1); changed(); draw(); } }, icon("trash"))),
      row(x))), h("button", { class: "btn ghost small", type: "button", onclick: () => { cv[key].push(blank()); changed(); draw(); } }, icon("plus"), addLabel));
    draw();
    return wrap;
  };
  const sections = () => [
    ["user", "Personal details", personal(), true],
    ["pencil", "Profile summary", field("A few lines about you", area(cv.summary, (v) => { cv.summary = v; changed(); }, { rows: 4, maxlength: 1200, placeholder: "Who you are, what you're great at, and what you want next." }), "Tip: let Simrah write this with “Polish with Simrah”.")],
    ["briefcase", "Experience", repeat("experience", () => ({ role: "", org: "", place: "", start: "", end: "", bullets: [] }), (x) => h("div", { class: "cv-grid" },
      field("Job title", input(x.role, (v) => { x.role = v; changed(); }, { maxlength: 100 })),
      field("Organisation", input(x.org, (v) => { x.org = v; changed(); }, { maxlength: 100 })),
      field("Place", input(x.place, (v) => { x.place = v; changed(); }, { maxlength: 60 })),
      h("div", { class: "cv-two" }, field("From", input(x.start, (v) => { x.start = v; changed(); }, { maxlength: 20, placeholder: "Jan 2022" })), field("To", input(x.end, (v) => { x.end = v; changed(); }, { maxlength: 20, placeholder: "Present" }))),
      h("div", { class: "cv-wide" }, field("What you did (one per line)", area(x.bullets.join("\n"), (v) => { x.bullets = lines(v); changed(); }, { rows: 4, placeholder: "Cut month-end closing from 6 days to 3 by automating reconciliations" })))), "Add a job, internship or volunteering")],
    ["cap", "Education", repeat("education", () => ({ qualification: "", school: "", start: "", end: "", details: "" }), (x) => h("div", { class: "cv-grid" },
      field("Qualification", input(x.qualification, (v) => { x.qualification = v; changed(); }, { maxlength: 120, placeholder: "B.Sc. Accounting" })),
      field("School", input(x.school, (v) => { x.school = v; changed(); }, { maxlength: 120 })),
      h("div", { class: "cv-two" }, field("From", input(x.start, (v) => { x.start = v; changed(); }, { maxlength: 20 })), field("To", input(x.end, (v) => { x.end = v; changed(); }, { maxlength: 20 }))),
      field("Details", input(x.details, (v) => { x.details = v; changed(); }, { maxlength: 300, placeholder: "Second Class Upper, final-year project on…" }))), "Add education")],
    ["bolt", "Skills", field("Skills, separated by commas", area(cv.skills.join(", "), (v) => { cv.skills = commas(v).slice(0, 24); changed(); }, { rows: 3, placeholder: "Financial reporting, Excel, Power BI, Prompting AI tools, Team leadership" }))],
    ["award", "Certifications", repeat("certifications", () => ({ name: "", body: "", year: "" }), (x) => h("div", { class: "cv-grid" },
      field("Certificate", input(x.name, (v) => { x.name = v; changed(); }, { maxlength: 120 })), field("Awarded by", input(x.body, (v) => { x.body = v; changed(); }, { maxlength: 100 })), field("Year", input(x.year, (v) => { x.year = v; changed(); }, { maxlength: 10 }))), "Add a certificate")],
    ["layers", "Projects", repeat("projects", () => ({ name: "", detail: "", link: "" }), (x) => h("div", { class: "cv-grid" },
      field("Project", input(x.name, (v) => { x.name = v; changed(); }, { maxlength: 100 })), field("Link", input(x.link, (v) => { x.link = v; changed(); }, { maxlength: 160 })),
      h("div", { class: "cv-wide" }, field("What it was and the result", area(x.detail, (v) => { x.detail = v; changed(); }, { rows: 2, maxlength: 300 })))), "Add a project")],
    ["star", "Achievements and more", h("div", { class: "cv-grid" },
      h("div", { class: "cv-wide" }, field("Achievements (one per line)", area(cv.achievements.join("\n"), (v) => { cv.achievements = lines(v).slice(0, 8); changed(); }, { rows: 3 }))),
      field("Languages", input(cv.languages.join(", "), (v) => { cv.languages = commas(v).slice(0, 8); changed(); }, { placeholder: "English, Hausa, Yoruba, Igala" })),
      field("Interests", input(cv.interests.join(", "), (v) => { cv.interests = commas(v).slice(0, 8); changed(); })),
      h("div", { class: "cv-wide" }, field("Referees", area(cv.referees, (v) => { cv.referees = v; changed(); }, { rows: 2, maxlength: 400 }))))],
  ];

  const designs = () => h("div", { class: "cv-designs" },
    h("div", { class: "cv-design-row", role: "radiogroup", "aria-label": "Design" }, DESIGNS.map(([id, name, blurb]) => h("button", { type: "button", role: "radio", "aria-checked": String(cv.template === id), class: "cv-design" + (cv.template === id ? " on" : ""), onclick: () => { cv.template = id; changed(); drawPreview(); editor(); } },
      h("i", { class: `cv-thumb t-${id}` }), h("b", null, name), h("small", null, blurb)))),
    h("div", { class: "cv-swatches", role: "radiogroup", "aria-label": "Colour" }, COLOURS.map((c) => h("button", { type: "button", role: "radio", "aria-label": c, "aria-checked": String(cv.colour === c), class: "cv-swatch" + (cv.colour === c ? " on" : ""), style: { "--sw": c }, onclick: () => { cv.colour = c; changed(); drawPreview(); editor(); } }))));

  const formBox = h("div", { class: "cv-form" });
  const editor = () => formBox.replaceChildren(designs(), ...sections().map(([ic, title, body, open]) => h("details", { class: "card cv-sec", open: !!open },
    h("summary", null, h("span", { class: "fc-ico soft" }, icon(ic)), h("b", { class: "grow" }, title), icon("next")), body)));

  // Import: paste or upload an old CV and Simrah copies it into the fields.
  const importBox = h("div", { class: "card stack cv-import", hidden: true });
  const importText = h("textarea", { class: "input", rows: 8, maxlength: 20000, placeholder: "Paste your old CV here, or upload it." });
  const importGo = h("button", { class: "btn block", type: "button", disabled: !d.ai || !online() }, icon("wand"), "Fill my CV from this");
  importGo.addEventListener("click", async () => {
    importGo.disabled = true;
    importGo.lastChild.textContent = `${state.config.assistantName} is reading your CV…`;
    try {
      const r = await api.post("/api/career/cv/import", { text: importText.value });
      cv = { ...r.cv, template: cv.template, colour: cv.colour };
      importBox.hidden = true; editor(); drawPreview(); await save(true); toast("Your CV is in. Check each section, then polish it.");
    } catch (e) { toast(e.message); }
    importGo.disabled = false;
    importGo.lastChild.textContent = "Fill my CV from this";
  });
  importBox.append(h("b", null, "Start from your old CV"), h("p", { class: "small muted" }, "Upload a PDF or Word file, or paste the text. Your facts stay the same; Simrah only tidies them into the builder."),
    h("div", { class: "row wrap" }, uploadButton((t) => { importText.value = t; })), importText, importGo);

  // Polish: Simrah rewrites the summary and lines for a target role.
  const polishBox = h("div", { class: "card stack cv-import", hidden: true });
  const target = h("input", { class: "input", maxlength: 100, placeholder: "e.g. Data Analyst, Graduate Trainee, Nursing Officer", value: state.user?.profile?.jobTitle || "" });
  const polishOut = h("div");
  const polishGo = h("button", { class: "btn block", type: "button", disabled: !d.ai || !online() }, icon("sparkle"), "Polish my CV");
  polishGo.addEventListener("click", async () => {
    polishGo.disabled = true;
    polishGo.lastChild.textContent = `${state.config.assistantName} is polishing…`;
    const before = JSON.parse(JSON.stringify(cv));
    try {
      const r = await api.post("/api/career/cv/polish", { cv, target: target.value });
      cv = r.cv; editor(); drawPreview(); await save(true);
      polishOut.replaceChildren(h("div", { class: "notice good small" }, h("b", null, "Done. "), "Look for [placeholders] and [edit] marks and fill them in with your real numbers."),
        r.changes.length ? h("ul", { class: "tick-list good" }, r.changes.map((c) => h("li", null, c))) : null,
        r.tips.length ? h("div", null, h("b", { class: "small" }, "Next steps"), h("ul", { class: "tick-list" }, r.tips.map((c) => h("li", null, c)))) : null,
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { cv = before; editor(); drawPreview(); await save(true); polishOut.replaceChildren(); toast("Back to your version"); } }, icon("history"), "Undo the polish"));
    } catch (e) { toast(e.message); }
    polishGo.disabled = false;
    polishGo.lastChild.textContent = "Polish my CV";
  });
  polishBox.append(h("b", null, "Polish with Simrah"), h("p", { class: "small muted" }, "A strong summary, action-and-result lines, and the modern skills recruiters search for. Nothing is invented: you'll see [placeholders] for numbers only you know."),
    field("The role you're going for (optional)", target), polishGo, polishOut);

  const actions = h("div", { class: "cv-actions" },
    h("button", { class: "btn soft small", type: "button", onclick: () => { importBox.hidden = !importBox.hidden; polishBox.hidden = true; } }, icon("upload"), "Import old CV"),
    h("button", { class: "btn soft small", type: "button", onclick: () => { polishBox.hidden = !polishBox.hidden; importBox.hidden = true; } }, icon("sparkle"), "Polish with Simrah"),
    h("button", { class: "btn small", type: "button", onclick: () => save() }, icon("check"), "Save"),
    h("button", { class: "btn small", type: "button", onclick: async () => { if (dirty) await save(true); printCv(cv); } }, icon("download"), "Save as PDF"),
    status);

  const previewToggle = h("button", { class: "btn ghost small cv-peek", type: "button", onclick: () => { const on = !box.classList.contains("cv-show-preview"); box.classList.toggle("cv-show-preview", on); previewToggle.lastChild.textContent = on ? "Back to editing" : "Preview"; if (on) window.scrollTo(0, 0); } }, icon("eye"), "Preview");
  editor();
  drawPreview();
  box.replaceChildren(
    h("p", { class: "lead" }, "Build a modern, recruiter-ready CV on your phone. Start from scratch, from your profile or from your old CV."),
    actions, importBox, polishBox,
    h("div", { class: "cv-layout" }, formBox, h("div", { class: "cv-preview-col" }, h("p", { class: "eyebrow dark" }, "Live preview"), preview)),
    h("div", { class: "cv-mobile-bar" }, previewToggle, h("button", { class: "btn small", type: "button", onclick: async () => { if (dirty) await save(true); printCv(cv); } }, icon("download"), "PDF")),
    h("p", { class: "tiny muted" }, "In the print window choose “Save as PDF”. The Classic design is the safest for online application portals."));
  addEventListener("beforeunload", (e) => { if (dirty && box.isConnected) e.preventDefault(); }, { once: true });
}
