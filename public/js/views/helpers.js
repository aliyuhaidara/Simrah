import { api } from "../api.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { h, icon, toast } from "../ui.js";
import { exportButton, nodesBlocks } from "../export.js";
import { dictation } from "./career.js";
import { uploadButton } from "./cvbuilder.js";

/*
 * v1.15 Simrah Helpers: one page of helpers for life around study and work (letters, applications, money, health,
 * time and decisions). Simrah already knows the learner from their profile, so each helper needs only the situation.
 * The server sends the answer as sections (text, list, steps, table, copy), drawn the same way for every helper.
 */
const BLURB = {
  assignment: "Paste the question or brief. Get what the marker wants, a dated plan, an outline and where to look, without Simrah writing it for you.",
  letter: "Lecturer, landlord, bank, employer, embassy or a complaint: say what you need and get a letter ready to send, plus a short WhatsApp version.",
  application: "Scholarships, admissions, fellowships and grants: a statement in your voice, the documents, a timeline and the interview questions.",
  budget: "Your money and spending in. A realistic monthly budget in Naira, the leaks, and a savings plan with an emergency fund.",
  business: "An idea and what you have to start. Customers, costs, pricing, your first 30 days and the risks, honestly.",
  balance: "Work, classes, family, faith and rest. A week that works, what to protect, and what to drop.",
  fitness: "A safe routine for home, affordable Nigerian meals, and energy for studying. Not medical advice.",
  legaldoc: "Tenancy agreement, job contract, loan app terms or a court paper: the key terms in plain words, red flags, deadlines and what to ask.",
  legalletter: "A firm, polite letter or complaint to a landlord, employer, bank, the police or a regulator, with the law on your side and a deadline.",
  decision: "A choice you're stuck on. The real question, the options weighed up, and one step for this week.",
};
const ICON = { assignment: "layers", letter: "mail", application: "award", budget: "trend", business: "briefcase", balance: "calendar", fitness: "heart", decision: "compass", legaldoc: "paper", legalletter: "scale" };
const UPLOAD = new Set(["assignment", "application", "legaldoc"]);

const copyBtn = (txt) => h("button", { class: "btn ghost small", type: "button", onclick: () => navigator.clipboard?.writeText(txt).then(() => toast("Copied"), () => {}) }, icon("copy"), "Copy");
const head = (title, extra) => (title ? h("div", { class: "row between" }, h("h3", { class: "section-title" }, title), extra || null) : null);

/** One section of a helper's answer. */
export function sectionEl(s) {
  if (s.kind === "note") return h("p", { class: "notice info small" }, icon("shield"), " ", s.body);
  if (s.kind === "text") return h("div", { class: "card" }, head(s.title), h("p", { class: "pre" }, s.body));
  if (s.kind === "copy") return h("div", { class: "card" }, head(s.title, copyBtn(s.body)), h("p", { class: "pre" }, s.body));
  if (s.kind === "list" || s.kind === "warn") return h("div", { class: "card" }, head(s.title), h("ul", { class: s.kind === "warn" ? "tick-list warn" : "tick-list good" }, s.items.map((x) => h("li", null, x))));
  if (s.kind === "steps") return h("div", { class: "card" }, head(s.title), h("ol", { class: "path-steps" }, s.rows.map(([what, when]) => h("li", null, what, when ? h("small", { class: "muted", style: { display: "block" } }, when) : null))));
  if (s.kind === "table") return h("div", { class: "card" }, head(s.title), h("div", { class: "hp-table" }, h("table", { class: "tk-actions" },
    h("thead", null, h("tr", null, s.head.map((c) => h("th", null, c)))),
    h("tbody", null, s.rows.map((r) => h("tr", null, s.head.map((_, i) => h("td", null, r[i] || ""))))))));
  return null;
}
/** The whole answer as plain text, to paste into a note or a message. */
export const answerText = (r) => [r.name, ...r.sections.map((s) => [s.title, s.body || "", ...(s.items || []).map((x) => `- ${x}`), ...(s.rows || []).map((row) => `- ${row.filter(Boolean).join(" · ")}`)].filter(Boolean).join("\n"))].join("\n\n");

