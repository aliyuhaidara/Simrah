// Examiner marking: photograph an answer you wrote by hand and Simrah marks it like a WAEC, NECO or university examiner.
import { api } from "../api.js";
import { go, learnerType, state } from "../main.js";
import { online } from "../offline.js";
import { confirmDialog, h, icon, mdEl, toast } from "../ui.js";
import { exportButton, nodesBlocks } from "../export.js";
import { allowanceMeter, outOfCard } from "../quota.js";
import { photoDataUrl, readDataUrl } from "./solve.js";

const WAIT = ["Reading your handwriting…", "Building the marking scheme…", "Marking each point…", "Writing a full-mark answer…"];
const MAX_PAGES = 4;
const pctOf = (r) => (r.total ? Math.round((r.score / r.total) * 100) : 0);
const band = (p) => (p >= 70 ? "good" : p >= 50 ? "ok" : "low");

export async function mark({ main, setTitle }) {
  setTitle("Examiner marking", "/solve");
  const info = await api.get("/api/mark");
  const pages = []; // { url, kind, name }
  const lt = learnerType();
  const exam = h("select", { class: "input", id: "mark-exam", "aria-label": "Which exam?" }, info.exams.map((e) => h("option", { value: e.id }, e.name)));
  exam.value = lt === "secondary" ? "waec" : lt === "professional" ? "professional" : "university";
  const subject = h("input", { class: "input", id: "mark-subject", maxlength: 80, placeholder: "e.g. Biology, Economics, English" });
  const marks = h("input", { class: "input", id: "mark-marks", type: "number", min: 1, max: 100, inputmode: "numeric", placeholder: "e.g. 10" });
  const question = h("textarea", { class: "input", id: "mark-question", rows: 3, maxlength: 4000, placeholder: "Type the question, or include it in your photo. If you leave it out, Simrah works it out from your answer." });
  const thumbs = h("div", { class: "mark-pages" });
  const camera = h("input", { type: "file", accept: "image/*", capture: "environment", class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const picker = h("input", { type: "file", accept: "image/*,application/pdf", multiple: true, class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const err = h("p", { class: "form-error", role: "alert" });
  const btn = h("button", { class: "btn big block", type: "button" }, icon("mark"), "Mark my answer");

  const refresh = () => (btn.disabled = !info.ai || info.on === false || !online() || !pages.length || (info.left !== null && info.left <= 0));
  const draw = () => {
    thumbs.replaceChildren(pages.map((p, i) => h("div", { class: "mark-thumb" },
      p.kind === "pdf" ? h("span", { class: "file-ico" }, "PDF") : h("img", { src: p.url, alt: `Page ${i + 1}` }),
      h("small", null, `Page ${i + 1}`),
      h("button", { class: "icon-btn", type: "button", "aria-label": `Remove page ${i + 1}`, onclick: () => { pages.splice(i, 1); draw(); } }, icon("close")))));
    thumbs.hidden = !pages.length;
    refresh();
  };
  const take = async (files) => {
    err.textContent = "";
    for (const f of [...files]) {
      if (pages.length >= MAX_PAGES) { err.textContent = `Up to ${MAX_PAGES} pages at a time.`; break; }
      try {
        if (f.type === "application/pdf") {
          if (f.size > 4.5 * 1048576) throw new Error("That PDF is too large (limit 4.5 MB). Take photos of the pages instead.");
          pages.push({ url: await readDataUrl(f), kind: "pdf", name: f.name });
        } else if (/^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name)) {
          pages.push({ url: await photoDataUrl(f).catch(() => { throw new Error("That picture couldn't be opened. Try a JPG or PNG, or take a new photo."); }), kind: "image" });
        } else throw new Error("Add photos (JPG, PNG) or a PDF of your answer.");
      } catch (e) { err.textContent = e.message; }
    }
    draw();
  };
  camera.addEventListener("change", () => { take(camera.files); camera.value = ""; });
  picker.addEventListener("change", () => { take(picker.files); picker.value = ""; });

  btn.addEventListener("click", async () => {
    err.textContent = "";
    btn.disabled = true;
    let n = 0;
    const label = btn.lastChild;
    label.textContent = WAIT[0];
    const timer = setInterval(() => (label.textContent = WAIT[Math.min(++n, WAIT.length - 1)]), 4000);
    try {
      const r = await api.post("/api/mark", { files: pages.map((p) => p.url), exam: exam.value, subject: subject.value.trim(), marks: Number(marks.value) || 0, question: question.value.trim() });
      go(`/mark/${r.id}`);
    } catch (e) {
      if (e.quota) return go("/mark", { replace: true });
      err.textContent = e.message;
      label.textContent = "Mark my answer";
      refresh();
    } finally { clearInterval(timer); }
  });
  draw();

  const out = info.quota && info.left <= 0;
  main.replaceChildren(
    h("div", { class: "mark-hero" },
      h("span", { class: "mh-ico" }, icon("mark")),
      h("div", null, h("h2", { class: "page-title" }, "Examiner marking"),
        h("p", { class: "lead" }, "Write your answer on paper, take a photo, and Simrah marks it like a real examiner. You'll see your score, where you lost marks and what a full-mark answer looks like."))),
    !info.ai ? h("p", { class: "notice" }, "Marking uses the AI engine, which isn't switched on yet.") : null,
    info.on === false ? h("p", { class: "notice" }, "Examiner marking is switched off at the moment.") : null,
    !online() ? h("p", { class: "notice info" }, icon("wifioff"), " Marking needs a connection.") : null,
    out ? outOfCard(info.quota, "solves", { onChange: () => go("/mark", { replace: true }) }) : null,
    h("div", { class: "card solve-box", hidden: !!out },
      h("div", { class: "solve-pick" },
        h("button", { class: "solve-btn", type: "button", onclick: () => camera.click() }, h("span", { class: "sb-ico" }, icon("camera")), h("b", null, "Photograph"), h("small", null, "your written answer")),
        h("button", { class: "solve-btn", type: "button", onclick: () => picker.click() }, h("span", { class: "sb-ico" }, icon("image")), h("b", null, "Upload"), h("small", null, `up to ${MAX_PAGES} pages`))),
      thumbs,
      h("div", { class: "mark-fields" },
        h("label", { class: "field" }, h("span", null, "Exam"), exam),
        h("label", { class: "field" }, h("span", null, "Subject (optional)"), subject),
        h("label", { class: "field" }, h("span", null, "Total marks (optional)"), marks)),
      h("label", { class: "field" }, h("span", null, "The question (optional)"), question),
      err, btn,
      info.quota ? allowanceMeter(info.quota, "solves", { compact: true }) : null,
      h("p", { class: "tiny muted center", style: { margin: "10px 0 0" } }, "Each marking uses one Quick Solve. Write clearly and photograph the page flat, in good light."),
      camera, picker),
    info.recent.length ? h("h3", { class: "section-title" }, "Marked before", h("small", null, String(info.recent.length))) : null,
    info.recent.length ? h("div", { class: "solve-list" }, info.recent.map((r) =>
      h("a", { class: "solve-row", href: `/mark/${r.id}`, "data-link": "" },
        h("span", { class: `mark-score small ${band(pctOf(r))}` }, `${pctOf(r)}%`),
        h("span", { class: "sr-body" }, h("b", null, r.question), h("small", null, [r.subject, `${r.score} / ${r.total}`, r.grade].filter(Boolean).join(" · "))),
        icon("next")))) : null,
  );
}

export async function marked({ main, setTitle, params }) {
  const r = await api.get(`/api/mark/${params.id}`);
  setTitle(r.subject || "Your marking", "/mark");
  const p = pctOf(r);
  const remove = async () => {
    if (!(await confirmDialog("Delete this marking?", "It will be removed from your history.", "Delete", true))) return;
    await api.del(`/api/mark/${r.id}`).catch((e) => toast(e.message));
    go("/mark", { replace: true });
  };
  const list = (items, cls) => h("ul", { class: "mark-list " + cls }, items.map((t) => h("li", null, t)));
  // v1.14 the marking, as it is on the screen, as a Simrah PDF or Word file.
  const save = exportButton(() => ({
    title: r.question.length > 90 ? r.question.slice(0, 88).trimEnd() + "…" : r.question,
    kind: ["Marked by Simrah", r.subject].filter(Boolean).join(" · "),
    subtitle: `Score ${r.score} / ${r.total} (${p}%)${r.grade ? ` · ${r.grade}` : ""}`,
    blocks: nodesBlocks([...main.children].filter((el) => !el.classList.contains("export-row"))),
  }), { label: "Save as PDF or Word" });
  main.replaceChildren(
    h("div", { class: `card mark-result ${band(p)}` },
      h("div", { class: "mr-score" }, h("b", null, `${r.score}`), h("span", null, `/ ${r.total}`)),
      h("div", { class: "grow" },
        h("div", { class: "mr-top" }, r.grade ? h("span", { class: "pill mr-grade" }, r.grade) : null, h("span", { class: "muted small" }, `${p}%${r.subject ? ` · ${r.subject}` : ""}`)),
        h("p", { class: "mr-verdict" }, r.verdict))),
    r.confidence === "low" ? h("p", { class: "notice small" }, icon("shield"), " Some of your handwriting was hard to read, so this marking may be off. Check what Simrah read below.") : null,
    h("div", { class: "card flat solve-q" }, h("span", { class: "q-kind" }, icon("pencil"), "The question"), h("p", null, r.question)),
    r.scheme?.length ? h("div", { class: "card" }, h("h3", null, "Marking scheme"),
      h("div", { class: "mark-scheme" }, r.scheme.map((s) => h("div", { class: "ms-row " + (s.awarded >= s.max ? "full" : s.awarded > 0 ? "part" : "none") },
        h("span", { class: "ms-marks" }, `${s.awarded}/${s.max}`),
        h("div", { class: "grow" }, h("b", null, s.point), s.comment ? h("small", null, s.comment) : null))))) : null,
    r.lost?.length ? h("div", { class: "callout mistakes" }, h("h4", null, icon("target"), "Where you lost marks"), list(r.lost, "")) : null,
    r.strengths?.length ? h("div", { class: "callout example" }, h("h4", null, icon("check"), "What you did well"), list(r.strengths, "")) : null,
    r.modelAnswer ? h("div", { class: "card solve-steps" }, h("h3", null, "A full-mark answer"), mdEl(r.modelAnswer)) : null,
    r.tips?.length ? h("div", { class: "callout points" }, h("h4", null, icon("bulb"), "Exam tips"), list(r.tips, "")) : null,
    r.transcript ? h("details", { class: "card fold" }, h("summary", null, h("span", { class: "grow" }, h("b", null, "What Simrah read from your page"), h("small", null, "Check your handwriting was read correctly")), icon("next")),
      h("div", { class: "fold-body" }, h("p", { class: "mark-transcript" }, r.transcript))) : null,
    h("div", { class: "row wrap export-row" }, save),
    h("div", { class: "row between", style: { marginTop: "22px" } },
      h("a", { class: "btn soft", href: "/mark", "data-link": "" }, icon("mark"), "Mark another"),
      h("button", { class: "btn ghost small", type: "button", onclick: remove }, icon("trash"), "Delete")),
    h("p", { class: "tiny muted center", style: { marginTop: "14px" } }, `${state.config.assistantName} marks like an examiner but can make mistakes. Use it to practise, alongside your teacher's marking.`),
  );
}
