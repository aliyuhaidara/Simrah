// Administration → Certificates: the wording of each certificate, with a live sample, and every certificate issued
// (open it, withdraw it, or restore it). v1.26: the BECE and the WAEC, NECO and JAMB certificates replace the Islamic
// book and school subject ones (those already issued stay valid and are still listed).
import { api } from "../api.js";
import { confirmDialog, h, icon, plural, toast } from "../ui.js";
import { certCard } from "./book.js";

const KINDS = [["bece", "BECE", "award"], ["ssce", "WAEC, NECO & JAMB", "cap"], ["ijmb", "IJMB A-Level", "cap"], ["deen", "Deen Academy", "cap"], ["nikahdip", "Nikah diploma", "rings"], ["usrahdip", "Usrah diploma", "family"], ["nikah", "Nikah year (before 1.55)", "rings"], ["usrah", "Usrah year (before 1.55)", "family"]];
const RETIRED = { book: ["Islamic book", "crescent"], school: ["School subject", "book"] }; // still listed when issued before 1.26
const HEX = { green: "#0f6b4f", navy: "#1d3f73", maroon: "#7a1f2b", gold: "#8a6418", teal: "#0b6f7a", black: "#1f2a24" };
const FIELDS = [
  ["kicker", "Heading", 60, "input"],
  ["presented", "Line before the name", 80, "input"],
  ["body", "Line after the name", 200, "textarea"],
  ["signName", "Signed by", 60, "input"],
  ["signRole", "Under the signature", 80, "input"],
  ["note", "Extra line (optional)", 200, "textarea"],
];