/** v1.30 one helper's form and its answer, used by Helpers and (for the legal helpers) by Simrah Law. */
export function helperPanel(x, { ai = true } = {}) {
  const id = x.id;
  const who = state.config.assistantName;
  const box = h("textarea", { class: "input", rows: 7, maxlength: x.max, placeholder: x.fields.ph || "" });
  const extra = x.fields.extra ? h("input", { class: "input", maxlength: 200, placeholder: x.fields.extraPh || "" }) : null;
  const mic = dictation(box);
  const out = h("div");
  const go_ = h("button", { class: "btn big block", type: "button", disabled: !ai || !online() }, icon("sparkle"), "Help me with this");
  go_.addEventListener("click", async () => {
    mic?.stop();
    go_.disabled = true;
    out.replaceChildren(h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `${who} is working on it…`)));
    try {
      const r = await api.post(`/api/helpers/${id}`, { text: box.value, extra: extra?.value || "" });
      const result = h("div", { class: "stack" }, ...r.sections.map(sectionEl));
      // v1.14 export: the answer as a Simrah PDF or Word file, or text to paste.
      out.replaceChildren(h("div", { class: "row wrap export-row" }, exportButton(() => ({ title: r.name, kind: "Simrah Helpers", blocks: nodesBlocks(result) }), { label: "Save as PDF or Word" })), result,
        h("div", { class: "row wrap", style: { gap: "8px" } }, copyBtn(answerText(r)), h("button", { class: "btn soft small", type: "button", onclick: () => { box.focus(); window.scrollTo(0, 0); } }, icon("pencil"), "Change my details and ask again")));
      out.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { out.replaceChildren(); toast(e.message, "error"); }
    go_.disabled = !ai || !online();
  });
  return [
    h("div", { class: "card stack tool-open" },
      h("div", { class: "fc-head" }, h("span", { class: "fc-ico soft" }, icon(ICON[id] || x.icon || "sparkle")), h("b", { class: "grow" }, x.name)),
      h("p", { class: "small muted" }, BLURB[id] || x.blurb || ""),
      h("div", { class: "field" }, h("span", { class: "row between" }, x.fields.text, h("span", { class: "row", style: { gap: "6px" } }, mic?.btn, UPLOAD.has(id) ? uploadButton((t) => { box.value = t.slice(0, box.maxLength); }) : null)), box),
      extra ? h("label", { class: "field" }, h("span", null, x.fields.extra), extra) : null,
      !ai ? h("p", { class: "notice info small" }, "The helpers need the AI engine, which isn't switched on yet.") : null,
      go_, h("p", { class: "tiny muted" }, `Private to you, and not kept after you leave this page. ${who} already knows your profile, so just describe the situation.`)),
    out];
}

export async function helpers({ main, setTitle, query }) {
  setTitle("Simrah Helpers", "/");
  main.className = "main";
  let d;
  try { d = await api.get("/api/helpers"); } catch (e) {
    main.replaceChildren(h("div", { class: "card empty" }, icon("sparkle"), h("h3", null, "Simrah Helpers"), h("p", { class: "muted" }, e.message),
      h("a", { class: "btn", href: "/welcome?edit=1", "data-link": "" }, "Update my profile")));
    return;
  }
  const all = d.areas.flatMap((a) => a.helpers);
  const who = state.config.assistantName;

  const open = (id) => {
    const x = all.find((t) => t.id === id);
    if (!x) return drawList();
    history.replaceState(history.state, "", `/helpers?h=${id}`);
    main.replaceChildren(h("button", { class: "link-btn", type: "button", onclick: drawList }, icon("back"), "All helpers"), ...helperPanel(x, { ai: d.ai }));
    window.scrollTo(0, 0);
  };

  const drawList = () => {
    history.replaceState(history.state, "", "/helpers");
    main.replaceChildren(
      h("div", { class: "studio-hero g-campus" }, h("p", { class: "eyebrow" }, "Simrah Helpers"), h("h2", null, "Help for the rest of life, too"),
        h("p", null, `Letters, applications, money, health, time and big decisions. ${who} already knows who you are, so you only describe the situation.`)),
      ...d.areas.map((a) => h("section", null,
        h("h3", { class: "section-title" }, h("span", { class: "row", style: { gap: "8px" } }, icon(a.icon), a.name)),
        h("div", { class: "tool-grid" }, a.helpers.map((t) => h("button", { class: "card tool-card", type: "button", onclick: () => open(t.id) },
          h("span", { class: "fc-ico soft" }, icon(ICON[t.id] || t.icon || "sparkle")), h("b", null, t.name, t.off ? h("span", { class: "pill" }, "Off for learners") : null), h("small", null, BLURB[t.id] || t.blurb || "")))))),
      h("p", { class: "tiny muted", style: { marginTop: "14px" } }, "For work tools (CV, pitch, minutes and more), open ", h("a", { href: "/toolkit", "data-link": "" }, "the Career toolkit"), ". Helpers and Career toolkit tools share 8 new pieces a day."));
    window.scrollTo(0, 0);
  };

  if (query.get("h")) open(query.get("h"));
  else drawList();
}
