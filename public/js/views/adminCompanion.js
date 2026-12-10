import { api } from "../api.js";
import { h, icon, companionFace, mdEl, toast } from "../ui.js";

const FIELDS = [
  ["company", "Company name", "Haidar IT Solutions"],
  ["phone", "Phone number", "+234…"],
  ["whatsapp", "WhatsApp number", "Leave blank to use the phone number"],
  ["email", "Support email", "info@haidar.com.ng"],
  ["website", "Website", "https://haidar.com.ng"],
  ["address", "Office address (optional)", "Street, city"],
  ["hours", "Support hours (optional)", "Mon–Fri, 9am–5pm"],
];

export async function adminCompanion({ main, setTitle }) {
  setTitle("Simrah's knowledge", "/admin");
  const d = await api.get("/api/admin/settings");
  const inputs = Object.fromEntries(FIELDS.map(([k, , ph]) => [k, h("input", { class: "input", value: d.contact[k] || "", placeholder: ph, maxlength: k === "website" || k === "address" ? 200 : 120 })]));
  const about = h("textarea", { class: "input", rows: 3, maxlength: 600 }, d.contact.about || "");
  let faq = d.faq.map((f) => ({ ...f }));
  const faqBox = h("div", { class: "faq-list" });

  const drawFaq = () => faqBox.replaceChildren(...faq.map((f, i) => {
    const q = h("input", { class: "input", value: f.q, placeholder: "Question, e.g. How much is the Professional plan?", maxlength: 200 });
    const a = h("textarea", { class: "input", rows: 3, placeholder: "Simrah's answer", maxlength: 1500 }, f.a);
    q.addEventListener("input", () => (f.q = q.value));
    a.addEventListener("input", () => (f.a = a.value));
    const del = h("button", { class: "icon-btn", type: "button", "aria-label": "Remove" }, icon("trash"));
    del.addEventListener("click", () => { faq.splice(i, 1); drawFaq(); });
    return h("div", { class: "faq-item" }, h("div", { class: "row between" }, h("b", { class: "small" }, `Answer ${i + 1}`), del), q, a);
  }), faq.length ? null : h("p", { class: "small muted" }, "No custom answers yet."));
  drawFaq();

  const add = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Add a question & answer");
  add.addEventListener("click", () => { faq.push({ q: "", a: "" }); drawFaq(); faqBox.lastChild?.querySelector("input")?.focus(); });

  const save = h("button", { class: "btn big block", type: "button" }, icon("check"), "Save");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const contact = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
      contact.about = about.value;
      const r = await api.put("/api/admin/settings", { contact, faq: faq.filter((f) => f.q.trim() && f.a.trim()), knowledge: notes.filter((k) => k.title.trim() && k.text.trim()) });
      faq = r.faq.map((f) => ({ ...f }));
      notes = r.knowledge.map((k) => ({ ...k }));
      drawFaq(); drawNotes();
      toast("Saved — Simrah knows this now.");
    } catch (e) { toast(e.message); } finally { save.disabled = false; }
  });

  // Longer notes + questions she couldn't answer.
  let notes = (d.knowledge || []).map((k) => ({ ...k }));
  const notesBox = h("div", { class: "faq-list" });
  const drawNotes = () => notesBox.replaceChildren(...notes.map((k, i) => {
    const t = h("input", { class: "input", value: k.title, placeholder: "Title, e.g. Our weekend tutorial classes", maxlength: 120 });
    const kw = h("input", { class: "input", value: k.keywords || "", placeholder: "Other words people use (optional), e.g. lessons saturday class lagos", maxlength: 200 });
    const tx = h("textarea", { class: "input", rows: 5, placeholder: "What Simrah should know, written plainly. Facts, steps, policies.", maxlength: 2500 }, k.text);
    t.addEventListener("input", () => (k.title = t.value));
    kw.addEventListener("input", () => (k.keywords = kw.value));
    tx.addEventListener("input", () => (k.text = tx.value));
    const on = h("input", { type: "checkbox", checked: k.on !== false });
    on.addEventListener("change", () => (k.on = on.checked));
    const del = h("button", { class: "icon-btn", type: "button", "aria-label": "Remove" }, icon("trash"));
    del.addEventListener("click", () => { notes.splice(i, 1); drawNotes(); });
    return h("div", { class: "faq-item" }, h("div", { class: "row between" }, h("label", { class: "small row", style: { gap: "6px" } }, on, "In use"), del), t, kw, tx);
  }), notes.length ? null : h("p", { class: "small muted" }, "No notes yet. Simrah already knows study methods and the main Nigerian exams."));
  drawNotes();
  const addNote = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Add a note");
  addNote.addEventListener("click", () => { notes.push({ title: "", keywords: "", text: "", on: true }); drawNotes(); notesBox.lastChild?.querySelector("input")?.focus(); });

  let gaps = d.gaps || [];
  const gapsBox = h("div", { class: "faq-list" });
  const drawGaps = () => gapsBox.replaceChildren(...gaps.map((g) => {
    const teach = h("button", { class: "btn soft small", type: "button" }, "Teach her");
    teach.addEventListener("click", () => { notes.push({ title: g.question, keywords: "", text: "", on: true }); drawNotes(); notesBox.lastChild?.querySelector("textarea")?.focus(); });
    const skip = h("button", { class: "btn ghost small", type: "button" }, "Dismiss");
    skip.addEventListener("click", async () => { try { const r = await api.post("/api/admin/assistant-gaps/resolve", { key: g.key }); gaps = r.gaps; drawGaps(); } catch (e) { toast(e.message); } });
    return h("div", { class: "faq-item row between", style: { gap: "8px" } }, h("div", { class: "grow" }, h("b", { class: "small" }, g.question), h("small", { class: "muted" }, ` asked ${g.n} time${g.n === 1 ? "" : "s"}`)), teach, skip);
  }), gaps.length ? null : h("p", { class: "small muted" }, "Nothing yet. When Simrah can't answer something, it appears here so you can teach her."));
  drawGaps();

  // Try it: ask Simrah as a visitor would.
  const tryIn = h("input", { class: "input", placeholder: "e.g. What's your phone number?" });
  const tryOut = h("div", { class: "try-out" });
  const tryForm = h("form", { class: "row", style: { gap: "8px" } }, tryIn, h("button", { class: "btn", type: "submit" }, "Ask"));
  tryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!tryIn.value.trim()) return;
    tryOut.replaceChildren(h("p", { class: "small muted" }, "Asking…"));
    try {
      const r = await api.post("/api/assistant", { message: tryIn.value });
      tryOut.replaceChildren(h("div", { class: "row", style: { alignItems: "flex-start", gap: "10px" } }, companionFace(34), h("div", { class: "mm-msg bot" }, mdEl(r.content))));
    } catch (err) { tryOut.replaceChildren(h("p", { class: "small", style: { color: "var(--bad)" } }, err.message)); }
  });

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Simrah's knowledge"),
    h("p", { class: "lead" }, "What Simrah tells people about contacting you and about the service. Changes apply straight away."),
    h("div", { class: "card" }, h("b", null, "Contact details"),
      h("p", { class: "small muted", style: { margin: "4px 0 12px" } }, "Shown when someone asks for a phone number, email, WhatsApp or where you are."),
      ...FIELDS.map(([k, label]) => h("label", { class: "field" }, h("span", null, label), inputs[k])),
      h("label", { class: "field" }, h("span", null, "About the company"), about)),
    h("div", { class: "card" }, h("b", null, "Extra questions & answers"),
      h("p", { class: "small muted", style: { margin: "4px 0 12px" } }, "Teach Simrah answers to things people ask — fees, opening times, how to pay, refund policy, partner centres. She matches similar wording too."),
      faqBox, add),
    h("div", { class: "card" }, h("b", null, "Knowledge notes"),
      h("p", { class: "small muted", style: { margin: "4px 0 12px" } }, "Longer things Simrah should know: your programmes, policies, local facts, exam tips for your learners. She already knows study methods and the main Nigerian exams (JAMB, WAEC, NECO, post-UTME, professional bodies). Notes you add are used in her answers, with the AI on or off."),
      notesBox, addNote),
    h("div", { class: "card" }, h("b", null, "Questions Simrah couldn't answer"),
      h("p", { class: "small muted", style: { margin: "4px 0 12px" } }, "Most asked first. Names are never stored with them. Tap Teach her to write the answer, then Save."),
      gapsBox),
    save,
    h("div", { class: "card", style: { marginTop: "16px" } }, h("b", null, "Test Simrah"), h("p", { class: "small muted", style: { margin: "4px 0 10px" } }, "Save first, then ask a question the way a learner would."), tryForm, tryOut),
  );
}
