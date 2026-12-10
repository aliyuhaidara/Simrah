// Administration → Law library (v1.20). Add the full official text of a Nigerian law (a PDF, Word file, a link or
// pasted text). Simrah splits it into sections; learners can then read and search it, and Simrah Law quotes it.
import { api } from "../api.js";
import { whoRow } from "../who.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

export async function adminLaw({ main, setTitle }) {
  setTitle("Law library", "/admin/library");
  main.className = "main";
  let d = await api.get("/api/admin/law");

  const which = h("select", { class: "input", "aria-label": "Which law" },
    d.laws.map((l) => h("option", { value: l.id }, l.name)), h("option", { value: "other" }, "Other (a law not on the list, e.g. a state law)"));
  const title = h("input", { class: "input", maxlength: 200, placeholder: "Full name, e.g. Lagos State Tenancy Law 2011" });
  const titleRow = h("label", { class: "field", hidden: true }, h("span", null, "Name of the law"), title);
  which.addEventListener("change", () => { titleRow.hidden = which.value !== "other"; });
  const file = h("input", { class: "input", type: "file", accept: ".pdf,.docx,.txt,.md,application/pdf" });
  const url = h("input", { class: "input", type: "url", placeholder: "https://… link to the PDF or the page with the text" });
  const paste = h("textarea", { class: "input", rows: 5, placeholder: "…or paste the text of the law here" });
  const go = h("button", { class: "btn block", type: "button" }, icon("upload"), "Add to the library");
  const list = h("div", { class: "stack" });

  const done = (r) => {
    toast(`Added: ${r.title}, ${r.sections} section${r.sections === 1 ? "" : "s"}${r.numbered ? "" : " (no numbered sections found, kept in parts)"}.`);
    file.value = ""; url.value = ""; paste.value = ""; title.value = "";
  };
  go.addEventListener("click", async () => {
    const lawId = which.value;
    const extra = lawId === "other" ? title.value.trim() : "";
    if (lawId === "other" && !extra) return toast("Give the law its full name.");
    if (!file.files[0] && !url.value.trim() && paste.value.trim().length < 300) return toast("Choose a file, paste a link, or paste the text.");
    go.disabled = true;
    const label = go.textContent;
    try {
      let r;
      if (file.files[0]) {
        const f = file.files[0];
        r = await api.upload(`/api/admin/law/${lawId}/file?name=${encodeURIComponent(f.name)}&title=${encodeURIComponent(extra)}`, f, (p) => { go.textContent = p < 1 ? `Uploading… ${Math.round(p * 100)}%` : "Reading the law…"; });
      } else if (url.value.trim()) {
        go.textContent = "Fetching and reading…";
        r = await api.post(`/api/admin/law/${lawId}/link`, { url: url.value.trim(), title: extra });
      } else r = await api.post(`/api/admin/law/${lawId}/text`, { text: paste.value, title: extra });
      done(r);
      d = await api.get("/api/admin/law");
      draw();
    } catch (e) { toast(e.message, "error"); }
    go.disabled = false;
    go.replaceChildren(icon("upload"), label);
  });

  const draw = () => {
    const texts = [...d.areas.flatMap((a) => a.laws.flatMap((l) => l.texts.map((t) => ({ ...t, law: l.short })))), ...d.other.map((t) => ({ ...t, law: "Other" }))];
    const missing = d.areas.flatMap((a) => a.laws).filter((l) => !l.texts.length);
    list.replaceChildren(
      h("h3", { class: "section-title" }, `In the library (${texts.length})`),
      texts.length ? h("ul", { class: "adm-users" }, texts.map((t) => h("li", { class: "row between", style: { gap: "8px", padding: "10px 0" } },
        h("a", { class: "grow", href: `/law/read/${t.id}`, "data-link": "" }, h("b", null, t.title), h("small", { class: "muted", style: { display: "block" } }, `${t.sections} sections · ${Math.round(t.chars / 1000)}k characters · ${t.at.slice(0, 10)}`)),
        h("button", { class: "icon-btn soft", type: "button", "aria-label": `Remove ${t.title}`, onclick: async () => {
          if (!(await confirmDialog("Remove this text?", `${t.title} leaves the library. Simrah Law still knows the law in general.`, "Remove", true))) return;
          try { await api.del(`/api/admin/law/texts/${t.id}`); d = await api.get("/api/admin/law"); draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("trash"))))) : h("p", { class: "muted small" }, "No full texts yet. Simrah Law already answers from her knowledge of Nigerian law; full texts let her quote exact sections."),
      missing.length ? h("details", { class: "card" }, h("summary", null, h("b", null, `Still without full text (${missing.length})`)),
        h("ul", { class: "small" }, missing.map((l) => h("li", null, l.name)))) : null);
  };

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Law library"),
    whoRow(["law"]), // v1.33 tap a number to see who
    h("div", { class: "card stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Add the official text of a law. Simrah splits it into its sections; learners can read and search it, and Simrah Law quotes the exact section in her answers. Good sources are the official gazette and government sites, and the Laws of the Federation of Nigeria. Use the latest amended version."),
      h("label", { class: "field" }, h("span", null, "Law"), which), titleRow,
      h("label", { class: "field" }, h("span", null, "File (PDF, Word or text)"), file),
      h("label", { class: "field" }, h("span", null, "…or a link"), url),
      paste, go,
      h("p", { class: "tiny muted" }, "A scanned PDF is read by the AI page by page, which takes a while and costs a little. A PDF with selectable text is read at once and free.")),
    list);
  draw();
}