export async function adminCertificates({ main, setTitle }) {
  setTitle("Certificates", "/admin");
  main.className = "main wide";
  const d = await api.get("/api/admin/certificates");
  // v1.25.1: ?kind=deen opens straight on that certificate (My Deen's admin page links here).
  const asked = new URLSearchParams(location.search).get("kind");
  let kind = KINDS.some(([id]) => id === asked) ? asked : "bece";
  const kinds = h("div", { class: "ac-kinds", role: "tablist" });
  const draft = structuredClone(d.design);
  const preview = h("div", { class: "ac-preview" });
  const form = h("div", { class: "card" });
  const issued = h("div");

  const drawPreview = () => preview.replaceChildren(
    h("p", { class: "tiny muted", style: { margin: "0 0 8px" } }, icon("eye"), " Sample: this is how a learner's certificate looks. Names and scores are made up."),
    certCard(d.samples[kind], draft[kind], { app: d.app, company: d.company }));

  // The choice of certificate sits above the sample, so the sample that changes is the one in view (on a phone the form is below it).
  const drawKinds = () => kinds.replaceChildren(...KINDS.map(([id, label, ico]) => h("button", {
    type: "button", role: "tab", "aria-selected": String(kind === id), class: "ac-kind" + (kind === id ? " on" : ""),
    onclick: () => { kind = id; history.replaceState(history.state, "", `/admin/certificates?kind=${id}`); drawKinds(); drawForm(); drawPreview(); },
  }, icon(ico), label)));

  const drawForm = () => {
    const v = draft[kind];
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save design");
    save.addEventListener("click", async () => {
      save.disabled = true;
      try { const r = await api.put("/api/admin/certificates/design", { [kind]: v }); Object.assign(draft, r.design); d.design = structuredClone(r.design); toast("Saved. Every certificate of this kind now shows it, including ones already issued."); drawForm(); drawPreview(); }
      catch (e) { toast(e.message); }
      save.disabled = false;
    });
    const reset = h("button", { class: "btn ghost small", type: "button" }, "Back to the original");
    reset.addEventListener("click", async () => {
      if (!(await confirmDialog("Use the original design?", "The wording and colour go back to how they were when certificates were added.", "Reset"))) return;
      const r = await api.put("/api/admin/certificates/design", { [kind]: { reset: true } });
      Object.assign(draft, r.design); d.design = structuredClone(r.design); drawForm(); drawPreview(); toast("Back to the original design");
    });
    const changed = JSON.stringify(v) !== JSON.stringify(d.design[kind]);
    form.replaceChildren(
      h("h3", { class: "section-title", style: { marginTop: 0 } }, `Edit the ${KINDS.find(([id]) => id === kind)[1]} certificate`),
      FIELDS.map(([f, label, max, tag]) => {
        const el = h(tag, { class: "input", maxlength: max, ...(tag === "textarea" ? { rows: 2 } : { value: v[f] || "" }) }, tag === "textarea" ? v[f] || "" : null);
        el.addEventListener("input", () => { v[f] = el.value; drawPreview(); });
        return h("label", { class: "field" }, h("span", null, label), el);
      }),
      h("p", { class: "tiny muted", style: { margin: "-4px 0 10px" } }, "You can write {app} for the app's name and {name} for the learner's name."),
      /^(nikah|usrah)/.test(kind) ? h("p", { class: "tiny muted" }, kind.startsWith("nikah") ? "The Nikah certificate is always rose and gold, with both names." : "The Usrah certificate is always midnight and gold, with the family tree.") : kind === "deen" ? h("p", { class: "tiny muted" }, "Deen Academy certificate is always emerald and gold.") : kind === "bece" ? h("p", { class: "tiny muted" }, "The BECE certificate is always green and gold, with each subject's mark and band. It is awarded for six subjects with English Studies and Mathematics: every JSS 1 to 3 lesson finished and the mock BECE passed.") : kind === "ijmb" ? h("p", { class: "tiny muted" }, "The IJMB certificate is always maroon and gold, with each A-Level subject's grade and points and the total out of 16. It is awarded for three subjects: every lesson of each IJMB course finished and the mock IJMB passed with E (40%) or better.") : kind === "ssce" ? h("p", { class: "tiny muted" }, "The WAEC, NECO and JAMB certificate is always royal navy and gold, with a WAEC and NECO grade for each subject and the JAMB score out of 400. It is awarded for five credits with English and Mathematics (every SS 1 to 3 lesson, mock WAEC and NECO passed) and the mock JAMB passed in Use of English and three more subjects.") : h("div", { class: "field" }, h("span", null, "Colour"), h("div", { class: "ac-colours" }, d.colours.map((c) => h("button", { type: "button", class: "ac-colour" + (v.colour === c ? " on" : ""), title: c, "aria-label": c, style: { background: HEX[c] }, onclick: () => { v.colour = c; drawForm(); drawPreview(); } })))),
      /^(nikah|usrah)/.test(kind) ? null : h("label", { class: "row", style: { gap: "8px", margin: "8px 0" } }, toggle(v, "showScore"), h("span", { class: "small" }, kind === "ijmb" ? "Show each subject's mark" : kind === "bece" ? "Show each subject's mark" : kind === "deen" ? "Show the average quiz score" : "Show the WAEC and NECO marks")),
      kind === "book" ? h("label", { class: "row", style: { gap: "8px", margin: "8px 0" } }, toggle(v, "showAuthor"), h("span", { class: "small" }, "Show the book's author")) : null,
      h("div", { class: "row between wrap", style: { gap: "8px", marginTop: "12px" } }, reset, h("span", { class: "row", style: { gap: "8px", alignItems: "center" } }, changed ? h("span", { class: "tiny muted" }, "Not saved yet") : null, save)));
  };
  const toggle = (v, f) => {
    const box = h("input", { type: "checkbox", checked: !!v[f] });
    box.addEventListener("change", () => { v[f] = box.checked; drawForm(); drawPreview(); });
    return box;
  };

  const drawIssued = () => issued.replaceChildren(
    h("h3", { class: "section-title" }, "Certificates issued", h("small", null, String(d.issued.length))),
    d.issued.length ? h("div", { class: "ac-issued" }, d.issued.map((c) => {
      const btn = h("button", { class: "btn ghost small" + (c.revoked ? "" : " danger"), type: "button" }, c.revoked ? "Restore" : "Withdraw");
      btn.addEventListener("click", async () => {
        if (!c.revoked && !(await confirmDialog("Withdraw this certificate?", `${c.name}'s certificate will show as no longer valid to anyone who opens its link.`, "Withdraw", true))) return;
        try { await api.post(`/api/admin/certificates/${c.id}/revoke`, { undo: c.revoked }); c.revoked = !c.revoked; drawIssued(); } catch (e) { toast(e.message); }
      });
      return h("div", { class: "card flat" },
        h("span", { class: "tt-ico" }, icon((KINDS.find(([id]) => id === c.kind) || [0, ...(RETIRED[c.kind] || KINDS[0].slice(1))])[2])),
        h("span", { class: "grow", style: { minWidth: 0 } }, h("b", { class: "small" }, `${c.name} · ${c.title}`), h("div", { class: "tiny muted" }, [new Date(c.issuedAt).toLocaleDateString("en-GB"), c.score != null ? `${c.score}%` : null, c.email, c.revoked ? "Withdrawn" : null].filter(Boolean).join(" · "))),
        h("a", { class: "btn ghost small", href: `/cert/${c.id}`, "data-link": "" }, "Open"), btn);
    })) : h("p", { class: "muted small" }, "None yet. They appear here as learners earn them."));

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Certificates"),
    h("p", { class: "lead" }, `${plural(d.issued.filter((c) => !c.revoked).length, "certificate")} issued. Choose a certificate, then change its wording below; the sample updates as you type.`),
    kinds,
    h("div", { class: "ac-grid" }, form, preview),
    issued,
  );
  drawKinds(); drawForm(); drawPreview(); drawIssued();
}
