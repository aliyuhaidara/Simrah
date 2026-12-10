// v2.43 The approved research proposal (optional). The researcher adds it when starting a project, or later from the
// project; it is read on this device (Word, PDF, PowerPoint .pptx/.ppt, text) and Simrah builds the project's
// foundation from it: Chapters One to Five, the references and a foundation note (built-in engine, no AI), plus her
// analysis when asked (one research AI request).
import { api } from "../api.js";
import { h, icon, toast, sheet, mdEl } from "../ui.js";
import { readFileText } from "./fileText.js";

export const PROPOSAL_ACCEPT = ".docx,.pptx,.ppt,.pdf,.txt,.md,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,text/plain,text/markdown";

/** The optional "approved proposal" picker: { el, file(), analyse() }. */
export function proposalPicker() {
  let file = null;
  const pick = h("input", { type: "file", accept: PROPOSAL_ACCEPT, hidden: true });
  const drop = h("button", { type: "button", class: "rs-drop rs-prop" }, icon("upload"), h("b", null, "Approved proposal (optional)"), h("small", null, "Word, PDF, PowerPoint (.pptx or .ppt) or text. Simrah studies it and builds your foundation."));
  const analyse = h("input", { type: "checkbox", checked: true });
  const ask = h("label", { class: "rs-check", hidden: true }, analyse, h("span", null, "Let Simrah also analyse it: alignment, risks and a chapter plan (one research AI request)"));
  drop.addEventListener("click", () => pick.click());
  pick.addEventListener("change", () => {
    file = pick.files[0] || null;
    ask.hidden = !file;
    if (file) drop.replaceChildren(icon("file"), h("b", null, file.name), h("small", null, `${Math.max(1, Math.round(file.size / 1024)).toLocaleString("en-NG")} KB · tap to choose another`));
  });
  return { el: h("div", { class: "stack rs-prop-box" }, pick, drop, ask), file: () => file, analyse: () => analyse.checked };
}

/** Reads the proposal and sends its text; shows the foundation note (and Simrah's analysis) when done. */
export async function sendProposal(projectId, file, { analyse = true, say = () => {} } = {}) {
  say("Reading your proposal on this phone…");
  const r = await readFileText(file);
  say(analyse ? "Building your foundation, then Simrah analyses the proposal…" : "Building your foundation…");
  const out = await api.post(`/api/research/projects/${projectId}/proposal`, { fileName: file.name, text: r.text.slice(0, 2_900_000), analyse }, { busy: { kind: "research", title: "Studying your approved proposal" } });
  sheet("Your research foundation", () => h("div", { class: "stack" },
    h("p", { class: "small muted" }, `Chapters One to Five are in Write${out.references ? `, and ${out.references} references are in your library` : ""}. Both notes are saved in the project.`),
    mdEl(out.note),
    out.analysis?.text ? h("div", { class: "card" }, h("h3", null, icon("sparkle"), " Simrah's analysis"), mdEl(out.analysis.text)) : out.analysis?.error ? h("p", { class: "notice small" }, out.analysis.error) : null));
  return out;
}

/** "Add your approved proposal" for a project that already exists. */
export function proposalSheet(projectId, { onDone } = {}) {
  return sheet("Add your approved proposal", (close) => {
    const p = proposalPicker();
    const status = h("div", { class: "rs-import-status" });
    const go2 = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Build my foundation");
    go2.addEventListener("click", async () => {
      if (!p.file()) return toast("Choose your proposal first.");
      go2.disabled = true;
      try { const out = await sendProposal(projectId, p.file(), { analyse: p.analyse(), say: (t) => status.replaceChildren(h("p", { class: "small muted" }, t)) }); close(); await onDone?.(out); }
      catch (e) { status.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); go2.disabled = false; }
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Simrah finds the background, problem, objectives, questions, hypotheses, literature and methodology in your proposal, sets up Chapters One to Five from them and files the references. Your file stays on this phone; only its text is saved."), p.el, go2, status);
  });
}
