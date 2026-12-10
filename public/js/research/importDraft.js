// v2.25 Bring your own work into Simrah Research:
//   importDraftSheet  a thesis, journal article or publication already started (Word, PDF, text). Its sections become
//                     the project's sections, its references the library, and Simrah (optionally, one AI request)
//                     reviews it: what is there, what is missing, the next steps. Then the researcher carries on.
//   uploadPapers      papers the researcher has as PDF or Word join the project's library with their full text.
import { api } from "../api.js";
import { go } from "../main.js";
import { h, icon, toast, sheet, mdEl } from "../ui.js";
import { readFileText } from "./fileText.js";

const KINDS = [["research", "Thesis or dissertation", "cap"], ["journal", "Journal article", "file"], ["publication", "Other publication", "book"]];

export function importDraftSheet({ projectId = null, kind: kind0 = "research", onDone } = {}) {
  return sheet(projectId ? "Import your draft" : "Continue a draft you already have", (close) => {
    let kind = kind0, file = null;
    const pick = h("input", { type: "file", accept: ".docx,.pdf,.md,.txt,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown", hidden: true });
    const drop = h("button", { type: "button", class: "rs-drop" }, icon("upload"), h("b", null, "Choose your draft"), h("small", null, "Word (.docx), PDF, text or Markdown. It is read on this device."));
    drop.addEventListener("click", () => pick.click());
    pick.addEventListener("change", () => { file = pick.files[0] || null; if (file) drop.replaceChildren(icon("file"), h("b", null, file.name), h("small", null, `${Math.max(1, Math.round(file.size / 1024)).toLocaleString("en-NG")} KB · tap to choose another`)); });
    const kinds = h("div", { class: "rx-kinds", role: "group", "aria-label": "What is it?" });
    const drawKinds = () => kinds.replaceChildren(...KINDS.map(([k, l, ic]) => h("button", { type: "button", class: kind === k ? "on" : "", "aria-pressed": String(kind === k), onclick: () => { kind = k; drawKinds(); } }, icon(ic), l)));
    drawKinds();
    const review = h("input", { type: "checkbox", checked: true });
    const status = h("div", { class: "rs-import-status" });
    const go2 = h("button", { class: "btn big", type: "button" }, icon("upload"), "Import and continue");
    go2.addEventListener("click", async () => {
      if (!file) return toast("Choose your draft first.");
      go2.disabled = true;
      const say = (t) => status.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t));
      try {
        say("Reading your file…");
        const r = await readFileText(file, { onProgress: (n, of) => say(`Reading page ${n} of ${of}…`) });
        let pid = projectId;
        if (!pid) {
          say("Creating your project…");
          const firstLine = r.title || r.text.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find((l) => l.length > 15 && l.length < 200) || file.name.replace(/\.[a-z0-9]+$/i, "");
          const p = await api.post("/api/research/projects", { title: firstLine.slice(0, 200), stage: "writing", mode: "coauthor", meta: { kind } });
          pid = p.id;
        }
        say(review.checked ? "Finding the sections and references, then Simrah reads it… (about a minute)" : "Finding the sections and references…");
        const out = await api.post(`/api/research/projects/${pid}/import`, { fileName: file.name, text: r.text.slice(0, 2_900_000), kind, analyse: review.checked });
        close();
        toast(`Imported ${out.sections} section${out.sections === 1 ? "" : "s"}${out.references ? ` and ${out.references} reference${out.references === 1 ? "" : "s"}` : ""} (${Number(out.words || 0).toLocaleString("en-NG")} words).`);
        if (onDone) await onDone(pid, out); else go(`/research/p/${pid}/write`);
        if (out.analysis?.text) sheet("Simrah's review of your draft", () => h("div", { class: "stack" }, h("p", { class: "small muted" }, "Saved in your project as a review. Pick a next step and carry on writing."), mdEl(out.analysis.text)));
        else if (out.analysis?.error) toast(out.analysis.error);
      } catch (e) { status.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); go2.disabled = false; }
    });
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Simrah finds your chapters and sections (Abstract, Chapter One, 2.1 …), adds them to Write in order, and puts your reference list in the library so you can keep citing [S1], [S2]. Your file stays on this device; only its text is saved to your project."),
      projectId ? null : h("p", { class: "rx-hint" }, "What is it?"), projectId ? null : kinds,
      pick, drop,
      h("label", { class: "rs-check" }, review, h("span", null, "Let Simrah review it and suggest the next steps (uses one research AI request)")),
      go2, status);
  });
}

/** Papers (PDF, Word, text) into a project's library, one after another, with their full text for Simrah to read. */
export function uploadPapers(projectId, { onDone } = {}) {
  const pick = h("input", { type: "file", multiple: true, accept: ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain", hidden: true });
  document.body.append(pick);
  pick.addEventListener("change", async () => {
    const files = [...pick.files].slice(0, 20); pick.remove();
    let added = 0;
    for (const [i, f] of files.entries()) {
      toast(`Reading ${f.name} (${i + 1} of ${files.length})…`);
      try {
        const r = await readFileText(f);
        const lines = r.text.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).filter(Boolean);
        const title = (r.title && r.title.length > 8 ? r.title : lines.find((l) => l.length > 15 && l.length < 260 && !/^(journal|vol|volume|issn|doi|received|accepted|copyright|http)/i.test(l))) || f.name.replace(/\.[a-z0-9]+$/i, "");
        const out = await api.post(`/api/research/projects/${projectId}/library/upload`, { fileName: f.name, title, text: r.text.slice(0, 2_300_000) });
        added++; toast(`Added “${title.slice(0, 60)}” as S${out.number}.`);
      } catch (e) { toast(`${f.name}: ${e.message}`); }
    }
    if (added) await onDone?.(added);
  });
  pick.click();
}
