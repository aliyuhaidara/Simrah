// v2.69 "Write my whole thesis": Chapters 1–5, a real experiment for Chapter 4, and appendices, in one run.
import { api } from "../api.js";
import { h, icon, toast, sheet } from "../ui.js";

const STEP_SAY = { library: "Finding real papers", experiment: "Running the experiment", ch1: "Chapter One", ch2: "Chapter Two", ch3: "Chapter Three", ch4: "Chapter Four", ch5: "Chapter Five", appendix: "Appendices" };

export function thesisCard(proj, { onDone }) {
  const box = h("div", { class: "th-card" });
  let st = null, timer = null;
  const poll = async () => {
    try { st = await api.get(`/api/research/projects/${proj.id}/thesis`); } catch { return; }
    draw();
    clearTimeout(timer);
    if (st.status === "running" && document.body.contains(box)) timer = setTimeout(poll, 4000);
    else if (st.status === "done" && st.justFinished !== false && box.dataset.was === "running") { toast("Your thesis is written. Open Write to read it."); onDone?.(); }
    box.dataset.was = st.status;
  };
  const draw = () => {
    const steps = st?.steps || [];
    const running = st?.status === "running";
    box.replaceChildren(
      h("div", { class: "th-head" }, h("span", { class: "th-ic" }, icon("cap")), h("span", null, h("b", null, "Write my whole thesis"),
        h("small", null, running ? `Working: ${STEP_SAY[st.step] || "…"} · ${st.dataset}` : st?.status === "done" ? `Written ${new Date(st.finished).toLocaleString()} · ${st.experiment?.best ? `best model: ${st.experiment.best}` : ""}` : st?.status === "error" ? `Stopped: ${st.error}` : "Chapters 1–5 with a real experiment on data, references and appendices"))),
      running || st?.status === "done" ? h("ol", { class: "th-steps" }, steps.map(([k, l]) => h("li", { class: st.done?.includes(k) ? "ok" : st.step === k ? "now" : "" }, icon(st.done?.includes(k) ? "check" : st.step === k ? "clock" : "next"), h("span", null, l)))) : null,
      st?.libraryNote ? h("p", { class: "small muted" }, st.libraryNote) : null,
      running ? null : h("button", { class: "btn", type: "button", onclick: start }, icon("bolt"), st?.status === "done" ? "Write it again" : "Start"));
  };
  const start = () => sheet("Write my whole thesis", (close) => {
    const cat = h("select", { class: "input", "aria-label": "Dataset" }, h("option", { value: "" }, "Loading datasets…"));
    const file = h("input", { type: "file", accept: ".csv,text/csv,.tsv,.txt", class: "input" }), link = h("input", { class: "input", type: "url", placeholder: "https://…/data.csv" });
    const target = h("select", { class: "input", "aria-label": "Column to predict" }), notes = h("textarea", { class: "input", rows: 3, maxlength: 2000, placeholder: "Anything your supervisor asked for (optional): chapter length, a model to include, your department's format…" });
    let csv = "", name = "", src = "public";
    const srcSeg = h("div", { class: "dc-seg th-seg" }, [["public", "Free public dataset"], ["file", "My own CSV"], ["link", "Link to a CSV"]].map(([v, l]) => h("button", { type: "button", class: v === src ? "on" : "", onclick: (e) => { src = v; srcSeg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); drawSrc(); } }, l)));
    const srcBox = h("div", { class: "stack" });
    const drawSrc = () => srcBox.replaceChildren(src === "public" ? cat : src === "file" ? file : link, h("label", { class: "stack" }, h("b", null, "Column to predict"), target));
    const fillTarget = (cols, pick) => target.replaceChildren(...cols.map((c) => h("option", { value: c, selected: c === pick }, c)));
    api.get("/api/research/datasets").then((d) => {
      cat.replaceChildren(...d.datasets.map((x) => h("option", { value: x.id, selected: x.id === st?.suggested }, x.title)));
      const upd = () => { const x = d.datasets.find((y) => y.id === cat.value); fillTarget([x.target], x.target); };
      cat.onchange = upd; upd();
    }).catch(() => {});
    file.addEventListener("change", async () => { const f = file.files[0]; if (!f) return; if (f.size > 15e6) return toast("Use a CSV under 15 MB."); csv = await f.text(); name = f.name; const head = csv.slice(0, csv.indexOf("\n")).replace(/^﻿/, ""); const d = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0]; const cols = head.split(d).map((c) => c.replace(/^"|"$/g, "").trim()); fillTarget(cols, cols[cols.length - 1]); });
    link.addEventListener("change", () => fillTarget([], ""));
    drawSrc();
    const go = h("button", { class: "btn", type: "button" }, icon("bolt"), "Write my thesis");
    go.addEventListener("click", async () => {
      const dataset = src === "public" ? { id: cat.value } : src === "file" ? { csv, name, target: target.value } : { url: link.value.trim(), target: target.value || prompt("Which column should the models predict?") || "" };
      if (src === "file" && !csv) return toast("Choose your CSV file first.");
      go.disabled = true;
      try { st = { ...(await api.post(`/api/research/projects/${proj.id}/thesis`, { dataset, notes: notes.value.trim() })), steps: st?.steps }; box.dataset.was = "running"; close(); toast("Simrah has started. You can leave this page; she keeps writing."); poll(); }
      catch (e) { go.disabled = false; toast(e.message); }
    });
    return h("div", { class: "stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Simrah finds real papers for your library, runs an experiment on the data (5 models against a baseline, cross-validation and a test set) and writes Chapters 1 to 5 from your project and the real results. Appendices hold the data, every result and a Python script anyone can run to repeat it. It takes several minutes and uses 5 research AI requests."),
      h("b", null, "Data for Chapter Four"), srcSeg, srcBox,
      h("label", { class: "stack" }, h("b", null, "Notes for Simrah"), notes),
      h("p", { class: "small muted", style: { margin: 0 } }, icon("lock"), " Chapters it writes again replace the earlier ones of the same name; your other sections are left alone. Read and check everything before you submit: you are the author."),
      go);
  }, { cls: "ch-sheet" });
  draw(); poll();
  return box;
}
